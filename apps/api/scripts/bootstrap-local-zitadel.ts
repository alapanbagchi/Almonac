import { createPrivateKey } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { SignJWT, importPKCS8 } from 'jose'

/**
 * Provision the local Zitadel objects that `make reset` destroys: the Almonac
 * project, its role keys and the web OIDC application. The machine user and
 * key come from Zitadel's first-instance setup, so no manual console work is
 * needed. Production provisioning stays outside this script.
 *
 * Safe to run again: every object is looked up by name before it is created,
 * and the API credentials are rewritten from the live key and application.
 */

const ROOT = resolve(import.meta.dir, '../../..')
const LOCAL_ENV = resolve(ROOT, 'infrastructure/local/.env')
const API_ENV = resolve(ROOT, 'apps/api/.env')
const BOOTSTRAP_DIR = resolve(ROOT, 'infrastructure/local/.bootstrap')
const MACHINE_KEY = resolve(BOOTSTRAP_DIR, 'service-account.json')
const STATE_FILE = resolve(BOOTSTRAP_DIR, 'state.json')

const PROJECT_NAME = 'Almonac'
const APP_NAME = 'Almonac web'
const ROLE_NAMES = {
  superadmin: 'Superadmin',
  org_admin: 'Organisation administrator',
  hospital_admin: 'Hospital administrator',
  clinician: 'Clinician',
  auditor: 'Auditor',
} as const

const REDIRECT_URI = 'http://localhost:3000/api/auth/callback'
const POST_LOGOUT_URI = 'http://localhost:3000'

interface MachineKey {
  readonly keyId: string
  readonly key: string
  readonly userId: string
}

interface ZitadelEndpoint {
  /** Issuer used in the token audience and in the API environment. */
  readonly issuer: string
  /** Loopback origin; Zitadel is bound to 127.0.0.1, not ::1. */
  readonly requestOrigin: string
  /** Host header; Zitadel resolves the instance from the configured domain. */
  readonly host: string
}

interface ZitadelClient extends ZitadelEndpoint {
  readonly token: string
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function readString(record: Record<string, unknown> | null, key: string): string | null {
  const value = record?.[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

function readEnv(text: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue
    const separator = trimmed.indexOf('=')
    if (separator < 1) continue
    const value = trimmed.slice(separator + 1)
    const unquoted =
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
        ? value.slice(1, -1)
        : value
    values.set(trimmed.slice(0, separator), unquoted)
  }
  return values
}

function required(values: ReadonlyMap<string, string>, key: string): string {
  const value = values.get(key)?.trim()
  if (value === undefined || value.length === 0) {
    throw new Error(`${key} is missing from infrastructure/local/.env`)
  }
  return value
}

/** Keep every env value on one line and let the API unescape the PEM. */
function envLine(key: string, value: string): string {
  const escaped = value
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replaceAll('\n', '\\n')
  return `${key}="${escaped}"`
}

function setEnv(text: string, key: string, value: string): string {
  const line = envLine(key, value)
  const pattern = new RegExp(`^${key}=.*$`, 'm')
  if (pattern.test(text)) return text.replace(pattern, line)
  return `${text.trimEnd()}\n${line}\n`
}

function parseMachineKey(text: string): MachineKey {
  const record = asRecord(JSON.parse(text) as unknown)
  if (record === null || record.type !== 'serviceaccount') {
    throw new Error(`${MACHINE_KEY} is not a Zitadel machine key`)
  }
  const keyId = readString(record, 'keyId')
  const key = readString(record, 'key')
  const userId = readString(record, 'userId')
  if (keyId === null || key === null || userId === null) {
    throw new Error(`${MACHINE_KEY} is missing keyId, key or userId`)
  }
  return { keyId, key, userId }
}

async function mintServiceToken(
  issuer: string,
  machineKey: MachineKey,
  privateKey: CryptoKey,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: machineKey.keyId })
    .setIssuer(machineKey.userId)
    .setSubject(machineKey.userId)
    .setAudience(issuer)
    .setIssuedAt(now)
    .setExpirationTime(now + 300)
    .sign(privateKey)
}

const RETRY_ATTEMPTS = 30
const RETRY_DELAY_MS = 1_000

/**
 * Zitadel reports healthy before its internal gRPC server is reachable and
 * answers 503 while it dials itself. Retry briefly so `make reset` does not
 * fail on that startup window.
 */
async function fetchWithRetry(
  input: URL,
  init: Omit<RequestInit, 'signal'>,
): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(input, {
        ...init,
        signal: AbortSignal.timeout(15_000),
      })
      const transient =
        response.status === 502 || response.status === 503 || response.status === 504
      if (!transient || attempt >= RETRY_ATTEMPTS) return response
    } catch (error) {
      if (attempt >= RETRY_ATTEMPTS) throw error
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
  }
}

async function exchangeToken(endpoint: ZitadelEndpoint, assertion: string): Promise<string> {
  const response = await fetchWithRetry(new URL('/oauth/v2/token', endpoint.requestOrigin), {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      host: endpoint.host,
    },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
      scope: 'openid urn:zitadel:iam:org:project:id:zitadel:aud',
    }),
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`Zitadel token exchange failed: ${response.status} ${text.slice(0, 300)}`)
  }
  const accessToken = readString(asRecord(JSON.parse(text) as unknown), 'access_token')
  if (accessToken === null) throw new Error('Zitadel did not return an access token')
  return accessToken
}

async function call(
  client: ZitadelClient,
  method: string,
  path: string,
  body?: unknown,
  allowNoChanges = false,
): Promise<unknown> {
  const response = await fetchWithRetry(new URL(path, client.requestOrigin), {
    method,
    headers: {
      authorization: `Bearer ${client.token}`,
      host: client.host,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) {
    // Zitadel uses 400 COMMAND-1m88i when an OIDC config is already current.
    if (allowNoChanges && response.status === 400 && text.includes('No changes')) return null
    throw new Error(`Zitadel ${method} ${path} failed: ${response.status} ${text.slice(0, 300)}`)
  }
  const parsed: unknown = text.length === 0 ? null : JSON.parse(text)
  return parsed
}

async function search(client: ZitadelClient, path: string): Promise<unknown[]> {
  const result = asRecord(await call(client, 'POST', path))
  const items = result?.result
  return Array.isArray(items) ? items.map((item: unknown) => item) : []
}

function findNamed(items: readonly unknown[], name: string): Record<string, unknown> | null {
  for (const item of items) {
    const record = asRecord(item)
    if (readString(record, 'name') === name) return record
  }
  return null
}

async function ensureProject(client: ZitadelClient): Promise<string> {
  const existing = findNamed(await search(client, '/management/v1/projects/_search'), PROJECT_NAME)
  if (existing !== null) {
    const id = readString(existing, 'id')
    if (id === null) throw new Error('the Almonac project has no id')
    return id
  }

  const created = asRecord(
    await call(client, 'POST', '/management/v1/projects', { name: PROJECT_NAME }),
  )
  const id = readString(created, 'id')
  if (id === null) throw new Error('Zitadel did not return the new project id')
  return id
}

async function ensureRoles(client: ZitadelClient, projectId: string): Promise<void> {
  const existing = new Set(
    (await search(client, `/management/v1/projects/${projectId}/roles/_search`))
      .map((item) => readString(asRecord(item), 'key'))
      .filter((key): key is string => key !== null),
  )

  for (const [roleKey, displayName] of Object.entries(ROLE_NAMES)) {
    if (existing.has(roleKey)) continue
    await call(client, 'POST', `/management/v1/projects/${projectId}/roles`, {
      roleKey,
      displayName,
      group: PROJECT_NAME,
    })
  }
}

const APP_SETTINGS = {
  redirectUris: [REDIRECT_URI],
  postLogoutRedirectUris: [POST_LOGOUT_URI],
  responseTypes: ['OIDC_RESPONSE_TYPE_CODE'],
  grantTypes: ['OIDC_GRANT_TYPE_AUTHORIZATION_CODE', 'OIDC_GRANT_TYPE_REFRESH_TOKEN'],
  appType: 'OIDC_APP_TYPE_WEB',
  authMethodType: 'OIDC_AUTH_METHOD_TYPE_BASIC',
  version: 'OIDC_VERSION_1_0',
  devMode: true,
  accessTokenType: 'OIDC_TOKEN_TYPE_BEARER',
  idTokenRoleAssertion: true,
  idTokenUserinfoAssertion: true,
}

async function readState(): Promise<Record<string, unknown> | null> {
  try {
    return asRecord(JSON.parse(await readFile(STATE_FILE, 'utf8')) as unknown)
  } catch {
    return null
  }
}

function reusableSecret(
  state: Record<string, unknown> | null,
  projectId: string,
  appId: string,
  clientId: string,
): string | null {
  if (
    readString(state, 'projectId') !== projectId ||
    readString(state, 'appId') !== appId ||
    readString(state, 'clientId') !== clientId
  ) {
    return null
  }
  return readString(state, 'clientSecret')
}

async function ensureApp(
  client: ZitadelClient,
  projectId: string,
): Promise<{ appId: string; clientId: string; clientSecret: string }> {
  const existing = findNamed(
    await search(client, `/management/v1/projects/${projectId}/apps/_search`),
    APP_NAME,
  )

  if (existing !== null) {
    const appId = readString(existing, 'id')
    const clientId = readString(asRecord(existing.oidcConfig), 'clientId')
    if (appId === null || clientId === null) {
      throw new Error('the Almonac web application is missing its id or client id')
    }

    // Reconcile settings for instances provisioned before this script existed.
    await call(
      client,
      'PUT',
      `/management/v1/projects/${projectId}/apps/${appId}/oidc_config`,
      APP_SETTINGS,
      true,
    )

    const state = await readState()
    const stored = reusableSecret(state, projectId, appId, clientId)
    if (stored !== null) return { appId, clientId, clientSecret: stored }

    const rotated = asRecord(
      await call(
        client,
        'POST',
        `/management/v1/projects/${projectId}/apps/${appId}/oidc_config/_generate_client_secret`,
        {},
      ),
    )
    const clientSecret = readString(rotated, 'clientSecret')
    if (clientSecret === null) throw new Error('Zitadel did not return the client secret')
    return { appId, clientId, clientSecret }
  }

  const created = asRecord(
    await call(client, 'POST', `/management/v1/projects/${projectId}/apps/oidc`, {
      name: APP_NAME,
      ...APP_SETTINGS,
    }),
  )
  const appId = readString(created, 'appId')
  const clientId = readString(created, 'clientId')
  const clientSecret = readString(created, 'clientSecret')
  if (appId === null || clientId === null || clientSecret === null) {
    throw new Error('Zitadel did not return the new application credentials')
  }
  return { appId, clientId, clientSecret }
}

const local = readEnv(await readFile(LOCAL_ENV, 'utf8'))
const scheme = required(local, 'ZITADEL_PUBLIC_SCHEME')
const domain = required(local, 'ZITADEL_DOMAIN')
const port = required(local, 'ZITADEL_EXTERNALPORT')
const issuerUrl = new URL(`${scheme}://${domain}:${port}`)
const requestUrl = new URL(issuerUrl)
// Compose publishes Zitadel on 127.0.0.1 only; localhost may resolve to ::1.
requestUrl.hostname = '127.0.0.1'
const issuer = issuerUrl.origin

const machineKey = parseMachineKey(await readFile(MACHINE_KEY, 'utf8'))
const pkcs8 = createPrivateKey({ key: machineKey.key, format: 'pem', type: 'pkcs1' })
  .export({ type: 'pkcs8', format: 'pem' })
  .toString()
const signingKey = await importPKCS8(pkcs8, 'RS256')
const endpoint: ZitadelEndpoint = {
  issuer,
  requestOrigin: requestUrl.origin,
  host: issuerUrl.host,
}
const assertion = await mintServiceToken(issuer, machineKey, signingKey)
const token = await exchangeToken(endpoint, assertion)
const client: ZitadelClient = { ...endpoint, token }

const projectId = await ensureProject(client)
await ensureRoles(client, projectId)
const app = await ensureApp(client, projectId)

await writeFile(
  STATE_FILE,
  `${JSON.stringify({ projectId, appId: app.appId, clientId: app.clientId, clientSecret: app.clientSecret, redirectUri: REDIRECT_URI, postLogoutUri: POST_LOGOUT_URI }, null, 2)}\n`,
  { mode: 0o600 },
)

let apiEnv = await readFile(API_ENV, 'utf8')
apiEnv = setEnv(apiEnv, 'ZITADEL_ISSUER', issuer)
apiEnv = setEnv(apiEnv, 'ZITADEL_SERVICE_USER_ID', machineKey.userId)
apiEnv = setEnv(apiEnv, 'ZITADEL_SERVICE_USER_KEY_ID', machineKey.keyId)
apiEnv = setEnv(apiEnv, 'ZITADEL_SERVICE_USER_PRIVATE_KEY', pkcs8)
apiEnv = setEnv(apiEnv, 'ZITADEL_CLIENT_ID', app.clientId)
apiEnv = setEnv(apiEnv, 'ZITADEL_CLIENT_SECRET', app.clientSecret)
await writeFile(API_ENV, apiEnv, { mode: 0o600 })

console.info(`[bootstrap] Zitadel project ${PROJECT_NAME} (${projectId}) is ready.`)
console.info(`[bootstrap] Service user ${machineKey.userId} can manage the project.`)
console.info(`[bootstrap] Web client ${app.clientId} is ready.`)
console.info('[bootstrap] Wrote apps/api/.env. Restart the API to load the new credentials.')
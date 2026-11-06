/** Runtime configuration, read once at startup. */
export type NodeEnv = 'development' | 'test' | 'production'

export interface Config {
  readonly nodeEnv: NodeEnv
  readonly port: number
  readonly databaseUrl: string
  /** A CREATEDB login used only to create organisation databases. */
  readonly databaseProvisionUrl: string
}

export type Env = Record<string, string | undefined>

export class ConfigError extends Error {
  constructor(readonly issues: readonly string[]) {
    super(`Invalid environment configuration:\n- ${issues.join('\n- ')}`)
    this.name = 'ConfigError'
  }
}

const NODE_ENVS: readonly NodeEnv[] = ['development', 'test', 'production']

/** Read every known label once and fail closed on any malformed value. */
export function loadConfig(env: Env = process.env): Config {
  const issues: string[] = []
  const port = env.PORT || '3001'
  const nodeEnv = NODE_ENVS.find((value) => value === (env.NODE_ENV || 'development'))
  const databaseUrl = env.DATABASE_URL?.trim() ?? ''
  const configuredProvisionUrl = env.DATABASE_PROVISION_URL?.trim() ?? ''
  const databaseProvisionUrl = configuredProvisionUrl || databaseUrl

  if (!nodeEnv) issues.push('NODE_ENV must be development, test or production.')
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    issues.push('PORT must be an integer between 1 and 65535.')
  }

  issues.push(...databaseUrlIssues('DATABASE_URL', databaseUrl, nodeEnv))
  if (nodeEnv === 'production' && !configuredProvisionUrl) {
    issues.push('DATABASE_PROVISION_URL is required in production.')
  }
  if (configuredProvisionUrl) {
    issues.push(...databaseUrlIssues('DATABASE_PROVISION_URL', configuredProvisionUrl, nodeEnv))
  }

  if (issues.length) throw new ConfigError(issues)

  return {
    nodeEnv: nodeEnv ?? 'development',
    port: Number(port),
    databaseUrl,
    databaseProvisionUrl,
  }
}

function databaseUrlIssues(
  name: string,
  databaseUrl: string,
  nodeEnv: NodeEnv | undefined,
): readonly string[] {
  if (!databaseUrl) return [`${name} is required.`]

  try {
    const url = new URL(databaseUrl)
    return [
      !['postgres:', 'postgresql:'].includes(url.protocol) &&
        `${name} must use the postgres or postgresql scheme.`,
      !url.hostname && `${name} must include a host.`,
      (!url.pathname || url.pathname === '/') && `${name} must include a database name.`,
      url.hash && `${name} must not include a fragment.`,
      nodeEnv === 'production' &&
        url.searchParams.get('sslmode') !== 'verify-full' &&
        `${name} must set sslmode to verify-full in production.`,
    ].filter((issue): issue is string => Boolean(issue))
  } catch {
    return [`${name} must be a valid PostgreSQL URL.`]
  }
}

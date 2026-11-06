import { watch, type FSWatcher } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Run the API and restart it when .env changes.
 *
 * Bun's --watch follows imports, not the environment file. `make reset`
 * rewrites .env, so without this a running API keeps the old Zitadel key and
 * every verification fails with 503 until someone restarts it by hand.
 */

const API_DIR = resolve(import.meta.dir, '..')
const ENV_FILE = '.env'
const RESTART_DELAY_MS = 200

let child: ReturnType<typeof Bun.spawn> | null = null
let watcher: FSWatcher | null = null
let restartTimer: ReturnType<typeof setTimeout> | null = null
let restarting = false
let restartAgain = false
let stopping = false
let envKeys = new Set<string>()

/** Environment keys come from the file, never from the previous process. */
async function readEnvKeys(): Promise<Set<string>> {
  const text = await Bun.file(resolve(API_DIR, ENV_FILE))
    .text()
    .catch(() => '')
  const keys = [...text.matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm)]
    .map((match) => match[1])
    .filter((key): key is string => key !== undefined)
  return new Set(keys)
}

function start(): void {
  const env: Record<string, string | undefined> = { ...process.env }
  for (const key of envKeys) delete env[key]
  child = Bun.spawn(['bun', '--watch', 'src/index.ts'], {
    cwd: API_DIR,
    env,
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  })
}

async function restart(): Promise<void> {
  if (stopping) return
  if (restarting) {
    restartAgain = true
    return
  }

  restarting = true
  do {
    restartAgain = false
    const previous = child
    child = null
    previous?.kill()
    await previous?.exited
    if (stopping) break
    envKeys = await readEnvKeys()
    start()
  } while (restartAgain)
  restarting = false
}

function scheduleRestart(): void {
  if (stopping) return
  if (restartTimer !== null) clearTimeout(restartTimer)
  restartTimer = setTimeout(() => {
    restartTimer = null
    void restart()
  }, RESTART_DELAY_MS)
}

async function stop(): Promise<void> {
  stopping = true
  if (restartTimer !== null) clearTimeout(restartTimer)
  watcher?.close()
  const current = child
  child = null
  current?.kill()
  await current?.exited
  process.exit(0)
}

envKeys = await readEnvKeys()
start()
watcher = watch(API_DIR, (_event, filename) => {
  if (filename === ENV_FILE) scheduleRestart()
})
process.on('SIGINT', () => void stop())
process.on('SIGTERM', () => void stop())

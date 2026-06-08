import { spawn } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import electronPath from 'electron'
import { prepareVariant } from './variant-config.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..')
const DEV_ELECTRON_ARGS = [
  '--trace-warnings',
  '--trace-deprecation',
  '--enable-logging',
  '--remote-debugging-port=9222'
]

function parseStartArgs(args) {
  let dev = false
  let spec = false
  const electronArgs = []

  for (const arg of args) {
    const normalized = String(arg || '').toLowerCase()
    if (['dev', 'development'].includes(normalized)) {
      dev = true
      continue
    }
    if (['spec', '--spec'].includes(normalized)) {
      spec = true
      continue
    }
    if (['dev:spec', 'dev::spec', 'development:spec', 'development::spec'].includes(normalized)) {
      dev = true
      spec = true
      continue
    }
    electronArgs.push(arg)
  }

  if (dev) {
    for (const devArg of DEV_ELECTRON_ARGS) {
      if (!electronArgs.includes(devArg)) electronArgs.push(devArg)
    }
  }

  return { dev, spec, electronArgs }
}

const rawArgs = process.argv.slice(2)
const startOptions = parseStartArgs(rawArgs)
let variant

try {
  variant = prepareVariant(projectRoot, { spec: startOptions.spec })
} catch (err) {
  console.error(err.message || err)
  process.exit(1)
}

const env = { ...process.env }
if (startOptions.dev) env.NODE_ENV = 'development'
env.WORKLYTE_VARIANT = variant.variant
delete env.ELECTRON_RUN_AS_NODE

const child = spawn(electronPath, ['.', ...startOptions.electronArgs], {
  stdio: 'inherit',
  windowsHide: false,
  env
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    child.kill(signal)
  })
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 0)
})

child.on('error', err => {
  console.error('Failed to start Electron:', err)
  process.exit(1)
})

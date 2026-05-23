import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function timestamp() {
  const d = new Date()
  return d.toISOString().replace(/[:.]/g, '-')
}

async function run() {
  const logsDir = path.resolve(__dirname, '..', 'logs')
  if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true })
  const logfile = path.join(logsDir, `main-process-${timestamp()}.log`)
  const out = fs.createWriteStream(logfile)

  console.log('Starting smoke-run, logs ->', logfile)

  // Use `npm run start` to invoke Electron to avoid missing npx in some environments
  const child = spawn('npm run start', { stdio: ['ignore', 'pipe', 'pipe'], shell: true, windowsHide: true })

  child.stdout.pipe(out)
  child.stderr.pipe(out)

  // Let the app run for a short while, then terminate
  const RUN_MS = 8000
  await new Promise(resolve => setTimeout(resolve, RUN_MS))

  try {
    child.kill()
  } catch (err) {
    console.warn('Failed to kill child', err)
  }

  out.end(() => {
    console.log('Smoke-run finished, log saved to', logfile)
  })
}

run().catch(err => {
  console.error('smoke-run failed', err)
  process.exit(1)
})

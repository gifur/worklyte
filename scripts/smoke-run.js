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

async function waitForModelServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let lastError = null
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return true
      lastError = new Error(`HTTP ${response.status}`)
    } catch (err) {
      lastError = err
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`model server health check failed for ${url}: ${lastError?.message || 'timed out'}`)
}

function stopChild(child) {
  try {
    child.kill()
  } catch (err) {
    console.warn('Failed to kill child', err)
  }
}

async function run() {
  const logsDir = path.resolve(__dirname, '..', 'logs')
  if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true })
  const logfile = path.join(logsDir, `main-process-${timestamp()}.log`)
  const out = fs.createWriteStream(logfile)

  console.log('Starting smoke-run, logs ->', logfile)

  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE

  // Exercise the same Electron wrapper as `npm start`, but keep direct process control.
  const child = spawn(process.execPath, ['./scripts/start-electron.js'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env })

  child.stdout.pipe(out)
  child.stderr.pipe(out)

  const RUN_MS = 8000
  const startedAt = Date.now()
  const modelHealthUrl = 'http://127.0.0.1:3141/assets/models/movenet/model.json'
  let earlyExit = null
  const exitPromise = new Promise(resolve => {
    child.once('exit', (code, signal) => {
      earlyExit = { code, signal }
      resolve(earlyExit)
    })
  })

  let healthy = false
  try {
    healthy = await Promise.race([
      waitForModelServer(modelHealthUrl, RUN_MS).then(() => true),
      exitPromise.then(() => false)
    ])
  } catch (err) {
    stopChild(child)
    await new Promise(resolve => out.end(resolve))
    throw new Error(`${err.message}; see ${logfile}`)
  }

  if (!healthy) {
    await new Promise(resolve => out.end(resolve))
    const reason = earlyExit
      ? `code=${earlyExit.code}, signal=${earlyExit.signal || 'none'}`
      : 'unknown exit reason'
    throw new Error(`Electron exited before smoke window elapsed (${reason}); see ${logfile}`)
  }
  console.log('Model server health check passed:', modelHealthUrl)

  const remainingMs = Math.max(0, RUN_MS - (Date.now() - startedAt))
  const completedRun = await Promise.race([
    new Promise(resolve => setTimeout(() => resolve(true), remainingMs)),
    exitPromise.then(() => false)
  ])

  if (!completedRun) {
    await new Promise(resolve => out.end(resolve))
    const reason = earlyExit
      ? `code=${earlyExit.code}, signal=${earlyExit.signal || 'none'}`
      : 'unknown exit reason'
    throw new Error(`Electron exited after health check but before smoke window elapsed (${reason}); see ${logfile}`)
  }

  stopChild(child)

  await new Promise(resolve => out.end(resolve))
  console.log('Smoke-run finished, log saved to', logfile)
}

run().catch(err => {
  console.error('smoke-run failed', err)
  process.exit(1)
})

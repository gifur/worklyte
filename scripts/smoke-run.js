import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import electronPath from 'electron'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const DEVTOOLS_PORT = Number(process.env.WORKLYTE_SMOKE_DEVTOOLS_PORT || 9333)
const STARTUP_TIMEOUT_MS = Number(process.env.WORKLYTE_SMOKE_STARTUP_TIMEOUT_MS || 15000)
const MODEL_SMOKE_TIMEOUT_MS = Number(process.env.WORKLYTE_SMOKE_MODEL_TIMEOUT_MS || 120000)
const STABILITY_MS = Number(process.env.WORKLYTE_SMOKE_STABILITY_MS || 3000)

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

async function isModelServerReachable(url) {
  try {
    const response = await fetch(url)
    return response.ok
  } catch (err) {
    return false
  }
}

async function waitForDevToolsPage(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let lastError = null
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const pages = await response.json()
      const page = pages.find(item => (
        item.type === 'page' &&
        item.webSocketDebuggerUrl &&
        String(item.url || '').includes('/src/index.html')
      )) || pages.find(item => item.type === 'page' && item.webSocketDebuggerUrl)
      if (page) return page
      lastError = new Error('no debuggable renderer page yet')
    } catch (err) {
      lastError = err
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`DevTools page did not become available on port ${port}: ${lastError?.message || 'timed out'}`)
}

function createDevToolsClient(webSocketDebuggerUrl) {
  if (typeof WebSocket === 'undefined') {
    throw new Error('Node.js WebSocket global is unavailable; use Node 22+ to run model smoke checks')
  }

  const ws = new WebSocket(webSocketDebuggerUrl)
  let nextId = 1
  const pending = new Map()
  const opened = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', () => reject(new Error('DevTools WebSocket failed to open')), { once: true })
  })

  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data)
    if (!message.id || !pending.has(message.id)) return
    const { resolve, reject } = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)))
    else resolve(message.result)
  })

  ws.addEventListener('close', () => {
    for (const { reject } of pending.values()) reject(new Error('DevTools WebSocket closed'))
    pending.clear()
  })

  return {
    async send(method, params = {}) {
      await opened
      const id = nextId++
      const result = new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
      })
      ws.send(JSON.stringify({ id, method, params }))
      return result
    },
    close() {
      ws.close()
    }
  }
}

async function runRendererModelSmoke(port, timeoutMs) {
  const page = await waitForDevToolsPage(port, timeoutMs)
  const client = createDevToolsClient(page.webSocketDebuggerUrl)
  try {
    const apiDeadline = Date.now() + Math.min(30000, timeoutMs)
    while (Date.now() < apiDeadline) {
      const ready = await client.send('Runtime.evaluate', {
        expression: 'Boolean(window.worklyteSmokeTest?.runModelChecks)',
        returnByValue: true
      })
      if (ready.result?.value) break
      await new Promise(resolve => setTimeout(resolve, 250))
    }

    const expression = `window.worklyteSmokeTest?.runModelChecks
      ? window.worklyteSmokeTest.runModelChecks()
      : Promise.resolve({ ok: false, checks: [{ name: 'smoke-api', ok: false, message: 'window.worklyteSmokeTest.runModelChecks is unavailable' }] })`
    const result = await Promise.race([
      client.send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true
      }),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error(`renderer model smoke timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs)
      })
    ])

    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text || 'renderer model smoke threw an exception')
    }

    const value = result.result?.value
    if (!value || !Array.isArray(value.checks)) {
      throw new Error('renderer model smoke returned an invalid result')
    }
    return value
  } finally {
    client.close()
  }
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.killed) return
  await new Promise(resolve => {
    const timeoutId = setTimeout(resolve, 3000)
    child.once('exit', () => {
      clearTimeout(timeoutId)
      resolve()
    })
    try {
      child.kill('SIGKILL')
    } catch (err) {
      clearTimeout(timeoutId)
      console.warn('Failed to kill child', err)
      resolve()
    }
  })
}

async function stopWorkspaceElectronProcesses() {
  if (process.platform !== 'win32') return
  const escapedElectronPath = electronPath.replace(/'/g, "''")
  const command = `Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq '${escapedElectronPath}' } | Stop-Process -Force`
  await new Promise(resolve => {
    const stopper = spawn('powershell', ['-NoProfile', '-Command', command], { windowsHide: true, stdio: 'ignore' })
    stopper.once('exit', resolve)
    stopper.once('error', resolve)
  })
}

async function run() {
  const logsDir = path.resolve(__dirname, '..', 'logs')
  if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true })
  const logfile = path.join(logsDir, `main-process-${timestamp()}.log`)
  const out = fs.createWriteStream(logfile)
  const modelHealthUrl = 'http://127.0.0.1:3141/assets/models/movenet/model.json'

  console.log('Starting smoke-run, logs ->', logfile)

  if (await isModelServerReachable(modelHealthUrl)) {
    throw new Error(`model server is already reachable before startup; close the existing Worklyte instance using port 3141 first`)
  }

  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE

  // Exercise the same Electron wrapper as `npm start`, but keep direct process control.
  const child = spawn(process.execPath, [
    './scripts/start-electron.js',
    `--remote-debugging-port=${DEVTOOLS_PORT}`
  ], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env })

  child.stdout.pipe(out)
  child.stderr.pipe(out)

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
      waitForModelServer(modelHealthUrl, STARTUP_TIMEOUT_MS).then(() => true),
      exitPromise.then(() => false)
    ])
  } catch (err) {
    await stopWorkspaceElectronProcesses()
    await stopChild(child)
    await new Promise(resolve => out.end(resolve))
    throw new Error(`${err.message}; see ${logfile}`)
  }

  if (!healthy) {
    await stopWorkspaceElectronProcesses()
    await stopChild(child)
    await new Promise(resolve => out.end(resolve))
    const reason = earlyExit
      ? `code=${earlyExit.code}, signal=${earlyExit.signal || 'none'}`
      : 'unknown exit reason'
    throw new Error(`Electron exited before model server became healthy (${reason}); see ${logfile}`)
  }
  console.log('Model server health check passed:', modelHealthUrl)

  const modelSmoke = await runRendererModelSmoke(DEVTOOLS_PORT, MODEL_SMOKE_TIMEOUT_MS)
  for (const check of modelSmoke.checks) {
    const status = check.ok ? 'ok' : 'failed'
    const suffix = check.message ? ` - ${check.message}` : ''
    console.log(`Model smoke ${status}: ${check.name} (${check.durationMs}ms)${suffix}`)
  }
  if (!modelSmoke.ok) {
    await stopWorkspaceElectronProcesses()
    await stopChild(child)
    await new Promise(resolve => out.end(resolve))
    throw new Error(`renderer model smoke failed; see ${logfile}`)
  }

  const stabilityStartedAt = Date.now()
  while (Date.now() - stabilityStartedAt < STABILITY_MS) {
    if (!await isModelServerReachable(modelHealthUrl)) {
      await stopWorkspaceElectronProcesses()
      await stopChild(child)
      await new Promise(resolve => out.end(resolve))
      const reason = earlyExit
        ? `wrapper exit: code=${earlyExit.code}, signal=${earlyExit.signal || 'none'}`
        : 'model server stopped responding'
      throw new Error(`Electron model server stopped before smoke window elapsed (${reason}); see ${logfile}`)
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }

  await stopWorkspaceElectronProcesses()
  await stopChild(child)

  await new Promise(resolve => out.end(resolve))
  console.log('Smoke-run finished, log saved to', logfile)
}

run().then(() => {
  process.exit(0)
}).catch(err => {
  console.error('smoke-run failed', err)
  process.exit(1)
})

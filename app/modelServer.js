import express from 'express'
import { execFile } from 'child_process'
import { promisify } from 'util'

export const MODEL_SERVER_PORT = 3141

const execFileAsync = promisify(execFile)

export function createModelServer({
  assetsPath,
  logger = console,
  port = MODEL_SERVER_PORT
}) {
  const app = express()
  let serverInstance = null

  app.use('/assets', express.static(assetsPath))

  async function start() {
    logger.info('[MAIN] Starting local model server on fixed port', port)
    return new Promise((resolve, reject) => {
      const server = app.listen(port, '127.0.0.1')

      server.once('listening', () => {
        serverInstance = server
        logger.info('[MAIN] Local model server started at', getUrl())
        logger.info('[MAIN] Serving static assets from', assetsPath)
        resolve()
      })

      server.once('error', (err) => {
        const message = err.code === 'EADDRINUSE'
          ? `[MAIN] Fixed model server port ${port} is already in use`
          : '[MAIN] Failed to start local model server'
        logger.error(message, err)
        reject(err)
      })
    })
  }

  function stop() {
    logger.info('[MAIN] Stopping local model server')
    if (!serverInstance) return
    serverInstance.close(() => {
      logger.info('[MAIN] Local model server stopped')
    })
  }

  function getUrl() {
    return `http://127.0.0.1:${port}`
  }

  return {
    start,
    stop,
    getUrl,
    get port() {
      return port
    }
  }
}

export async function getPortOwnerHint(port = MODEL_SERVER_PORT, logger = console) {
  if (process.platform !== 'win32') return ''
  try {
    const { stdout } = await execFileAsync('netstat', ['-ano', '-p', 'TCP'], { windowsHide: true })
    const escapedPort = String(port).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern = new RegExp(`^\\s*TCP\\s+\\S+:${escapedPort}\\s+\\S+\\s+\\S+\\s+(\\d+)\\s*$`, 'im')
    const pid = stdout.match(pattern)?.[1]
    if (!pid) return ''

    try {
      const task = await execFileAsync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { windowsHide: true })
      const firstLine = task.stdout.split(/\r?\n/).find(line => line.trim() && !line.includes('INFO:'))
      const processName = firstLine ? firstLine.match(/^"([^"]+)"/)?.[1] : ''
      return processName ? ` Occupying process: ${processName} (PID ${pid}).` : ` Occupying PID: ${pid}.`
    } catch (err) {
      return ` Occupying PID: ${pid}.`
    }
  } catch (err) {
    logger.warn('[MAIN] Failed to inspect model server port owner', err)
    return ''
  }
}

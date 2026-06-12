import { execFile } from 'child_process'
import { createReadStream } from 'fs'
import { stat } from 'fs/promises'
import { createServer } from 'http'
import path from 'path'
import { promisify } from 'util'

export const MODEL_SERVER_PORT = 3141

const execFileAsync = promisify(execFile)

const MIME_TYPES = {
  '.bin': 'application/octet-stream',
  '.css': 'text/css; charset=utf-8',
  '.data': 'application/octet-stream',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.tflite': 'application/octet-stream',
  '.wasm': 'application/wasm'
}

function getContentType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
}

function isInsideDirectory(rootPath, filePath) {
  const relativePath = path.relative(rootPath, filePath)
  return relativePath === '' || (!relativePath.startsWith('..') && !path.isAbsolute(relativePath))
}

function sendPlain(res, statusCode, message) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(message)
  })
  res.end(message)
}

function buildAssetHeaders(filePath, fileStat) {
  const lastModified = fileStat.mtime.toUTCString()
  const etag = `"${fileStat.size.toString(16)}-${Math.floor(fileStat.mtimeMs).toString(16)}"`
  return {
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Length': fileStat.size,
    'Content-Type': getContentType(filePath),
    ETag: etag,
    'Last-Modified': lastModified
  }
}

function isFreshRequest(req, headers) {
  const ifNoneMatch = req.headers['if-none-match']
  if (ifNoneMatch && ifNoneMatch.split(',').map(value => value.trim()).includes(headers.ETag)) {
    return true
  }

  const ifModifiedSince = req.headers['if-modified-since']
  if (!ifModifiedSince) return false
  const since = Date.parse(ifModifiedSince)
  const lastModified = Date.parse(headers['Last-Modified'])
  return Number.isFinite(since) && Number.isFinite(lastModified) && lastModified <= since
}

export function createModelServer({
  assetsPath,
  logger = console,
  port = MODEL_SERVER_PORT
}) {
  const resolvedAssetsPath = path.resolve(assetsPath)
  let serverInstance = null

  async function serveAsset(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD')
      sendPlain(res, 405, 'Method Not Allowed')
      return
    }

    let pathname = ''
    try {
      pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname)
    } catch (err) {
      sendPlain(res, 400, 'Bad Request')
      return
    }

    if (!pathname.startsWith('/assets/')) {
      sendPlain(res, 404, 'Not Found')
      return
    }

    const assetRelativePath = pathname.slice('/assets/'.length)
    const filePath = path.resolve(resolvedAssetsPath, assetRelativePath)
    if (!isInsideDirectory(resolvedAssetsPath, filePath)) {
      sendPlain(res, 403, 'Forbidden')
      return
    }

    try {
      const fileStat = await stat(filePath)
      if (!fileStat.isFile()) {
        sendPlain(res, 404, 'Not Found')
        return
      }

      const headers = buildAssetHeaders(filePath, fileStat)
      if (isFreshRequest(req, headers)) {
        res.writeHead(304, {
          'Cache-Control': headers['Cache-Control'],
          ETag: headers.ETag,
          'Last-Modified': headers['Last-Modified']
        })
        res.end()
        return
      }

      res.writeHead(200, headers)

      if (req.method === 'HEAD') {
        res.end()
        return
      }

      const stream = createReadStream(filePath)
      stream.on('error', (err) => {
        logger.warn('[MAIN] Failed to stream model asset', err)
        if (!res.headersSent) sendPlain(res, 500, 'Internal Server Error')
        else res.destroy(err)
      })
      stream.pipe(res)
    } catch (err) {
      if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') {
        sendPlain(res, 404, 'Not Found')
        return
      }
      logger.warn('[MAIN] Failed to serve model asset', err)
      sendPlain(res, 500, 'Internal Server Error')
    }
  }

  async function start() {
    if (serverInstance) return
    logger.info('[MAIN] Starting local model server on fixed port', port)
    return new Promise((resolve, reject) => {
      const server = createServer((req, res) => {
        void serveAsset(req, res)
      })
      server.listen(port, '127.0.0.1')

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
    if (!serverInstance) return Promise.resolve()
    const server = serverInstance
    serverInstance = null
    return new Promise((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err)
          return
        }
        logger.info('[MAIN] Local model server stopped')
        resolve()
      })
    })
  }

  function getUrl() {
    const address = serverInstance?.address()
    const activePort = typeof address === 'object' && address ? address.port : port
    return `http://127.0.0.1:${activePort}`
  }

  return {
    start,
    stop,
    getUrl,
    isRunning() {
      return !!serverInstance
    },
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

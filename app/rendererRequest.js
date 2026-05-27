let nextRequestId = 0

export function createRendererRequestId(prefix = 'renderer-request') {
  nextRequestId += 1
  return `${prefix}-${Date.now()}-${nextRequestId}`
}

export function requestRendererResponse({
  ipcMain,
  window,
  requestChannel,
  responseChannel,
  payload = {},
  timeoutMs = 5000,
  defaultValue = null,
  logger = console
}) {
  const webContents = window?.webContents
  if (!ipcMain || !webContents || window?.isDestroyed?.()) {
    return Promise.resolve(defaultValue)
  }

  const requestId = createRendererRequestId(requestChannel)
  return new Promise(resolve => {
    let settled = false
    let timeoutId = null

    function cleanup() {
      if (timeoutId) clearTimeout(timeoutId)
      ipcMain.removeListener(responseChannel, onResponse)
    }

    function finish(value) {
      if (settled) return
      settled = true
      cleanup()
      resolve(value)
    }

    function onResponse(event, response) {
      if (event?.sender !== webContents) {
        logger.warn?.(`[MAIN] Ignored ${responseChannel} from unexpected sender`)
        return
      }
      if (!response || response.requestId !== requestId) {
        logger.warn?.(`[MAIN] Ignored ${responseChannel} with stale request id`, response?.requestId)
        return
      }
      finish(Object.prototype.hasOwnProperty.call(response, 'result') ? response.result : defaultValue)
    }

    timeoutId = setTimeout(() => {
      logger.warn?.(`[MAIN] Renderer request timed out: ${requestChannel} -> ${responseChannel}`)
      finish(defaultValue)
    }, timeoutMs)

    ipcMain.on(responseChannel, onResponse)
    webContents.send(requestChannel, { requestId, ...payload })
  })
}

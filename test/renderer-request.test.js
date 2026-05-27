import { EventEmitter } from 'events'
import { describe, expect, it, vi } from 'vitest'
import { requestRendererResponse } from '../app/rendererRequest.js'

function createHarness() {
  const ipcMain = new EventEmitter()
  const webContents = {
    send: vi.fn()
  }
  const window = {
    webContents,
    isDestroyed: () => false
  }
  const logger = {
    warn: vi.fn()
  }
  return { ipcMain, webContents, window, logger }
}

describe('renderer request IPC helper', () => {
  it('resolves matching responses and removes listeners', async () => {
    const { ipcMain, webContents, window, logger } = createHarness()
    const promise = requestRendererResponse({
      ipcMain,
      window,
      requestChannel: 'request-channel',
      responseChannel: 'response-channel',
      timeoutMs: 1000,
      defaultValue: 'default',
      logger
    })

    const [{ requestId }] = webContents.send.mock.calls[0].slice(1)
    ipcMain.emit('response-channel', { sender: webContents }, { requestId, result: 'ok' })

    await expect(promise).resolves.toBe('ok')
    expect(ipcMain.listenerCount('response-channel')).toBe(0)
  })

  it('ignores stale ids and unexpected senders', async () => {
    vi.useFakeTimers()
    try {
      const { ipcMain, webContents, window, logger } = createHarness()
      const promise = requestRendererResponse({
        ipcMain,
        window,
        requestChannel: 'request-channel',
        responseChannel: 'response-channel',
        timeoutMs: 1000,
        defaultValue: 'default',
        logger
      })

      ipcMain.emit('response-channel', { sender: webContents }, { requestId: 'old', result: 'stale' })
      ipcMain.emit('response-channel', { sender: { send: vi.fn() } }, { requestId: webContents.send.mock.calls[0][1].requestId, result: 'wrong-window' })
      await vi.advanceTimersByTimeAsync(1000)

      await expect(promise).resolves.toBe('default')
      expect(logger.warn).toHaveBeenCalled()
      expect(ipcMain.listenerCount('response-channel')).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

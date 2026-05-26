import { describe, expect, it, vi } from 'vitest'
import { registerRuntimeStoreIpc } from '../app/runtimeStoreIpc.js'

function createHarness({ allowed = key => key === 'allowed' } = {}) {
  const handlers = new Map()
  const ipcMain = {
    handle: vi.fn((channel, handler) => handlers.set(channel, handler))
  }
  const store = {
    store: { allowed: 1, blocked: 2 },
    get: vi.fn(key => store.store[key]),
    set: vi.fn((key, value) => { store.store[key] = value }),
    delete: vi.fn(key => { delete store.store[key] })
  }
  const logger = {
    warn: vi.fn(),
    error: vi.fn()
  }

  registerRuntimeStoreIpc({
    ipcMain,
    store,
    logger,
    isAllowedRuntimeStoreKey: allowed,
    getAllowedRuntimeStoreKeys: data => Object.keys(data).filter(allowed)
  })

  return { handlers, ipcMain, store, logger }
}

describe('runtime store IPC', () => {
  it('registers runtime store channels', () => {
    const { ipcMain } = createHarness()
    expect(ipcMain.handle).toHaveBeenCalledWith('runtime-store-get', expect.any(Function))
    expect(ipcMain.handle).toHaveBeenCalledWith('runtime-store-set', expect.any(Function))
    expect(ipcMain.handle).toHaveBeenCalledWith('runtime-store-delete', expect.any(Function))
    expect(ipcMain.handle).toHaveBeenCalledWith('runtime-store-keys', expect.any(Function))
  })

  it('blocks disallowed reads and writes', async () => {
    const { handlers, store } = createHarness()
    expect(await handlers.get('runtime-store-get')(null, 'blocked')).toBeNull()
    expect(await handlers.get('runtime-store-set')(null, 'blocked', 3)).toBe(false)
    expect(await handlers.get('runtime-store-delete')(null, 'blocked')).toBe(false)
    expect(store.get).not.toHaveBeenCalled()
    expect(store.set).not.toHaveBeenCalled()
    expect(store.delete).not.toHaveBeenCalled()
  })

  it('allows reads writes deletes and key listing for allowed keys', async () => {
    const { handlers, store } = createHarness()
    expect(await handlers.get('runtime-store-get')(null, 'allowed')).toBe(1)
    expect(await handlers.get('runtime-store-set')(null, 'allowed', 5)).toBe(true)
    expect(store.store.allowed).toBe(5)
    expect(await handlers.get('runtime-store-keys')()).toEqual(['allowed'])
    expect(await handlers.get('runtime-store-delete')(null, 'allowed')).toBe(true)
    expect(store.store.allowed).toBeUndefined()
  })
})

export function registerRuntimeStoreIpc({
  ipcMain,
  store,
  logger = console,
  isAllowedRuntimeStoreKey,
  getAllowedRuntimeStoreKeys
}) {
  ipcMain.handle('runtime-store-get', (_event, key) => {
    try {
      if (!isAllowedRuntimeStoreKey(key)) {
        logger.warn('[MAIN] blocked runtime-store-get for disallowed key', key)
        return null
      }
      return store.get(key)
    } catch (err) {
      logger.warn('[MAIN] runtime-store-get failed for', key, err)
      return null
    }
  })

  ipcMain.handle('runtime-store-set', (_event, key, value) => {
    try {
      if (!isAllowedRuntimeStoreKey(key)) {
        logger.warn('[MAIN] blocked runtime-store-set for disallowed key', key)
        return false
      }
      store.set(key, value)
      return true
    } catch (err) {
      logger.error('[MAIN] runtime-store-set failed for', key, err)
      return false
    }
  })

  ipcMain.handle('runtime-store-delete', (_event, key) => {
    try {
      if (!isAllowedRuntimeStoreKey(key)) {
        logger.warn('[MAIN] blocked runtime-store-delete for disallowed key', key)
        return false
      }
      store.delete(key)
      return true
    } catch (err) {
      logger.error('[MAIN] runtime-store-delete failed for', key, err)
      return false
    }
  })

  ipcMain.handle('runtime-store-keys', () => {
    try {
      return getAllowedRuntimeStoreKeys(store.store || {})
    } catch (err) {
      logger.error('[MAIN] runtime-store-keys failed', err)
      return []
    }
  })
}

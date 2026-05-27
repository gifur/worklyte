export function attachRendererIpcHandlers({
  electronAPI,
  logger,
  getHasUnsavedSettingsChanges,
  showUnsavedDialog,
  openCloseDialog,
  applyDelay,
  setMode,
  flushPerformanceWrites
}) {
  if (!electronAPI) return

  if (electronAPI.onCheckUnsaved) {
    electronAPI.onCheckUnsaved((request = {}) => {
      const hasUnsaved = getHasUnsavedSettingsChanges()
      logger.info('Received check-unsaved request, sending result:', hasUnsaved)
      electronAPI.sendUnsavedResult(request.requestId, hasUnsaved)
    })
  }

  if (electronAPI.onShowUnsavedDialog) {
    electronAPI.onShowUnsavedDialog(async (request = {}) => {
      logger.info('Received show-unsaved-dialog request')
      const result = await showUnsavedDialog()
      if (result === 'save') electronAPI.sendSettingsSaved(request.requestId)
      electronAPI.sendUnsavedDialogResult(request.requestId, result)
    })
  }

  if (electronAPI.onShowCloseDialog) {
    electronAPI.onShowCloseDialog(async (request = {}) => {
      logger.info('Received close-dialog request from main process')
      const result = await openCloseDialog()
      logger.info('User selected close dialog option:', result)
      electronAPI.sendCloseDialogResult(request.requestId, result)
    })
  }

  if (electronAPI.onPostponeDetection) {
    electronAPI.onPostponeDetection((option) => {
      logger.info('Received postpone detection request from main process:', option)
      applyDelay(option)
    })
  }

  if (electronAPI.onEnterDndMode) {
    electronAPI.onEnterDndMode((payload = {}) => {
      logger.info('Received enter DND mode request from main process')
      setMode('dnd', payload.source || 'system')
    })
  }

  if (electronAPI.onRestoreDetection) {
    electronAPI.onRestoreDetection((payload = {}) => {
      logger.info('Received restore detection request from main process')
      setMode('detect', payload.source === 'system' ? 'systemRestore' : 'restore')
    })
  }

  if (electronAPI.onFlushPerformanceWrites) {
    electronAPI.onFlushPerformanceWrites(async (request = {}) => {
      logger.info('Received flush-performance-writes request from main process')
      let result = false
      try {
        if (flushPerformanceWrites) {
          await flushPerformanceWrites()
          result = true
        }
      } catch (err) {
        logger.warn?.('Failed to flush performance writes', err)
      }
      electronAPI.sendFlushPerformanceWritesResult(request.requestId, result)
    })
  }
}

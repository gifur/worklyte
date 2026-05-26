export function attachRendererIpcHandlers({
  electronAPI,
  logger,
  getHasUnsavedSettingsChanges,
  showUnsavedDialog,
  openCloseDialog,
  applyDelay,
  setMode
}) {
  if (!electronAPI) return

  if (electronAPI.onCheckUnsaved) {
    electronAPI.onCheckUnsaved(() => {
      const hasUnsaved = getHasUnsavedSettingsChanges()
      logger.info('Received check-unsaved request, sending result:', hasUnsaved)
      electronAPI.sendUnsavedResult(hasUnsaved)
    })
  }

  if (electronAPI.onShowUnsavedDialog) {
    electronAPI.onShowUnsavedDialog(async () => {
      logger.info('Received show-unsaved-dialog request')
      const result = await showUnsavedDialog()
      if (result === 'save') electronAPI.sendSettingsSaved()
      electronAPI.sendUnsavedDialogResult(result)
    })
  }

  if (electronAPI.onShowCloseDialog) {
    electronAPI.onShowCloseDialog(async () => {
      logger.info('Received close-dialog request from main process')
      const result = await openCloseDialog()
      logger.info('User selected close dialog option:', result)
      electronAPI.sendCloseDialogResult(result)
    })
  }

  if (electronAPI.onPostponeDetection) {
    electronAPI.onPostponeDetection((option) => {
      logger.info('Received postpone detection request from main process:', option)
      applyDelay(option)
    })
  }

  if (electronAPI.onEnterDndMode) {
    electronAPI.onEnterDndMode(() => {
      logger.info('Received enter DND mode request from main process')
      setMode('dnd', 'system')
    })
  }

  if (electronAPI.onRestoreDetection) {
    electronAPI.onRestoreDetection(() => {
      logger.info('Received restore detection request from main process')
      setMode('detect', 'restore')
    })
  }
}

import { describe, expect, it, vi } from 'vitest'
import { attachRendererIpcHandlers } from '../src/lib/renderer-ipc.js'

function createHarness() {
  const callbacks = {}
  const electronAPI = {
    onCheckUnsaved: vi.fn(callback => { callbacks.checkUnsaved = callback }),
    sendUnsavedResult: vi.fn(),
    onShowUnsavedDialog: vi.fn(callback => { callbacks.showUnsavedDialog = callback }),
    sendUnsavedDialogResult: vi.fn(),
    sendSettingsSaved: vi.fn(),
    onShowCloseDialog: vi.fn(callback => { callbacks.showCloseDialog = callback }),
    sendCloseDialogResult: vi.fn()
  }
  const logger = {
    info: vi.fn()
  }
  attachRendererIpcHandlers({
    electronAPI,
    logger,
    getHasUnsavedSettingsChanges: () => true,
    showUnsavedDialog: async () => 'save',
    openCloseDialog: async () => ({ response: 1, checkboxChecked: true }),
    applyDelay: vi.fn(),
    setMode: vi.fn()
  })
  return { callbacks, electronAPI }
}

describe('renderer IPC handlers', () => {
  it('returns unsaved state with the request id', () => {
    const { callbacks, electronAPI } = createHarness()
    callbacks.checkUnsaved({ requestId: 'req-1' })
    expect(electronAPI.sendUnsavedResult).toHaveBeenCalledWith('req-1', true)
  })

  it('returns unsaved dialog choices with the request id after save', async () => {
    const { callbacks, electronAPI } = createHarness()
    await callbacks.showUnsavedDialog({ requestId: 'req-2' })
    expect(electronAPI.sendSettingsSaved).toHaveBeenCalledWith('req-2')
    expect(electronAPI.sendUnsavedDialogResult).toHaveBeenCalledWith('req-2', 'save')
  })

  it('returns close dialog choices with the request id', async () => {
    const { callbacks, electronAPI } = createHarness()
    await callbacks.showCloseDialog({ requestId: 'req-3' })
    expect(electronAPI.sendCloseDialogResult).toHaveBeenCalledWith('req-3', { response: 1, checkboxChecked: true })
  })
})

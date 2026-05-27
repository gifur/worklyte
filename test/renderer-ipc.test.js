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
    sendCloseDialogResult: vi.fn(),
    onEnterDndMode: vi.fn(callback => { callbacks.enterDndMode = callback }),
    onRestoreDetection: vi.fn(callback => { callbacks.restoreDetection = callback }),
    onPostponeDetection: vi.fn(callback => { callbacks.postponeDetection = callback })
  }
  const logger = {
    info: vi.fn()
  }
  const applyDelay = vi.fn()
  const setMode = vi.fn()
  attachRendererIpcHandlers({
    electronAPI,
    logger,
    getHasUnsavedSettingsChanges: () => true,
    showUnsavedDialog: async () => 'save',
    openCloseDialog: async () => ({ response: 1, checkboxChecked: true }),
    applyDelay,
    setMode
  })
  return { callbacks, electronAPI, applyDelay, setMode }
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

  it('preserves DND IPC source when entering and restoring detection', () => {
    const { callbacks, setMode } = createHarness()

    callbacks.enterDndMode({ source: 'system' })
    callbacks.restoreDetection({ source: 'system' })
    callbacks.restoreDetection({ source: 'tray' })

    expect(setMode).toHaveBeenNthCalledWith(1, 'dnd', 'system')
    expect(setMode).toHaveBeenNthCalledWith(2, 'detect', 'systemRestore')
    expect(setMode).toHaveBeenNthCalledWith(3, 'detect', 'restore')
  })

  it('forwards postpone requests to delay handling', () => {
    const { callbacks, applyDelay } = createHarness()

    callbacks.postponeDetection(30)

    expect(applyDelay).toHaveBeenCalledWith(30)
  })

  it('forwards next-day postpone requests as midnight', () => {
    const { callbacks, applyDelay } = createHarness()

    callbacks.postponeDetection('midnight')

    expect(applyDelay).toHaveBeenCalledWith('midnight')
  })
})

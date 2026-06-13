import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const mainJs = readFileSync(resolve(process.cwd(), 'app/main.js'), 'utf8')
const preloadJs = readFileSync(resolve(process.cwd(), 'app/preload.js'), 'utf8')

describe('main window configuration', () => {
  it('keeps the requested title bar background color', () => {
    expect(mainJs).toContain("backgroundColor: '#f6f1f7'")
  })

  it('starts centered at 60% available display width with a 4:3 aspect ratio', () => {
    expect(mainJs).toContain('const MAIN_WINDOW_WIDTH_RATIO = 0.6')
    expect(mainJs).toContain('const MAIN_WINDOW_ASPECT_RATIO = 4 / 3')
    expect(mainJs).toContain('const mainWindowBounds = getDefaultMainWindowBounds(screen.getPrimaryDisplay())')
    expect(mainJs).toContain('const width = Math.round(workArea.width * MAIN_WINDOW_WIDTH_RATIO)')
    expect(mainJs).toContain('const height = Math.round(width / MAIN_WINDOW_ASPECT_RATIO)')
    expect(mainJs).toContain('x: workArea.x + Math.round((workArea.width - width) / 2)')
    expect(mainJs).toContain('y: workArea.y + Math.round((workArea.height - height) / 2)')
    expect(mainJs).toContain('...mainWindowBounds')
  })

  it('can restart into onboarding while forcing the main window visible', () => {
    expect(mainJs).toContain("const ONBOARDING_GUIDE_COMPLETED_KEY = 'worklyte.onboardingGuideCompleted'")
    expect(mainJs).toContain("const RESTART_ONBOARDING_REQUESTED_KEY = 'worklyte.restartOnboardingRequested'")
    expect(mainJs).toContain('const restartOnboardingRequested = store.get(RESTART_ONBOARDING_REQUESTED_KEY) === true')
    expect(mainJs).toContain("show: restartOnboardingRequested || !store.get('startMinimized')")
    expect(mainJs).toContain("ipcMain.handle('restart-onboarding'")
    expect(mainJs).toContain('store.set(ONBOARDING_GUIDE_COMPLETED_KEY, false)')
    expect(mainJs).toContain('store.set(RESTART_ONBOARDING_REQUESTED_KEY, true)')
    expect(mainJs).toContain('app.relaunch()')
  })

  it('can restart the app without resetting onboarding state', () => {
    expect(preloadJs).toContain('restartApp: async () =>')
    expect(preloadJs).toContain("ipcRenderer.invoke('restart-app')")
    expect(mainJs).toContain("ipcMain.handle('restart-app'")
    expect(mainJs).toContain("logger.info('Restarting app')")
    expect(mainJs).toContain('app.relaunch()')
  })

  it('shows a light one-time notice for silent auto-start launches', () => {
    expect(mainJs).toContain("import os from 'os'")
    expect(mainJs).toContain("const SILENT_STARTUP_NOTICE_BOOT_MARKER_KEY = 'worklyte.lastSilentStartupNoticeBootMarker'")
    expect(mainJs).toContain('const SILENT_STARTUP_NOTICE_DELAY_MS = 4000')
    expect(mainJs).toContain('let launchWasRestartOnboardingRequested = false')
    expect(mainJs).toContain('function getCurrentBootMarker()')
    expect(mainJs).toContain('os.uptime()')
    expect(mainJs).toContain('function shouldShowSilentStartupNotice()')
    expect(mainJs).toContain("!!store.get('autoStartOnBoot')")
    expect(mainJs).toContain("!!store.get('startMinimized')")
    expect(mainJs).toContain('!launchWasRestartOnboardingRequested')
    expect(mainJs).toContain('!mainWindow.isVisible()')
    expect(mainJs).toContain('function showSilentStartupNoticeOnce()')
    expect(mainJs).toContain('store.get(SILENT_STARTUP_NOTICE_BOOT_MARKER_KEY) === bootMarker')
    expect(mainJs).toContain('store.set(SILENT_STARTUP_NOTICE_BOOT_MARKER_KEY, bootMarker)')
    expect(mainJs).toContain("title: 'Worklyte 已在后台运行'")
    expect(mainJs).toContain("body: '可从托盘查看状态或暂停提醒。'")
    expect(mainJs).toContain("notification.on('click', showMainWindow)")
    expect(mainJs).toContain('function scheduleSilentStartupNotice()')
    expect(mainJs).toContain('setTimeout(showSilentStartupNoticeOnce, SILENT_STARTUP_NOTICE_DELAY_MS)')
    expect(mainJs).toContain('launchWasRestartOnboardingRequested = restartOnboardingRequested')
    expect(mainJs).toContain('scheduleSilentStartupNotice()')
  })

  it('uses background-aware floating window visibility on startup and state changes', () => {
    expect(mainJs).toContain('function shouldShowFloatingWindowForCurrentState()')
    expect(mainJs).toContain("!!store.get('showFloatingBallOnMain') || !mainWindow?.isVisible()")
    expect(mainJs).toContain('updateFloatingWindowVisibility(shouldShowFloatingWindowForCurrentState())')
    expect(mainJs).not.toContain("updateFloatingWindowVisibility(store.get('showFloatingBall') && store.get('showFloatingBallOnMain'))")
    expect(mainJs).toContain("Object.prototype.hasOwnProperty.call(settings || {}, 'showFloatingBallOnMain')")
  })

  it('creates the floating window lazily and lets it be throttled while inactive', () => {
    expect(mainJs).toContain('function createFloatingWindow()')
    expect(mainJs).not.toContain('    createFloatingWindow();')
    expect(mainJs).toContain('backgroundThrottling: true')
    expect(mainJs).toContain('floatWindow.destroy()')
    expect(mainJs).toContain('saveFloatingWindowPosition()')
  })

  it('keeps preload event subscriptions disposable', () => {
    expect(preloadJs).toContain('function subscribe(channel, callback')
    expect(preloadJs).toContain('ipcRenderer.removeListener(channel, listener)')
    ;[
      'onFloatingData',
      'onNotificationAction',
      'onShowCloseDialog',
      'onRestoreDetection',
      'onEnterDndMode',
      'onCheckUnsaved',
      'onPostponeDetection',
      'onFlushPerformanceWrites',
      'onShowUnsavedDialog'
    ].forEach(name => {
      expect(preloadJs).toMatch(new RegExp(`${name}: \\(callback\\) => \\{\\s+return subscribe\\(`))
    })
  })

  it('sends floating data as fire-and-forget IPC and skips hidden-window forwards', () => {
    expect(preloadJs).toContain("ipcRenderer.send('update-floating-data', data)")
    expect(preloadJs).not.toContain("ipcRenderer.invoke('update-floating-data', data)")
    expect(mainJs).toContain("ipcMain.on('update-floating-data'")
    expect(mainJs).not.toContain("ipcMain.handle('update-floating-data'")
    expect(mainJs).toContain('function sendFloatingDataToWindow(data, { requireVisible = true } = {})')
    expect(mainJs).toContain('if (requireVisible && !floatWindow.isVisible()) return')
    expect(mainJs).toContain("floatWindow.webContents.once('did-finish-load'")
    expect(mainJs).toContain('sendFloatingDataToWindow(currentRendererFloatingData, { requireVisible: false })')
  })

  it('starts the model server lazily when the renderer asks for the model URL', () => {
    expect(mainJs).toContain('let modelServerStartPromise = null')
    expect(mainJs).toContain('async function ensureModelServerStarted')
    expect(mainJs).toContain('if (modelServer.isRunning()) return modelServer.getUrl()')
    expect(mainJs).toContain("ipcMain.handle('get-model-server-url', async () =>")
    expect(mainJs).toContain('return ensureModelServerStarted()')
    expect(mainJs).not.toContain('await modelServer.start()')
    expect(mainJs).not.toContain("dialog.showErrorBox('Worklyte startup failed'")
  })

  it('checks system DND immediately before creating notifications', () => {
    const notificationHandlerIndex = mainJs.indexOf("ipcMain.handle('show-notification'")
    const checkNowIndex = mainJs.indexOf('const systemDndActive = await dndManager.checkNow()', notificationHandlerIndex)
    const notificationIndex = mainJs.indexOf('const notification = new Notification({', notificationHandlerIndex)

    expect(mainJs).toContain('const systemDndActive = await dndManager.checkNow()')
    expect(mainJs).toContain("return { success: false, muted: true, reason: 'system-dnd', notificationId }")
    expect(checkNowIndex).toBeGreaterThan(notificationHandlerIndex)
    expect(checkNowIndex).toBeLessThan(notificationIndex)
  })
})

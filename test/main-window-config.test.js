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
})

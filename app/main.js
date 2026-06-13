import path from 'path'
import fs from 'fs'
import fsp from 'fs/promises'
import os from 'os'
import Store from 'electron-store'
import { fileURLToPath } from 'url'
import { createRequire } from 'module'
import AutoLaunch from 'auto-launch'
import DndManager from './dndManager.js'
import log from 'electron-log'
import { DEFAULT_SETTINGS } from '../src/lib/default-settings.js'
import { mergeAndNormalizeSettings, normalizeSettings } from '../src/lib/settings-schema.js'
import { registerCspForSession } from './csp.js'
import { createModelServer, getPortOwnerHint, MODEL_SERVER_PORT } from './modelServer.js'
import { getAllowedRuntimeStoreKeys, isAllowedRuntimeStoreKey } from './storeAccessPolicy.js'
import { registerRuntimeStoreIpc } from './runtimeStoreIpc.js'
import { requestRendererResponse } from './rendererRequest.js'
import { checkForUpdate, downloadUpdatePackage, getDefaultUpdateDirectory, preparePortableUpdate } from './updateService.js'
import { resolveAppVariantConfig } from './appVariant.js'
import {
  normalizeDownloadedUpdate,
  normalizeExternalUrl,
  normalizeFloatingDataPayload,
  normalizeModeStatePayload,
  normalizeNotificationPayload,
  normalizeOpenDirectoryRequest,
  normalizeUpdateDownloadRequest
} from './ipcValidation.js'

const require = createRequire(import.meta.url)
const { app, BrowserWindow, ipcMain, Tray, Menu, screen, Notification, dialog, powerMonitor, shell } = require('electron')
const { spawn } = require('child_process')

// Configure logging: file log kept in production, console logging only in development
log.transports.file.level = process.env.NODE_ENV === 'development' ? 'debug' : 'warn'
log.transports.console.level = process.env.NODE_ENV === 'development' ? 'debug' : false

const logger = log

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf-8'))
const appVariant = resolveAppVariantConfig({ appDir: __dirname, packageJson })
if (process.platform === 'win32') {
  app.setAppUserModelId(packageJson.build?.appId || 'com.movv.worklyte')
}

const store = new Store({ defaults: { ...DEFAULT_SETTINGS } })
const modelServer = createModelServer({
  assetsPath: path.join(__dirname, '../assets'),
  logger
})
let modelServerStartPromise = null
const activeNotifications = new Map()
let nextNotificationId = 0
const NOTIFICATION_ACTION_TTL_MS = 10 * 60 * 1000
const ONBOARDING_GUIDE_COMPLETED_KEY = 'worklyte.onboardingGuideCompleted'
const RESTART_ONBOARDING_REQUESTED_KEY = 'worklyte.restartOnboardingRequested'
const SILENT_STARTUP_NOTICE_BOOT_MARKER_KEY = 'worklyte.lastSilentStartupNoticeBootMarker'
const SILENT_STARTUP_NOTICE_DELAY_MS = 4000
const UPDATE_SOURCE = Object.freeze({
  owner: process.env.WORKLYTE_GITEE_OWNER || appVariant.updateSource.owner,
  repo: process.env.WORKLYTE_GITEE_REPO || appVariant.updateSource.repo,
  apiBaseUrl: process.env.WORKLYTE_GITEE_API_BASE_URL || appVariant.updateSource.apiBaseUrl,
  token: process.env.WORKLYTE_GITEE_TOKEN || appVariant.updateSource.token
})
const OFFLINE_UPDATE_PACKAGE_PATTERN = /^Worklyte-(\d+\.\d+\.\d+(?:[-.][0-9A-Za-z]+)*)-win32-(x64|ia32|arm64)\.zip$/i

async function ensureModelServerStarted () {
  if (modelServer.isRunning()) return modelServer.getUrl()
  if (!modelServerStartPromise) {
    modelServerStartPromise = modelServer.start()
      .catch(async (err) => {
        const ownerHint = err?.code === 'EADDRINUSE' ? await getPortOwnerHint(MODEL_SERVER_PORT, logger) : ''
        const message = err?.code === 'EADDRINUSE'
          ? `Local model server port ${MODEL_SERVER_PORT} is already in use.${ownerHint}`
          : `Local model server failed to start: ${err?.message || err}`
        logger.warn('[MAIN] Model server lazy start failed:', message, err)
        throw new Error(message)
      })
      .finally(() => {
        modelServerStartPromise = null
      })
  }
  await modelServerStartPromise
  return modelServer.getUrl()
}

function getUpdaterExtractorPath() {
  const arch = ['x64', 'ia32', 'arm64'].includes(process.arch) ? process.arch : 'x64'
  return path.join(process.resourcesPath, 'updater', '7zip', 'win', arch, '7za.exe')
}

async function prepareOfflineUpdatePackage(filePath) {
  const resolvedFilePath = path.resolve(String(filePath || ''))
  const fileName = path.basename(resolvedFilePath)
  const match = fileName.match(OFFLINE_UPDATE_PACKAGE_PATTERN)
  if (!match) {
    throw new Error('离线更新包命名应为 Worklyte-x.y.z-win32-x64.zip')
  }
  if (match[2].toLowerCase() !== process.arch) {
    throw new Error(`离线更新包架构不匹配：${match[2]}`)
  }

  const stat = await fsp.stat(resolvedFilePath)
  if (!stat.isFile()) throw new Error('离线更新包不是有效文件')

  const updateBaseDir = getDefaultUpdateDirectory()
  const version = match[1]
  const offlineDir = path.join(updateBaseDir, `offline-v${version}`)
  await fsp.mkdir(offlineDir, { recursive: true })
  const targetPath = path.join(offlineDir, fileName)
  if (path.resolve(targetPath) !== resolvedFilePath) {
    await fsp.copyFile(resolvedFilePath, targetPath)
  }

  return {
    version,
    fileName,
    filePath: targetPath,
    directory: offlineDir,
    size: stat.size,
    offline: true
  }
}

function stopLocalModelServer () {
  modelServer.stop()
}

let mainWindow = null
let tray = null
let floatWindow = null
let dndManager = null
let appIsQuiting = false
let closeFlowInProgress = false
let quitFlowInProgress = false
let rendererPerformanceFlushed = false
let currentRendererMode = 'detect'
let currentRendererModeState = { mode: 'detect' }
let currentRendererRunState = null
let currentRendererFloatingData = null
let launchWasRestartOnboardingRequested = false

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  logger.info('Another Worklyte instance is already running; quitting this instance')
  app.quit()
} else {
  app.on('second-instance', () => {
    logger.info('Second Worklyte instance requested; focusing existing window')
    showMainWindow()
  })
}

const FLOAT_WIDTH = 300
const FLOAT_HEIGHT = 140
const MAIN_WINDOW_WIDTH_RATIO = 0.6
const MAIN_WINDOW_ASPECT_RATIO = 4 / 3
const MAIN_WINDOW_MIN_WIDTH = 1080
const MAIN_WINDOW_MIN_HEIGHT = 760

function getDefaultMainWindowBounds(display) {
  const { workArea } = display
  const width = Math.round(workArea.width * MAIN_WINDOW_WIDTH_RATIO)
  const height = Math.round(width / MAIN_WINDOW_ASPECT_RATIO)
  return {
    width,
    height,
    x: workArea.x + Math.round((workArea.width - width) / 2),
    y: workArea.y + Math.round((workArea.height - height) / 2)
  }
}

function pointInBounds(point, bounds) {
  return point.x >= bounds.x && point.x <= bounds.x + bounds.width && point.y >= bounds.y && point.y <= bounds.y + bounds.height
}

function distanceToBounds(point, bounds) {
  const dx = Math.max(bounds.x - point.x, 0, point.x - (bounds.x + bounds.width))
  const dy = Math.max(bounds.y - point.y, 0, point.y - (bounds.y + bounds.height))
  return Math.sqrt(dx * dx + dy * dy)
}

function getDisplayForPointOrNearest(point) {
  const displays = screen.getAllDisplays()
  const exact = displays.find(display => pointInBounds(point, display.workArea) || pointInBounds(point, display.bounds))
  if (exact) return exact
  return displays.reduce((closest, display) => (
    distanceToBounds(point, display.workArea) < distanceToBounds(point, closest.workArea) ? display : closest
  ), displays[0])
}

function getDefaultFloatingPosition(display) {
  return {
    x: display.bounds.x + display.workArea.width - FLOAT_WIDTH - 12,
    y: display.bounds.y + Math.floor(display.workArea.height / 10)
  }
}

function getSavedFloatingPosition() {
  const savedX = store.get('floatingWindowX')
  const savedY = store.get('floatingWindowY')
  if (Number.isFinite(savedX) && Number.isFinite(savedY)) {
    const display = getDisplayForPointOrNearest({ x: savedX, y: savedY })
    const minX = display.bounds.x
    const minY = display.bounds.y
    const maxX = display.bounds.x + display.workArea.width - FLOAT_WIDTH
    const maxY = display.bounds.y + display.workArea.height - FLOAT_HEIGHT
    const x = Math.min(Math.max(savedX, minX), maxX)
    const y = Math.min(Math.max(savedY, minY), maxY)
    if (x !== savedX || y !== savedY) {
      logger.info('Saved floating position adjusted to fit display bounds:', { savedX, savedY, x, y, display: display.id })
    }
    return { x, y }
  }
  return getDefaultFloatingPosition(screen.getPrimaryDisplay())
}

function saveFloatingWindowPosition() {
  if (!floatWindow) return
  const { x, y } = floatWindow.getBounds()
  store.set('floatingWindowX', x)
  store.set('floatingWindowY', y)
  logger.info('Saved floating window position:', { x, y })
}

async function flushRendererPerformanceWrites() {
  const flushed = await requestRendererResponse({
    ipcMain,
    window: mainWindow,
    requestChannel: 'flush-performance-writes',
    responseChannel: 'flush-performance-writes-result',
    timeoutMs: 2000,
    defaultValue: false,
    logger
  })
  if (flushed) {
    logger.info('Renderer performance writes flushed before quit')
  } else {
    logger.warn('Renderer performance writes were not confirmed before quit')
  }
  return flushed
}

async function quitApplication() {
  if (quitFlowInProgress) return
  quitFlowInProgress = true
  try {
    await flushRendererPerformanceWrites()
    rendererPerformanceFlushed = true
  } finally {
    appIsQuiting = true
    quitFlowInProgress = false
    app.quit()
  }
}

function getCurrentBootMarker() {
  return Math.floor((Date.now() - os.uptime() * 1000) / 60000)
}

function shouldShowSilentStartupNotice() {
  return !!store.get('autoStartOnBoot') &&
    !!store.get('startMinimized') &&
    !launchWasRestartOnboardingRequested &&
    !!mainWindow &&
    !mainWindow.isVisible()
}

function showSilentStartupNoticeOnce() {
  if (!shouldShowSilentStartupNotice()) return
  if (typeof Notification.isSupported === 'function' && !Notification.isSupported()) {
    logger.info('Silent startup notice skipped: notifications unsupported')
    return
  }

  const bootMarker = getCurrentBootMarker()
  if (store.get(SILENT_STARTUP_NOTICE_BOOT_MARKER_KEY) === bootMarker) {
    logger.info('Silent startup notice skipped: already shown for this boot')
    return
  }

  store.set(SILENT_STARTUP_NOTICE_BOOT_MARKER_KEY, bootMarker)
  const notification = new Notification({
    title: 'Worklyte 已在后台运行',
    body: '可从托盘查看状态或暂停提醒。'
  })
  notification.on('click', showMainWindow)
  notification.show()
  logger.info('Silent startup notice shown')
}

function scheduleSilentStartupNotice() {
  if (!shouldShowSilentStartupNotice()) return
  setTimeout(showSilentStartupNoticeOnce, SILENT_STARTUP_NOTICE_DELAY_MS)
}

// Auto-launch setup
const autoLauncher = new AutoLaunch({
  name: 'Worklyte',
  path: process.execPath
})

function createWindow() {
    const mainWindowBounds = getDefaultMainWindowBounds(screen.getPrimaryDisplay())
    const restartOnboardingRequested = store.get(RESTART_ONBOARDING_REQUESTED_KEY) === true
    launchWasRestartOnboardingRequested = restartOnboardingRequested
    if (restartOnboardingRequested) {
      store.delete(RESTART_ONBOARDING_REQUESTED_KEY)
    }
    mainWindow = new BrowserWindow({
        ...mainWindowBounds,
        minWidth: Math.min(MAIN_WINDOW_MIN_WIDTH, mainWindowBounds.width),
        minHeight: Math.min(MAIN_WINDOW_MIN_HEIGHT, mainWindowBounds.height),
        icon: path.join(__dirname, '../assets/app-icons/icon.ico'),
        autoHideMenuBar: true,
        backgroundColor: '#f6f1f7',
        show: restartOnboardingRequested || !store.get('startMinimized'), // 根据设置决定是否显示窗口
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            backgroundThrottling: false
        }
    });

    registerCspForSession(mainWindow.webContents.session, {
      modelServerPort: MODEL_SERVER_PORT
    })
    mainWindow.loadFile(path.join(__dirname, '../src/index.html'));
    mainWindow.setMenuBarVisibility(false)
    mainWindow.on('close', async (event) => {
        if (appIsQuiting) return
        event.preventDefault()
        if (closeFlowInProgress) {
          logger.info('Close flow already in progress; ignoring duplicate close request')
          return
        }

        closeFlowInProgress = true
        try {
          // Check for unsaved settings changes
          let hasUnsaved = false
          if (mainWindow && mainWindow.webContents) {
            try {
              hasUnsaved = await requestRendererResponse({
                ipcMain,
                window: mainWindow,
                requestChannel: 'check-unsaved',
                responseChannel: 'unsaved-result',
                timeoutMs: 1000,
                defaultValue: false,
                logger
              })
              logger.info('Checked unsaved settings:', hasUnsaved)
            } catch (err) {
              logger.warn('Failed to check unsaved settings:', err)
            }
          }
          if (hasUnsaved) {
            // Show unsaved changes dialog
            const saveChoice = await requestRendererResponse({
              ipcMain,
              window: mainWindow,
              requestChannel: 'show-unsaved-dialog',
              responseChannel: 'unsaved-dialog-result',
              timeoutMs: 30000,
              defaultValue: 'cancel',
              logger
            })
            logger.info('User chose for unsaved settings:', saveChoice)
            if (saveChoice === 'cancel') {
              return // Cancel close
            }
            // If 'discard' or timeout, proceed
          }
          const closeAction = store.get('closeAction') || DEFAULT_SETTINGS.closeAction
          const dontAsk = store.get('dontAskCloseAction') || false

          if (dontAsk && closeAction === 'minimize') {
              mainWindow.hide()
              updateFloatingWindowVisibility(store.get('showFloatingBall'))
              logger.info('User chose to minimize to tray on close')
          } else if (dontAsk && closeAction === 'quit') {
              await quitApplication()
              logger.info('User chose to quit on close')
          } else {
              // First time or not remembered, show custom close dialog in renderer
              logger.info('Sending close dialog request to renderer')
              const choice = await requestRendererResponse({
                ipcMain,
                window: mainWindow,
                requestChannel: 'show-close-dialog',
                responseChannel: 'close-dialog-result',
                timeoutMs: 30000,
                defaultValue: { response: 2, checkboxChecked: false },
                logger
              })
              logger.info('Close dialog result received:', choice)

              if (choice.response === 0) { // 关闭程序
                  if (choice.checkboxChecked) {
                      store.set('closeAction', 'quit')
                      store.set('dontAskCloseAction', true)
                      logger.info('User chose to quit and remember')
                  }
                  await quitApplication()
              } else if (choice.response === 1) { // 最小化到托盘
                  if (choice.checkboxChecked) {
                      store.set('closeAction', 'minimize')
                      store.set('dontAskCloseAction', true)
                      logger.info('User chose to minimize and remember')
                  }
                  mainWindow.hide()
                  updateFloatingWindowVisibility(store.get('showFloatingBall'))
              } else {
                  // 取消，不做任何事
                  logger.info('User cancelled close action')
              }
          }
        } finally {
          closeFlowInProgress = false
        }
    });

    if(!app.isPackaged && process.env.NODE_ENV !== 'production') {
      mainWindow.webContents.openDevTools()
    }
}

function createFloatingWindow() {
  if (floatWindow) return
  const { x, y } = getSavedFloatingPosition()
  logger.info('Restoring floating window position:', { x, y })

  floatWindow = new BrowserWindow({
    x,
    y,
    width: FLOAT_WIDTH,
    height: FLOAT_HEIGHT,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: true,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: true
    }
  })

  floatWindow.loadFile(path.join(__dirname, '../src/floating.html'))
  floatWindow.webContents.once('did-finish-load', () => {
    sendFloatingDataToWindow(currentRendererFloatingData, { requireVisible: false })
  })
  floatWindow.hide()
  floatWindow.on('closed', () => {
    floatWindow = null
  })
  floatWindow.on('moved', saveFloatingWindowPosition)
}

function repositionFloatingWindow() {
  if (!floatWindow) return
  const { x, y } = getSavedFloatingPosition()
  floatWindow.setBounds({ x, y, width: FLOAT_WIDTH, height: FLOAT_HEIGHT })
}

function updateFloatingWindowVisibility(show) {
  logger.info(`floating visibility set to ${show}`)
  if (!show) {
    if (floatWindow) {
      saveFloatingWindowPosition()
      floatWindow.destroy()
      floatWindow = null
    }
    return
  }
  if (!floatWindow) {
    createFloatingWindow()
  }
  if (floatWindow) {
    repositionFloatingWindow()
    floatWindow.showInactive()
    sendFloatingDataToWindow(currentRendererFloatingData, { requireVisible: false })
  }
}

function sendFloatingDataToWindow(data, { requireVisible = true } = {}) {
  if (!data || !floatWindow || floatWindow.isDestroyed() || !floatWindow.webContents || floatWindow.webContents.isDestroyed()) return
  if (requireVisible && !floatWindow.isVisible()) return
  floatWindow.webContents.send('update-float-data', data)
}

function shouldShowFloatingWindowForCurrentState() {
  return !!store.get('showFloatingBall') &&
    (!!store.get('showFloatingBallOnMain') || !mainWindow?.isVisible())
}

function getFloatingMenuLabel() {
  return store.get('showFloatingBall') ? '隐藏悬浮球' : '显示悬浮球'
}

function toggleFloatingWindowVisibility() {
  const current = !!store.get('showFloatingBall')
  const next = !current
  store.set('showFloatingBall', next)
  logger.info(`tray toggle floating ball: ${current} -> ${next}`)
  updateFloatingWindowVisibility(shouldShowFloatingWindowForCurrentState())
  rebuildTrayMenu()
}

function postponeDetection(option) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    logger.warn('Cannot postpone detection: main window not available')
    return
  }
  mainWindow.webContents.send('postpone-detection', option)
  logger.info('tray postpone detection selected:', option)
}

function isRestoreDetectionEnabled() {
  return currentRendererMode === 'dnd' ||
    !!currentRendererModeState.manualDndActive ||
    !!currentRendererModeState.delayActive ||
    !!currentRendererModeState.systemDndActive
}

function restoreDetection() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    logger.warn('Cannot restore detection: main window not available')
    return
  }
  mainWindow.webContents.send('restore-detection', { source: 'tray' })
  logger.info('tray restore detection requested')
}

function buildTrayMenu() {
  const trayStatusLabel = currentRendererRunState?.label ||
    currentRendererModeState.label ||
    (currentRendererMode === 'dnd' ? '勿扰' : '检测')
  return Menu.buildFromTemplate([
    { label: '打开 Worklyte', click: showMainWindow },
    { label: `状态：${trayStatusLabel}`, enabled: false },
    { label: getFloatingMenuLabel(), click: toggleFloatingWindowVisibility },
    {
      label: '延后检测',
      submenu: [
        { label: '30 分钟', click: () => postponeDetection(30) },
        { label: '1 小时', click: () => postponeDetection(60) },
        { label: '2 小时', click: () => postponeDetection(120) },
        { label: '第二天', click: () => postponeDetection('midnight') }
      ]
    },
    { label: '恢复提醒', enabled: isRestoreDetectionEnabled(), click: restoreDetection },
    { type: 'separator' },
    { label: '退出 Worklyte', click: () => {
      void quitApplication()
    } }
  ])
}

function rebuildTrayMenu() {
  if (tray) {
    tray.setContextMenu(buildTrayMenu())
  }
}

function showMainWindow() {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
  updateFloatingWindowVisibility(shouldShowFloatingWindowForCurrentState())
}

function createTray() {
  const iconPath = path.join(__dirname, '../assets/app-icons/icon.ico')
  tray = new Tray(iconPath)
  tray.setToolTip('Worklyte')
  tray.setContextMenu(buildTrayMenu())
  tray.on('double-click', showMainWindow)
  tray.on('click', () => {
    if (mainWindow && mainWindow.isVisible()) {
      mainWindow.hide()
      updateFloatingWindowVisibility(store.get('showFloatingBall'))
    } else {
      showMainWindow()
    }
  })
}

app.whenReady().then(async () => {
    if (!hasSingleInstanceLock) return

    Menu.setApplicationMenu(null)

    createWindow();
    createTray();
    updateFloatingWindowVisibility(shouldShowFloatingWindowForCurrentState())
    scheduleSilentStartupNotice()

    dndManager = new DndManager(store)
    dndManager.on('dndStarted', () => {
      logger.info('[MAIN] DND started - hiding floating window and entering DND mode')
      updateFloatingWindowVisibility(false)
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('enter-dnd-mode', { source: 'system' })
      }
    })
    dndManager.on('dndFinished', () => {
      logger.info('[MAIN] DND finished - restoring floating window visibility and restoring detect mode')
      updateFloatingWindowVisibility(shouldShowFloatingWindowForCurrentState())
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('restore-detection', { source: 'system' })
      }
    })

    // Setup auto-launch
    const autoStartEnabled = store.get('autoStartOnBoot')
    try {
        if (autoStartEnabled) {
            await autoLauncher.enable()
            logger.info('Auto-launch enabled')
        } else {
            await autoLauncher.disable()
            logger.info('Auto-launch disabled')
        }
    } catch (error) {
        logger.warn('Auto-launch setup failed (this is normal on some systems):', error.message)
    }

    screen.on('display-metrics-changed', () => {
      repositionFloatingWindow()
    })

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('before-quit', (event) => {
  if (rendererPerformanceFlushed || !mainWindow || mainWindow.isDestroyed()) {
    appIsQuiting = true
    return
  }
  event.preventDefault()
  if (!quitFlowInProgress) {
    void quitApplication()
  }
})

app.on('will-quit', () => {
  stopLocalModelServer()
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-settings', () => {
  return mergeAndNormalizeSettings(store.store, DEFAULT_SETTINGS)
})

ipcMain.handle('set-settings', async (_event, settings) => {
  const previousMonitorDnd = !!store.get('monitorDnd')
  const normalized = mergeAndNormalizeSettings({ ...store.store, ...(settings || {}) }, DEFAULT_SETTINGS)
  store.set(normalized)
  const floatingVisibilityChanged = Object.prototype.hasOwnProperty.call(settings || {}, 'showFloatingBall') ||
    Object.prototype.hasOwnProperty.call(settings || {}, 'showFloatingBallOnMain')
  if (floatingVisibilityChanged) {
    rebuildTrayMenu()
    updateFloatingWindowVisibility(shouldShowFloatingWindowForCurrentState())
  }
  // Handle auto-launch setting change
  if (Object.prototype.hasOwnProperty.call(settings || {}, 'autoStartOnBoot')) {
    try {
      if (normalized.autoStartOnBoot) {
        await autoLauncher.enable()
        logger.info('Auto-launch enabled via settings')
      } else {
        await autoLauncher.disable()
        logger.info('Auto-launch disabled via settings')
      }
    } catch (error) {
      logger.warn('Auto-launch update failed (this is normal on some systems):', error.message)
    }
  }
  if (Object.prototype.hasOwnProperty.call(settings || {}, 'monitorDnd') && dndManager && previousMonitorDnd !== normalized.monitorDnd) {
    if (normalized.monitorDnd) {
      dndManager.start()
    } else {
      dndManager.stop()
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('restore-detection', { source: 'system' })
      }
    }
    logger.info('DND monitoring updated via settings:', normalized.monitorDnd)
  }
  return normalized
})

ipcMain.handle('reset-settings', async () => {
  const previousMonitorDnd = !!store.get('monitorDnd')
  const normalized = normalizeSettings(DEFAULT_SETTINGS, DEFAULT_SETTINGS)
  store.set(normalized)
  rebuildTrayMenu()
  if (dndManager && previousMonitorDnd !== normalized.monitorDnd) {
    if (normalized.monitorDnd) {
      dndManager.start()
    } else {
      dndManager.stop()
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('restore-detection', { source: 'system' })
      }
    }
  }
  try {
    if (normalized.autoStartOnBoot) {
      await autoLauncher.enable()
    } else {
      await autoLauncher.disable()
    }
  } catch (error) {
    logger.warn('Auto-launch reset failed (this is normal on some systems):', error.message)
  }
  return normalized
})

ipcMain.handle('restart-onboarding', () => {
  logger.info('Restarting app into onboarding guide')
  store.set(ONBOARDING_GUIDE_COMPLETED_KEY, false)
  store.set(RESTART_ONBOARDING_REQUESTED_KEY, true)
  app.relaunch()
  appIsQuiting = true
  app.quit()
  return true
})

ipcMain.handle('restart-app', () => {
  logger.info('Restarting app')
  app.relaunch()
  appIsQuiting = true
  app.quit()
  return true
})

ipcMain.handle('get-package-info', () => {
  return {
    name: packageJson.name,
    version: packageJson.version,
    author: appVariant.author || packageJson.author,
    description: packageJson.description,
    variant: appVariant.variant,
    showDonation: appVariant.showDonation,
    updateSupported: appVariant.updateSupported,
    offlineUpdateSupported: appVariant.offlineUpdateSupported,
    projectHomeUrl: appVariant.projectHomeUrl,
    projectRepositoryUrl: appVariant.projectRepositoryUrl,
    projectReleasesUrl: appVariant.projectReleasesUrl,
    updateAutoCheck: appVariant.updateAutoCheck
  }
})

ipcMain.handle('check-for-update', async () => {
  if (!appVariant.updateSupported) {
    return { success: false, error: '暂不支持，敬请期待。' }
  }
  try {
    const result = await checkForUpdate({
      currentVersion: packageJson.version,
      owner: UPDATE_SOURCE.owner,
      repo: UPDATE_SOURCE.repo,
      apiBaseUrl: UPDATE_SOURCE.apiBaseUrl,
      token: UPDATE_SOURCE.token
    })
    return { success: true, ...result }
  } catch (err) {
    logger.warn('[UPDATE] Check failed:', err)
    return { success: false, error: err.message || String(err) }
  }
})

ipcMain.handle('download-update', async (_event, update) => {
  try {
    const normalizedUpdate = normalizeUpdateDownloadRequest(update)
    if (!normalizedUpdate) {
      return { success: false, error: '更新请求参数无效' }
    }
    const result = await downloadUpdatePackage({
      update: normalizedUpdate,
      baseDir: getDefaultUpdateDirectory(),
      token: UPDATE_SOURCE.token
    })
    return { success: true, ...result }
  } catch (err) {
    logger.warn('[UPDATE] Download failed:', err)
    return { success: false, error: err.message || String(err) }
  }
})

ipcMain.handle('select-offline-update-package', async () => {
  try {
    if (!appVariant.offlineUpdateSupported) {
      return { success: false, error: '当前版本不支持离线更新' }
    }
    const dialogOptions = {
      title: '选择离线更新包',
      properties: ['openFile'],
      filters: [
        { name: 'Worklyte offline update package', extensions: ['zip'] }
      ]
    }
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions)
    if (result.canceled || !result.filePaths?.[0]) return { success: false, canceled: true }
    const prepared = await prepareOfflineUpdatePackage(result.filePaths[0])
    return { success: true, ...prepared }
  } catch (err) {
    logger.warn('[UPDATE] Offline package selection failed:', err)
    return { success: false, error: err.message || String(err) }
  }
})

ipcMain.handle('install-downloaded-update', async (_event, download) => {
  try {
    if (!app.isPackaged) {
      return { success: false, error: '开发模式下不执行自动替换，请打包后测试更新流程' }
    }
    if (process.platform !== 'win32') {
      return { success: false, error: '当前自动替换流程仅支持 Windows zip 包' }
    }
    const updateBaseDir = getDefaultUpdateDirectory()
    const normalizedDownload = normalizeDownloadedUpdate(download, { baseDir: updateBaseDir })
    if (!normalizedDownload?.filePath) {
      return { success: false, error: '缺少已下载的更新包路径' }
    }
    if (!fs.existsSync(normalizedDownload.filePath)) {
      return { success: false, error: '更新包文件不存在，请重新下载' }
    }

    const prepared = await preparePortableUpdate({
      zipPath: normalizedDownload.filePath,
      appDir: path.dirname(process.execPath),
      exeName: path.basename(process.execPath),
      baseDir: updateBaseDir,
      extractorPath: getUpdaterExtractorPath(),
      currentPid: process.pid
    })

    const child = spawn('cmd.exe', [
      '/d',
      '/s',
      '/c',
      `"${prepared.scriptPath}"`
    ], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    })
    child.unref()

    logger.info('[UPDATE] Portable update helper started:', prepared)
    setTimeout(() => {
      void quitApplication()
    }, 250)

    return { success: true, ...prepared }
  } catch (err) {
    logger.warn('[UPDATE] Install failed:', err)
    return { success: false, error: err.message || String(err) }
  }
})

ipcMain.handle('open-update-directory', async (_event, directory) => {
  const normalizedDirectory = normalizeOpenDirectoryRequest(directory, { baseDir: getDefaultUpdateDirectory() })
  if (!normalizedDirectory) return { success: false, error: '更新目录无效' }
  const error = await shell.openPath(normalizedDirectory)
  return error ? { success: false, error } : { success: true }
})

ipcMain.handle('get-model-server-url', async () => {
  return ensureModelServerStarted()
})

ipcMain.handle('get-system-idle-time', () => {
  return powerMonitor.getSystemIdleTime()
})

ipcMain.handle('minimize-to-tray', () => {
  if (mainWindow) {
    mainWindow.hide()
    updateFloatingWindowVisibility(store.get('showFloatingBall'))
  }
})

ipcMain.handle('show-main-window', () => {
  showMainWindow()
})

ipcMain.handle('open-external-url', async (_event, url) => {
  try {
    const parsed = normalizeExternalUrl(url)
    if (!parsed) {
      return { success: false, error: '不支持的链接协议' }
    }
    await shell.openExternal(parsed.toString())
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message || String(err) }
  }
})

ipcMain.on('mode-updated', (_event, payload) => {
  currentRendererModeState = normalizeModeStatePayload(payload, { defaultMode: DEFAULT_SETTINGS.mode })
  currentRendererMode = currentRendererModeState.mode
  rebuildTrayMenu()
  logger.info('renderer mode updated:', currentRendererModeState)
})

ipcMain.handle('close-floating-window', () => {
  if (floatWindow) {
    store.set('showFloatingBall', false)
    floatWindow.hide()
    logger.info('Floating window closed via right-click menu, showFloatingBall set false')
  }
})

ipcMain.on('update-floating-data', (_event, data) => {
  const normalizedData = normalizeFloatingDataPayload(data)
  if (!normalizedData) return

  const previousRunStateLabel = currentRendererRunState?.label
  currentRendererFloatingData = normalizedData
  currentRendererRunState = normalizedData.runState
  if (previousRunStateLabel !== currentRendererRunState?.label) rebuildTrayMenu()

  sendFloatingDataToWindow(normalizedData)
})

// IPC for notifications from renderer
ipcMain.handle('show-notification', async (ipcEvent, payload) => {
  try {
    const normalizedPayload = normalizeNotificationPayload(payload)
    if (!normalizedPayload) return { success: false, error: '通知参数无效' }
    const { title, body, options = {} } = normalizedPayload
    const actions = Array.isArray(options.actions) ? options.actions : []
    const notificationId = options.notificationId || `main-${Date.now()}-${++nextNotificationId}`
    if (dndManager) {
      try {
        const systemDndActive = await dndManager.checkNow()
        if (systemDndActive) {
          logger.info('[MAIN] Notification muted by system DND:', { notificationId, title })
          return { success: false, muted: true, reason: 'system-dnd', notificationId }
        }
      } catch (err) {
        logger.warn('[MAIN] System DND check before notification failed:', err)
      }
    }
    logger.info('[MAIN] Creating notification:', { notificationId, title, body, actions })
    const notification = new Notification({
      title,
      body,
      icon: path.join(app.getAppPath(), 'assets/app-icons/icon.ico'),
      actions: actions.map(label => ({ type: 'button', text: label }))
    })

    logger.info('[MAIN] show-notification request', { notificationId, title, body, actions })

    const cleanup = () => {
      const active = activeNotifications.get(notificationId)
      if (active) clearTimeout(active.cleanupTimer)
      activeNotifications.delete(notificationId)
    }

    const cleanupTimer = setTimeout(() => {
      logger.info('[MAIN] notification action callback expired', { notificationId })
      activeNotifications.delete(notificationId)
    }, NOTIFICATION_ACTION_TTL_MS)
    activeNotifications.set(notificationId, { notification, cleanupTimer })

    notification.on('click', () => {
      logger.info('[MAIN] notification clicked', { notificationId })
    })

    notification.on('close', () => {
      logger.info('[MAIN] notification closed', { notificationId })
      if (!actions.length) cleanup()
    })

    notification.on('action', (_event, index) => {
      const actionLabel = actions[index]
      logger.info('[MAIN] notification action clicked', { notificationId, index, actionLabel, availableActions: actions })
      if (actionLabel !== undefined) {
        if (!ipcEvent.sender.isDestroyed()) {
          ipcEvent.sender.send('notification-action', { notificationId, action: actionLabel })
        }
        cleanup()
      } else {
        logger.error('[MAIN] Invalid action index:', index, 'available actions:', actions)
      }
    })

    notification.show()
    logger.info('[MAIN] Notification shown', { notificationId })
    return { success: true, notificationId }
  } catch (err) {
    logger.warn('[MAIN] Notification failed:', err)
    return { success: false, error: err.message }
  }
});

registerRuntimeStoreIpc({
  ipcMain,
  store,
  logger,
  isAllowedRuntimeStoreKey,
  getAllowedRuntimeStoreKeys
})

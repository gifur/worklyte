import path from 'path'
import fs from 'fs'
import { execFileSync } from 'child_process'
import Store from 'electron-store'
import { app, BrowserWindow, ipcMain, Tray, Menu, screen, Notification, dialog } from 'electron'
import { fileURLToPath } from 'url'
import AutoLaunch from 'auto-launch'
import express from 'express'
import DndManager from './dndManager.js'
import log from 'electron-log'
import { DEFAULT_SETTINGS } from '../src/lib/default-settings.js'

// Configure logging: file log kept in production, console logging only in development
log.transports.file.level = process.env.NODE_ENV === 'development' ? 'debug' : 'warn'
log.transports.console.level = process.env.NODE_ENV === 'development' ? 'debug' : false

const logger = log

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf-8'))
if (process.platform === 'win32') {
  app.setAppUserModelId(packageJson.build?.appId || 'com.movv.worklyte')
}

const modelServer = express()
let modelServerPort = 3141
let modelServerInstance = null

async function startLocalModelServer () {
  logger.info('[MAIN] Starting local model server on port', modelServerPort)
  const staticPath = path.join(__dirname, '../assets')
  modelServer.use('/assets', express.static(staticPath))

  return new Promise((resolve, reject) => {
    const server = modelServer.listen(modelServerPort, '127.0.0.1')

    server.once('listening', () => {
      modelServerInstance = server
      modelServerPort = server.address().port
      logger.info('[MAIN] Local model server started at', `http://127.0.0.1:${modelServerPort}`)
      logger.info('[MAIN] Serving static assets from', staticPath)
      resolve()
    })

    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        logger.warn('[MAIN] Port 3141 already in use, falling back to an available port')
        const fallback = modelServer.listen(0, '127.0.0.1')
        fallback.once('listening', () => {
          modelServerInstance = fallback
          modelServerPort = fallback.address().port
          logger.info('[MAIN] Local model server started at', `http://127.0.0.1:${modelServerPort}`)
          logger.info('[MAIN] Serving static assets from', staticPath)
          resolve()
        })
        fallback.once('error', reject)
      } else {
        logger.error('[MAIN] Failed to start local model server', err)
        reject(err)
      }
    })
  })
}

// 动态更新 CSP
function registerCspForSession(session, port) {
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    `connect-src 'self' http://127.0.0.1:${port} http://127.0.0.1:* http://127.0.0.1 http://localhost:*`,
    "font-src 'self'"
  ].join('; ');

  session.webRequest.onHeadersReceived({ urls: ['*://*/*'] }, (details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [cspDirectives]
      }
    });
  });
}

function updateCSP(port) {
  const windows = BrowserWindow.getAllWindows();
  windows.forEach(win => {
    registerCspForSession(win.webContents.session, port);
    if (win.webContents.getURL() !== 'about:blank') {
      win.webContents.reload();
    }
  });
}

function getModelServerUrl () {
  return `http://127.0.0.1:${modelServerPort}`
}

function stopLocalModelServer () {
  logger.info('[MAIN] Stopping local model server')
  if (modelServerInstance) {
    modelServerInstance.close(() => {
      logger.info('[MAIN] Local model server stopped')
    })
  }
}

const store = new Store({ defaults: { ...DEFAULT_SETTINGS } })
let mainWindow = null
let tray = null
let floatWindow = null
let dndManager = null
let appIsQuiting = false
let currentRendererMode = 'detect'

const FLOAT_WIDTH = 300
const FLOAT_HEIGHT = 140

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

const LOCK_FILE_NAME = 'worklyte-instance.lock'

function getLockFilePath() {
  return path.join(app.getPath('userData'), LOCK_FILE_NAME)
}

function readLockFile() {
  const lockPath = getLockFilePath()
  if (!fs.existsSync(lockPath)) return null
  try {
    const content = fs.readFileSync(lockPath, 'utf-8').trim()
    const pid = Number(content)
    return Number.isFinite(pid) && pid > 0 ? pid : null
  } catch (error) {
    logger.warn('Failed to read instance lock file', error)
    return null
  }
}

function isProcessRunning(pid) {
  if (!pid || typeof pid !== 'number' || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    if (error.code === 'EPERM') return true
    return false
  }
}

function killProcess(pid) {
  try {
    process.kill(pid, 'SIGKILL')
    return true
  } catch (error) {
    logger.warn('SIGKILL failed for pid', pid, error)
    if (process.platform === 'win32') {
      try {
        execFileSync('taskkill', ['/PID', String(pid), '/F', '/T'], { stdio: 'ignore' })
        return true
      } catch (error2) {
        logger.error('taskkill failed for pid', pid, error2)
      }
    }
    return false
  }
}

function writeLockFile() {
  try {
    const lockPath = getLockFilePath()
    fs.writeFileSync(lockPath, String(process.pid), { encoding: 'utf-8' })
    logger.info('Wrote single-instance lock file for pid', process.pid)
  } catch (error) {
    logger.error('Failed to write single-instance lock file', error)
  }
}

function removeLockFile() {
  try {
    const lockPath = getLockFilePath()
    if (!fs.existsSync(lockPath)) return
    const pid = readLockFile()
    if (pid === process.pid) {
      fs.unlinkSync(lockPath)
      logger.info('Removed single-instance lock file for pid', process.pid)
    }
  } catch (error) {
    logger.warn('Failed to remove single-instance lock file', error)
  }
}

async function ensureSingleInstance() {
  const existingPid = readLockFile()
  if (existingPid && existingPid !== process.pid && isProcessRunning(existingPid)) {
    logger.warn('Detected existing Worklyte instance:', existingPid)
    const response = dialog.showMessageBoxSync({
      type: 'question',
      buttons: ['确定', '取消'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
      title: '执行确认',
      message: '检测到已有 Worklyte 程序正在运行。\n\n是否要关闭先前程序并继续启动？'
    })

    logger.info('Single-instance confirmation result:', response)
    if (response === 1) {
      logger.info('User chose to cancel launching current instance')
      app.exit(0)
      return false
    }

    logger.info('User confirmed to terminate previous instance', existingPid)
    const killed = killProcess(existingPid)
    if (!killed) {
      logger.warn('Failed to terminate previous instance:', existingPid)
    }

    const endTime = Date.now() + 3000
    while (Date.now() < endTime && isProcessRunning(existingPid)) {
      await new Promise(resolve => setTimeout(resolve, 100))
    }

    if (isProcessRunning(existingPid)) {
      logger.warn('Previous instance still running after kill attempt:', existingPid)
    } else {
      logger.info('Previous instance stopped:', existingPid)
    }
  }

  writeLockFile()
  return true
}

function cleanupInstanceLock() {
  removeLockFile()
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

// Auto-launch setup
const autoLauncher = new AutoLaunch({
  name: 'Worklyte',
  path: process.execPath
})

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 860,
        minWidth: 1080,
        minHeight: 760,
        icon: path.join(__dirname, '../assets/app-icons/icon.ico'),
        autoHideMenuBar: true,
        show: !store.get('startMinimized'), // 根据设置决定是否显示窗口
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            backgroundThrottling: false
        }
    });

    registerCspForSession(mainWindow.webContents.session, modelServerPort)
    mainWindow.loadFile(path.join(__dirname, '../src/index.html'));
    mainWindow.setMenuBarVisibility(false)
    mainWindow.on('close', async (event) => {
        if (!appIsQuiting) {
            event.preventDefault()
            // Check for unsaved settings changes
            let hasUnsaved = false
            if (mainWindow && mainWindow.webContents) {
              try {
                mainWindow.webContents.send('check-unsaved')
                hasUnsaved = await new Promise(resolve => {
                  ipcMain.once('unsaved-result', (_event, result) => {
                    resolve(result)
                  })
                  // Timeout after 1 second
                  setTimeout(() => resolve(false), 1000)
                })
                logger.info('Checked unsaved settings:', hasUnsaved)
              } catch (err) {
                logger.warn('Failed to check unsaved settings:', err)
              }
            }
            if (hasUnsaved) {
              // Show unsaved changes dialog
              mainWindow.webContents.send('show-unsaved-dialog')
              const saveChoice = await new Promise(resolve => {
                ipcMain.once('unsaved-dialog-result', (_event, result) => {
                  resolve(result)
                })
              })
              logger.info('User chose for unsaved settings:', saveChoice)
              if (saveChoice === 'save') {
                // Wait for save to complete
                await new Promise(resolve => {
                  ipcMain.once('settings-saved', () => resolve())
                  setTimeout(() => resolve(), 2000) // Timeout
                })
              } else if (saveChoice === 'cancel') {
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
                appIsQuiting = true
                app.quit()
                logger.info('User chose to quit on close')
            } else {
                // First time or not remembered, show custom close dialog in renderer
                logger.info('Sending close dialog request to renderer')
                mainWindow.webContents.send('show-close-dialog')
                const choice = await new Promise(resolve => {
                  ipcMain.once('close-dialog-result', (_event, result) => {
                    resolve(result)
                  })
                })
                logger.info('Close dialog result received:', choice)

                if (choice.response === 0) { // 关闭程序
                    if (choice.checkboxChecked) {
                        store.set('closeAction', 'quit')
                        store.set('dontAskCloseAction', true)
                        logger.info('User chose to quit and remember')
                    }
                    appIsQuiting = true
                    app.quit()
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
      backgroundThrottling: false
    }
  })

  floatWindow.loadFile(path.join(__dirname, '../src/floating.html'))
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
      floatWindow.hide()
    }
    return
  }
  if (!floatWindow) {
    createFloatingWindow()
  }
  if (floatWindow) {
    repositionFloatingWindow()
    floatWindow.showInactive()
  }
}

function getFloatingMenuLabel() {
  return store.get('showFloatingBall') ? '隐藏悬浮球' : '显示悬浮球'
}

function toggleFloatingWindowVisibility() {
  const current = !!store.get('showFloatingBall')
  const next = !current
  store.set('showFloatingBall', next)
  logger.info(`tray toggle floating ball: ${current} -> ${next}`)
  updateFloatingWindowVisibility(next)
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
  return currentRendererMode === 'dnd'
}

function restoreDetection() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    logger.warn('Cannot restore detection: main window not available')
    return
  }
  mainWindow.webContents.send('restore-detection')
  logger.info('tray restore detection requested')
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    { label: '打开 Worklyte', click: showMainWindow },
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
    { label: '恢复检测', enabled: isRestoreDetectionEnabled(), click: restoreDetection },
    { type: 'separator' },
    { label: '退出 Worklyte', click: () => {
      appIsQuiting = true
      app.quit()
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
  const showFloat = store.get('showFloatingBall') && store.get('showFloatingBallOnMain')
  updateFloatingWindowVisibility(showFloat)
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
    Menu.setApplicationMenu(null)

    await startLocalModelServer()
    
    const canContinue = await ensureSingleInstance()
    if (!canContinue) {
      return
    }

    createWindow();
    createTray();
    createFloatingWindow();
    updateFloatingWindowVisibility(store.get('showFloatingBall') && store.get('showFloatingBallOnMain'))

    dndManager = new DndManager(store)
    dndManager.on('dndStarted', () => {
      logger.info('[MAIN] DND started - hiding floating window and entering DND mode')
      updateFloatingWindowVisibility(false)
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('enter-dnd-mode')
      }
    })
    dndManager.on('dndFinished', () => {
      logger.info('[MAIN] DND finished - restoring floating window visibility and restoring detect mode')
      const showFloat = store.get('showFloatingBall') && (store.get('showFloatingBallOnMain') || !mainWindow?.isVisible())
      updateFloatingWindowVisibility(showFloat)
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('restore-detection')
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

app.on('before-quit', () => {
  appIsQuiting = true
})

app.on('will-quit', () => {
  cleanupInstanceLock()
  stopLocalModelServer()
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-settings', () => {
  return store.store
})

ipcMain.handle('set-settings', async (_event, settings) => {
  store.set(settings)
  if (settings.showFloatingBall !== undefined) {
    rebuildTrayMenu()
  }
  // Handle auto-launch setting change
  if (settings.autoStartOnBoot !== undefined) {
    try {
        if (settings.autoStartOnBoot) {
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
  return store.store
})

ipcMain.handle('reset-settings', () => {
  store.clear()
  return store.store
})

ipcMain.handle('get-package-info', () => {
  return {
    name: packageJson.name,
    version: packageJson.version,
    author: packageJson.author,
    description: packageJson.description
  }
})

ipcMain.handle('get-model-server-url', () => {
  return getModelServerUrl()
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

ipcMain.on('mode-updated', (_event, mode) => {
  currentRendererMode = mode || DEFAULT_SETTINGS.mode
  rebuildTrayMenu()
  logger.info('renderer mode updated:', currentRendererMode)
})

ipcMain.handle('close-floating-window', () => {
  if (floatWindow) {
    store.set('showFloatingBall', false)
    floatWindow.hide()
    logger.info('Floating window closed via right-click menu, showFloatingBall set false')
  }
})

ipcMain.handle('update-floating-data', (_event, data) => {
  if (floatWindow && floatWindow.webContents) {
    floatWindow.webContents.send('update-float-data', data)
  }
})

// IPC for notifications from renderer
ipcMain.handle('show-notification', async (_event, { title, body, options = {} }) => {
  return new Promise(resolve => {
    logger.info('[MAIN] Creating notification:', { title, body, actions: options.actions })
    const notification = new Notification({
      title,
      body,
      icon: path.join(app.getAppPath(), 'assets/app-icons/icon.ico'),
      actions: options.actions ? options.actions.map(label => ({ type: 'button', text: label })) : []
    })

    logger.info('[MAIN] show-notification request', { title, body, actions: options.actions })

    // Set timeout for notification interaction
    const timeoutId = setTimeout(() => {
      logger.info('[MAIN] notification timeout - no user interaction')
      resolve({ success: true, action: 'timeout' })
    }, 15000) // 15 seconds timeout

    notification.on('click', () => {
      clearTimeout(timeoutId)
      logger.info('[MAIN] notification clicked')
      resolve({ success: true, action: 'click' })
    })

    notification.on('close', () => {
      clearTimeout(timeoutId)
      logger.info('[MAIN] notification closed')
      resolve({ success: true, action: 'close' })
    })

    notification.on('action', (event, index) => {
      clearTimeout(timeoutId)
      const actionLabel = options.actions ? options.actions[index] : undefined
      logger.info('[MAIN] notification action clicked', { index, actionLabel, availableActions: options.actions })
      if (actionLabel !== undefined) {
        resolve({ success: true, action: actionLabel })
      } else {
        logger.error('[MAIN] Invalid action index:', index, 'available actions:', options.actions)
        resolve({ success: false, action: null })
      }
    })

    notification.show()
    logger.info('[MAIN] Notification shown')
  })
});

// Generic store access handlers for renderer (electron-store)
ipcMain.handle('store-get', (_event, key) => {
  try {
    return store.get(key)
  } catch (err) {
    logger.warn('[MAIN] store-get failed for', key, err)
    return null
  }
})

ipcMain.handle('store-set', (_event, key, value) => {
  try {
    store.set(key, value)
    return true
  } catch (err) {
    logger.error('[MAIN] store-set failed for', key, err)
    return false
  }
})

ipcMain.handle('store-delete', (_event, key) => {
  try {
    store.delete(key)
    return true
  } catch (err) {
    logger.error('[MAIN] store-delete failed for', key, err)
    return false
  }
})

ipcMain.handle('store-keys', () => {
  try {
    return Object.keys(store.store || {})
  } catch (err) {
    logger.error('[MAIN] store-keys failed', err)
    return []
  }
})


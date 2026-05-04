import path from 'path'
import Store from 'electron-store'
import { app, BrowserWindow, ipcMain, Notification, Tray, Menu, screen } from 'electron'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configDefaults = {
  blinkTimeoutSec: 15,
  sitTimeoutMin: 30,
  drinkTimeoutMin: 10,
  detectionIntervalMs: 100,
  earThreshold: 0.21,
  earConsecutiveFrames: 2,
  drinkDistanceThresholdPx: 60,
  showFloatingBall: true,
  showFloatingBallOnMain: true,
  mode: 'detect'
}

const store = new Store({ defaults: configDefaults })
let mainWindow = null
let tray = null
let floatWindow = null
let appIsQuiting = false

const FLOAT_WIDTH = 280
const FLOAT_HEIGHT = 220

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1120,
        height: 780,
        minWidth: 980,
        minHeight: 720,
        icon: path.join(__dirname, '../assets/app-icons/icon.ico'),
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            backgroundThrottling: false
        }
    });

    mainWindow.loadFile(path.join(__dirname, '../src/index.html'));
    mainWindow.setMenuBarVisibility(false)

    mainWindow.on('close', (event) => {
        if (!appIsQuiting) {
            event.preventDefault()
            mainWindow.hide()
            updateFloatingWindowVisibility(store.get('showFloatingBall'))
        }
    });
    // ✅ 自动打开调试窗口
    mainWindow.webContents.openDevTools()
}

function createFloatingWindow() {
  if (floatWindow) return
  const display = screen.getPrimaryDisplay()
  const x = display.bounds.x + display.workArea.width - FLOAT_WIDTH - 12
  const y = display.bounds.y + Math.floor(display.workArea.height / 10)

  floatWindow = new BrowserWindow({
    x,
    y,
    width: FLOAT_WIDTH,
    height: FLOAT_HEIGHT,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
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
}

function repositionFloatingWindow() {
  if (!floatWindow) return
  const display = screen.getPrimaryDisplay()
  const x = display.bounds.x + display.workArea.width - FLOAT_WIDTH - 12
  const y = display.bounds.y + Math.floor(display.workArea.height / 10)
  floatWindow.setBounds({ x, y, width: FLOAT_WIDTH, height: FLOAT_HEIGHT })
}

function updateFloatingWindowVisibility(show) {
  console.info(`floating visibility set to ${show}`)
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
  const contextMenu = Menu.buildFromTemplate([
    { label: '打开 Worklyte', click: showMainWindow },
    { type: 'separator' },
    { label: '退出 Worklyte', click: () => {
      appIsQuiting = true
      app.quit()
    } }
  ])
  tray.setToolTip('Worklyte')
  tray.setContextMenu(contextMenu)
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

app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    createWindow();
    createTray();
    createFloatingWindow();
    updateFloatingWindowVisibility(store.get('showFloatingBall') && store.get('showFloatingBallOnMain'))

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

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-settings', () => {
  return store.store
})

ipcMain.handle('set-settings', (_event, settings) => {
  store.set(settings)
  return store.store
})

ipcMain.handle('reset-settings', () => {
  store.clear()
  return store.store
})

ipcMain.handle('minimize-to-tray', () => {
  if (mainWindow) {
    mainWindow.hide()
    updateFloatingWindowVisibility(store.get('showFloatingBall'))
  }
})

ipcMain.handle('update-floating-data', (_event, data) => {
  if (floatWindow && floatWindow.webContents) {
    floatWindow.webContents.send('update-float-data', data)
  }
})

// IPC for notifications from renderer
ipcMain.handle('show-notification', (_event, { title, body }) => {
    new Notification({
      title,
      body,
      icon: path.join(__dirname, '../assets/app-icons/icon.ico')
    }).show();
});

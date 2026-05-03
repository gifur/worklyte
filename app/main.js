import path from 'path'
import Store from 'electron-store'
import { app, BrowserWindow, ipcMain, Notification, Tray, Menu } from 'electron'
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
  drinkDistanceThresholdPx: 60
}

const store = new Store({ defaults: configDefaults })
let mainWindow = null
let tray = null
let appIsQuiting = false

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
            sandbox: true
        }
    });

    mainWindow.loadFile(path.join(__dirname, '../src/index.html'));
    mainWindow.setMenuBarVisibility(false)

    mainWindow.on('close', (event) => {
        if (!appIsQuiting) {
            event.preventDefault()
            mainWindow.hide()
        }
    });
}

function showMainWindow() {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function createTray() {
  const iconPath = path.join(__dirname, '../assets/app-icons/icon.ico')
  tray = new Tray(iconPath)
  const contextMenu = Menu.buildFromTemplate([
    { label: '打开 Worklyte', click: showMainWindow },
    { type: 'separator' },
    { label: '退出', click: () => {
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
    } else {
      showMainWindow()
    }
  })
}

app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    createWindow();
    createTray();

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

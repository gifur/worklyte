import path from 'path'
import Store from 'electron-store'
import { app, BrowserWindow, ipcMain, Notification } from 'electron'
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
let mainWindow = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1000,
        height: 700,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    });

    mainWindow.loadFile(path.join(__dirname, '../src/index.html'));
    mainWindow.webContents.openDevTools()
}

app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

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

// IPC for notifications from renderer
ipcMain.handle('show-notification', (_event, { title, body }) => {
    new Notification({ title, body }).show();
});

const { contextBridge, ipcRenderer } = require('electron')

// Try to load electron-log; if it's unavailable in this sandboxed preload (bundler/runtime),
// provide a safe fallback logger so preload doesn't crash and renderer still gets a logger.
let log
try {
  log = require('electron-log')
  log.transports.file.level = process.env.NODE_ENV === 'development' ? 'debug' : 'warn'
  log.transports.console.level = process.env.NODE_ENV === 'development' ? 'debug' : false
} catch (err) {
  // Fallback stub
  const safe = (...args) => {
    try { console.log(...args) } catch (e) { /* swallow */ }
  }
  log = {
    info: (...a) => safe('[preload][info]', ...a),
    warn: (...a) => safe('[preload][warn]', ...a),
    error: (...a) => safe('[preload][error]', ...a),
    debug: (...a) => safe('[preload][debug]', ...a),
    log: (...a) => safe('[preload][log]', ...a),
    transports: { file: { level: 'warn' }, console: { level: false } }
  }
}

contextBridge.exposeInMainWorld('electronAPI', {
  listCameras: async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      return devices.filter(d => d.kind === 'videoinput').map(d => ({
        deviceId: d.deviceId,
        label: d.label || 'Camera'
      }))
    } catch (err) {
      return []
    }
  },
  getUserMedia: async (constraints) => {
    return navigator.mediaDevices.getUserMedia(constraints)
  },
  getSettings: async () => {
    return ipcRenderer.invoke('get-settings')
  },
  setSettings: async (settings) => {
    return ipcRenderer.invoke('set-settings', settings)
  },
  resetSettings: async () => {
    return ipcRenderer.invoke('reset-settings')
  },
  restartOnboarding: async () => {
    return ipcRenderer.invoke('restart-onboarding')
  },
  restartApp: async () => {
    return ipcRenderer.invoke('restart-app')
  },
  minimizeToTray: async () => {
    return ipcRenderer.invoke('minimize-to-tray')
  },
  getPackageInfo: async () => {
    return ipcRenderer.invoke('get-package-info')
  },
  checkForUpdate: async () => {
    return ipcRenderer.invoke('check-for-update')
  },
  downloadUpdate: async (update) => {
    return ipcRenderer.invoke('download-update', update)
  },
  installDownloadedUpdate: async (download) => {
    return ipcRenderer.invoke('install-downloaded-update', download)
  },
  openUpdateDirectory: async (directory) => {
    return ipcRenderer.invoke('open-update-directory', directory)
  },
  getModelServerUrl: async () => {
    return ipcRenderer.invoke('get-model-server-url')
  },
  getSystemIdleTime: async () => {
    return ipcRenderer.invoke('get-system-idle-time')
  },
  // Scoped runtime persistence helpers.
  getRuntimeStoreItem: async (key) => {
    return ipcRenderer.invoke('runtime-store-get', key)
  },
  setRuntimeStoreItem: async (key, value) => {
    return ipcRenderer.invoke('runtime-store-set', key, value)
  },
  deleteRuntimeStoreItem: async (key) => {
    return ipcRenderer.invoke('runtime-store-delete', key)
  },
  listRuntimeStoreKeys: async () => {
    return ipcRenderer.invoke('runtime-store-keys')
  },
  updateFloatingData: async (data) => {
    return ipcRenderer.invoke('update-floating-data', data)
  },
  onFloatingData: (callback) => {
    ipcRenderer.on('update-float-data', (_event, data) => callback(data))
  },
  showMainWindow: async () => {
    return ipcRenderer.invoke('show-main-window')
  },
  openExternalUrl: async (url) => {
    return ipcRenderer.invoke('open-external-url', url)
  },
  closeFloatingWindow: async () => {
    return ipcRenderer.invoke('close-floating-window')
  },
  showNotification: async (title, body, options = {}) => {
    return ipcRenderer.invoke('show-notification', { title, body, options })
  },
  onNotificationAction: (callback) => {
    ipcRenderer.on('notification-action', (_event, payload = {}) => callback(payload))
  },
  onShowCloseDialog: (callback) => {
    ipcRenderer.on('show-close-dialog', (_event, payload = {}) => callback(payload))
  },
  sendCloseDialogResult: (requestId, result) => {
    ipcRenderer.send('close-dialog-result', { requestId, result })
  },
  onRestoreDetection: (callback) => {
    ipcRenderer.on('restore-detection', (_event, payload = {}) => callback(payload))
  },
  onEnterDndMode: (callback) => {
    ipcRenderer.on('enter-dnd-mode', (_event, payload = {}) => callback(payload))
  },
  notifyModeUpdate: (mode) => {
    ipcRenderer.send('mode-updated', mode)
  },
  onCheckUnsaved: (callback) => {
    ipcRenderer.on('check-unsaved', (_event, payload = {}) => callback(payload))
  },
  onPostponeDetection: (callback) => {
    ipcRenderer.on('postpone-detection', (_event, option) => callback(option))
  },
  onFlushPerformanceWrites: (callback) => {
    ipcRenderer.on('flush-performance-writes', (_event, payload = {}) => callback(payload))
  },
  sendFlushPerformanceWritesResult: (requestId, result) => {
    ipcRenderer.send('flush-performance-writes-result', { requestId, result })
  },
  sendUnsavedResult: (requestId, hasUnsaved) => {
    ipcRenderer.send('unsaved-result', { requestId, result: hasUnsaved })
  },
  onShowUnsavedDialog: (callback) => {
    ipcRenderer.on('show-unsaved-dialog', (_event, payload = {}) => callback(payload))
  },
  sendUnsavedDialogResult: (requestId, result) => {
    ipcRenderer.send('unsaved-dialog-result', { requestId, result })
  },
  sendSettingsSaved: (requestId) => {
    ipcRenderer.send('settings-saved', { requestId, result: true })
  }
})

// Expose a lightweight logger to renderer. Renderer should call these instead of console.* in production.
contextBridge.exposeInMainWorld('logger', {
  info: (...args) => log.info(...args),
  warn: (...args) => log.warn(...args),
  error: (...args) => log.error(...args),
  debug: (...args) => log.debug(...args),
  log: (...args) => log.info(...args)
})

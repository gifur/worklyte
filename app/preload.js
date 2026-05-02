const { contextBridge, ipcRenderer } = require('electron')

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
  showNotification: async (title, body) => {
    return ipcRenderer.invoke('show-notification', { title, body })
  }
})

// Lightweight wrapper around window.electronAPI store methods
export async function getStoreItem(key) {
  try {
    if (window.electronAPI && window.electronAPI.getStoreItem) {
      return await window.electronAPI.getStoreItem(key)
    }
  } catch (err) {
    console.warn('store.getStoreItem failed', err)
  }
  return null
}

export async function setStoreItem(key, value) {
  try {
    if (window.electronAPI && window.electronAPI.setStoreItem) {
      return await window.electronAPI.setStoreItem(key, value)
    }
  } catch (err) {
    console.warn('store.setStoreItem failed', err)
  }
  return false
}

export async function deleteStoreItem(key) {
  try {
    if (window.electronAPI && window.electronAPI.deleteStoreItem) {
      return await window.electronAPI.deleteStoreItem(key)
    }
  } catch (err) {
    console.warn('store.deleteStoreItem failed', err)
  }
  return false
}

export async function listStoreKeys() {
  try {
    if (window.electronAPI && window.electronAPI.listStoreKeys) {
      return await window.electronAPI.listStoreKeys()
    }
  } catch (err) {
    console.warn('store.listStoreKeys failed', err)
  }
  return []
}

export async function getSettings() {
  try {
    if (window.electronAPI && window.electronAPI.getSettings) {
      return await window.electronAPI.getSettings()
    }
  } catch (err) {
    console.warn('store.getSettings failed', err)
  }
  return null
}

export async function setSettings(settings) {
  try {
    if (window.electronAPI && window.electronAPI.setSettings) {
      return await window.electronAPI.setSettings(settings)
    }
  } catch (err) {
    console.warn('store.setSettings failed', err)
  }
  return false
}

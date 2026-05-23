// Lightweight wrapper around window.electronAPI store methods
import logger from './logger.js'

export async function getStoreItem(key) {
  try {
    if (window.electronAPI && window.electronAPI.getStoreItem) {
      return await window.electronAPI.getStoreItem(key)
    }
  } catch (err) {
    logger.warn && logger.warn('store.getStoreItem failed', err)
  }
  return null
}

export async function setStoreItem(key, value) {
  try {
    if (window.electronAPI && window.electronAPI.setStoreItem) {
      return await window.electronAPI.setStoreItem(key, value)
    }
  } catch (err) {
    logger.warn && logger.warn('store.setStoreItem failed', err)
  }
  return false
}

export async function deleteStoreItem(key) {
  try {
    if (window.electronAPI && window.electronAPI.deleteStoreItem) {
      return await window.electronAPI.deleteStoreItem(key)
    }
  } catch (err) {
    logger.warn && logger.warn('store.deleteStoreItem failed', err)
  }
  return false
}

export async function listStoreKeys() {
  try {
    if (window.electronAPI && window.electronAPI.listStoreKeys) {
      return await window.electronAPI.listStoreKeys()
    }
  } catch (err) {
    logger.warn && logger.warn('store.listStoreKeys failed', err)
  }
  return []
}

export async function getSettings() {
  try {
    if (window.electronAPI && window.electronAPI.getSettings) {
      return await window.electronAPI.getSettings()
    }
  } catch (err) {
    logger.warn && logger.warn('store.getSettings failed', err)
  }
  return null
}

export async function setSettings(settings) {
  try {
    if (window.electronAPI && window.electronAPI.setSettings) {
      return await window.electronAPI.setSettings(settings)
    }
  } catch (err) {
    logger.warn && logger.warn('store.setSettings failed', err)
  }
  return false
}

// Throttled/batched store writes to avoid frequent IPC/store writes
const _lastStoreWrite = {}
const _pendingStoreTimers = {}
const _pendingValues = {}

export function setStoreItemThrottled(key, value, minInterval = 30 * 1000) {
  try {
    const now = Date.now()
    const last = _lastStoreWrite[key] || 0
    const remaining = Math.max(0, minInterval - (now - last))
    if (remaining === 0) {
      // write immediately
      setStoreItem(key, value).catch(() => {})
      _lastStoreWrite[key] = Date.now()
      if (_pendingStoreTimers[key]) {
        clearTimeout(_pendingStoreTimers[key])
        delete _pendingStoreTimers[key]
        delete _pendingValues[key]
      }
    } else {
      // schedule latest value to be written after remaining
      if (_pendingStoreTimers[key]) clearTimeout(_pendingStoreTimers[key])
      _pendingValues[key] = value
      _pendingStoreTimers[key] = setTimeout(() => {
        setStoreItem(key, _pendingValues[key]).catch(() => {})
        _lastStoreWrite[key] = Date.now()
        delete _pendingStoreTimers[key]
        delete _pendingValues[key]
      }, remaining)
    }
  } catch (e) {
    // swallow to avoid crashing renderer
  }
}

export async function flushStoreWrites() {
  const keys = Object.keys(_pendingValues)
  for (const key of keys) {
    try {
      if (_pendingStoreTimers[key]) {
        clearTimeout(_pendingStoreTimers[key])
        delete _pendingStoreTimers[key]
      }
      await setStoreItem(key, _pendingValues[key])
      _lastStoreWrite[key] = Date.now()
      delete _pendingValues[key]
    } catch (err) {
      // ignore
    }
  }
}

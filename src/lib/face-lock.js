// Lightweight face locking using MediaPipe FaceMesh landmarks
// Creates a normalized descriptor from selected landmarks and provides
// simple persistence helpers using scoped runtime persistence methods.

import logger from './logger.js'

function pickLandmarkIndices() {
  // choose stable landmarks: nose tip(1), left eye center (33,133), right eye center (362,263),
  // left ear-ish (127), right ear-ish (356), chin (152)
  return [1, 33, 133, 362, 263, 127, 356, 152]
}

export function createDescriptorFromLandmarks(landmarks, overlay) {
  if (!landmarks || !Array.isArray(landmarks)) return null
  const indices = pickLandmarkIndices()
  // compute face box for normalization
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  landmarks.forEach(p => {
    const x = (p.x || 0) * overlay.width
    const y = (p.y || 0) * overlay.height
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  })
  const boxW = Math.max(1, maxX - minX)
  const boxH = Math.max(1, maxY - minY)
  const cx = minX + boxW / 2
  const cy = minY + boxH / 2

  const vec = []
  indices.forEach(i => {
    const p = landmarks[i]
    if (!p) {
      vec.push(0, 0)
    } else {
      const x = (p.x || 0) * overlay.width
      const y = (p.y || 0) * overlay.height
      // normalize relative to center and scale by max(boxW, boxH)
      const s = Math.max(boxW, boxH)
      vec.push((x - cx) / s, (y - cy) / s)
    }
  })
  return vec // simple Float array descriptor
}

let _useFaceApi = false

export async function initFaceApi(modelBaseUrl) {
  if (!window.faceapi) return false
  try {
    // load required nets; prefer tiny face detector for speed if available
    await window.faceapi.nets.ssdMobilenetv1.loadFromUri(modelBaseUrl)
    await window.faceapi.nets.faceLandmark68Net.loadFromUri(modelBaseUrl)
    await window.faceapi.nets.faceRecognitionNet.loadFromUri(modelBaseUrl)
    _useFaceApi = true
    return true
  } catch (err) {
    logger.warn('[face-lock] faceapi init failed', err)
    _useFaceApi = false
    return false
  }
}

export function isFaceApiAvailable() {
  return _useFaceApi && !!window.faceapi
}

// Create descriptor via face-api from a media element (video/canvas/img)
export async function createDescriptorFromMedia(mediaElement) {
  if (!isFaceApiAvailable()) return null
  try {
    const detection = await window.faceapi.detectSingleFace(mediaElement).withFaceLandmarks().withFaceDescriptor()
    if (!detection || !detection.descriptor) return null
    // descriptor is Float32Array
    return Array.from(detection.descriptor)
  } catch (err) {
    logger.warn('[face-lock] createDescriptorFromMedia failed', err)
    return null
  }
}

export function compareDescriptors(d1, d2) {
  if (!d1 || !d2 || d1.length !== d2.length) return Infinity
  let s = 0
  for (let i = 0; i < d1.length; i++) {
    const diff = d1[i] - d2[i]
    s += diff * diff
  }
  return Math.sqrt(s)
}

export async function savePrimaryFace(descriptor, meta = {}) {
  if (!window.electronAPI?.setRuntimeStoreItem) throw new Error('runtime store API not available')
  const payload = { descriptor, meta: { ...meta, createdAt: new Date().toISOString() } }
  await window.electronAPI.setRuntimeStoreItem('worklyte.primaryFace', payload)
  return payload
}

export async function getPrimaryFace() {
  if (!window.electronAPI?.getRuntimeStoreItem) return null
  try {
    const r = await window.electronAPI.getRuntimeStoreItem('worklyte.primaryFace')
    return r || null
  } catch (err) {
    return null
  }
}

export async function clearPrimaryFace() {
  if (!window.electronAPI?.deleteRuntimeStoreItem) return false
  try {
    await window.electronAPI.deleteRuntimeStoreItem('worklyte.primaryFace')
    return true
  } catch (err) {
    return false
  }
}

export default {
  createDescriptorFromLandmarks,
  compareDescriptors,
  savePrimaryFace,
  getPrimaryFace,
  clearPrimaryFace
}

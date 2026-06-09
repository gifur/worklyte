// Lightweight face locking using MediaPipe FaceMesh landmarks
// Creates a normalized descriptor from selected landmarks and provides
// simple persistence helpers using scoped runtime persistence methods.

import logger from './logger.js'

export const FACE_API_DESCRIPTOR_TYPE = 'face-api'
export const FACE_API_DESCRIPTOR_LENGTH = 128
const DEFAULT_FACE_API_SCRIPT = '../assets/face-api.min.js'
const DEFAULT_FACE_API_TIMEOUT_MS = 15000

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
let _faceApiLoadPromise = null
let _faceApiRuntime = null

function getWindow(win) {
  return win || (typeof window !== 'undefined' ? window : null)
}

function loadLocalScript(win, src, baseHref = win.location.href) {
  const resolvedSrc = new URL(src, baseHref).toString()
  if (Array.from(win.document.scripts).some(script => script.src === resolvedSrc)) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = win.document.createElement('script')
    script.src = resolvedSrc
    script.async = false
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(`Failed to load local script: ${src}`))
    win.document.head.appendChild(script)
  })
}

function ensureDocumentShell(doc) {
  if (!doc) return
  if (doc.head && doc.body) return

  const html = doc.documentElement || doc.createElement?.('html')
  if (!html) return
  if (!doc.documentElement && doc.appendChild) doc.appendChild(html)

  if (!doc.head && html.appendChild && doc.createElement) {
    html.appendChild(doc.createElement('head'))
  }
  if (!doc.body && html.appendChild && doc.createElement) {
    html.appendChild(doc.createElement('body'))
  }
}

function createIsolatedRuntime(hostWin) {
  if (_faceApiRuntime?.hostWin === hostWin && _faceApiRuntime?.win?.document) return _faceApiRuntime

  const iframe = hostWin.document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.display = 'none'
  iframe.tabIndex = -1
  ;(hostWin.document.body || hostWin.document.documentElement).appendChild(iframe)

  const runtimeWin = iframe.contentWindow
  const runtimeDoc = runtimeWin.document
  ensureDocumentShell(runtimeDoc)

  _faceApiRuntime = {
    hostWin,
    win: runtimeWin,
    document: runtimeDoc,
    iframe,
    canvas: null
  }
  return _faceApiRuntime
}

function getFaceApiRuntime(hostWin, options = {}) {
  if (options.isolate === false) {
    return {
      hostWin,
      win: hostWin,
      document: hostWin.document,
      iframe: null,
      canvas: null
    }
  }
  return createIsolatedRuntime(hostWin)
}

function withTimeout(win, promise, label, timeoutMs) {
  let timeoutId = null
  const timeout = new Promise((_, reject) => {
    timeoutId = win.setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`))
    }, timeoutMs)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timeoutId !== null) win.clearTimeout(timeoutId)
  })
}

export async function initFaceApi(modelBaseUrl, options = {}) {
  const hostWin = getWindow(options.win)
  const scriptUrl = options.scriptUrl || DEFAULT_FACE_API_SCRIPT
  const timeoutMs = options.timeoutMs || DEFAULT_FACE_API_TIMEOUT_MS
  if (!hostWin || !modelBaseUrl) return false
  const runtime = getFaceApiRuntime(hostWin, options)
  const runtimeWin = runtime.win
  if (_useFaceApi && runtimeWin.faceapi) return true
  if (_faceApiLoadPromise) return _faceApiLoadPromise

  _faceApiLoadPromise = (async () => {
    try {
      if (!runtimeWin.faceapi) {
        await withTimeout(hostWin, loadLocalScript(runtimeWin, scriptUrl, hostWin.location.href), 'face-api script loading', timeoutMs)
      }
      if (!runtimeWin.faceapi) throw new Error('face-api script did not expose window.faceapi')

      await withTimeout(hostWin, Promise.all([
        runtimeWin.faceapi.nets.ssdMobilenetv1.loadFromUri(modelBaseUrl),
        runtimeWin.faceapi.nets.faceLandmark68Net.loadFromUri(modelBaseUrl),
        runtimeWin.faceapi.nets.faceRecognitionNet.loadFromUri(modelBaseUrl)
      ]), 'face-api model loading', timeoutMs)

      _useFaceApi = true
      return true
    } catch (err) {
      logger.warn('[face-lock] faceapi init failed', err)
      _useFaceApi = false
      return false
    } finally {
      _faceApiLoadPromise = null
    }
  })()

  return _faceApiLoadPromise
}

export function isFaceApiAvailable(win = getWindow()) {
  const runtimeWin = _faceApiRuntime?.win || win
  return _useFaceApi && !!runtimeWin?.faceapi
}

// Create descriptor via face-api from a media element (video/canvas/img)
export async function createDescriptorFromMedia(mediaElement, options = {}) {
  const hostWin = getWindow(options.win)
  if (!hostWin) return null
  const runtime = getFaceApiRuntime(hostWin, options)
  const runtimeWin = runtime.win
  if (!_useFaceApi || !runtimeWin?.faceapi) return null
  const timeoutMs = options.timeoutMs || DEFAULT_FACE_API_TIMEOUT_MS
  try {
    const input = createRuntimeMediaSnapshot(runtime, mediaElement)
    const detection = await withTimeout(
      hostWin,
      runtimeWin.faceapi.detectSingleFace(input).withFaceLandmarks().withFaceDescriptor(),
      'face-api descriptor detection',
      timeoutMs
    )
    if (!detection || !detection.descriptor) return null
    // descriptor is Float32Array
    return Array.from(detection.descriptor)
  } catch (err) {
    logger.warn('[face-lock] createDescriptorFromMedia failed', err)
    return null
  }
}

function createRuntimeMediaSnapshot(runtime, mediaElement) {
  const width = mediaElement?.videoWidth || mediaElement?.naturalWidth || mediaElement?.width || 0
  const height = mediaElement?.videoHeight || mediaElement?.naturalHeight || mediaElement?.height || 0
  if (!runtime.iframe || !width || !height) return mediaElement

  const doc = runtime.document
  const canvas = runtime.canvas || doc.createElement('canvas')
  runtime.canvas = canvas
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(mediaElement, 0, 0, width, height)
  return canvas
}

export async function createFaceApiDescriptor(mediaElement, modelBaseUrl, options = {}) {
  const ready = await initFaceApi(modelBaseUrl, options)
  if (!ready) return null
  const descriptor = await createDescriptorFromMedia(mediaElement, options)
  return Array.isArray(descriptor) && descriptor.length === FACE_API_DESCRIPTOR_LENGTH ? descriptor : null
}

export function isFaceApiDescriptorPayload(payload) {
  return payload?.meta?.descriptorType === FACE_API_DESCRIPTOR_TYPE &&
    Array.isArray(payload.descriptor) &&
    payload.descriptor.length === FACE_API_DESCRIPTOR_LENGTH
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
  FACE_API_DESCRIPTOR_TYPE,
  createDescriptorFromLandmarks,
  initFaceApi,
  isFaceApiAvailable,
  createDescriptorFromMedia,
  createFaceApiDescriptor,
  isFaceApiDescriptorPayload,
  compareDescriptors,
  savePrimaryFace,
  getPrimaryFace,
  clearPrimaryFace
}

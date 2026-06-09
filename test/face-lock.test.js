import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  FACE_API_DESCRIPTOR_TYPE,
  createDescriptorFromLandmarks,
  initFaceApi,
  isFaceApiDescriptorPayload,
  compareDescriptors,
  savePrimaryFace,
  getPrimaryFace,
  clearPrimaryFace
} from '../src/lib/face-lock.js'

describe('face-lock utilities', () => {
  it('creates a descriptor of expected length from landmarks', () => {
    const overlay = { width: 200, height: 200 }
    // create 468 landmarks-like array with predictable positions
    const landmarks = Array.from({ length: 468 }).map((_, i) => ({ x: (i % 10) / 10, y: Math.floor(i / 10) / 50 }))
    const desc = createDescriptorFromLandmarks(landmarks, overlay)
    // pickLandmarkIndices returns 8 indices -> descriptor length should be 16
    expect(desc).toHaveLength(16)
    // values should be finite numbers
    desc.forEach(v => expect(Number.isFinite(v)).toBe(true))
  })

  it('compareDescriptors returns correct Euclidean distance', () => {
    const a = [0, 0, 1]
    const b = [0, 0, 0]
    expect(compareDescriptors(a, b)).toBeCloseTo(1)
    // mismatched lengths -> Infinity
    expect(compareDescriptors([1, 2], [1])).toBe(Infinity)
  })

  it('recognizes valid face-api descriptor payloads', () => {
    const payload = {
      descriptor: Array.from({ length: 128 }, () => 0.1),
      meta: { descriptorType: FACE_API_DESCRIPTOR_TYPE }
    }
    expect(isFaceApiDescriptorPayload(payload)).toBe(true)
    expect(isFaceApiDescriptorPayload({ descriptor: [0.1, 0.2], meta: { descriptorType: FACE_API_DESCRIPTOR_TYPE } })).toBe(false)
    expect(isFaceApiDescriptorPayload({ descriptor: payload.descriptor, meta: { descriptorType: 'facemesh' } })).toBe(false)
  })

  it('loads face-api in an isolated iframe by default', async () => {
    const frameScripts = []
    const loadFromUri = vi.fn(async () => true)
    const runtimeWin = {
      location: { href: 'about:blank' },
      document: {
        scripts: frameScripts,
        open: vi.fn(),
        write: vi.fn(),
        close: vi.fn(),
        createElement: () => ({}),
        head: {
          appendChild: script => {
            frameScripts.push(script)
            runtimeWin.faceapi = {
              nets: {
                ssdMobilenetv1: { loadFromUri },
                faceLandmark68Net: { loadFromUri },
                faceRecognitionNet: { loadFromUri }
              }
            }
            queueMicrotask(() => script.onload())
          }
        }
      }
    }
    const iframe = {
      style: {},
      setAttribute: vi.fn(),
      contentWindow: runtimeWin
    }
    const win = {
      tf: { version: '4.x' },
      location: { href: 'file:///app/src/index.html' },
      document: {
        scripts: [],
        createElement: tag => tag === 'iframe' ? iframe : {},
        body: { appendChild: vi.fn() },
        documentElement: { appendChild: vi.fn() }
      },
      setTimeout,
      clearTimeout
    }

    const ready = await initFaceApi('http://127.0.0.1:3141/assets/models/face-api', {
      win,
      scriptUrl: '../assets/face-api.min.js',
      timeoutMs: 1000
    })

    expect(ready).toBe(true)
    expect(win.faceapi).toBeUndefined()
    expect(win.document.body.appendChild).toHaveBeenCalledWith(iframe)
    expect(runtimeWin.document.open).not.toHaveBeenCalled()
    expect(runtimeWin.document.write).not.toHaveBeenCalled()
    expect(runtimeWin.document.close).not.toHaveBeenCalled()
    expect(frameScripts[0].src).toBe('file:///app/assets/face-api.min.js')
    expect(loadFromUri).toHaveBeenCalledTimes(3)
  })

  it('lazily loads face-api script and models', async () => {
    const scripts = []
    const loadFromUri = vi.fn(async () => true)
    const win = {
      location: { href: 'file:///app/src/index.html' },
      document: {
        scripts,
        createElement: () => ({}),
        head: {
          appendChild: script => {
            scripts.push(script)
            win.faceapi = {
              nets: {
                ssdMobilenetv1: { loadFromUri },
                faceLandmark68Net: { loadFromUri },
                faceRecognitionNet: { loadFromUri }
              }
            }
            queueMicrotask(() => script.onload())
          }
        }
      },
      setTimeout,
      clearTimeout
    }

    const ready = await initFaceApi('http://127.0.0.1:3141/assets/models/face-api', {
      win,
      scriptUrl: '../assets/face-api.min.js',
      timeoutMs: 1000,
      isolate: false
    })

    expect(ready).toBe(true)
    expect(scripts).toHaveLength(1)
    expect(scripts[0].src).toBe('file:///app/assets/face-api.min.js')
    expect(loadFromUri).toHaveBeenCalledTimes(3)
  })

  describe('persistence helpers (mock electronAPI)', () => {
    beforeEach(() => {
      global.window = global.window || {}
      global.window.electronAPI = {
        setRuntimeStoreItem: vi.fn(async (k, v) => v),
        getRuntimeStoreItem: vi.fn(async (k) => ({ descriptor: [1, 2, 3], meta: { createdAt: 'now' } })),
        deleteRuntimeStoreItem: vi.fn(async (k) => true)
      }
    })

    it('savePrimaryFace calls setRuntimeStoreItem and returns payload', async () => {
      const payload = await savePrimaryFace([0.1, 0.2], { name: 'unit', descriptorType: FACE_API_DESCRIPTOR_TYPE })
      expect(global.window.electronAPI.setRuntimeStoreItem).toHaveBeenCalledWith('worklyte.primaryFace', expect.objectContaining({ descriptor: [0.1, 0.2] }))
      expect(payload).toHaveProperty('descriptor')
      expect(payload.meta).toHaveProperty('createdAt')
      expect(payload.meta.descriptorType).toBe(FACE_API_DESCRIPTOR_TYPE)
    })

    it('getPrimaryFace returns stored value via getRuntimeStoreItem', async () => {
      const r = await getPrimaryFace()
      expect(global.window.electronAPI.getRuntimeStoreItem).toHaveBeenCalledWith('worklyte.primaryFace')
      expect(r).toHaveProperty('descriptor')
    })

    it('clearPrimaryFace calls deleteRuntimeStoreItem and returns true on success', async () => {
      const r = await clearPrimaryFace()
      expect(global.window.electronAPI.deleteRuntimeStoreItem).toHaveBeenCalledWith('worklyte.primaryFace')
      expect(r).toBe(true)
    })
  })
})

import { describe, expect, it, vi } from 'vitest'
import { createModelManager } from '../src/lib/model-manager.js'

async function flushMicrotasks(count = 4) {
  for (let i = 0; i < count; i += 1) await Promise.resolve()
}

function createWindowHarness({
  faceMeshInitialize = async () => undefined,
  holisticInitialize = async () => undefined
} = {}) {
  const scripts = []
  const loadedScripts = []
  const win = {
    location: { href: 'file:///app/src/index.html' },
    document: {
      scripts,
      head: {
        appendChild(script) {
          scripts.push(script)
          loadedScripts.push(script.src)
          if (script.src.includes('@tensorflow/tfjs-core')) {
            win.tf = {
              ready: vi.fn(async () => undefined),
              setBackend: vi.fn(async () => true)
            }
          } else if (script.src.includes('@tensorflow-models/coco-ssd')) {
            win.cocoSsd = {
              load: vi.fn(async options => ({ options }))
            }
          } else if (script.src.includes('@mediapipe/face_mesh')) {
            win.FaceMesh = vi.fn(function FaceMesh() {
              this.setOptions = vi.fn()
              this.onResults = vi.fn()
              this.initialize = vi.fn(faceMeshInitialize)
            })
          } else if (script.src.includes('@mediapipe/holistic')) {
            win.Holistic = vi.fn(function Holistic() {
              this.setOptions = vi.fn()
              this.onResults = vi.fn()
              this.initialize = vi.fn(holisticInitialize)
            })
          }
          script.onload()
        }
      },
      createElement: vi.fn(() => ({
        async: true,
        src: '',
        onload: null,
        onerror: null
      }))
    },
    setTimeout,
    clearTimeout,
    electronAPI: {
      getModelServerUrl: vi.fn(async () => 'http://127.0.0.1:3141')
    }
  }

  return { win, loadedScripts }
}

describe('model manager', () => {
  it('registers TensorFlow CPU and WebGL backends before loading COCO-SSD', async () => {
    const { win, loadedScripts } = createWindowHarness()
    const manager = createModelManager({
      win,
      log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      setDiagnosticStatus: vi.fn()
    })

    await manager.ensureObjectDetectorLoaded()

    const tfCoreIndex = loadedScripts.findIndex(src => src.includes('@tensorflow/tfjs-core'))
    const tfConverterIndex = loadedScripts.findIndex(src => src.includes('@tensorflow/tfjs-converter'))
    const tfCpuIndex = loadedScripts.findIndex(src => src.includes('@tensorflow/tfjs-backend-cpu'))
    const tfWebglIndex = loadedScripts.findIndex(src => src.includes('@tensorflow/tfjs-backend-webgl'))
    const cocoIndex = loadedScripts.findIndex(src => src.includes('@tensorflow-models/coco-ssd'))

    expect(tfCoreIndex).toBeGreaterThanOrEqual(0)
    expect(tfConverterIndex).toBeGreaterThan(tfCoreIndex)
    expect(tfCpuIndex).toBeGreaterThan(tfConverterIndex)
    expect(tfWebglIndex).toBeGreaterThan(tfCpuIndex)
    expect(cocoIndex).toBeGreaterThan(tfWebglIndex)
    expect(win.tf.setBackend).toHaveBeenCalledWith('webgl')
    expect(win.cocoSsd.load).toHaveBeenCalledWith({
      modelUrl: 'http://127.0.0.1:3141/assets/models/ssdlite-mobilenet-v2/model.json',
      base: 'lite_mobilenet_v2'
    })
  })

  it('serializes MediaPipe FaceMesh and Holistic initialization to avoid shared loader conflicts', async () => {
    const events = []
    let finishFaceMesh
    const { win } = createWindowHarness({
      faceMeshInitialize: () => new Promise(resolve => {
        events.push('face-start')
        finishFaceMesh = () => {
          events.push('face-end')
          resolve()
        }
      }),
      holisticInitialize: async () => {
        events.push('holistic-start')
      }
    })
    const manager = createModelManager({
      win,
      log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      setDiagnosticStatus: vi.fn()
    })

    const facePromise = manager.loadFaceMesh()
    await flushMicrotasks()
    const holisticPromise = manager.ensureHolisticModelLoaded()
    await flushMicrotasks()

    expect(events).toEqual(['face-start'])

    finishFaceMesh()
    await Promise.all([facePromise, holisticPromise])

    expect(events).toEqual(['face-start', 'face-end', 'holistic-start'])
  })
})

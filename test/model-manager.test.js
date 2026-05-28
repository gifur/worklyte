import { describe, expect, it, vi } from 'vitest'
import { createModelManager } from '../src/lib/model-manager.js'

function createWindowHarness() {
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
})

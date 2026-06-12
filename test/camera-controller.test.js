import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCameraController } from '../src/lib/camera-controller.js'

function createSelectStub() {
  const options = []
  return {
    options,
    value: '',
    appendChild(option) {
      options.push(option)
    },
    set innerHTML(value) {
      options.length = 0
    },
    get innerHTML() {
      return ''
    }
  }
}

function createVideoStub() {
  return {
    srcObject: null,
    muted: false,
    paused: true,
    style: {},
    setAttribute: vi.fn(),
    play: vi.fn(async function play() {
      this.paused = false
    }),
    pause: vi.fn(function pause() {
      this.paused = true
    })
  }
}

function createController({
  cameras = [],
  stream = null,
  onCameraStateChange = vi.fn(),
  notifyReminder = vi.fn(),
  showNoCameraDialog = vi.fn(),
  getCurrentMode = () => 'dnd',
  shouldStartDetection = () => true,
  ensureCoreModelsLoaded = vi.fn().mockResolvedValue({}),
  startDetectionLoop = vi.fn()
} = {}) {
  const video = createVideoStub()
  const cameraSelect = createSelectStub()
  const mediaStream = stream || {
    getTracks: () => [{ stop: vi.fn() }]
  }

  vi.stubGlobal('document', {
    createElement: () => ({ value: '', textContent: '' })
  })
  vi.stubGlobal('window', {
    electronAPI: {
      listCameras: vi.fn().mockResolvedValue(cameras)
    }
  })
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia: vi.fn().mockResolvedValue(mediaStream)
    }
  })

  const controller = createCameraController({
    video,
    overlay: {},
    cameraSelect,
    toggleVideo: { checked: true },
    getCurrentMode,
    shouldStartDetection,
    startDetectionLoop,
    stopDetectionLoop: vi.fn(),
    ensureCoreModelsLoaded,
    notifyReminder,
    showNoCameraDialog,
    deferNotice: fn => fn(),
    onCameraStateChange
  })

  return { controller, video, cameraSelect, onCameraStateChange, mediaStream, notifyReminder, showNoCameraDialog, ensureCoreModelsLoaded, startDetectionLoop }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('camera controller UI state', () => {
  it('reports unavailable toggle state when no cameras are listed', async () => {
    const { controller, onCameraStateChange } = createController({ cameras: [] })

    await controller.listCameras()

    expect(onCameraStateChange).toHaveBeenLastCalledWith({
      hasCameras: false,
      isRunning: false,
      isUnavailable: false
    })
  })

  it('reports running state after start and stopped state after stop', async () => {
    const track = { stop: vi.fn() }
    const { controller, onCameraStateChange, video } = createController({
      cameras: [{ deviceId: 'camera-1', label: 'Camera 1' }],
      stream: { getTracks: () => [track] }
    })

    await controller.listCameras()
    await controller.startCamera()

    expect(video.srcObject).toBeTruthy()
    expect(onCameraStateChange).toHaveBeenLastCalledWith({
      hasCameras: true,
      isRunning: true,
      isUnavailable: false
    })

    controller.stopCamera()

    expect(track.stop).toHaveBeenCalled()
    expect(video.srcObject).toBeNull()
    expect(onCameraStateChange).toHaveBeenLastCalledWith({
      hasCameras: true,
      isRunning: false,
      isUnavailable: false
    })
  })

  it('reports unavailable state after camera open failure', async () => {
    const { controller, onCameraStateChange } = createController({
      cameras: [{ deviceId: 'camera-1', label: 'Camera 1' }]
    })
    navigator.mediaDevices.getUserMedia.mockRejectedValueOnce(new Error('denied'))

    await controller.listCameras()
    await expect(controller.startCamera()).rejects.toThrow('denied')

    expect(onCameraStateChange).toHaveBeenLastCalledWith({
      hasCameras: true,
      isRunning: false,
      isUnavailable: true
    })
  })

  it('shows an in-page no-camera dialog instead of a system reminder when no cameras are found', async () => {
    const { controller, notifyReminder, showNoCameraDialog } = createController({ cameras: [] })

    const started = await controller.autoStartCamera()

    expect(started).toBe(false)
    expect(showNoCameraDialog).toHaveBeenCalledTimes(1)
    expect(notifyReminder).not.toHaveBeenCalled()
  })

  it('can open the camera without starting detection model loading', async () => {
    const { controller, ensureCoreModelsLoaded } = createController({
      cameras: [{ deviceId: 'camera-1', label: 'Camera 1' }],
      getCurrentMode: () => 'detect'
    })

    await controller.listCameras()
    await controller.startCamera({ startDetection: false })

    expect(ensureCoreModelsLoaded).not.toHaveBeenCalled()
  })

  it('does not load detection models when no visual dimension is enabled', async () => {
    const { controller, ensureCoreModelsLoaded, startDetectionLoop } = createController({
      cameras: [{ deviceId: 'camera-1', label: 'Camera 1' }],
      getCurrentMode: () => 'detect',
      shouldStartDetection: () => false
    })

    await controller.listCameras()
    await controller.startCamera()

    expect(ensureCoreModelsLoaded).not.toHaveBeenCalled()
    expect(startDetectionLoop).not.toHaveBeenCalled()
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDetectionLoopController, getFaceMeshTickIntervalMs } from '../src/lib/detection-loop.js'

const defaults = {
  detectionIntervalMs: 100,
  poseDetectionFrameStride: 1,
  objectDetectionFrameStride: 1,
  poseDetectionIntervalMs: 500,
  objectDetectionIntervalMs: 500,
  holisticDetectionIntervalMs: 500
}

function createDeps(overrides = {}) {
  let currentFaceLandmarks = { face: true }
  let at = 1000
  let controller = null

  const deps = {
    video: { readyState: 2, paused: false },
    defaults,
    primaryFaceApiCheckIntervalMs: 1000,
    getSettings: () => ({}),
    getCurrentMode: () => 'detect',
    getModelsLoaded: () => true,
    getFaceMesh: () => deps.faceMesh,
    getPoseDetector: () => deps.poseDetector,
    getHolistic: () => deps.holistic,
    getObjectDetector: () => deps.objectDetector,
    getModelState: () => ({
      poseLoadPromise: null,
      holisticLoadPromise: null,
      objectLoadPromise: null
    }),
    getPoseDetectorUnavailable: () => false,
    getHolisticUnavailable: () => false,
    getObjectDetectorUnavailable: () => false,
    getDrinkTrainingActive: () => false,
    getDrinkActionTemplatesCount: () => 1,
    getLastRawHasFace: () => true,
    getIsPresent: () => true,
    getPrimaryLockEnabled: () => false,
    getPrimaryMatch: () => false,
    getSystemDndActive: () => false,
    getManualDndActive: () => false,
    getCurrentFaceLandmarks: () => currentFaceLandmarks,
    setCurrentFaceLandmarks: value => {
      currentFaceLandmarks = value
    },
    isDelayActive: () => false,
    ensureCoreDetectionModelsLoaded: vi.fn(),
    ensureVideoPlaying: vi.fn(async () => true),
    ensurePoseModelLoaded: vi.fn(),
    ensureHolisticModelLoaded: vi.fn(),
    ensureObjectDetectorLoaded: vi.fn(),
    shouldUseObjectDetector: () => true,
    isOverlayEnabled: () => false,
    clearOverlay: vi.fn(),
    renderObjectDetections: vi.fn(),
    renderPose: vi.fn(),
    detectDrinking: vi.fn(),
    detectSittingByPose: vi.fn(() => ({ sitting: false })),
    detectFocusByPose: vi.fn(),
    updateDrinkStatus: vi.fn(),
    sendFloatingData: vi.fn(),
    flushPerformanceWrites: vi.fn(async () => {}),
    setDiagnosticStatus: vi.fn(),
    getDiagnosticStatus: vi.fn(() => null),
    getErrorMessage: err => err?.message || String(err),
    motionActivityTracker: {
      getSnapshot: vi.fn(() => ({ active: true, quietMs: 0 }))
    },
    detectionScheduler: {
      update: vi.fn(() => ({
        mode: 'normal',
        reason: 'normal',
        poseIntervalMs: 500,
        objectIntervalMs: 500,
        holisticIntervalMs: 500,
        faceApiIntervalMs: 1000,
        allowPose: true,
        allowObject: true,
        allowHolistic: true
      }))
    },
    logger: {
      info: vi.fn()
    },
    limitedLogger: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn()
    },
    logHotPath: vi.fn(),
    onStartupDetectionLoopStarted: vi.fn(),
    onStartupDetectionTickStart: vi.fn(),
    onStartupVideoNotReady: vi.fn(),
    onStartupFaceMeshSendStart: vi.fn(),
    onStartupFaceMeshSendEnd: vi.fn(),
    onStartupFaceMeshSendError: vi.fn(),
    getVisibilityState: () => 'visible',
    now: () => at,
    faceMesh: {
      send: vi.fn(async () => {})
    },
    poseDetector: {
      estimatePoses: vi.fn(async () => [{ keypoints: [] }])
    },
    objectDetector: {
      detect: vi.fn(async () => [{ class: 'cup' }])
    },
    holistic: {
      send: vi.fn(async () => {
        controller?.setHolisticResults({ hand: true })
      })
    },
    advanceTime: ms => {
      at += ms
    },
    ...overrides
  }

  controller = createDetectionLoopController(deps)
  return { deps, controller }
}

describe('detection loop controller', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts the detection tick and records the current schedule', async () => {
    const { deps, controller } = createDeps()

    controller.start()
    await vi.advanceTimersByTimeAsync(100)

    expect(controller.isActive()).toBe(true)
    expect(deps.faceMesh.send).toHaveBeenCalledTimes(1)
    expect(deps.objectDetector.detect).toHaveBeenCalledTimes(1)
    expect(deps.poseDetector.estimatePoses).toHaveBeenCalledTimes(1)
    expect(deps.holistic.send).toHaveBeenCalledTimes(1)
    expect(deps.detectDrinking).toHaveBeenCalledWith(
      { keypoints: [] },
      { face: true },
      [{ class: 'cup' }],
      { hand: true }
    )
    expect(controller.getSchedule()?.mode).toBe('normal')
    expect(controller.getPerformanceSnapshot().tick.count).toBe(1)
    expect(controller.getPerformanceSnapshot().faceMesh.count).toBe(1)
    expect(controller.getPerformanceSnapshot().pose.count).toBe(1)
    expect(controller.getPerformanceSnapshot().object.count).toBe(1)
    expect(controller.getPerformanceSnapshot().holistic.count).toBe(1)

    controller.stop()
  })

  it('reuses cached pose and object results until scheduled intervals elapse', async () => {
    const { deps, controller } = createDeps()

    controller.start()
    await vi.advanceTimersByTimeAsync(100)
    deps.advanceTime(100)
    await vi.advanceTimersByTimeAsync(100)

    expect(deps.faceMesh.send).toHaveBeenCalledTimes(2)
    expect(deps.objectDetector.detect).toHaveBeenCalledTimes(1)
    expect(deps.poseDetector.estimatePoses).toHaveBeenCalledTimes(1)
    expect(deps.detectDrinking).toHaveBeenCalledTimes(2)

    controller.stop()
  })

  it('clears pending work when stopped', async () => {
    const { deps, controller } = createDeps()

    controller.start()
    controller.stop()
    await vi.advanceTimersByTimeAsync(100)

    expect(controller.isActive()).toBe(false)
    expect(deps.faceMesh.send).not.toHaveBeenCalled()
    expect(deps.sendFloatingData).toHaveBeenCalledWith(true)
    expect(deps.flushPerformanceWrites).toHaveBeenCalledTimes(1)
  })

  it('emits startup observation hooks around loop tick and FaceMesh send', async () => {
    const { deps, controller } = createDeps()

    controller.start()
    await vi.advanceTimersByTimeAsync(100)

    expect(deps.onStartupDetectionLoopStarted).toHaveBeenCalledTimes(1)
    expect(deps.onStartupDetectionTickStart).toHaveBeenCalledTimes(1)
    expect(deps.onStartupFaceMeshSendStart).toHaveBeenCalledTimes(1)
    expect(deps.onStartupFaceMeshSendEnd).toHaveBeenCalledTimes(1)
    expect(deps.onStartupFaceMeshSendError).not.toHaveBeenCalled()

    controller.stop()
  })

  it('emits startup video-not-ready hook before detection work', async () => {
    const { deps, controller } = createDeps({
      video: { readyState: 0, paused: false }
    })

    controller.start()
    await vi.advanceTimersByTimeAsync(100)

    expect(deps.onStartupDetectionTickStart).toHaveBeenCalledTimes(1)
    expect(deps.onStartupVideoNotReady).toHaveBeenCalledWith(0)
    expect(deps.faceMesh.send).not.toHaveBeenCalled()

    controller.stop()
  })

  it('does not start when no camera detection dimension is enabled', async () => {
    const { deps, controller } = createDeps({
      getModelsLoaded: () => false,
      getDetectionCapabilities: () => ({
        faceMeshNeeded: false,
        blinkEnabled: false,
        drinkEnabled: false,
        sittingEnabled: false,
        poseNeeded: false,
        objectDetectorNeeded: false,
        holisticNeeded: false,
        focusEnabled: false
      })
    })

    controller.start()
    await vi.advanceTimersByTimeAsync(100)

    expect(controller.isActive()).toBe(false)
    expect(deps.ensureCoreDetectionModelsLoaded).not.toHaveBeenCalled()
    expect(deps.faceMesh.send).not.toHaveBeenCalled()
  })

  it('skips drink models and drink detection when drink dimension is disabled', async () => {
    const { deps, controller } = createDeps({
      getDetectionCapabilities: () => ({
        faceMeshNeeded: true,
        blinkEnabled: true,
        drinkEnabled: false,
        sittingEnabled: true,
        poseNeeded: true,
        objectDetectorNeeded: false,
        holisticNeeded: false,
        focusEnabled: true
      })
    })

    controller.start()
    await vi.advanceTimersByTimeAsync(100)

    expect(deps.objectDetector.detect).not.toHaveBeenCalled()
    expect(deps.holistic.send).not.toHaveBeenCalled()
    expect(deps.ensureObjectDetectorLoaded).not.toHaveBeenCalled()
    expect(deps.ensureHolisticModelLoaded).not.toHaveBeenCalled()
    expect(deps.detectDrinking).not.toHaveBeenCalled()

    controller.stop()
  })

  it('gates heavy drink models while keeping pose-based drink sentinels active', async () => {
    const { deps, controller } = createDeps({
      getDrinkHeavyDetectionActive: () => false,
      getObjectDetector: () => null,
      getHolistic: () => null,
      getDetectionCapabilities: () => ({
        faceMeshNeeded: true,
        blinkEnabled: true,
        drinkEnabled: true,
        sittingEnabled: true,
        poseNeeded: true,
        objectDetectorNeeded: true,
        holisticNeeded: true,
        focusEnabled: true
      })
    })

    controller.start()
    await vi.advanceTimersByTimeAsync(100)

    expect(deps.poseDetector.estimatePoses).toHaveBeenCalledTimes(1)
    expect(deps.objectDetector.detect).not.toHaveBeenCalled()
    expect(deps.holistic.send).not.toHaveBeenCalled()
    expect(deps.ensureObjectDetectorLoaded).toHaveBeenCalledTimes(1)
    expect(deps.ensureHolisticModelLoaded).toHaveBeenCalledTimes(1)
    expect(deps.detectDrinking).toHaveBeenCalledWith(
      { keypoints: [] },
      { face: true },
      [],
      null
    )

    controller.stop()
  })

  it('does not load or run pose when only FaceMesh-level dimensions are enabled', async () => {
    const { deps, controller } = createDeps({
      poseDetector: null,
      getPoseDetector: () => null,
      getDetectionCapabilities: () => ({
        faceMeshNeeded: true,
        blinkEnabled: true,
        drinkEnabled: false,
        sittingEnabled: false,
        poseNeeded: false,
        objectDetectorNeeded: false,
        holisticNeeded: false,
        focusEnabled: false
      })
    })

    controller.start()
    await vi.advanceTimersByTimeAsync(100)

    expect(deps.ensurePoseModelLoaded).not.toHaveBeenCalled()
    expect(deps.detectSittingByPose).not.toHaveBeenCalled()
    expect(deps.detectFocusByPose).not.toHaveBeenCalled()

    controller.stop()
  })
})

describe('FaceMesh tick scheduling', () => {
  it('keeps the base interval when blink detection needs a present face', () => {
    expect(getFaceMeshTickIntervalMs({
      schedule: { mode: 'awayLow' },
      capabilities: { blinkEnabled: true },
      baseIntervalMs: 100,
      isPresent: true,
      rawHasFace: false
    })).toBe(100)
  })

  it('uses the away low-frequency interval when the user has been absent', () => {
    expect(getFaceMeshTickIntervalMs({
      schedule: { mode: 'awayLow' },
      capabilities: { blinkEnabled: true },
      baseIntervalMs: 100,
      isPresent: false,
      rawHasFace: false
    })).toBe(2000)
  })

  it('uses stable low-frequency interval when blink detection is disabled', () => {
    expect(getFaceMeshTickIntervalMs({
      schedule: { mode: 'stableLow' },
      capabilities: { blinkEnabled: false },
      baseIntervalMs: 100,
      isPresent: true,
      rawHasFace: true
    })).toBe(1000)
  })
})

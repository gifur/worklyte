export const FACE_MESH_TICK_INTERVALS_MS = Object.freeze({
  stableLow: 1000,
  awayLow: 2000,
  nonPrimaryLow: 1500,
  postponeLow: 1500
})

const PERFORMANCE_REPORT_INTERVAL_MS = 60 * 1000
const PERFORMANCE_STAGE_NAMES = Object.freeze([
  'tick',
  'faceMesh',
  'object',
  'pose',
  'holistic',
  'handlers'
])

function createEmptyPerformanceStats() {
  return PERFORMANCE_STAGE_NAMES.reduce((stats, name) => {
    stats[name] = {
      count: 0,
      totalMs: 0,
      maxMs: 0
    }
    return stats
  }, {})
}

function roundDuration(value) {
  return Math.round(value * 10) / 10
}

function summarizePerformanceStats(stats) {
  return PERFORMANCE_STAGE_NAMES.reduce((summary, name) => {
    const item = stats[name]
    summary[name] = {
      count: item.count,
      avgMs: item.count ? roundDuration(item.totalMs / item.count) : 0,
      maxMs: roundDuration(item.maxMs)
    }
    return summary
  }, {})
}

export function getFaceMeshTickIntervalMs({
  schedule,
  capabilities,
  baseIntervalMs,
  isPresent = false,
  rawHasFace = false
} = {}) {
  const base = Math.max(1, Number(baseIntervalMs || 1))
  if (!schedule) return base
  if (capabilities?.blinkEnabled && (isPresent || rawHasFace)) return base

  const lowIntervalMs = FACE_MESH_TICK_INTERVALS_MS[schedule.mode]
  return lowIntervalMs ? Math.max(base, lowIntervalMs) : base
}

export function createDetectionLoopController({
  video,
  defaults,
  primaryFaceApiCheckIntervalMs,
  getSettings,
  getCurrentMode,
  getModelsLoaded,
  getFaceMesh,
  getPoseDetector,
  getHolistic,
  getObjectDetector,
  getModelState,
  getPoseDetectorUnavailable,
  getHolisticUnavailable,
  getObjectDetectorUnavailable,
  getDrinkTrainingActive,
  getDrinkActionTemplatesCount,
  getDrinkHeavyDetectionActive = () => true,
  getLastRawHasFace,
  getIsPresent,
  getPrimaryLockEnabled,
  getPrimaryMatch,
  getSystemDndActive,
  getManualDndActive,
  getCurrentFaceLandmarks,
  setCurrentFaceLandmarks,
  getDetectionCapabilities = () => ({
    faceMeshNeeded: true,
    blinkEnabled: true,
    drinkEnabled: true,
    sittingEnabled: true,
    poseNeeded: true,
    objectDetectorNeeded: true,
    holisticNeeded: true,
    focusEnabled: true
  }),
  isDelayActive,
  ensureCoreDetectionModelsLoaded,
  ensureVideoPlaying,
  ensurePoseModelLoaded,
  ensureHolisticModelLoaded,
  ensureObjectDetectorLoaded,
  shouldUseObjectDetector,
  isOverlayEnabled,
  clearOverlay,
  renderObjectDetections,
  renderPose,
  detectDrinking,
  detectSittingByPose,
  detectFocusByPose,
  updateDrinkStatus,
  sendFloatingData,
  flushPerformanceWrites,
  setDiagnosticStatus,
  getDiagnosticStatus,
  getErrorMessage,
  motionActivityTracker,
  detectionScheduler,
  logger,
  limitedLogger,
  logHotPath,
  onStartupDetectionLoopStarted = () => {},
  onStartupDetectionTickStart = () => {},
  onStartupVideoNotReady = () => {},
  onStartupFaceMeshSendStart = () => {},
  onStartupFaceMeshSendEnd = () => {},
  onStartupFaceMeshSendError = () => {},
  getVisibilityState = () => document.visibilityState,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
  now = () => Date.now(),
  performanceNow = () => globalThis.performance?.now?.() ?? now()
}) {
  let active = false
  let timerId = null
  let currentHolisticResults = null
  let currentObjectDetections = []
  let lastPoseResults = null
  let frameIndex = 0
  let lastPoseDetectionAt = 0
  let lastObjectDetectionAt = 0
  let lastHolisticDetectionAt = 0
  let currentSchedule = null
  let performanceStats = createEmptyPerformanceStats()
  let lastPerformanceReportAt = now()

  function recordPerformanceStage(name, durationMs) {
    const item = performanceStats[name]
    if (!item || !Number.isFinite(durationMs) || durationMs < 0) return
    item.count += 1
    item.totalMs += durationMs
    item.maxMs = Math.max(item.maxMs, durationMs)
  }

  function getPerformanceSnapshot() {
    return summarizePerformanceStats(performanceStats)
  }

  function resetPerformanceStats(at = now()) {
    performanceStats = createEmptyPerformanceStats()
    lastPerformanceReportAt = at
  }

  function maybeReportPerformance(at = now()) {
    if (at - lastPerformanceReportAt < PERFORMANCE_REPORT_INTERVAL_MS) return
    const snapshot = getPerformanceSnapshot()
    if (snapshot.tick.count > 0) {
      logger.info('[PERF] detection-loop', {
        schedule: currentSchedule?.mode || 'unknown',
        reason: currentSchedule?.reason || 'unknown',
        stages: snapshot
      })
    }
    resetPerformanceStats(at)
  }

  function getDetectionIntervalMs() {
    const settings = getSettings()
    return settings.detectionIntervalMs || defaults.detectionIntervalMs
  }

  function scheduleNextTick(detectionCallback, intervalMs = getDetectionIntervalMs()) {
    timerId = setTimeoutFn(detectionCallback, intervalMs)
  }

  function getNextTickIntervalMs(schedule, capabilities, baseIntervalMs) {
    return getFaceMeshTickIntervalMs({
      schedule,
      capabilities,
      baseIntervalMs,
      isPresent: getIsPresent(),
      rawHasFace: getLastRawHasFace()
    })
  }

  function resetRuntimeState() {
    frameIndex = 0
    lastPoseDetectionAt = 0
    lastObjectDetectionAt = 0
    lastHolisticDetectionAt = 0
    lastPoseResults = null
    currentObjectDetections = []
    currentHolisticResults = null
  }

  function setHolisticResults(results) {
    currentHolisticResults = results
  }

  function getSchedule() {
    return currentSchedule
  }

  function isActive() {
    return active
  }

  function start() {
    const startupCapabilities = getDetectionCapabilities()
    if (!startupCapabilities.faceMeshNeeded) {
      setDiagnosticStatus('faceMesh', 'unknown', 'No camera detection dimension is enabled')
      limitedLogger.info('detection-loop-not-needed', 30 * 1000, 'No enabled camera detection dimension requires FaceMesh')
      return
    }
    const faceMesh = getFaceMesh()
    if (!getModelsLoaded() || !faceMesh) {
      setDiagnosticStatus('faceMesh', 'loading', getDiagnosticStatus('faceMesh')?.message || '人脸模型加载中')
      void ensureCoreDetectionModelsLoaded().then(({ faceMesh: loadedFaceMesh } = {}) => {
        if (loadedFaceMesh && getCurrentMode() === 'detect' && video?.readyState >= 2 && !active) {
          start()
        }
      })
      limitedLogger.info('face-mesh-loading-loop-start', 30 * 1000, 'FaceMesh not ready; delaying detection loop start')
      return
    }
    if (active) {
      limitedLogger.info('detection-loop-already-active', 5 * 1000, 'detection loop already active, skipping start')
      return
    }
    if (timerId) {
      clearTimeoutFn(timerId)
      timerId = null
    }
    active = true
    logger.info('startDetectionLoop triggered')
    onStartupDetectionLoopStarted()

    const detectionCallback = async () => {
      if (!active) return
      const tickPerfStartedAt = performanceNow()
      onStartupDetectionTickStart()

      if (getVisibilityState() === 'hidden') {
        logHotPath('debug', 'document hidden, continuing background detection')
        logHotPath('debug', 'hidden-state detection keepalive tick')
      }

      try {
        if (video.paused && getCurrentMode() === 'detect') {
          const resumed = await ensureVideoPlaying()
          if (resumed) {
            limitedLogger.info('video-playback-resumed', 15 * 1000, 'video playback resumed during detection')
          } else {
            limitedLogger.warn('video-playback-restore-failed', 15 * 1000, 'video playback could not be restored during detection')
          }
        }

        if (video.readyState < 2) {
          logHotPath('debug', 'video not ready, retrying detection tick')
          onStartupVideoNotReady(video.readyState)
          return
        }

        if (isOverlayEnabled()) clearOverlay()
        frameIndex += 1
        const tickStartedAt = now()
        const settings = getSettings()
        const capabilities = getDetectionCapabilities()
        if (!capabilities.faceMeshNeeded) {
          clearOverlay()
          setCurrentFaceLandmarks(null)
          active = false
          sendFloatingData(true)
          limitedLogger.info('detection-loop-disabled-by-capabilities', 30 * 1000, 'Stopping detection loop because no visual dimension is enabled')
          return
        }
        const detectionIntervalMs = Math.max(1, Number(settings.detectionIntervalMs || defaults.detectionIntervalMs))
        const poseStride = Math.max(1, Number(settings.poseDetectionFrameStride || defaults.poseDetectionFrameStride))
        const objectStride = Math.max(1, Number(settings.objectDetectionFrameStride || defaults.objectDetectionFrameStride))
        const basePoseIntervalMs = Math.max(
          detectionIntervalMs,
          poseStride * detectionIntervalMs,
          Number(settings.poseDetectionIntervalMs || defaults.poseDetectionIntervalMs || (poseStride * detectionIntervalMs))
        )
        const baseObjectIntervalMs = Math.max(
          detectionIntervalMs,
          objectStride * detectionIntervalMs,
          Number(settings.objectDetectionIntervalMs || defaults.objectDetectionIntervalMs || (objectStride * detectionIntervalMs))
        )
        const drinkTrainingActive = getDrinkTrainingActive()
        const baseHolisticIntervalMs = drinkTrainingActive
          ? detectionIntervalMs
          : Math.max(detectionIntervalMs, Number(settings.holisticDetectionIntervalMs || defaults.holisticDetectionIntervalMs || detectionIntervalMs))

        const currentFaceMesh = getFaceMesh()
        if (currentFaceMesh) {
          try {
            const faceMeshStartedAt = performanceNow()
            onStartupFaceMeshSendStart()
            await currentFaceMesh.send({ image: video })
            recordPerformanceStage('faceMesh', performanceNow() - faceMeshStartedAt)
            onStartupFaceMeshSendEnd()
          } catch (err) {
            onStartupFaceMeshSendError(err)
            setDiagnosticStatus('faceMesh', 'unavailable', `人脸检测运行失败：${getErrorMessage(err)}`)
            limitedLogger.warn('face-mesh-send-error', 10 * 1000, 'faceMesh.send error', err)
            setCurrentFaceLandmarks(null)
          }
        } else {
          setCurrentFaceLandmarks(null)
        }

        const motionSnapshot = motionActivityTracker.getSnapshot(tickStartedAt)
        currentSchedule = detectionScheduler.update({
          at: tickStartedAt,
          baseIntervals: {
            poseIntervalMs: basePoseIntervalMs,
            objectIntervalMs: baseObjectIntervalMs,
            holisticIntervalMs: baseHolisticIntervalMs,
            faceApiIntervalMs: primaryFaceApiCheckIntervalMs
          },
          currentMode: getCurrentMode(),
          appDndActive: getManualDndActive(),
          systemDndActive: getSystemDndActive(),
          monitorDnd: settings.monitorDnd,
          postponeActive: isDelayActive(tickStartedAt),
          drinkTrainingActive,
          rawHasFace: getLastRawHasFace(),
          isPresent: getIsPresent(),
          presenceStateStabilization: settings.presenceStateStabilization,
          primaryLockEnabled: getPrimaryLockEnabled(),
          primaryMatch: getPrimaryMatch(),
          motionActive: motionSnapshot.active,
          motionQuietMs: motionSnapshot.quietMs
        })
        logHotPath('debug', '[SCHEDULER]', currentSchedule.mode, currentSchedule.reason)

        const poseIntervalMs = currentSchedule.poseIntervalMs
        const objectIntervalMs = currentSchedule.objectIntervalMs
        const holisticIntervalMs = drinkTrainingActive ? detectionIntervalMs : currentSchedule.holisticIntervalMs
        const drinkHeavyDetectionActive = drinkTrainingActive || getDrinkHeavyDetectionActive(tickStartedAt)
        const needsPose = capabilities.poseNeeded && currentSchedule.allowPose
        const shouldWarmHolistic = capabilities.holisticNeeded && (drinkTrainingActive || currentSchedule.allowHolistic)
        const shouldWarmObjectDetector = capabilities.objectDetectorNeeded && shouldUseObjectDetector() && currentSchedule.allowObject
        const needsHolistic = shouldWarmHolistic && (drinkTrainingActive || drinkHeavyDetectionActive)
        const needsObjectDetector = shouldWarmObjectDetector && drinkHeavyDetectionActive
        const modelState = getModelState()

        if (needsPose && !getPoseDetector() && !modelState.poseLoadPromise && !getPoseDetectorUnavailable()) void ensurePoseModelLoaded()
        if (shouldWarmHolistic && !getHolistic() && !modelState.holisticLoadPromise && !getHolisticUnavailable()) void ensureHolisticModelLoaded()
        if (shouldWarmObjectDetector && !getObjectDetector() && !modelState.objectLoadPromise && !getObjectDetectorUnavailable()) void ensureObjectDetectorLoaded()

        let detections = []
        const objectDetector = getObjectDetector()
        const shouldRunObjectDetection = needsObjectDetector && objectDetector && (
          tickStartedAt - lastObjectDetectionAt >= objectIntervalMs ||
          currentObjectDetections.length === 0
        )
        if (shouldRunObjectDetection) {
          try {
            const objectStartedAt = performanceNow()
            detections = await objectDetector.detect(video)
            recordPerformanceStage('object', performanceNow() - objectStartedAt)
            lastObjectDetectionAt = tickStartedAt
            currentObjectDetections = detections
            if (isOverlayEnabled()) renderObjectDetections(detections)
          } catch (err) {
            lastObjectDetectionAt = tickStartedAt
            limitedLogger.warn('object-detection-error', 10 * 1000, 'object detection error', err)
            currentObjectDetections = []
          }
        } else if (needsObjectDetector) {
          detections = currentObjectDetections
          if (objectDetector && isOverlayEnabled()) renderObjectDetections(detections)
        } else {
          currentObjectDetections = []
        }

        let poses = []
        const poseDetector = getPoseDetector()
        const shouldRunPoseDetection = needsPose && poseDetector && (
          tickStartedAt - lastPoseDetectionAt >= poseIntervalMs ||
          !lastPoseResults
        )
        if (shouldRunPoseDetection) {
          try {
            const poseStartedAt = performanceNow()
            poses = await poseDetector.estimatePoses(video, { maxPoses: 1, flipHorizontal: false })
            recordPerformanceStage('pose', performanceNow() - poseStartedAt)
            lastPoseDetectionAt = tickStartedAt
            lastPoseResults = poses && poses.length > 0 ? poses[0] : null
          } catch (err) {
            lastPoseDetectionAt = tickStartedAt
            limitedLogger.warn('pose-detect-error', 10 * 1000, 'pose detect error', err)
          }
        } else if (needsPose && lastPoseResults) {
          poses = [lastPoseResults]
        } else if (!needsPose) {
          lastPoseResults = null
        }

        let holisticResultsForFrame = null
        const holistic = getHolistic()
        const shouldRunHolisticDetection = holistic && needsHolistic && (
          tickStartedAt - lastHolisticDetectionAt >= holisticIntervalMs ||
          !currentHolisticResults
        )
        if (shouldRunHolisticDetection) {
          try {
            const holisticStartedAt = performanceNow()
            await holistic.send({ image: video })
            recordPerformanceStage('holistic', performanceNow() - holisticStartedAt)
            lastHolisticDetectionAt = tickStartedAt
            holisticResultsForFrame = currentHolisticResults
          } catch (err) {
            lastHolisticDetectionAt = tickStartedAt
            limitedLogger.warn('holistic-send-error', 10 * 1000, 'holistic.send error', err)
            currentHolisticResults = null
          }
        } else if (holistic && needsHolistic) {
          holisticResultsForFrame = currentHolisticResults
        } else if (!needsHolistic) {
          currentHolisticResults = null
        }

        const currentFaceLandmarks = getCurrentFaceLandmarks()
        if ((poses && poses.length > 0) || currentFaceLandmarks) {
          const handlersStartedAt = performanceNow()
          const pose = poses && poses.length > 0 ? poses[0] : null
          if (pose && isOverlayEnabled()) {
            renderPose(pose)
          }
          if (capabilities.drinkEnabled) detectDrinking(pose, currentFaceLandmarks, detections, holisticResultsForFrame)
          if (pose) {
            if (capabilities.sittingEnabled) {
              const poseSittingResult = detectSittingByPose(pose)
              logHotPath('debug', '[DETECT] Pose sitting result:', poseSittingResult)
            }
            if (capabilities.focusEnabled) detectFocusByPose(pose)
          }
          recordPerformanceStage('handlers', performanceNow() - handlersStartedAt)
        }
        updateDrinkStatus()
      } catch (err) {
        limitedLogger.error('unexpected-detection-error', 10 * 1000, 'unexpected detection error', err)
      } finally {
        recordPerformanceStage('tick', performanceNow() - tickPerfStartedAt)
        maybeReportPerformance(now())
        if (active) {
          scheduleNextTick(detectionCallback, getNextTickIntervalMs(currentSchedule, getDetectionCapabilities(), getDetectionIntervalMs()))
        }
      }
    }

    scheduleNextTick(detectionCallback)
  }

  function stop() {
    active = false
    if (timerId) {
      clearTimeoutFn(timerId)
      timerId = null
    }
    resetRuntimeState()
    resetPerformanceStats()
    sendFloatingData(true)
    void flushPerformanceWrites()
    logger.info('detection loop stopped')
  }

  return {
    start,
    stop,
    isActive,
    getSchedule,
    getPerformanceSnapshot,
    setHolisticResults
  }
}

export default createDetectionLoopController

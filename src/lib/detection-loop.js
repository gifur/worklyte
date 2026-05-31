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
  getLastRawHasFace,
  getIsPresent,
  getPrimaryLockEnabled,
  getPrimaryMatch,
  getSystemDndActive,
  getManualDndActive,
  getCurrentFaceLandmarks,
  setCurrentFaceLandmarks,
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
  now = () => Date.now()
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

  function getDetectionIntervalMs() {
    const settings = getSettings()
    return settings.detectionIntervalMs || defaults.detectionIntervalMs
  }

  function scheduleNextTick(detectionCallback) {
    timerId = setTimeoutFn(detectionCallback, getDetectionIntervalMs())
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
            onStartupFaceMeshSendStart()
            await currentFaceMesh.send({ image: video })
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
        const needsHolistic = (drinkTrainingActive || getDrinkActionTemplatesCount() > 0) && (drinkTrainingActive || currentSchedule.allowHolistic)
        const needsObjectDetector = shouldUseObjectDetector() && currentSchedule.allowObject
        const modelState = getModelState()

        if (currentSchedule.allowPose && !getPoseDetector() && !modelState.poseLoadPromise && !getPoseDetectorUnavailable()) void ensurePoseModelLoaded()
        if (needsHolistic && !getHolistic() && !modelState.holisticLoadPromise && !getHolisticUnavailable()) void ensureHolisticModelLoaded()
        if (needsObjectDetector && !getObjectDetector() && !modelState.objectLoadPromise && !getObjectDetectorUnavailable()) void ensureObjectDetectorLoaded()

        let detections = []
        const objectDetector = getObjectDetector()
        const shouldRunObjectDetection = needsObjectDetector && objectDetector && (
          tickStartedAt - lastObjectDetectionAt >= objectIntervalMs ||
          currentObjectDetections.length === 0
        )
        if (shouldRunObjectDetection) {
          try {
            detections = await objectDetector.detect(video)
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
        const shouldRunPoseDetection = currentSchedule.allowPose && poseDetector && (
          tickStartedAt - lastPoseDetectionAt >= poseIntervalMs ||
          !lastPoseResults
        )
        if (shouldRunPoseDetection) {
          try {
            poses = await poseDetector.estimatePoses(video, { maxPoses: 1, flipHorizontal: false })
            lastPoseDetectionAt = tickStartedAt
            lastPoseResults = poses && poses.length > 0 ? poses[0] : null
          } catch (err) {
            lastPoseDetectionAt = tickStartedAt
            limitedLogger.warn('pose-detect-error', 10 * 1000, 'pose detect error', err)
          }
        } else if (currentSchedule.allowPose && lastPoseResults) {
          poses = [lastPoseResults]
        }

        let holisticResultsForFrame = null
        const holistic = getHolistic()
        const shouldRunHolisticDetection = holistic && needsHolistic && (
          tickStartedAt - lastHolisticDetectionAt >= holisticIntervalMs ||
          !currentHolisticResults
        )
        if (shouldRunHolisticDetection) {
          try {
            await holistic.send({ image: video })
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
          const pose = poses && poses.length > 0 ? poses[0] : null
          if (pose && isOverlayEnabled()) {
            renderPose(pose)
          }
          detectDrinking(pose, currentFaceLandmarks, detections, holisticResultsForFrame)
          if (pose) {
            const poseSittingResult = detectSittingByPose(pose)
            logHotPath('debug', '[DETECT] Pose sitting result:', poseSittingResult)
            detectFocusByPose(pose)
          }
        }
        updateDrinkStatus()
      } catch (err) {
        limitedLogger.error('unexpected-detection-error', 10 * 1000, 'unexpected detection error', err)
      } finally {
        if (active) {
          scheduleNextTick(detectionCallback)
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
    sendFloatingData(true)
    void flushPerformanceWrites()
    logger.info('detection loop stopped')
  }

  return {
    start,
    stop,
    isActive,
    getSchedule,
    setHolisticResults
  }
}

export default createDetectionLoopController

import logger from './logger.js'

export function createCameraController({
  video,
  overlay,
  cameraSelect,
  toggleVideo,
  getCurrentMode,
  startDetectionLoop,
  stopDetectionLoop,
  ensureCoreModelsLoaded = async () => ({}),
  ensureHolisticModelLoaded,
  ensureObjectDetectorLoaded,
  shouldUseObjectDetector,
  hasDrinkActionTemplates = () => false,
  isDrinkTrainingActive = () => false,
  showStatusMessage = () => {},
  hideStatusMessage = () => {},
  notifyReminder = () => {},
  showNoCameraDialog = () => {},
  deferNotice = fn => setTimeout(fn, 0),
  setDiagnosticStatus = () => {},
  onCameraStateChange = () => {},
  getErrorMessage = err => err?.message || String(err)
}) {
  let cameraUnavailable = false

  function emitCameraState() {
    onCameraStateChange({
      hasCameras: Boolean(cameraSelect?.options?.length),
      isRunning: Boolean(video.srcObject),
      isUnavailable: cameraUnavailable
    })
  }

  async function listCameras() {
    const cams = await window.electronAPI.listCameras()
    cameraUnavailable = false
    cameraSelect.innerHTML = ''
    cams.forEach(c => {
      const opt = document.createElement('option')
      opt.value = c.deviceId
      opt.textContent = c.label || c.deviceId
      cameraSelect.appendChild(opt)
    })
    emitCameraState()
    return cams
  }

  async function autoStartCamera() {
    showStatusMessage('正在开启摄像头...')
    let cams = []

    try {
      cams = await listCameras()
    } catch (err) {
      logger.warn('listCameras failed', err)
    }

    try {
      if (cams.length === 0) {
        deferNotice(() => showNoCameraDialog())
        return false
      }

      for (let i = 0; i < cams.length; i++) {
        cameraSelect.value = cams[i].deviceId
        try {
          await startCamera()
          return true
        } catch (err) {
          logger.warn(`Failed to open camera ${cams[i].label}`, err)
        }
      }

      notifyReminder('Worklyte', '摄像头打开失败，请检查连接或权限')
      return false
    } finally {
      hideStatusMessage()
    }
  }

  async function ensureVideoPlaying() {
    if (!video.srcObject) return false
    if (video.paused) {
      video.muted = true
      video.setAttribute('playsinline', '')
      video.setAttribute('autoplay', '')
      try {
        await video.play()
        logger.info('video playback restored')
        return true
      } catch (err) {
        logger.warn('ensureVideoPlaying: video.play failed', err)
        return false
      }
    }
    return true
  }

  async function startCamera({ startDetection = true } = {}) {
    stopCamera()
    const deviceId = cameraSelect.value
    const constraints = {
      audio: false,
      video: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 15, max: 20 }
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      video.srcObject = stream
      cameraUnavailable = false
      video.muted = true
      video.setAttribute('playsinline', '')
      video.setAttribute('autoplay', '')
      await video.play()
      setDiagnosticStatus('camera', 'ready', '摄像头已启动')
      emitCameraState()
      video.style.display = toggleVideo.checked ? 'block' : 'none'
      if (startDetection && getCurrentMode() === 'detect') {
        void ensureCoreModelsLoaded().then(({ faceMesh } = {}) => {
          if (faceMesh && getCurrentMode() === 'detect' && video.srcObject) {
            startDetectionLoop()
          }
        })
        if (hasDrinkActionTemplates() || isDrinkTrainingActive()) void ensureHolisticModelLoaded()
        if (shouldUseObjectDetector()) void ensureObjectDetectorLoaded()
      }
    } catch (err) {
      cameraUnavailable = true
      setDiagnosticStatus('camera', 'unavailable', `摄像头不可用：${getErrorMessage(err)}`)
      emitCameraState()
      logger.error('Failed to open camera', err)
      throw err
    }
  }

  function stopCamera() {
    const stream = video.srcObject
    if (stream) {
      const tracks = stream.getTracks()
      tracks.forEach(t => t.stop())
    }
    video.pause()
    video.srcObject = null
    cameraUnavailable = false
    setDiagnosticStatus('camera', 'unknown', '摄像头已关闭')
    stopDetectionLoop()
    emitCameraState()
  }

  function resizeCanvas(w, h) {
    overlay.width = w
    overlay.height = h
  }

  return {
    listCameras,
    autoStartCamera,
    ensureVideoPlaying,
    startCamera,
    stopCamera,
    resizeCanvas
  }
}

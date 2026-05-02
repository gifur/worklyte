import initI18n from './i18n.js'

const video = document.getElementById('video')
const overlay = document.getElementById('overlay')
const ctx = overlay.getContext('2d')
const cameraSelect = document.getElementById('cameraSelect')
const btnStart = document.getElementById('btnStart')
const btnStop = document.getElementById('btnStop')
const btnSettings = document.getElementById('btnSettings')
const toggleVideo = document.getElementById('toggleVideo')
const settingsModal = document.getElementById('settingsModal')
const settingsForm = document.getElementById('settingsForm')
const btnModalCancel = document.getElementById('modalCancel')
const statusPresence = document.getElementById('statusPresence')
const statusBlink = document.getElementById('statusBlink')
const statusSit = document.getElementById('statusSit')
const statusFocus = document.getElementById('statusFocus')

const DEFAULTS = {
  blinkTimeoutSec: 15,
  sitTimeoutMin: 30,
  drinkTimeoutMin: 10,
  detectionIntervalMs: 100,
  earThreshold: 0.21,
  earConsecutiveFrames: 2,
  drinkDistanceThresholdPx: 60
}

let settings = {}
let detectionActive = false
let modelsLoaded = false
let poseDetector = null
let faceMesh = null

async function setup () {
  settings = await loadSettings()
  await initI18n('zh-CN')
  await loadModels()
  await loadPoseModel()
  await listCameras()
  attachEvents()
  resizeCanvas(640, 480)
  populateSettingsForm()
}

async function loadSettings () {
  let merged = { ...DEFAULTS }
  try {
    if (window.electronAPI && window.electronAPI.getSettings) {
      const stored = await window.electronAPI.getSettings()
      if (stored && Object.keys(stored).length > 0) {
        merged = { ...DEFAULTS, ...stored }
      } else {
        const raw = localStorage.getItem('worklyte.settings')
        if (raw) {
          merged = { ...DEFAULTS, ...JSON.parse(raw) }
          await window.electronAPI.setSettings(merged)
        }
      }
    } else {
      const raw = localStorage.getItem('worklyte.settings')
      if (raw) merged = { ...DEFAULTS, ...JSON.parse(raw) }
    }
  } catch (err) {
    const raw = localStorage.getItem('worklyte.settings')
    if (raw) merged = { ...DEFAULTS, ...JSON.parse(raw) }
  }
  return merged
}

async function saveSettings () {
  try {
    if (window.electronAPI && window.electronAPI.setSettings) {
      await window.electronAPI.setSettings(settings)
    }
  } catch (err) {
    console.warn('settings save failed, fallback to localStorage', err)
  }
  localStorage.setItem('worklyte.settings', JSON.stringify(settings))
}

function populateSettingsForm () {
  if (!settingsForm) return
  const fields = ['blinkTimeoutSec', 'sitTimeoutMin', 'drinkTimeoutMin', 'detectionIntervalMs', 'earThreshold', 'drinkDistanceThresholdPx']
  fields.forEach(name => {
    const input = settingsForm.elements[name]
    if (input) input.value = settings[name]
  })
}

function applySettingsFromForm () {
  if (!settingsForm) return
  settings.blinkTimeoutSec = Number(settingsForm.elements['blinkTimeoutSec'].value)
  settings.sitTimeoutMin = Number(settingsForm.elements['sitTimeoutMin'].value)
  settings.drinkTimeoutMin = Number(settingsForm.elements['drinkTimeoutMin'].value)
  settings.detectionIntervalMs = Number(settingsForm.elements['detectionIntervalMs'].value)
  settings.earThreshold = Number(settingsForm.elements['earThreshold'].value)
  settings.drinkDistanceThresholdPx = Number(settingsForm.elements['drinkDistanceThresholdPx'].value)
}

function openSettingsModal () {
  if (!settingsModal) return
  settingsModal.setAttribute('aria-hidden', 'false')
}

function closeSettingsModal () {
  if (!settingsModal) return
  settingsModal.setAttribute('aria-hidden', 'true')
}

async function loadModels () {
  if (!window.FaceMesh) {
    throw new Error('FaceMesh is not available on window. Ensure MediaPipe FaceMesh script is loaded before renderer.js.')
  }

  faceMesh = new window.FaceMesh({
    locateFile: (file) => {
      return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
    }
  })

  faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
  })

  faceMesh.onResults(onFaceResults)

  await faceMesh.initialize()
  modelsLoaded = true
}

async function loadPoseModel () {
  // Temporarily disable pose detection to avoid TensorFlow conflicts
  poseDetector = null
}

async function listCameras () {
  const cams = await window.electronAPI.listCameras()
  cameraSelect.innerHTML = ''
  cams.forEach(c => {
    const opt = document.createElement('option')
    opt.value = c.deviceId
    opt.textContent = c.label || c.deviceId
    cameraSelect.appendChild(opt)
  })
}

async function startCamera () {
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
    await video.play()
    if (toggleVideo.checked) video.style.display = 'block'
    else video.style.display = 'none'
    startDetectionLoop()
  } catch (err) {
    console.error('Failed to open camera', err)
  }
}

function stopCamera () {
  const stream = video.srcObject
  if (stream) {
    const tracks = stream.getTracks()
    tracks.forEach(t => t.stop())
  }
  video.pause()
  video.srcObject = null
  stopDetectionLoop()
}

function resizeCanvas (w, h) {
  overlay.width = w
  overlay.height = h
}

function attachEvents () {
  btnStart.addEventListener('click', async () => {
    await startCamera()
  })

  btnStop.addEventListener('click', () => {
    stopCamera()
  })

  btnSettings.addEventListener('click', () => {
    populateSettingsForm()
    openSettingsModal()
  })

  btnModalCancel.addEventListener('click', () => {
    closeSettingsModal()
  })

  settingsForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    applySettingsFromForm()
    await saveSettings()
    closeSettingsModal()
  })

  toggleVideo.addEventListener('change', () => {
    if (toggleVideo.checked) video.style.display = 'block'
    else video.style.display = 'none'
  })
}

// detection state
let lastBlinkTime = Date.now()
let lastFaceSeenTime = Date.now()
let blinkFrameCount = 0
let eyeClosedFrameCount = 0
let eyeOpenFrameCount = 0
let isEyesClosed = false
let blinkStartTime = 0
let baselineOpenEAR = 0.28
let baselineClosedEAR = 0.12
let sittingStart = null
let focusStart = null
let totalFocusMsToday = 0
let lastDrinkTime = Date.now()

function onFaceResults(results) {
  if (!results.multiFaceLandmarks || results.multiFaceLandmarks.length === 0) {
    updatePresence(false)
    const now = Date.now()
    if (now - lastFaceSeenTime > 1000) {
      localStorage.setItem('worklyte.lastAbsent', JSON.stringify({ at: now }))
    }
    return
  }

  // 有人
  updatePresence(true)
  lastFaceSeenTime = Date.now()

  console.info('faceMesh result count', results.multiFaceLandmarks ? results.multiFaceLandmarks.length : 0)
  const landmarks = results.multiFaceLandmarks[0]

  // Draw face mesh
  ctx.strokeStyle = 'rgba(0,255,0,0.8)'
  ctx.lineWidth = 1
  for (let i = 0; i < landmarks.length; i++) {
    const x = landmarks[i].x * overlay.width
    const y = landmarks[i].y * overlay.height
    ctx.beginPath()
    ctx.arc(x, y, 1, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Get eye landmarks
  const leftEye = [
    landmarks[33], // left eye outer corner
    landmarks[160], // left eye top
    landmarks[158], // left eye bottom
    landmarks[133], // left eye inner corner
    landmarks[153], // left eye left
    landmarks[144]  // left eye right
  ]

  const rightEye = [
    landmarks[362], // right eye inner corner
    landmarks[385], // right eye top
    landmarks[387], // right eye bottom
    landmarks[263], // right eye outer corner
    landmarks[373], // right eye left
    landmarks[380]  // right eye right
  ]

  // 眨眼检测
  const ear = computeEAR(leftEye, rightEye)
  updateEyeBaseline(ear)
  const earThresh = getDynamicEarThreshold()
  const reopenThresh = earThresh + 0.05
  const closed = isEyesClosed ? ear < reopenThresh : ear < earThresh

  if (closed) {
    eyeClosedFrameCount += 1
    eyeOpenFrameCount = 0
    if (!isEyesClosed) {
      isEyesClosed = true
      blinkStartTime = Date.now()
    }
  } else {
    eyeOpenFrameCount += 1
    if (isEyesClosed && eyeOpenFrameCount >= 2) {
      const duration = Date.now() - blinkStartTime
      isEyesClosed = false
      eyeClosedFrameCount = 0
      if (duration >= 40 && duration < 1400) {
        lastBlinkTime = Date.now()
      }
    }
  }

  updateBlinkStatus()

  // 基于脸框判断是否坐着（占位）
  const faceBox = getFaceBoundingBox(landmarks)
  const isSitting = faceBox.height > overlay.height * 0.25
  updateSitting(isSitting)
}

function startDetectionLoop () {
  if (!modelsLoaded) {
    console.warn('models not loaded yet')
    return
  }
  if (!faceMesh) {
    console.warn('FaceMesh instance is not ready')
    return
  }
  detectionActive = true

  const detectionCallback = async () => {
    if (!detectionActive) return
    if (video.readyState < 2) {
      requestAnimationFrame(detectionCallback)
      return
    }

    ctx.clearRect(0, 0, overlay.width, overlay.height)

    try {
      await faceMesh.send({ image: video })
    } catch (err) {
      console.warn('faceMesh.send error', err)
    }

    // pose detection (MoveNet)
    let poses = []
    if (poseDetector) {
      try {
        poses = await poseDetector.estimatePoses(video, { maxPoses: 1, flipHorizontal: false })
      } catch (err) {
        console.warn('pose detect error', err)
      }
    }

    // Pose-based drinking & improved sitting/standing detection
    if (poses && poses.length > 0) {
      const pose = poses[0]
      renderPose(pose)
      detectDrinking(pose)
      detectSittingByPose(pose)
      detectFocusByPose(pose)
    }

    setTimeout(() => {
      requestAnimationFrame(detectionCallback)
    }, settings.detectionIntervalMs || DEFAULTS.detectionIntervalMs)
  }

  requestAnimationFrame(detectionCallback)
}

function stopDetectionLoop () {
  detectionActive = false
}

function updatePresence (present) {
  statusPresence.textContent = `状态：${present ? '有人' : '无人'}`
  if (!present) {
    const last = localStorage.getItem('worklyte.presence')
    if (!last) {
      localStorage.setItem('worklyte.presence', JSON.stringify({ leftAt: Date.now() }))
    }
  } else {
    localStorage.removeItem('worklyte.presence')
  }
}

function updateBlinkStatus () {
  const sinceBlink = (Date.now() - lastBlinkTime) / 1000
  statusBlink.textContent = `眨眼：${sinceBlink.toFixed(1)}s 已上次`
  if (sinceBlink > (settings.blinkTimeoutSec || DEFAULTS.blinkTimeoutSec)) {
    window.electronAPI.showNotification('Worklyte', '请记得眨眼')
    lastBlinkTime = Date.now()
  }
}

function updateSitting (isSitting) {
  if (isSitting) {
    if (!sittingStart) sittingStart = Date.now()
    const elapsedMin = (Date.now() - sittingStart) / 1000 / 60
    statusSit.textContent = `久坐：${elapsedMin.toFixed(1)} 分钟`
    if (elapsedMin > (settings.sitTimeoutMin || DEFAULTS.sitTimeoutMin)) {
      window.electronAPI.showNotification('Worklyte', '久坐已超时，请活动一下')
      sittingStart = Date.now()
    }
  } else {
    sittingStart = null
    statusSit.textContent = '久坐：未检测'
  }
}

function updateFocus (isFacing) {
  if (isFacing) {
    if (!focusStart) focusStart = Date.now()
    const elapsed = Date.now() - focusStart
    statusFocus.textContent = `注视：${Math.floor(elapsed / 1000)}s`
    totalFocusMsToday += settings.detectionIntervalMs || DEFAULTS.detectionIntervalMs
  } else {
    focusStart = null
    statusFocus.textContent = '注视：未检测'
  }
}

function renderPose (pose) {
  if (!pose.keypoints) return
  ctx.fillStyle = 'rgba(255,0,0,0.8)'
  pose.keypoints.forEach(k => {
    if (k.score > 0.3) {
      ctx.beginPath()
      ctx.arc(k.x, k.y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

// 喝水检测：当手腕靠近鼻子/嘴时视为喝水动作（启发式）
function detectDrinking (pose) {
  const keypoints = pose.keypoints || []
  const nose = keypoints.find(k => k.name === 'nose' || k.part === 'nose')
  const leftWrist = keypoints.find(k => k.name === 'left_wrist' || k.part === 'leftWrist' || k.part === 'leftWrist')
  const rightWrist = keypoints.find(k => k.name === 'right_wrist' || k.part === 'rightWrist' || k.part === 'rightWrist')
  if (!nose) return
  const thresholdPx = settings.drinkDistanceThresholdPx || DEFAULTS.drinkDistanceThresholdPx
  let drank = false
  if (leftWrist && leftWrist.score > 0.3) {
    const d = distance(nose, leftWrist)
    if (d < thresholdPx) drank = true
  }
  if (rightWrist && rightWrist.score > 0.3) {
    const d = distance(nose, rightWrist)
    if (d < thresholdPx) drank = true
  }
  if (drank) {
    lastDrinkTime = Date.now()
    localStorage.setItem('worklyte.lastDrink', JSON.stringify({ at: lastDrinkTime }))
  }
  // 检查未喝水时间
  const sinceDrinkMin = (Date.now() - lastDrinkTime) / 1000 / 60
  if (sinceDrinkMin > (settings.drinkTimeoutMin || DEFAULTS.drinkTimeoutMin)) {
    window.electronAPI.showNotification('Worklyte', '请记得喝水')
    lastDrinkTime = Date.now()
  }
}

// 使用 pose 判断是否坐着（基于 hips/shoulders 的 y 坐标）
function detectSittingByPose (pose) {
  const keypoints = pose.keypoints || []
  const leftHip = keypoints.find(k => k.name === 'left_hip' || k.part === 'leftHip')
  const rightHip = keypoints.find(k => k.name === 'right_hip' || k.part === 'rightHip')
  const leftShoulder = keypoints.find(k => k.name === 'left_shoulder' || k.part === 'leftShoulder')
  const rightShoulder = keypoints.find(k => k.name === 'right_shoulder' || k.part === 'rightShoulder')
  if (!leftHip || !rightHip || !leftShoulder || !rightShoulder) return
  const hipY = (leftHip.y + rightHip.y) / 2
  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2
  // 如果肩膀到臀部垂直距离较小（在画面下方），认为坐着
  const height = overlay.height
  const ratio = (hipY - shoulderY) / height
  const isSitting = ratio < 0.4
  updateSitting(isSitting)
}

// 使用 pose 判断是否注视（启发式：鼻子与两眼连线中间）
function detectFocusByPose (pose) {
  // 尝试从 keypoints 推断头部是否朝向摄像头（占位）
  const keypoints = pose.keypoints || []
  const nose = keypoints.find(k => k.name === 'nose' || k.part === 'nose')
  const leftEye = keypoints.find(k => k.name === 'left_eye' || k.part === 'leftEye')
  const rightEye = keypoints.find(k => k.name === 'right_eye' || k.part === 'rightEye')
  if (!nose || !leftEye || !rightEye) {
    updateFocus(false)
    return
  }
  const eyeCenterX = (leftEye.x + rightEye.x) / 2
  const diff = Math.abs(nose.x - eyeCenterX)
  const isFacing = diff < 30
  updateFocus(isFacing)
}

function getFaceBoundingBox(landmarks) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  landmarks.forEach(point => {
    const x = point.x * overlay.width
    const y = point.y * overlay.height
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  })
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY
  }
}

function eyeAspectRatio (eye) {
  // Convert normalized coordinates to pixel coordinates
  const points = eye.map(p => ({
    x: p.x * overlay.width,
    y: p.y * overlay.height
  }))

  const a = distance(points[1], points[5])
  const b = distance(points[2], points[4])
  const c = distance(points[0], points[3])
  return (a + b) / (2.0 * c)
}

function computeEAR (leftEye, rightEye) {
  const leftEAR = eyeAspectRatio(leftEye)
  const rightEAR = eyeAspectRatio(rightEye)
  return (leftEAR + rightEAR) / 2.0
}

function updateEyeBaseline (ear) {
  if (ear > baselineOpenEAR) {
    baselineOpenEAR = baselineOpenEAR * 0.92 + ear * 0.08
  }
  if (ear < baselineClosedEAR) {
    baselineClosedEAR = baselineClosedEAR * 0.92 + ear * 0.08
  }
}

function getDynamicEarThreshold () {
  const base = settings.earThreshold || DEFAULTS.earThreshold
  const openEar = Math.max(baselineOpenEAR, 0.28)
  const closedEar = Math.min(baselineClosedEAR, 0.10)
  const dynamic = closedEar + (openEar - closedEar) * 0.50
  const threshold = Math.max(0.16, Math.min(0.28, dynamic))
  return Math.min(base, threshold)
}

function distance (p1, p2) {
  if (!p1 || !p2) return 1e6
  const dx = p1.x - p2.x
  const dy = p1.y - p2.y
  return Math.hypot(dx, dy)
}

setup()

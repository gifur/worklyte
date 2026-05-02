import { showOptionsModal } from './ui/optionsModal.js'
import initI18n from './i18n.js'

const video = document.getElementById('video')
const overlay = document.getElementById('overlay')
const ctx = overlay.getContext('2d')
const cameraSelect = document.getElementById('cameraSelect')
const btnStart = document.getElementById('btnStart')
const btnStop = document.getElementById('btnStop')
const toggleVideo = document.getElementById('toggleVideo')
const statusPresence = document.getElementById('statusPresence')
const statusBlink = document.getElementById('statusBlink')
const statusSit = document.getElementById('statusSit')
const statusFocus = document.getElementById('statusFocus')

const DEFAULTS = {
  blinkTimeoutSec: 5,
  sitTimeoutMin: 30,
  drinkTimeoutMin: 10,
  detectionIntervalMs: 300,
  earThreshold: 0.21,
  earConsecutiveFrames: 2,
  drinkDistanceThresholdPx: 60,
  poseModel: 'MoveNet'
}

let settings = loadSettings()
let detectionInterval = null
let modelsLoaded = false
let poseDetector = null

async function setup () {

  await initI18n('zh-CN')
  await loadModels()
  await loadPoseModel()
  await listCameras()
  attachEvents()
  resizeCanvas(640, 480)

  const choice = await showOptionsModal('首次使用，是否允许本地统计（仅本地存储）？', [
    { label: '允许', value: 'allow' },
    { label: '拒绝', value: 'deny' }
  ])
  // 根据选择处理
  if (choice === 'allow') {
    console.log('用户允许本地统计')
  } else {
    console.log('用户拒绝本地统计')
  }
}

function loadSettings () {
  try {
    const raw = localStorage.getItem('worklyte.settings')
    if (!raw) return { ...DEFAULTS }
    return { ...DEFAULTS, ...JSON.parse(raw) }
  } catch (err) {
    return { ...DEFAULTS }
  }
}

function saveSettings () {
  localStorage.setItem('worklyte.settings', JSON.stringify(settings))
}

async function loadModels () {
  const MODEL_URL = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights'
  await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL)
  await faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL)
  modelsLoaded = true
}

async function loadPoseModel () {
  // const tfModule = await import('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js')
  // const poseModule = await import('https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.esm.js')

  // const tf = tfModule
  await tf.setBackend('webgl')
  await tf.ready()

  const posedetection = window.poseDetection
  const detectorConfig = { modelType: 'SinglePose.Lightning' }
  poseDetector = await posedetection.createDetector(posedetection.SupportedModels.MoveNet, detectorConfig)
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
  const deviceId = cameraSelect.value
  const constraints = {
    audio: false,
    video: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      width: 640,
      height: 480
    }
  }
  const stream = await navigator.mediaDevices.getUserMedia(constraints)
  video.srcObject = stream
  await video.play()
  if (toggleVideo.checked) video.style.display = 'block'
  else video.style.display = 'none'
  startDetectionLoop()
}

function stopCamera () {
  const stream = video.srcObject
  if (stream) {
    const tracks = stream.getTracks()
    tracks.forEach(t => t.stop())
  }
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

  toggleVideo.addEventListener('change', () => {
    if (toggleVideo.checked) video.style.display = 'block'
    else video.style.display = 'none'
  })
}

// detection state
let lastBlinkTime = Date.now()
let lastFaceSeenTime = Date.now()
let blinkFrameCount = 0
let sittingStart = null
let focusStart = null
let totalFocusMsToday = 0
let lastDrinkTime = Date.now()

function startDetectionLoop () {
  if (!modelsLoaded || !poseDetector) {
    console.warn('models not loaded yet')
    return
  }
  if (detectionInterval) clearInterval(detectionInterval)
  detectionInterval = setInterval(async () => {
    if (video.readyState < 2) return
    ctx.clearRect(0, 0, overlay.width, overlay.height)

    // face detection + landmarks
    const fdOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 })
    const faceResult = await faceapi.detectSingleFace(video, fdOptions).withFaceLandmarks(true)

    // pose detection (MoveNet)
    let poses = []
    try {
      poses = await poseDetector.estimatePoses(video, { maxPoses: 1, flipHorizontal: false })
    } catch (err) {
      console.warn('pose detect error', err)
    }

    if (!faceResult && (!poses || poses.length === 0)) {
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

    if (faceResult) {
      const dims = { width: overlay.width, height: overlay.height }
      const resized = faceapi.resizeResults(faceResult, dims)
      const box = resized.detection.box
      ctx.strokeStyle = 'rgba(0,255,0,0.8)'
      ctx.lineWidth = 2
      ctx.strokeRect(box.x, box.y, box.width, box.height)

      const landmarks = resized.landmarks
      const leftEye = landmarks.getLeftEye()
      const rightEye = landmarks.getRightEye()

      // 眨眼检测
      const ear = computeEAR(leftEye, rightEye)
      const earThresh = settings.earThreshold || DEFAULTS.earThreshold
      if (ear < earThresh) {
        blinkFrameCount += 1
      } else {
        if (blinkFrameCount >= (settings.earConsecutiveFrames || DEFAULTS.earConsecutiveFrames)) {
          lastBlinkTime = Date.now()
        }
        blinkFrameCount = 0
      }
      updateBlinkStatus()

      // 基于脸框判断是否坐着（占位）
      const isSitting = box.height > overlay.height * 0.25
      updateSitting(isSitting)
    }

    // Pose-based drinking & improved sitting/standing detection
    if (poses && poses.length > 0) {
      const pose = poses[0]
      renderPose(pose)
      detectDrinking(pose)
      detectSittingByPose(pose)
      detectFocusByPose(pose)
    }
  }, settings.detectionIntervalMs || DEFAULTS.detectionIntervalMs)
}

function stopDetectionLoop () {
  if (detectionInterval) {
    clearInterval(detectionInterval)
    detectionInterval = null
  }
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

function averagePoint (pts) {
  const sum = pts.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 })
  return { x: sum.x / pts.length, y: sum.y / pts.length }
}

function eyeAspectRatio (eye) {
  const a = distance(eye[1], eye[5])
  const b = distance(eye[2], eye[4])
  const c = distance(eye[0], eye[3])
  return (a + b) / (2.0 * c)
}

function computeEAR (leftEye, rightEye) {
  const leftEAR = eyeAspectRatio(leftEye)
  const rightEAR = eyeAspectRatio(rightEye)
  return (leftEAR + rightEAR) / 2.0
}

function distance (p1, p2) {
  if (!p1 || !p2) return 1e6
  const dx = p1.x - p2.x
  const dy = p1.y - p2.y
  return Math.hypot(dx, dy)
}

setup()

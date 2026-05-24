import initI18n from './i18n.js'
import * as stats from './lib/stats.js'
import DrinkDetector from './lib/drink-detector.js'
import { evaluateSittingFromPose } from './lib/sitting-detector.js'
import { evaluateFocusFromPose } from './lib/focus-detector.js'
import FocusStateDetector from './lib/focus-state-detector.js'
import { createPresenceStabilizer } from './lib/presence-stabilizer.js'
import { setStoreItemThrottled, flushStoreWrites, setStoreItem, getStoreItem } from './lib/store.js'
import * as faceLock from './lib/face-lock.js'
import { PersonalizedDrinkTemplateDetector, dtwDistance, trimDrinkFeatureSequence } from './lib/drink-template-detector.js'
import { createDiagnosticsUI, getErrorMessage } from './lib/diagnostics-ui.js'
import { createModelManager } from './lib/model-manager.js'

// Logger shim: use exposed electron logger when available, fallback to console
const _log = (typeof window !== 'undefined' && window.logger) ? window.logger : console

const video = document.getElementById('video')
const overlay = document.getElementById('overlay')
const ctx = overlay.getContext('2d')
const cameraSelect = document.getElementById('cameraSelect')
const btnStart = document.getElementById('btnStart')
const btnStop = document.getElementById('btnStop')
const toggleVideo = document.getElementById('toggleVideo')
const toggleOverlay = document.getElementById('toggleOverlay')
const navMain = document.getElementById('navMain')
const navSettings = document.getElementById('navSettings')
const navStats = document.getElementById('navStats')
const navAbout = document.getElementById('navAbout')
const mainPage = document.getElementById('mainPage')
const settingsPage = document.getElementById('settingsPage')
const statsPage = document.getElementById('statsPage')
const aboutPage = document.getElementById('aboutPage')
const settingsForm = document.getElementById('settingsForm')
const registerPrimaryFaceBtn = document.getElementById('registerPrimaryFaceBtn')
const registerPrimaryFaceMainBtn = document.getElementById('registerPrimaryFaceMainBtn')
const clearPrimaryFaceBtn = document.getElementById('clearPrimaryFaceBtn')
const registerCupBtn = document.getElementById('registerCupBtn')
const registerCupMainBtn = document.getElementById('registerCupMainBtn')
const trainDrinkActionMainBtn = document.getElementById('trainDrinkActionMainBtn')
const resetDrinkActionTemplatesBtn = document.getElementById('resetDrinkActionTemplatesBtn')
const cupStatusEl = document.getElementById('cupStatus')
const cupStatusMainEl = document.getElementById('cupStatusMain')
const statusPresence = document.getElementById('statusPresence')
const statusBlink = document.getElementById('statusBlink')
const statusDrink = document.getElementById('statusDrink')
const statusSit = document.getElementById('statusSit')
const statusFocus = document.getElementById('statusFocus')
const diagPresence = document.getElementById('diagPresence')
const diagBlink = document.getElementById('diagBlink')
const diagDrink = document.getElementById('diagDrink')
const diagSit = document.getElementById('diagSit')
const diagFocus = document.getElementById('diagFocus')
const statusWorkTime = document.getElementById('statusWorkTime')
const statusActivity = document.getElementById('statusActivity')
const statusMessage = document.getElementById('statusMessage')
const primaryFaceStatusEl = document.getElementById('primaryFaceStatus')
const drinkTemplateStatusEl = document.getElementById('drinkTemplateStatus')
const modeStatus = document.getElementById('modeStatus')
const toggleModeBtn = document.getElementById('toggleMode')
const delayModeSelect = document.getElementById('delayMode')
const delayButton = document.getElementById('delayButton')

// Stats page elements
const dateRangeInput = document.getElementById('dateRange')
const periodSelect = document.getElementById('periodSelect')
const refreshStatsBtn = document.getElementById('refreshStats')
const resetAllStatsBtn = document.getElementById('resetAllStats')
const blinkRemindersCountEl = document.getElementById('blinkRemindersCount')
const sitRemindersCountEl = document.getElementById('sitRemindersCount')
const drinkRemindersCountEl = document.getElementById('drinkRemindersCount')
const totalWorkTimeEl = document.getElementById('totalWorkTime')
const totalOvertimeEl = document.getElementById('totalOvertime')
const detailsGrid = document.getElementById('detailsGrid')
const statsChartCanvas = document.getElementById('statsLineChart')
const aboutAuthorEl = document.getElementById('aboutAuthor')
const aboutVersionEl = document.getElementById('aboutVersion')
const appVersionEl = document.getElementById('appVersion')
const confirmModal = document.getElementById('confirmModal')
const confirmTitleEl = document.getElementById('confirmTitle')
const confirmMessageEl = document.getElementById('confirmMessage')
const confirmCheckboxLabel = document.getElementById('confirmCheckboxLabel')
const confirmCheckbox = document.getElementById('confirmCheckbox')
const confirmCheckboxText = document.getElementById('confirmCheckboxText')
const confirmActions = document.getElementById('confirmActions')

let confirmResolve = null
let statsChart = null
let hasUnsavedSettingsChanges = false

function updateAutoStartStatus() {
  const statusEl = document.getElementById('autoStartStatus')
  if (!statusEl) return

  // Since we can't easily check the actual registry status from renderer,
  // we'll just indicate that the setting was applied
  if (settings.autoStartOnBoot) {
    statusEl.className = 'status-indicator success'
    statusEl.title = '开机自启动已启用'
  } else {
    statusEl.className = 'status-indicator'
    statusEl.title = '开机自启动已禁用'
  }
}

function showStatusMessage(message, type = 'positive') {
  statusMessage.textContent = message
  statusMessage.classList.remove('positive', 'negative', 'error')
  statusMessage.classList.add(type)
  statusMessage.setAttribute('aria-hidden', 'false')
}

function hideStatusMessage() {
  statusMessage.setAttribute('aria-hidden', 'true')
  statusMessage.classList.remove('positive', 'negative', 'error')
}

function waitForSampleCapture(message, seconds = 3) {
  return new Promise(resolve => {
    let remaining = seconds
    showStatusMessage(`${message} ${remaining} 秒后开始采集...`)
    const intervalId = setInterval(() => {
      remaining -= 1
      if (remaining > 0) {
        showStatusMessage(`${message} ${remaining} 秒后开始采集...`)
      }
    }, 1000)
    setTimeout(() => {
      clearInterval(intervalId)
      hideStatusMessage()
      resolve(true)
    }, seconds * 1000)
  })
}

function showModalDialog({ title = '请确认', message = '', buttons = [], showCheckbox = false, checkboxLabel = '', checkboxChecked = false }) {
  if (!confirmModal || !confirmMessageEl || !confirmTitleEl || !confirmActions) return Promise.resolve({ response: 2, checkboxChecked: false })

  confirmTitleEl.textContent = title
  confirmMessageEl.textContent = message
  confirmActions.innerHTML = ''
  confirmModal.classList.remove('hidden')
  confirmModal.setAttribute('aria-hidden', 'false')

  if (showCheckbox) {
    confirmCheckboxLabel.classList.remove('hidden')
    confirmCheckboxText.textContent = checkboxLabel || '记住我的选择'
    confirmCheckbox.checked = checkboxChecked
  } else {
    confirmCheckboxLabel.classList.add('hidden')
    confirmCheckbox.checked = false
  }

  return new Promise(resolve => {
    confirmResolve = resolve
    buttons.forEach((button, index) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = button.class || 'secondary'
      btn.textContent = button.label
      btn.addEventListener('click', () => {
        closeDialog({ response: index, checkboxChecked: confirmCheckbox.checked })
      })
      confirmActions.appendChild(btn)
    })
  })
}

function closeDialog(result) {
  if (!confirmModal) return
  confirmModal.classList.add('hidden')
  confirmModal.setAttribute('aria-hidden', 'true')
  if (confirmResolve) {
    confirmResolve(result)
    confirmResolve = null
  }
}

function openConfirmDialog(message) {
  return showModalDialog({
    title: '请确认',
    message,
    buttons: [
      { label: '取消', class: 'secondary' },
      { label: '确认', class: 'danger' }
    ],
    showCheckbox: false
  }).then(result => result.response === 1)
}

function openCloseDialog() {
  return showModalDialog({
    title: '关闭 Worklyte',
    message: '选择关闭行为',
    buttons: [
      { label: '关闭程序', class: 'danger' },
      { label: '最小化到托盘', class: 'primary' },
      { label: '取消', class: 'secondary' }
    ],
    showCheckbox: true,
    checkboxLabel: '记住我的选择，下次不再询问',
    checkboxChecked: false
  })
}

function initializeConfirmDialog() {
  if (!confirmModal) return
  confirmModal.querySelector('.confirm-backdrop')?.addEventListener('click', () => closeDialog({ response: 2, checkboxChecked: false }))
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !confirmModal.classList.contains('hidden')) {
      closeDialog({ response: 2, checkboxChecked: false })
    }
  })
}

async function notifyReminder(title, message, type = null, actions = []) {
  const externalActions = actions.map(action => action.label)
  _log.info && _log.info(`[NOTIFY] Showing ${type} reminder: "${title}" - "${message}" with actions:`, externalActions)
  if (window.electronAPI?.showNotification) {
    try {
      const result = await window.electronAPI.showNotification(title, message, { actions: externalActions })
      _log.info && _log.info('[NOTIFY] External notification result:', result)
      if (result?.success && result?.action) {
        _log.info && _log.info('[NOTIFY] External notification result:', result)
        _log.info && _log.info('[NOTIFY] Available actions:', actions.map(a => ({ label: a.label, hasCallback: !!a.callback })))
        const matchedAction = actions.find(a => a.label === result.action)
        if (matchedAction?.callback) {
          _log.info && _log.info('[NOTIFY] Executing action callback for:', result.action)
          try {
            matchedAction.callback()
            _log.info && _log.info('[NOTIFY] Action callback executed successfully')
          } catch (error) {
            _log.error && _log.error('[NOTIFY] Action callback failed:', error)
          }
        } else {
          _log.warn && _log.warn('[NOTIFY] No matching action found for:', result.action, 'available actions:', actions.map(a => a.label))
        }
      } else {
        _log.info && _log.info('[NOTIFY] No action taken by user or notification failed')
      }
    } catch (err) {
      _log.warn && _log.warn('[NOTIFY] External notification failed:', err)
    }
  }

  // Record statistics
  if (type) {
    const today = formatLocalDate(new Date())
    try {
      const stats = await loadDailyStatsForDate(today)
      if (type === 'blink') stats.blinkReminders++
      else if (type === 'sit') stats.sitReminders++
      else if (type === 'drink') stats.drinkReminders++
      await saveDailyStats(today, stats)
      _log.info && _log.info(`[STATS] Recorded ${type} reminder for ${today}, count: ${stats[type + 'Reminders']}`)
    } catch (err) {
      _log.warn && _log.warn('Failed to record reminder stats', err)
    }
  }
}

function resetBlinkTimer() {
  const before = lastBlinkTime
  lastBlinkTime = Date.now()
  _log.info && _log.info(`[BLINK] Reset blink timer: before=${new Date(before).toISOString()}, after=${new Date(lastBlinkTime).toISOString()}`)
  blinkFrameCount = 0
  eyeClosedFrameCount = 0
  eyeOpenFrameCount = 0
  isEyesClosed = false
}

function sendFloatingData() {
  if (!window.electronAPI?.updateFloatingData) return
  const blinkSeconds = currentMode === 'detect' ? (Date.now() - lastBlinkTime) / 1000 : 0
  const sittingMinutes = currentMode === 'detect' && sittingStart ? (Date.now() - sittingStart) / 60000 : 0
  const drinkMinutes = currentMode === 'detect' ? (Date.now() - lastDrinkTime) / 60000 : 0
  const payload = {
    blinkSeconds,
    sittingMinutes,
    drinkMinutes,
    workTime: dailyWorkTime,
    overtime: dailyOvertime,
    mode: currentMode
  }
  //_log.debug && _log.debug('sending floating overlay data', payload)
  window.electronAPI.updateFloatingData(payload)
} 

function updateModeUI() {
  if (!modeStatus || !toggleModeBtn) return
  modeStatus.textContent = currentMode === 'dnd' ? '勿扰' : '检测'
  toggleModeBtn.textContent = currentMode === 'dnd' ? '切换到检测' : '切换到勿扰'
}

async function showPage(pageId) {
  // Check for unsaved settings changes when leaving settings page
  if (settingsPage && settingsPage.classList.contains('active') && hasUnsavedSettingsChanges && pageId !== 'settingsPage') {
    const shouldProceed = await showModalDialog({
      title: '未保存的设置',
      message: '您有未保存的设置更改。切换页面将丢失这些更改。是否继续？',
      buttons: [
        { label: '取消', class: 'secondary' },
        { label: '继续切换', class: 'danger' }
      ],
      showCheckbox: false
    }).then(result => result.response === 1)
    
    if (!shouldProceed) {
      _log.info && _log.info('Page switch cancelled due to unsaved settings changes')
      return
    }
  }

  const pageList = [mainPage, settingsPage, statsPage, aboutPage]
  const navMap = {
    mainPage: navMain,
    settingsPage: navSettings,
    statsPage: navStats,
    aboutPage: navAbout
  }
  pageList.forEach(page => {
    if (!page) return
    page.classList.toggle('active', page.id === pageId)
  })
  Object.entries(navMap).forEach(([page, nav]) => {
    if (!nav) return
    nav.classList.toggle('active', page === pageId)
  })
  _log.info && _log.info(`页面切换到：${pageId}`)
}

function setStatusText(element, text) {
  if (element) {
    element.textContent = text
  }
}

function checkDelayEnd() {
  if (!delayEndTime) return
  if (Date.now() >= delayEndTime) {
  _log.info && _log.info('delay ended, restoring detect mode')
    delayEndTime = null
    clearInterval(delayTimer)
    delayTimer = null
    notifyReminder('Worklyte', '延后结束，恢复检测模式')
    setMode('detect', 'delayEnd')
  }
}

function setMode(mode, reason = '') {
  if (mode === currentMode) {
    if (mode === 'detect' && !detectionActive) {
      _log.info && _log.info('mode remains detect but detection loop was inactive; restoring detection and resetting blink timer')
      resetBlinkTimer()
      startDetectionLoop()
    }
    if (window.electronAPI?.notifyModeUpdate) {
      window.electronAPI.notifyModeUpdate(currentMode)
    }
    return
  }
  currentMode = mode
  updateModeUI()
  _log.info && _log.info(`mode changed to ${mode}${reason ? ` (${reason})` : ''}`)
  if (window.electronAPI?.notifyModeUpdate) {
    window.electronAPI.notifyModeUpdate(currentMode)
  }

  if (mode === 'dnd') {
    stopDetectionLoop()
    resetBlinkTimer()
    setStatusText(statusBlink, '勿扰模式 已暂停')
    setStatusText(statusSit, '勿扰模式 已暂停')
    setStatusText(statusFocus, '勿扰模式 已暂停')
  } else {
    stopDetectionLoop() // Ensure clean state
    _log.info && _log.info('switching to detect mode; resetting blink timer')
    resetBlinkTimer()
    setStatusText(statusBlink, '正在检测...')
    setStatusText(statusSit, '正在检测...')
    setStatusText(statusFocus, '正在检测...')
    startDetectionLoop()
  }
  sendFloatingData()
}

function applyDelay(minutesOrMidnight) {
  let label = ''
  let delayMs = 0
  if (minutesOrMidnight === 'midnight') {
    const now = new Date()
    const nextMidnight = new Date(now)
    nextMidnight.setDate(now.getDate() + 1)
    nextMidnight.setHours(0, 0, 0, 0)
    delayMs = nextMidnight.getTime() - now.getTime()
    label = '第二天'
  } else {
    const minutes = Number(minutesOrMidnight) || 0
    delayMs = minutes * 60000
    label = `${minutes} 分钟`
  }
  _log.info && _log.info(`delay mode enabled for ${label}`)
  delayEndTime = Date.now() + delayMs
  if (delayTimer) {
    clearInterval(delayTimer)
  }
  delayTimer = setInterval(checkDelayEnd, 10000)
  setMode('dnd', 'delay')
  notifyReminder('Worklyte', `已延后检测 ${label}`)
}

const DEFAULTS = {
  blinkTimeoutSec: 30,
  sitTimeoutMin: 30,
  sitFaceHeightRatioThreshold: 0.25,
  focusPixelThreshold: 30,
  yawThresholdDeg: 15,
  focusConfirmFrames: 3,
  drinkTimeoutMin: 10,
  workTimeMorningStart: '09:00',
  workTimeMorningEnd: '12:00',
  workTimeAfternoonStart: '14:00',
  workTimeAfternoonEnd: '17:30',
  detectionIntervalMs: 100,
  poseDetectionFrameStride: 2,
  objectDetectionFrameStride: 3,
  earThreshold: 0.21,
  primaryMatchThreshold: 0.6,
  earConsecutiveFrames: 2,
  drinkDistanceThresholdPx: 60,
  drinkDistanceRatio: 0.75,
  drinkScoreThreshold: 3,
  wristScoreThreshold: 0.35,
  drinkApproachRatio: 0.03,
  drinkGestureTimeoutMs: 2500,
  drinkAtMouthFrames: 2,
  drinkMotionDiffThreshold: 18,
  drinkMotionMinChangedRatio: 0.08,
  drinkMotionMinNonSkinRatio: 0.18,
  drinkHandRoiRatio: 1.25,
  drinkMouthOcclusionNonSkinRatio: 0.38,
  drinkMouthOcclusionRoiWidthRatio: 0.72,
  drinkMouthOcclusionRoiHeightRatio: 0.34,
  drinkTemplateWindowFrames: 30,
  drinkTemplateMinFrames: 8,
  drinkTemplateThreshold: 0.36,
  drinkNegativeTemplateThreshold: 0.42,
  drinkTemplateSimilarityThreshold: 0.18,
  drinkTrainingPrepareMs: 3000,
  drinkTrainingDurationMs: 10000,
  drinkSampleCount: 3,
  cupMatchThreshold: 0.25,
  objectScoreThreshold: 0.6,
  objectFallbackScoreThreshold: 0.2,
  objectFaceProximityRatio: 0.35,
  objectToHandDistanceRatio: 0.35,
  objectOverlapThreshold: 0.4,
  mouthProximityRatio: 0.14,
  showFloatingBall: true,
  showFloatingBallOnMain: false,
  mode: 'detect',
  autoStartOnBoot: false,
  startMinimized: false,
  closeAction: 'ask',
  dontAskCloseAction: false,
  eyeBasedBlinkDetection: false,
  presenceStateStabilization: false,
  enable3dEarWeighting: false
}

let settings = {}
let currentMode = 'detect'
let delayEndTime = null
let delayTimer = null
let detectionActive = false
let detectionTimerId = null
let modelsLoaded = false
let poseDetector = null
let poseDetectorUnavailable = false
let faceMesh = null
let holistic = null
let holisticUnavailable = false
let objectDetector = null
let currentFaceLandmarks = null
let currentHolisticResults = null
let currentObjectDetections = []
let lastPoseResults = null
let savedCupDescriptors = []
let drinkActionTemplates = []
let detectionFrameIndex = 0
let objectDetectorUnavailable = false
const descriptorCanvas = document.createElement('canvas')
const descriptorCtx = descriptorCanvas.getContext('2d', { willReadFrequently: true })
const motionSampleCanvas = document.createElement('canvas')
const motionSampleCtx = motionSampleCanvas.getContext('2d', { willReadFrequently: true })
const appearanceSampleCanvas = document.createElement('canvas')
const appearanceSampleCtx = appearanceSampleCanvas.getContext('2d', { willReadFrequently: true })

const diagnosticsUI = createDiagnosticsUI({
  diagnosticEls: {
    presence: diagPresence,
    blink: diagBlink,
    drink: diagDrink,
    sit: diagSit,
    focus: diagFocus
  },
  statusEls: {
    presence: statusPresence,
    blink: statusBlink,
    drink: statusDrink,
    sit: statusSit,
    focus: statusFocus
  }
})

const setDiagnosticStatus = diagnosticsUI.setStatus
const modelManager = createModelManager({
  win: window,
  log: _log,
  setDiagnosticStatus,
  onFaceResults,
  onHolisticResults: (results) => {
    currentHolisticResults = results
  }
})

function syncModelState() {
  modelsLoaded = modelManager.state.modelsLoaded
  faceMesh = modelManager.state.faceMesh
  poseDetector = modelManager.state.poseDetector
  poseDetectorUnavailable = modelManager.state.poseUnavailable
  holistic = modelManager.state.holistic
  holisticUnavailable = modelManager.state.holisticUnavailable
  objectDetector = modelManager.state.objectDetector
  objectDetectorUnavailable = modelManager.state.objectUnavailable
}

async function loadSettings () {
  let merged = { ...DEFAULTS }
  try {
    if (window.electronAPI && window.electronAPI.getSettings) {
      const stored = await window.electronAPI.getSettings()
      if (stored && Object.keys(stored).length > 0) {
        merged = { ...DEFAULTS, ...stored }
      } else {
        // No stored settings in main process; keep defaults
      }
    } else {
      // No electronAPI available; keep defaults
    }
  } catch (err) {
    _log.warn && _log.warn('Failed to load settings from main store', err)
  }
  return merged
}

async function saveSettings () {
  try {
    settings.mode = currentMode
    if (window.electronAPI && window.electronAPI.setSettings) {
      await window.electronAPI.setSettings(settings)
    }
    // Update auto-start status indicator
    updateAutoStartStatus()
    hasUnsavedSettingsChanges = false
    _log.info && _log.info('Settings saved successfully')
  } catch (err) {
    _log.warn && _log.warn('settings save failed, fallback to localStorage', err)
  }
}

async function loadDailyStats() {
  try {
    const r = await stats.loadDailyStats()
    if (r.work != null) dailyWorkTime = r.work
    if (r.overtime != null) dailyOvertime = r.overtime
    if (r.lastDate) lastDate = r.lastDate
  } catch (err) {
    _log.warn && _log.warn('Failed to load daily stats', err)
  }
}

// Statistics data management
async function saveDailyStats(date, statsObj) {
  try {
    await stats.saveDailyStats(date, statsObj)
  } catch (err) {
    _log.warn && _log.warn('Failed to save daily stats', err)
  }
}

async function loadDailyStatsForDate(date) {
  return await stats.loadDailyStatsForDate(date)
}

function formatLocalDate(date) {
  return stats.formatLocalDate(date)
}

async function getStatsForPeriod(startDate, endDate) {
  return await stats.getStatsForPeriod(startDate, endDate)
}

function getWeekRange(date) {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1) // Adjust for Sunday
  const start = new Date(d.setDate(diff))
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function getMonthRange(date) {
  const d = new Date(date)
  const start = new Date(d.getFullYear(), d.getMonth(), 1)
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function getQuarterRange(date) {
  const d = new Date(date)
  const quarter = Math.floor(d.getMonth() / 3)
  const start = new Date(d.getFullYear(), quarter * 3, 1)
  const end = new Date(d.getFullYear(), (quarter + 1) * 3, 0)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function getYearRange(date) {
  const d = new Date(date)
  const start = new Date(d.getFullYear(), 0, 1)
  const end = new Date(d.getFullYear(), 11, 31)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function formatDuration(value, unit) {
  if (value == null || value === '' || Number.isNaN(Number(value))) return '—'
  const seconds = unit === 'm'
    ? Number(value) * 60
    : unit === 'h'
      ? Number(value) * 3600
      : Number(value)
  const totalSeconds = Math.max(0, Math.round(seconds))

  if (totalSeconds < 60) {
    return formatSeconds(totalSeconds)
  }

  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const secondsRemainder = totalSeconds % 60

  const parts = []
  if (days) parts.push(`${days}天`)
  if (days || hours) {
    if (hours) parts.push(`${hours}时`)
  }
  if (days || hours || minutes) {
    if (minutes) parts.push(`${minutes}分`)
  }
  if (secondsRemainder || parts.length === 0) {
    if (secondsRemainder) parts.push(formatSeconds(secondsRemainder))
  }

  return parts.join('')
}

function formatSeconds(secondsValue) {
  return `${Math.round(secondsValue)}秒`
}

function updateStatsDisplay(stats) {
  if (blinkRemindersCountEl) blinkRemindersCountEl.textContent = stats.blinkReminders
  if (sitRemindersCountEl) sitRemindersCountEl.textContent = stats.sitReminders
  if (drinkRemindersCountEl) drinkRemindersCountEl.textContent = stats.drinkReminders
  if (totalWorkTimeEl) totalWorkTimeEl.textContent = formatDuration(stats.workTime, 'm')
  if (totalOvertimeEl) totalOvertimeEl.textContent = formatDuration(stats.overtime, 'm')
}

function initStatsChart() {
  if (!statsChartCanvas) return
  if (!window.Chart) {
    _log.warn && _log.warn('Chart.js is not loaded, chart will not be displayed')
    return
  }
  const ctx = statsChartCanvas.getContext('2d')
  statsChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: '眨眼提醒',
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37,99,235,0.2)',
          tension: 0.2,
          borderWidth: 2,
          data: []
        },
        {
          label: '久坐提醒',
          borderColor: '#10b981',
          backgroundColor: 'rgba(16,185,129,0.2)',
          tension: 0.2,
          borderWidth: 2,
          data: []
        },
        {
          label: '喝水提醒',
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245,158,11,0.2)',
          tension: 0.2,
          borderWidth: 2,
          data: []
        },
        {
          label: '工作时长',
          borderColor: '#8b5cf6',
          backgroundColor: 'rgba(139,92,246,0.2)',
          tension: 0.2,
          borderWidth: 2,
          data: []
        },
        {
          label: '加班时长',
          borderColor: '#ef4444',
          backgroundColor: 'rgba(239,68,68,0.2)',
          tension: 0.2,
          borderWidth: 2,
          data: []
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top'
        },
        tooltip: {
          mode: 'index',
          intersect: false
        }
      },
      scales: {
        x: {
          title: {
            display: true,
            text: '日期'
          }
        },
        y: {
          title: {
            display: true,
            text: '数值'
          },
          beginAtZero: true
        }
      }
    }
  })
}

// Ensure pending store writes are flushed when the renderer unloads
window.addEventListener('beforeunload', () => {
  try {
    flushStoreWrites()
  } catch (e) {
    // ignore
  }
})

async function updateStatsChart(startDate, endDate) {
  if (!statsChart) return
  const labels = []
  const blinkRemindersData = []
  const sitRemindersData = []
  const drinkRemindersData = []
  const workTimeData = []
  const overtimeData = []

  const current = new Date(startDate)
  const end = new Date(endDate)

  while (current <= end) {
    const dateStr = formatLocalDate(current)
    labels.push(dateStr)
    // load stats asynchronously from store
    const stats = await loadDailyStatsForDate(dateStr)
    blinkRemindersData.push(stats.blinkReminders || 0)
    sitRemindersData.push(stats.sitReminders || 0)
    drinkRemindersData.push(stats.drinkReminders || 0)
    workTimeData.push(stats.workTime || 0)
    overtimeData.push(stats.overtime || 0)
    current.setDate(current.getDate() + 1)
  }

  statsChart.data.labels = labels
  statsChart.data.datasets[0].data = blinkRemindersData
  statsChart.data.datasets[1].data = sitRemindersData
  statsChart.data.datasets[2].data = drinkRemindersData
  statsChart.data.datasets[3].data = workTimeData
  statsChart.data.datasets[4].data = overtimeData
  statsChart.update()
  _log.info && _log.info(`Updated stats chart for ${formatLocalDate(startDate)} - ${formatLocalDate(endDate)}`)
}


function loadPackageInfo() {
  if (!window.electronAPI?.getPackageInfo) return
  window.electronAPI.getPackageInfo().then(info => {
    if (info) {
      if (aboutAuthorEl) aboutAuthorEl.textContent = info.author || '未知'
      if (aboutVersionEl) aboutVersionEl.textContent = info.version || '1.0.0'
      if (appVersionEl) appVersionEl.textContent = info.version || '1.0.0'
      _log.info && _log.info('Loaded package info:', info)
    }
  }).catch(err => {
    _log.warn && _log.warn('Failed to load package info', err)
  })
}

async function refreshStats() {
  let selectedDates = []
  if (dateRangeInput && dateRangeInput._flatpickr && dateRangeInput._flatpickr.selectedDates) {
    selectedDates = dateRangeInput._flatpickr.selectedDates
  }
  if (selectedDates.length === 0) {
    // Default to today
    selectedDates.push(new Date())
  }

  _log.info && _log.info('Selected date object for stats range:', selectedDates[0], 'local string:', formatLocalDate(selectedDates[0]))
  const period = periodSelect ? periodSelect.value : 'day'
  let startDate, endDate

  if (period === 'day') {
    startDate = new Date(selectedDates[0])
    startDate.setHours(0, 0, 0, 0)
    endDate = new Date(selectedDates[0])
    endDate.setHours(23, 59, 59, 999)
  } else if (period === 'week') {
    const range = getWeekRange(selectedDates[0])
    startDate = range.start
    endDate = range.end
  } else if (period === 'month') {
    const range = getMonthRange(selectedDates[0])
    startDate = range.start
    endDate = range.end
  } else if (period === 'quarter') {
    const range = getQuarterRange(selectedDates[0])
    startDate = range.start
    endDate = range.end
  } else if (period === 'year') {
    const range = getYearRange(selectedDates[0])
    startDate = range.start
    endDate = range.end
  }

  const stats = await getStatsForPeriod(startDate, endDate)
  updateStatsDisplay(stats)
  await renderStatsDetails(startDate, endDate, period)
  await updateStatsChart(startDate, endDate)
  _log.info && _log.info(`Refreshed stats for period ${period}:`, stats)
}

async function renderStatsDetails(startDate, endDate, period) {
  if (!detailsGrid) {
    _log.warn && _log.warn('detailsGrid element not found, cannot render details')
    return
  }

  const cells = []
  const weekdays = ['一', '二', '三', '四', '五', '六', '日']
  cells.push(...weekdays.map(day => `<div class="detail-weekday">${day}</div>`))

  const current = new Date(startDate)
  const end = new Date(endDate)
  const isMonthView = period === 'month'

  if (isMonthView) {
    const firstDay = new Date(startDate)
    const offset = (firstDay.getDay() + 6) % 7
    for (let i = 0; i < offset; i += 1) {
      cells.push('<div class="detail-card placeholder"></div>')
    }
  } else {
    const offset = (new Date(startDate).getDay() + 6) % 7
    for (let i = 0; i < offset; i += 1) {
      cells.push('<div class="detail-card placeholder"></div>')
    }
  }

  let renderedDays = 0
  while (current <= end) {
    const dateStr = formatLocalDate(current)
    const stats = await loadDailyStatsForDate(dateStr)
    const details = []

    if (stats.blinkReminders) details.push(`<span class="detail-badge">眨眼 ${stats.blinkReminders}</span>`)
    if (stats.sitReminders) details.push(`<span class="detail-badge">久坐 ${stats.sitReminders}</span>`)
    if (stats.drinkReminders) details.push(`<span class="detail-badge">喝水 ${stats.drinkReminders}</span>`)
    if (stats.workTime) details.push(`<span class="detail-badge">工作 ${stats.workTime.toFixed(0)}m</span>`)
    if (stats.overtime) details.push(`<span class="detail-badge">加班 ${stats.overtime.toFixed(0)}m</span>`)

    cells.push(`
      <article class="detail-card${details.length === 0 ? ' empty-day' : ''}">
        <div class="detail-date">${dateStr}</div>
        <div class="detail-items">
          ${details.join('')}
        </div>
      </article>
    `)

    renderedDays += 1
    current.setDate(current.getDate() + 1)
  }

  const remainder = (7 - (cells.length % 7)) % 7
  for (let i = 0; i < remainder; i += 1) {
    cells.push('<div class="detail-card placeholder"></div>')
  }

  detailsGrid.innerHTML = cells.join('')
  _log.info && _log.info(`Rendered stats calendar for ${formatLocalDate(startDate)} - ${formatLocalDate(endDate)} with ${renderedDays} day blocks`)  
}

async function resetAllStats() {
  const confirmed = await openConfirmDialog('确定要重置所有统计数据吗？此操作不可撤销。')
  if (!confirmed) return
  try {
    const ok = await stats.resetAllStats()
    if (ok) {
      dailyWorkTime = 0
      dailyOvertime = 0
      await refreshStats()
      _log.info && _log.info('All statistics data has been reset')
    } else {
      _log.error && _log.error('stats.resetAllStats returned false')
    }
  } catch (err) {
    _log.error && _log.error('Failed to reset stats', err)
  }
}

function initStatsPage() {
  if (!dateRangeInput || !periodSelect) return

  // Initialize flatpickr
  if (window.flatpickr) {
    window.flatpickr(dateRangeInput, {
      mode: 'single',
      dateFormat: 'Y-m-d',
      defaultDate: new Date(),
      locale: {
        firstDayOfWeek: 1, // Monday
        weekdays: {
          shorthand: ['日', '一', '二', '三', '四', '五', '六'],
          longhand: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
        },
        months: {
          shorthand: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
          longhand: ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
        }
      }
    })
  } else {
    _log.warn && _log.warn('Flatpickr not loaded, date picker will not be available')
  }

  // Event listeners
  if (periodSelect) {
    periodSelect.addEventListener('change', refreshStats)
  }
  if (refreshStatsBtn) {
    refreshStatsBtn.addEventListener('click', refreshStats)
  }
  if (resetAllStatsBtn) {
    resetAllStatsBtn.addEventListener('click', resetAllStats)
  }
  if (dateRangeInput) {
    dateRangeInput.addEventListener('change', refreshStats)
  }

  initStatsChart()
  // Initial refresh
  refreshStats()
}

function applySettingsFromForm () {
  if (!settingsForm) return
  settings.blinkTimeoutSec = Number(settingsForm.elements['blinkTimeoutSec'].value)
  settings.sitTimeoutMin = Number(settingsForm.elements['sitTimeoutMin'].value)
  settings.sitFaceHeightRatioThreshold = Number(settingsForm.elements['sitFaceHeightRatioThreshold'].value)
  settings.workTimeMorningStart = settingsForm.elements['workTimeMorningStart'].value || DEFAULTS.workTimeMorningStart
  settings.workTimeMorningEnd = settingsForm.elements['workTimeMorningEnd'].value || DEFAULTS.workTimeMorningEnd
  settings.workTimeAfternoonStart = settingsForm.elements['workTimeAfternoonStart'].value || DEFAULTS.workTimeAfternoonStart
  settings.workTimeAfternoonEnd = settingsForm.elements['workTimeAfternoonEnd'].value || DEFAULTS.workTimeAfternoonEnd
  settings.drinkTimeoutMin = Number(settingsForm.elements['drinkTimeoutMin'].value)
  settings.detectionIntervalMs = Number(settingsForm.elements['detectionIntervalMs'].value)
  settings.earThreshold = Number(settingsForm.elements['earThreshold'].value)
  settings.drinkDistanceThresholdPx = Number(settingsForm.elements['drinkDistanceThresholdPx'].value)
  settings.focusPixelThreshold = Number(settingsForm.elements['focusPixelThreshold']?.value || settings.focusPixelThreshold)
  settings.yawThresholdDeg = Number(settingsForm.elements['yawThresholdDeg']?.value || settings.yawThresholdDeg)
  settings.focusConfirmFrames = Number(settingsForm.elements['focusConfirmFrames']?.value || settings.focusConfirmFrames)
  settings.primaryMatchThreshold = Number(settingsForm.elements['primaryMatchThreshold']?.value || settings.primaryMatchThreshold)
  settings.showFloatingBall = settingsForm.elements['showFloatingBall'].checked
  settings.showFloatingBallOnMain = settingsForm.elements['showFloatingBallOnMain'].checked
  settings.eyeBasedBlinkDetection = settingsForm.elements['eyeBasedBlinkDetection'].checked
  settings.presenceStateStabilization = settingsForm.elements['presenceStateStabilization'].checked
  settings.enable3dEarWeighting = settingsForm.elements['enable3dEarWeighting'].checked
  settings.autoStartOnBoot = settingsForm.elements['autoStartOnBoot'].checked
  settings.startMinimized = settingsForm.elements['startMinimized'].checked
  settings.closeAction = settingsForm.elements['closeAction']?.value || 'ask'
  settings.dontAskCloseAction = settings.closeAction !== 'ask'
}

function populateSettingsForm () {
  if (!settingsForm) return
  settingsForm.elements['blinkTimeoutSec'].value = settings.blinkTimeoutSec
  settingsForm.elements['sitTimeoutMin'].value = settings.sitTimeoutMin
  settingsForm.elements['sitFaceHeightRatioThreshold'].value = settings.sitFaceHeightRatioThreshold
  settingsForm.elements['workTimeMorningStart'].value = settings.workTimeMorningStart
  settingsForm.elements['workTimeMorningEnd'].value = settings.workTimeMorningEnd
  settingsForm.elements['workTimeAfternoonStart'].value = settings.workTimeAfternoonStart
  settingsForm.elements['workTimeAfternoonEnd'].value = settings.workTimeAfternoonEnd

  settingsForm.elements['drinkTimeoutMin'].value = settings.drinkTimeoutMin
  settingsForm.elements['detectionIntervalMs'].value = settings.detectionIntervalMs
  settingsForm.elements['earThreshold'].value = settings.earThreshold
  settingsForm.elements['drinkDistanceThresholdPx'].value = settings.drinkDistanceThresholdPx
  if (settingsForm.elements['focusPixelThreshold']) settingsForm.elements['focusPixelThreshold'].value = settings.focusPixelThreshold
  if (settingsForm.elements['yawThresholdDeg']) settingsForm.elements['yawThresholdDeg'].value = settings.yawThresholdDeg
  if (settingsForm.elements['focusConfirmFrames']) settingsForm.elements['focusConfirmFrames'].value = settings.focusConfirmFrames
  if (settingsForm.elements['primaryMatchThreshold']) settingsForm.elements['primaryMatchThreshold'].value = settings.primaryMatchThreshold || PRIMARY_DEFAULT_THRESHOLD
  settingsForm.elements['showFloatingBall'].checked = !!settings.showFloatingBall
  settingsForm.elements['showFloatingBallOnMain'].checked = !!settings.showFloatingBallOnMain
  settingsForm.elements['eyeBasedBlinkDetection'].checked = !!settings.eyeBasedBlinkDetection
  settingsForm.elements['presenceStateStabilization'].checked = !!settings.presenceStateStabilization
  settingsForm.elements['enable3dEarWeighting'].checked = !!settings.enable3dEarWeighting
  settingsForm.elements['autoStartOnBoot'].checked = !!settings.autoStartOnBoot
  settingsForm.elements['startMinimized'].checked = !!settings.startMinimized
  if (settingsForm.elements['closeAction']) {
    const selected = settings.closeAction || 'ask'
    Array.from(settingsForm.elements['closeAction']).forEach(radio => {
      if (radio.value === selected) radio.checked = true
    })
  }
  // Reset unsaved changes flag when populating form
  hasUnsavedSettingsChanges = false
}

function updatePrimaryStatusUI() {
  if (!primaryFace) {
    if (primaryFaceStatusEl) primaryFaceStatusEl.textContent = '未预设当前用户'
    primaryLockEnabled = false
  } else {
    const at = primaryFace.meta && primaryFace.meta.createdAt ? primaryFace.meta.createdAt : ''
    if (primaryFaceStatusEl) primaryFaceStatusEl.textContent = `已预设当前用户 ${at}`
    primaryLockEnabled = true
  }
}

async function loadPrimaryFaceFromStore() {
  try {
    const pf = await faceLock.getPrimaryFace()
    primaryFace = pf
    updatePrimaryStatusUI()
  } catch (err) {
    _log.warn && _log.warn('Failed to load primary face from store', err)
    primaryFace = null
    updatePrimaryStatusUI()
  }
}

// Add change event listener to settings form
if (settingsForm) {
  settingsForm.addEventListener('change', () => {
    hasUnsavedSettingsChanges = true
    _log.info && _log.info('Settings form changed, unsaved changes detected')
  })
}

async function loadModels () {
  const result = await modelManager.loadFaceMesh()
  syncModelState()
  return result
}

async function ensureObjectDetectorLoaded () {
  const result = await modelManager.ensureObjectDetectorLoaded()
  syncModelState()
  return result
}

async function ensurePoseModelLoaded () {
  const result = await modelManager.ensurePoseModelLoaded()
  syncModelState()
  return result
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
  return cams
}

async function autoStartCamera () {
  showStatusMessage('初始化中……')
  let opened = false
  let cams = []

  try {
    cams = await listCameras()
  } catch (err) {
    console.warn('listCameras failed', err)
  }

  try {
    if (cams.length === 0) {
      notifyReminder('Worklyte', '未识别到摄像头，请接入摄像头')
      return false
    }

    for (let i = 0; i < cams.length; i++) {
      cameraSelect.value = cams[i].deviceId
      try {
        await startCamera()
        opened = true
        return true
      } catch (err) {
        console.warn(`Failed to open camera ${cams[i].label}`, err)
      }
    }

    notifyReminder('Worklyte', '所有摄像头打开失败，请检测设备')
    return false
  } finally {
    hideStatusMessage()
  }
}

async function ensureVideoPlaying () {
  if (!video.srcObject) return false
  if (video.paused) {
    video.muted = true
    video.setAttribute('playsinline', '')
    video.setAttribute('autoplay', '')
    try {
      await video.play()
      console.info('video playback restored')
      return true
    } catch (err) {
      console.warn('ensureVideoPlaying: video.play failed', err)
      return false
    }
  }
  return true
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
    video.muted = true
    video.setAttribute('playsinline', '')
    video.setAttribute('autoplay', '')
    await video.play()
    setDiagnosticStatus('camera', 'ready', '摄像头已启动')
    if (toggleVideo.checked) video.style.display = 'block'
    else video.style.display = 'none'
    if (currentMode === 'detect') {
      startDetectionLoop()
      void ensurePoseModelLoaded()
      if (drinkActionTemplates.length > 0 || drinkTrainingActive) void ensureHolisticModelLoaded()
      if (savedCupDescriptors.length > 0) void ensureObjectDetectorLoaded()
    }
  } catch (err) {
    setDiagnosticStatus('camera', 'unavailable', `摄像头不可用：${getErrorMessage(err)}`)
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
  setDiagnosticStatus('camera', 'unknown', '摄像头已关闭')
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

  if (navMain) {
    navMain.addEventListener('click', () => {
      showPage('mainPage')
    })
  }
  if (navSettings) {
    navSettings.addEventListener('click', () => {
      populateSettingsForm()
      showPage('settingsPage')
    })
  }
  if (navStats) {
    navStats.addEventListener('click', () => {
      showPage('statsPage')
    })
  }
  if (navAbout) {
    navAbout.addEventListener('click', () => {
      showPage('aboutPage')
    })
  }

  settingsForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    applySettingsFromForm()
    await saveSettings()
    // apply focus confirm frames dynamically
    try {
      if (focusStateDetector && settings.focusConfirmFrames) focusStateDetector.setConfirmFrames(settings.focusConfirmFrames)
    } catch (err) {
      _log.warn && _log.warn('Failed to update focusStateDetector confirmFrames', err)
    }
    showStatusMessage('设置已保存')
    setTimeout(hideStatusMessage, 1800)
  })

  const restoreDefaultsBtn = document.getElementById('restoreDefaults')
  if (restoreDefaultsBtn) {
    restoreDefaultsBtn.addEventListener('click', async () => {
      const confirmed = await openConfirmDialog('确定要还原所有设置到默认值吗？此操作不可撤销。')
      if (confirmed) {
        console.log('User confirmed restoring settings to defaults')
        const newSettings = await window.electronAPI.resetSettings()
        console.log('Reset settings returned:', newSettings)
        settings = newSettings
        console.log('Settings object updated to:', settings)
        populateSettingsForm()
        updateAutoStartStatus()
        updateModeUI()
        showStatusMessage('已还原到默认设置')
        setTimeout(hideStatusMessage, 1800)
        console.log('Settings restored to defaults, UI updated')
      } else {
        console.log('User cancelled restoring settings to defaults')
      }
    })
  }

  toggleVideo.addEventListener('change', () => {
    if (toggleVideo.checked) video.style.display = 'block'
    else video.style.display = 'none'
  })

  if (toggleOverlay) {
    toggleOverlay.addEventListener('change', () => {
      showStatusMessage(toggleOverlay.checked ? '已显示捕获轮廓' : '已隐藏捕获轮廓')
      setTimeout(hideStatusMessage, 1400)
    })
  }

  if (toggleModeBtn) {
    toggleModeBtn.addEventListener('click', () => {
      setMode(currentMode === 'dnd' ? 'detect' : 'dnd', 'manual')
    })
  }

  async function registerPrimaryFaceAction() {
    const confirmed = await showModalDialog({
      title: '预设使用用户',
      message: '请坐正对摄像头并点击“拍照注册”。后续所有检测将以该照片为基准（数据仅在本地存储）。继续？',
      buttons: [
        { label: '取消', class: 'secondary' },
        { label: '拍照', class: 'primary' }
      ],
      showCheckbox: false
    }).then(r => r.response === 1)

    if (!confirmed) return

    if (!currentFaceLandmarks) {
      showStatusMessage('未检测到面部，请先开启摄像头并正对摄像头')
      setTimeout(hideStatusMessage, 1800)
      return
    }
    try {
      const desc = faceLock.createDescriptorFromLandmarks(currentFaceLandmarks, overlay)
      await faceLock.savePrimaryFace(desc)
      primaryFace = await faceLock.getPrimaryFace()
      updatePrimaryStatusUI()
      showStatusMessage('使用用户已注册')
      setTimeout(hideStatusMessage, 1800)
    } catch (err) {
      _log.warn && _log.warn('Failed to register primary face', err)
      showStatusMessage('注册失败，请重试')
      setTimeout(hideStatusMessage, 1800)
    }
  }

  if (registerPrimaryFaceBtn) registerPrimaryFaceBtn.addEventListener('click', registerPrimaryFaceAction)
  if (registerPrimaryFaceMainBtn) registerPrimaryFaceMainBtn.addEventListener('click', managePrimaryFaceAction)
  if (registerCupBtn) registerCupBtn.addEventListener('click', registerCupSample)
  if (registerCupMainBtn) registerCupMainBtn.addEventListener('click', registerCupSample)
  if (trainDrinkActionMainBtn) trainDrinkActionMainBtn.addEventListener('click', trainDrinkActionTemplate)
  if (resetDrinkActionTemplatesBtn) resetDrinkActionTemplatesBtn.addEventListener('click', clearDrinkActionTemplates)

  async function managePrimaryFaceAction() {
    const result = await showModalDialog({
      title: '管理当前使用用户',
      message: '请选择操作：',
      buttons: [
        { label: '取消', class: 'secondary' },
        { label: '拍摄', class: 'primary' },
        { label: '重置', class: 'danger' }
      ],
      showCheckbox: false
    })

    if (result.response === 1) {
      // register
      await registerPrimaryFaceAction()
      return
    }

    if (result.response === 2) {
      const confirmed = await openConfirmDialog('确定要重置当前的使用用户吗？此操作将删除本地存储的人脸描述数据')
      if (!confirmed) return
      try {
        const ok = await faceLock.clearPrimaryFace()
        if (ok) {
          primaryFace = null
          updatePrimaryStatusUI()
          showStatusMessage('已重置使用用户')
          setTimeout(hideStatusMessage, 1500)
        } else {
          showStatusMessage('重置失败')
          setTimeout(hideStatusMessage, 1500)
        }
      } catch (err) {
        _log.warn && _log.warn('Failed to clear primary face', err)
        showStatusMessage('重置失败')
        setTimeout(hideStatusMessage, 1500)
      }
    }
  }

  if (delayButton && delayModeSelect) {
    delayButton.addEventListener('click', () => {
      const minutes = Number(delayModeSelect.value)
      if (Number.isFinite(minutes) && minutes > 0) {
        applyDelay(minutes)
      }
    })
  }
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
let eyesDetected = false
let lastEyesDetectedTime = Date.now()
let sittingStart = null
let sitReminderActive = false
let lastSitReminderAt = null
let lastPoseSitting = null
let focusStart = null
let totalFocusMsToday = 0
let lastDrinkTime = Date.now()
let drinkDetector = new DrinkDetector({ confirmFrames: 3, cooldownMs: 20 * 1000 })
// retain previous wrist positions for simple motion/approach detection
let prevLeftWrist = null
let prevRightWrist = null
let prevDrinkMotionSamples = { left: null, right: null }
let drinkGestureState = {
  phase: 'idle',
  startedAt: 0,
  lastSeenAt: 0,
  heldFrames: 0,
  approachFrames: 0,
  atMouthFrames: 0,
  hadCupEvidence: false
}
let drinkTrainingActive = false
let drinkTrainingSamples = []
let drinkTrainingTimers = []
let lastDrinkTemplateMatch = null
let drinkPendingTemplateMode = 'append'
let drinkPendingTemplateKind = 'positive'
let drinkTemplateDetector = new PersonalizedDrinkTemplateDetector({ confirmFrames: 2, confirmWindowSize: 4, cooldownMs: 20 * 1000 })
let focusStateDetector = null
let primaryFace = null
let primaryLockEnabled = false
let primaryMatch = false
const PRIMARY_DEFAULT_THRESHOLD = 0.6
let primaryMatchThreshold = PRIMARY_DEFAULT_THRESHOLD

// Utility: normalize/convert a point to pixel coordinates relative to overlay
function toPixelPoint(p) {
  if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return null
  // If coordinates are normalized (<= 1), convert to pixels
  const isNormalized = Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1
  return {
    x: isNormalized ? p.x * overlay.width : p.x,
    y: isNormalized ? p.y * overlay.height : p.y,
    z: p.z !== undefined ? (isNormalized ? p.z * overlay.width : p.z) : undefined
  }
}

// Presence tracking
let isPresent = false
let lastPresenceChangeTime = Date.now()
let presenceDuration = 0
let absenceDuration = 0
let lastPresenceTime = null
let lastAbsenceTime = null

const presenceStabilizer = createPresenceStabilizer()

// Work time tracking
let dailyWorkTime = 0 // in minutes
let dailyOvertime = 0 // in minutes
let lastWorkCheckTime = Date.now()

// store-throttle is implemented in src/lib/store.js

let lastDate = new Date().toDateString() // Track date for daily reset

async function onFaceResults(results) {
  const now = Date.now()
  const landmarks = results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0 ? results.multiFaceLandmarks[0] : null
  const rawHasFace = !!landmarks

  // If a primary face is registered, try to match against it and only consider
  // the user present when the primary face matches. Otherwise, default to raw presence.
  let hasFace = rawHasFace
  if (rawHasFace && primaryFace && primaryFace.descriptor) {
    try {
      let cand = null
      if (faceLock.isFaceApiAvailable()) {
        // prefer face-api descriptor from media element
        cand = await faceLock.createDescriptorFromMedia(video)
      }
      if (!cand) cand = faceLock.createDescriptorFromLandmarks(landmarks, overlay)
      const dist = faceLock.compareDescriptors(cand, primaryFace.descriptor)
      primaryMatch = dist <= (primaryMatchThreshold || PRIMARY_DEFAULT_THRESHOLD)
      _log.debug && _log.debug('[FACE-LOCK] primary match distance', dist, 'matched?', primaryMatch)
      hasFace = primaryMatch
    } catch (err) {
      _log.warn && _log.warn('Face-lock compare failed', err)
      hasFace = false
    }
  }

  let shouldProcessFaceFrame = hasFace
  let presenceCommittedThisFrame = false
  if (settings.presenceStateStabilization) {
    const stabilized = presenceStabilizer.update(hasFace, isPresent, now)
    if (stabilized.committed) {
      console.log(`[PRESENCE] Committing stabilized state change to: ${stabilized.nextPresence ? '有人' : '无人'}`)
      updatePresence(stabilized.nextPresence)
      if (!stabilized.nextPresence && now - lastFaceSeenTime > 1000) {
        setStoreItemThrottled('worklyte.lastAbsent', { at: now }, 30 * 1000)
      }
      presenceCommittedThisFrame = true
    }
    shouldProcessFaceFrame = stabilized.nextPresence && hasFace
  } else if (hasFace !== isPresent) {
    updatePresence(hasFace)
    presenceCommittedThisFrame = hasFace
  }

  if (!shouldProcessFaceFrame) {
    currentFaceLandmarks = null
    if (!hasFace && !settings.presenceStateStabilization) {
      const now = Date.now()
      if (now - lastFaceSeenTime > 1000) {
        // Throttled write to avoid frequent store writes on jittery detection
        setStoreItemThrottled('worklyte.lastAbsent', { at: now }, 30 * 1000)
      }
    }
    return
  }
  currentFaceLandmarks = landmarks
  // 有人
  if (!presenceCommittedThisFrame) {
    updatePresence(true)
  }
  lastFaceSeenTime = Date.now()

  if (toggleOverlay?.checked) {
    //console.info('faceMesh result count', results.multiFaceLandmarks ? results.multiFaceLandmarks.length : 0)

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

  // Check if eyes are detected (basic validation)
  const eyesValid = leftEye.every(p => p && typeof p.x === 'number' && typeof p.y === 'number') &&
                   rightEye.every(p => p && typeof p.x === 'number' && typeof p.y === 'number')

  if (eyesValid) {
    eyesDetected = true
    lastEyesDetectedTime = now
  } else {
    eyesDetected = false
  }

  // 眨眼检测
  if (settings.eyeBasedBlinkDetection) {
    // Only perform blink detection when eyes are detected
    if (eyesDetected) {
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
            console.log(`[BLINK] Blink detected after ${duration}ms`)
          }
        }
      }
    } else {
      // Eyes not detected, pause blink detection
      console.debug('[BLINK] Eyes not detected, pausing blink detection')
      // Reset blink state when eyes are not detected
      isEyesClosed = false
      eyeClosedFrameCount = 0
      eyeOpenFrameCount = 0
    }
  } else {
    // Original blink detection logic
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
  }

  updateBlinkStatus()

  // 基于脸框判断是否坐着（占位）
  const faceBox = getFaceBoundingBox(landmarks)
  const ratioThreshold = settings.sitFaceHeightRatioThreshold ?? DEFAULTS.sitFaceHeightRatioThreshold
  const thresholdPx = overlay.height * ratioThreshold
  const isSitting = faceBox.height > thresholdPx
  console.debug('face sitting detection', {
    faceHeight: faceBox.height,
    overlayHeight: overlay.height,
    ratioThreshold,
    thresholdPx,
    isSitting
  })
  updateSitting(isSitting)

  // Update work time
  updateWorkTime()

  // After handling face results, try to detect focus using pose if available
  // (focus detection is delegated elsewhere when pose data is available)
}

function startDetectionLoop () {
  if (!modelsLoaded || !faceMesh) {
    setDiagnosticStatus('faceMesh', 'unavailable', diagnosticsUI.getStatus('faceMesh')?.message || '人脸模型不可用')
    console.warn('FaceMesh unavailable; starting degraded detection loop')
  }
  if (detectionActive) {
    console.info('detection loop already active, skipping start')
    return
  }
  if (detectionTimerId) {
    clearTimeout(detectionTimerId)
    detectionTimerId = null
  }
  detectionActive = true
  console.info('startDetectionLoop triggered')

  const detectionCallback = async () => {
    if (!detectionActive) return

    if (document.visibilityState === 'hidden') {
      console.debug('document hidden, continuing background detection')
      console.debug('hidden-state detection keepalive tick')
    }

    try {
      if (video.paused && currentMode === 'detect') {
        const resumed = await ensureVideoPlaying()
        if (resumed) {
          console.info('video playback resumed during detection')
        } else {
          console.warn('video playback could not be restored during detection')
        }
      }

      if (video.readyState < 2) {
        console.debug('video not ready, retrying detection tick')
        return
      }

      ctx.clearRect(0, 0, overlay.width, overlay.height)
      detectionFrameIndex += 1
      const poseStride = Math.max(1, Number(settings.poseDetectionFrameStride || DEFAULTS.poseDetectionFrameStride))
      const objectStride = Math.max(1, Number(settings.objectDetectionFrameStride || DEFAULTS.objectDetectionFrameStride))
      const needsHolistic = drinkTrainingActive || drinkActionTemplates.length > 0
      const needsObjectDetector = true

      if (!poseDetector && !modelManager.state.poseLoadPromise && !poseDetectorUnavailable) void ensurePoseModelLoaded()
      if (needsHolistic && !holistic && !modelManager.state.holisticLoadPromise && !holisticUnavailable) void ensureHolisticModelLoaded()
      if (needsObjectDetector && !objectDetector && !modelManager.state.objectLoadPromise && !objectDetectorUnavailable) void ensureObjectDetectorLoaded()

      if (faceMesh) {
        try {
          await faceMesh.send({ image: video })
        } catch (err) {
          setDiagnosticStatus('faceMesh', 'unavailable', `人脸检测运行失败：${getErrorMessage(err)}`)
          console.warn('faceMesh.send error', err)
          currentFaceLandmarks = null
        }
      } else {
        currentFaceLandmarks = null
      }

      // object detection
      let detections = []
      const shouldRunObjectDetection = objectDetector && (detectionFrameIndex % objectStride === 0 || currentObjectDetections.length === 0)
      if (shouldRunObjectDetection) {
        try {
          detections = await objectDetector.detect(video)
          currentObjectDetections = detections
          renderObjectDetections(detections)
        } catch (err) {
          console.warn('object detection error', err)
          currentObjectDetections = []
        }
      } else {
        detections = currentObjectDetections
        if (objectDetector && toggleOverlay?.checked) renderObjectDetections(detections)
      }

      // pose detection (MoveNet)
      let poses = []
      const shouldRunPoseDetection = poseDetector && (detectionFrameIndex % poseStride === 0 || !lastPoseResults)
      if (shouldRunPoseDetection) {
        try {
          poses = await poseDetector.estimatePoses(video, { maxPoses: 1, flipHorizontal: false })
          lastPoseResults = poses && poses.length > 0 ? poses[0] : null
        } catch (err) {
          console.warn('pose detect error', err)
        }
      } else if (lastPoseResults) {
        poses = [lastPoseResults]
      }

      let holisticResultsForFrame = null
      if (holistic && needsHolistic) {
        try {
          await holistic.send({ image: video })
          holisticResultsForFrame = currentHolisticResults
        } catch (err) {
          console.warn('holistic.send error', err)
          currentHolisticResults = null
        }
      } else if (!needsHolistic) {
        currentHolisticResults = null
      }

      // Drink action detection using FaceMesh + object detection + pose
      if ((poses && poses.length > 0) || currentFaceLandmarks) {
        const pose = poses && poses.length > 0 ? poses[0] : null
        if (pose) {
          renderPose(pose)
        }
        detectDrinking(pose, currentFaceLandmarks, detections, holisticResultsForFrame)
        if (pose) {
          const poseSittingResult = detectSittingByPose(pose)
          console.debug('[DETECT] Pose sitting result:', poseSittingResult)
          detectFocusByPose(pose)
        }
      }
      updateDrinkStatus()
    } catch (err) {
      console.error('unexpected detection error', err)
    } finally {
      if (detectionActive) {
        detectionTimerId = setTimeout(detectionCallback, settings.detectionIntervalMs || DEFAULTS.detectionIntervalMs)
      }
    }
  }

  detectionTimerId = setTimeout(detectionCallback, settings.detectionIntervalMs || DEFAULTS.detectionIntervalMs)
}

function stopDetectionLoop () {
  detectionActive = false
  if (detectionTimerId) {
    clearTimeout(detectionTimerId)
    detectionTimerId = null
  }
  detectionFrameIndex = 0
  lastPoseResults = null
  currentObjectDetections = []
  currentHolisticResults = null
  console.info('detection loop stopped')
}

function updatePresence (present) {
  statusPresence.textContent = `状态：${present ? '有人' : '无人'}`

  const now = Date.now()
  // If no change, just update display and return
  if (present === isPresent) {
    // Still update lastPresenceChangeTime to avoid stale durations on long runs
    lastPresenceChangeTime = now
    updateActivityDisplay()
    return
  }

  // State transition
  const duration = now - lastPresenceChangeTime
  if (isPresent) {
    // present -> absent
    presenceDuration += duration
    lastAbsenceTime = now
    console.info('[PRESENCE] Transition: present -> absent, resetting blink and sitting timers')
    resetBlinkTimer()
    clearSittingTimer()
    updateBlinkStatus()
    updateSitting(false)
    // Ensure focus state is cleared when no user is present
    try {
      updateFocus(false)
    } catch (err) {
      _log.warn && _log.warn('Failed to clear focus state on absence', err)
    }
  } else {
    // absent -> present
    absenceDuration += duration
    lastPresenceTime = now
    console.info('[PRESENCE] Transition: absent -> present, resetting blink timer and drink timer')
    resetBlinkTimer()
    // Reset drink timer so reminders don't fire for absence period
    lastDrinkTime = Date.now()
    _log.info && _log.info('[PRESENCE] Presence regained — reset lastDrinkTime')
    // Reset sitting timer so we don't carry over absence period
    resetSittingTimer()
    _log.info && _log.info('[PRESENCE] Presence regained — reset sitting timer')
  }

  // Persist a simple presence marker for external inspection when absent
  if (!present) {
    if (window.electronAPI?.getStoreItem) {
      window.electronAPI.getStoreItem('worklyte.presence').then(last => {
        if (!last) {
          window.electronAPI.setStoreItem('worklyte.presence', { leftAt: now }).catch(() => {})
        }
      }).catch(() => {})
    }
  } else {
    if (window.electronAPI?.deleteStoreItem) window.electronAPI.deleteStoreItem('worklyte.presence').catch(() => {})
  }

  isPresent = !!present
  lastPresenceChangeTime = now
  updateActivityDisplay()
}

function updateBlinkStatus () {
  const sinceBlink = (Date.now() - lastBlinkTime) / 1000
  console.debug(`[BLINK] Update blink status: lastBlinkTime=${new Date(lastBlinkTime).toISOString()}, sinceBlink=${sinceBlink.toFixed(2)}s, threshold=${settings.blinkTimeoutSec || DEFAULTS.blinkTimeoutSec}s`)
  if (sinceBlink < 3) {
    statusBlink.textContent = '刚刚有眨眼'
  } else {
    statusBlink.textContent = `未眨眼：${formatDuration(sinceBlink, 's')}`
  }
  if (sinceBlink > (settings.blinkTimeoutSec || DEFAULTS.blinkTimeoutSec)) {
    console.log(`[BLINK] Triggering blink reminder`)
    notifyReminder('Worklyte', '请记得眨眼哦', 'blink')
    lastBlinkTime = Date.now()
  }
  sendFloatingData()
}

function clearSittingTimer() {
  sittingStart = null
  sitReminderActive = false
  lastSitReminderAt = null
  console.info('[SITTING] Cleared sitting timer due to absence')
}

function resetSittingTimer() {
  const beforeReset = {
    sittingStart: sittingStart ? new Date(sittingStart).toISOString() : null,
    sitReminderActive,
    lastSitReminderAt: lastSitReminderAt ? new Date(lastSitReminderAt).toISOString() : null
  }
  sittingStart = Date.now()
  sitReminderActive = false
  lastSitReminderAt = null
  const afterReset = {
    sittingStart: sittingStart ? new Date(sittingStart).toISOString() : null,
    sitReminderActive,
    lastSitReminderAt: lastSitReminderAt ? new Date(lastSitReminderAt).toISOString() : null
  }
  console.log('[RESET] Sitting timer reset:', { before: beforeReset, after: afterReset })
}

function updateSitting (isSitting) {
  const now = Date.now()
  const threshold = settings.sitTimeoutMin || DEFAULTS.sitTimeoutMin

  //console.log(`[SITTING] updateSitting called: isSitting=${isSitting}, sittingStart=${sittingStart ? new Date(sittingStart).toISOString() : 'null'}, sitReminderActive=${sitReminderActive}, threshold=${threshold}`)

  if (isSitting) {
    if (!sittingStart) {
      sittingStart = now
      sitReminderActive = false
      lastSitReminderAt = null
      console.log(`[SITTING] Started sitting at ${new Date(sittingStart).toISOString()}`)
    }

    const elapsedMin = (now - sittingStart) / 1000 / 60
    statusSit.textContent = `久坐：${formatDuration(elapsedMin, 'm')}`

    if (currentMode === 'detect') {
      if (!sitReminderActive && elapsedMin >= threshold) {
        sitReminderActive = true
        lastSitReminderAt = now
        console.log(`[SITTING] Triggering sit reminder: elapsed=${elapsedMin.toFixed(2)}m, threshold=${threshold}m`)
        notifyReminder('Worklyte', '坐得有点久了，请起身活动下', 'sit', [
          {
            label: '重置到下一次',
            class: 'primary',
            callback: () => {
              resetSittingTimer()
              console.log(`[SITTING] Resetting sitting timer`)
              //notifyReminder('Worklyte', '已重置久坐计时')
            }
          }
        ])
      } else if (sitReminderActive && now - lastSitReminderAt >= 60000) {
        lastSitReminderAt = now
        console.log(`[SITTING] Triggering repeated sit reminder`)
        notifyReminder('Worklyte', '还坐着呀，请起身活动下', 'sit', [
          {
            label: '重置到下一次',
            class: 'primary',
            callback: () => {
              resetSittingTimer()
              console.log(`[SITTING] Resetting sitting timer`)
              //notifyReminder('Worklyte', '已重置久坐计时')
            }
          }
        ])
      }
    }
  } else {
    console.log(`[SITTING] Not sitting, resetting timers`)
    sittingStart = null
    sitReminderActive = false
    lastSitReminderAt = null
    statusSit.textContent = '久坐：0秒'
  }

  sendFloatingData()
}

function updateFocus (isFocused) {
  statusFocus.textContent = isFocused ? '注视中' : '未注视'
  if (!isFocused && currentMode === 'detect') {
    // 在检测模式下，未注视也可以继续跟踪状态
    console.debug('focus lost, continuing detection')
  }
  sendFloatingData()
}

function renderPose (pose) {
  if (!pose.keypoints || !toggleOverlay?.checked) return
  ctx.fillStyle = 'rgba(255,0,0,0.8)'
  pose.keypoints.forEach(k => {
    if (k.score > 0.3) {
      ctx.beginPath()
      ctx.arc(k.x, k.y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

function renderObjectDetections(detections) {
  if (!detections || detections.length === 0) return
  detections.forEach(det => {
    if (det.score < 0.4) return
    const [x, y, width, height] = det.bbox
    ctx.strokeStyle = 'rgba(0, 150, 255, 0.8)'
    ctx.lineWidth = 2
    ctx.strokeRect(x, y, width, height)
    ctx.fillStyle = 'rgba(0, 150, 255, 0.6)'
    ctx.font = '14px sans-serif'
    const text = `${det.class} ${(det.score * 100).toFixed(0)}%`
    ctx.fillText(text, x + 4, y + 18)
  })
}

function isWaterObject(detection) {
  const label = (detection.class || detection.label || '').toLowerCase()
  if (!label) return false
  const explicitWaterLabels = ['bottle', 'cup', 'wine glass', 'mug', 'thermos', 'water bottle', 'glass', 'tumbler', 'flask', 'jar', 'canteen', 'can', 'bottlecap']
  const genericWaterKeywords = ['bottle', 'cup', 'glass', 'mug', 'thermos', 'tumbler', 'flask', 'jar', 'drink', 'water', 'container', 'coffee', 'tea', 'plastic', 'metal', 'beverage']
  return explicitWaterLabels.some(item => item === label) || genericWaterKeywords.some(keyword => label.includes(keyword))
}

function isPotentialDrinkCandidate(detection) {
  const label = (detection.class || detection.label || '').toLowerCase()
  if (!label) return true
  const excludedLabels = ['person', 'chair', 'sofa', 'bed', 'toilet', 'tv', 'laptop', 'keyboard', 'mouse', 'cell phone', 'remote', 'book', 'backpack', 'handbag', 'potted plant', 'sink', 'refrigerator', 'oven', 'microwave', 'clock', 'shoe', 'scissors', 'toothbrush']
  if (excludedLabels.includes(label)) return false
  const usefulKeywords = ['bottle', 'cup', 'glass', 'mug', 'thermos', 'tumbler', 'flask', 'jar', 'drink', 'water', 'container', 'coffee', 'tea', 'plastic', 'metal', 'beverage', 'can', 'box', 'vase', 'bowl']
  return usefulKeywords.some(keyword => label.includes(keyword)) || label === 'object'
}

function isNearHandOrFace(detection, leftWrist, rightWrist, faceBox, faceLandmarks) {
  if (!detection) return false
  if (leftWrist && faceBox && isObjectNearPoint(detection, leftWrist, faceBox)) return true
  if (rightWrist && faceBox && isObjectNearPoint(detection, rightWrist, faceBox)) return true
  return faceBox && isObjectNearFace(detection, faceBox, faceLandmarks)
}

function getBoxCenter(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

function isObjectNearPoint(detection, point, faceBox) {
  if (!detection || !point || !faceBox) return false
  const objBox = getBoxFromDetection(detection)
  const center = getBoxCenter(objBox)
  const dx = center.x - point.x
  const dy = center.y - point.y
  const dist = Math.sqrt(dx * dx + dy * dy)
  // threshold relative to face size (adaptive)
  const threshold = (faceBox.height || overlay.height) * (settings.objectToHandDistanceRatio || 0.35)
  return dist <= threshold
}

function getBoxFromDetection(detection) {
  const [x, y, width, height] = detection.bbox || [0, 0, 0, 0]
  return { x, y, width, height }
}

function computeColorHistogramFromImageData(imgData, binsPerChannel = 8) {
  const data = imgData.data
  const total = imgData.width * imgData.height
  const bins = new Array(binsPerChannel * 3).fill(0)
  const step = 256 / binsPerChannel
  for (let i = 0; i < data.length; i += 4) {
    const r = Math.floor(data[i] / step)
    const g = Math.floor(data[i + 1] / step)
    const b = Math.floor(data[i + 2] / step)
    bins[r] += 1
    bins[binsPerChannel + g] += 1
    bins[binsPerChannel * 2 + b] += 1
  }
  // normalize
  for (let i = 0; i < bins.length; i++) bins[i] = bins[i] / total
  return bins
}

function getDescriptorForDetection(detection) {
  try {
    if (!detection || !detection.bbox) return null
    const { x, y, width, height } = getBoxFromDetection(detection)
    descriptorCanvas.width = Math.max(8, Math.floor(width))
    descriptorCanvas.height = Math.max(8, Math.floor(height))
    const cx = descriptorCtx
    // draw current video frame into canvas crop
    cx.drawImage(video, x, y, width, height, 0, 0, descriptorCanvas.width, descriptorCanvas.height)
    const imgData = cx.getImageData(0, 0, descriptorCanvas.width, descriptorCanvas.height)
    return computeColorHistogramFromImageData(imgData, 8)
  } catch (err) {
    _log.warn && _log.warn('Failed to compute descriptor for detection', err)
    return null
  }
}

function euclideanDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity
  let s = 0
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i]
    s += d * d
  }
  return Math.sqrt(s)
}

function getCupStatusText() {
  const count = savedCupDescriptors?.length || 0
  return count > 0 ? `已注册杯具 (${count} 个样本)` : '未注册杯具'
}

function updateCupStatusUI() {
  const text = getCupStatusText()
  if (cupStatusEl) cupStatusEl.textContent = text
  if (cupStatusMainEl) cupStatusMainEl.textContent = text
}

function getBestCupMatchDistance(descriptor) {
  if (!descriptor || !savedCupDescriptors || savedCupDescriptors.length === 0) return Infinity
  return savedCupDescriptors.reduce((best, sample) => Math.min(best, euclideanDistance(descriptor, sample)), Infinity)
}

function isCupDetectionMatch(detection) {
  if (!detection || !savedCupDescriptors || savedCupDescriptors.length === 0) return false
  const descriptor = getDescriptorForDetection(detection)
  if (!descriptor) return false
  const distance = getBestCupMatchDistance(descriptor)
  const threshold = settings.cupMatchThreshold || DEFAULTS.cupMatchThreshold
  _log.debug && _log.debug('[DRINK] Cup match distance', distance, 'threshold', threshold)
  return distance <= threshold
}

async function loadSavedCupDescriptor() {
  try {
    const stored = await getStoreItem('worklyte.cupDescriptor')
    if (stored) {
      if (Array.isArray(stored[0])) {
        savedCupDescriptors = stored
      } else if (Array.isArray(stored)) {
        savedCupDescriptors = [stored]
      }
    }
    updateCupStatusUI()
  } catch (err) {
    _log.warn && _log.warn('Failed to load saved cup descriptor', err)
  }
}

async function saveCupDescriptors() {
  try {
    await setStoreItem('worklyte.cupDescriptor', savedCupDescriptors)
    updateCupStatusUI()
  } catch (err) {
    _log.warn && _log.warn('Failed to save cup descriptors', err)
  }
}

async function registerCupSample() {
  try {
    showStatusMessage('正在加载杯具识别模型...')
    const detector = await ensureObjectDetectorLoaded()
    if (!detector) {
      showStatusMessage('杯具识别模型不可用：请确认本地模型文件已下载完整', 'error')
      setTimeout(hideStatusMessage, 3000)
      return
    }
    const sampleCount = settings.drinkSampleCount || DEFAULTS.drinkSampleCount
    const newSamples = []
    const clearExisting = savedCupDescriptors.length > 0
    if (clearExisting) {
      const overwrite = await showModalDialog({
        title: '覆盖旧杯具样本',
        message: '已存在已注册杯具样本。是否覆盖并重新采集新的样本？',
        buttons: [
          { label: '取消', class: 'secondary' },
          { label: '覆盖采集', class: 'primary' }
        ],
        showCheckbox: false
      }).then(result => result.response === 1)
      if (!overwrite) return
    }

    for (let i = 1; i <= sampleCount; i++) {
      await waitForSampleCapture(`请把杯子/喝水动作展示在摄像头前，准备采集样本 ${i}/${sampleCount}`)

      let candidate = currentObjectDetections && currentObjectDetections.length > 0 ? currentObjectDetections.find(d => isWaterObject(d) && d.score > 0.4) : null
      if (!candidate && currentFaceLandmarks) {
        const faceBox = getFaceBoundingBox(currentFaceLandmarks)
        candidate = currentObjectDetections.find(d => d.score > 0.25 && isPotentialDrinkCandidate(d) && isNearHandOrFace(d, null, null, faceBox, currentFaceLandmarks))
        if (candidate) {
          _log.info && _log.info('[REGISTER] 使用手边/脸部附近对象作为杯具候选样本')
        }
      }
      if (!candidate) {
        const retry = await showModalDialog({
          title: '未检测到杯具',
          message: '当前未检测到杯具，请调整位置，然后重试当前采集。',
          buttons: [
            { label: '取消', class: 'secondary' },
            { label: '重试', class: 'primary' }
          ],
          showCheckbox: false
        }).then(result => result.response === 1)
        if (retry) {
          i--
          continue
        }
        break
      }

      const desc = getDescriptorForDetection(candidate)
      if (!desc) {
        _log.warn && _log.warn('Descriptor generation failed')
        showStatusMessage('杯具样本采集失败，请重试')
        setTimeout(hideStatusMessage, 1800)
        i--
        continue
      }

      newSamples.push(desc)
      showStatusMessage(`已采集 ${newSamples.length}/${sampleCount} 个杯具样本`)
      setTimeout(hideStatusMessage, 1200)
    }

    if (newSamples.length > 0) {
      savedCupDescriptors = newSamples
      await saveCupDescriptors()
      notifyReminder('Worklyte', `已注册 ${newSamples.length} 个杯具样本`, 'drink')
    }
  } catch (err) {
    _log.warn && _log.warn('Failed to register cup sample', err)
  }
}

function getMouthCenter(landmarks) {
  if (!landmarks || landmarks.length === 0) return null
  const upperLip = landmarks[13] || landmarks[0]
  const lowerLip = landmarks[14] || landmarks[17]
  if (!upperLip || !lowerLip) return null
  return {
    x: ((upperLip.x || 0) + (lowerLip.x || 0)) / 2 * overlay.width,
    y: ((upperLip.y || 0) + (lowerLip.y || 0)) / 2 * overlay.height
  }
}

function isObjectNearFace(detection, faceBox, faceLandmarks) {
  if (!detection || !faceBox) return false
  const objBox = getBoxFromDetection(detection)
  const overlapX = Math.max(0, Math.min(faceBox.x + faceBox.width, objBox.x + objBox.width) - Math.max(faceBox.x, objBox.x))
  const overlapY = Math.max(0, Math.min(faceBox.y + faceBox.height, objBox.y + objBox.height) - Math.max(faceBox.y, objBox.y))
  const overlapArea = overlapX * overlapY
  const objArea = objBox.width * objBox.height
  if (objArea <= 0) return false
  const overlapThreshold = (settings.objectOverlapThreshold || 0.4)
  if (overlapArea / objArea > overlapThreshold) return true

  const center = getBoxCenter(objBox)
  const proximityRatio = settings.objectFaceProximityRatio || DEFAULTS.objectFaceProximityRatio
  const marginX = faceBox.width * proximityRatio
  const marginY = faceBox.height * proximityRatio
  const expandedFace = {
    x: faceBox.x - marginX,
    y: faceBox.y - marginY,
    width: faceBox.width + marginX * 2,
    height: faceBox.height + marginY * 2
  }

  if (center.x >= expandedFace.x && center.x <= expandedFace.x + expandedFace.width && center.y >= expandedFace.y && center.y <= expandedFace.y + expandedFace.height) {
    return true
  }

  const mouthCenter = getMouthCenter(faceLandmarks)
  if (mouthCenter) {
    const dx = center.x - mouthCenter.x
    const dy = center.y - mouthCenter.y
    const dist = Math.sqrt(dx * dx + dy * dy)
    const mouthThreshold = (settings.mouthProximityRatio || DEFAULTS.mouthProximityRatio) * faceBox.height
    return dist <= mouthThreshold
  }

  return false
}

function isHeadTiltedDown(landmarks) {
  if (!landmarks || landmarks.length === 0) return false
  const nose = landmarks[1] || landmarks[4] || landmarks[5]
  const chin = landmarks[152]
  if (!nose || !chin) return false
  return chin.y - nose.y > 0.06
}

function isMouthOpen(landmarks) {
  if (!landmarks || landmarks.length === 0) return false
  const upperLip = landmarks[13] || landmarks[0]
  const lowerLip = landmarks[14] || landmarks[17]
  if (!upperLip || !lowerLip) return false
  return lowerLip.y - upperLip.y > 0.02
}

function isUsableWristKeypoint(raw, point) {
  if (!raw || !point) return false
  const threshold = settings.wristScoreThreshold || DEFAULTS.wristScoreThreshold
  return raw.score === undefined || raw.score >= threshold
}

function getDrinkDistanceThreshold(faceBox) {
  const fixedThreshold = settings.drinkDistanceThresholdPx || DEFAULTS.drinkDistanceThresholdPx
  if (!faceBox) return fixedThreshold
  return Math.max(fixedThreshold, faceBox.height * (settings.drinkDistanceRatio || DEFAULTS.drinkDistanceRatio))
}

function getApproachDelta(faceBox) {
  if (!faceBox) return 10
  return faceBox.height * (settings.drinkApproachRatio || DEFAULTS.drinkApproachRatio)
}

function resetDrinkGestureState() {
  drinkGestureState = {
    phase: 'idle',
    startedAt: 0,
    lastSeenAt: 0,
    heldFrames: 0,
    approachFrames: 0,
    atMouthFrames: 0,
    hadCupEvidence: false
  }
}

function getDrinkTemplateGroups() {
  const positive = drinkActionTemplates.filter(item => item.kind !== 'negative')
  const negative = drinkActionTemplates.filter(item => item.kind === 'negative')
  return {
    positive,
    negative,
    positiveCount: positive.length,
    negativeCount: negative.length,
    totalCount: positive.length + negative.length,
    hasPositive: positive.length > 0
  }
}

function getExpandedPointBox(point, size, width, height) {
  const half = size / 2
  const x = Math.max(0, Math.min(width - 1, point.x - half))
  const y = Math.max(0, Math.min(height - 1, point.y - half))
  const right = Math.max(x + 1, Math.min(width, point.x + half))
  const bottom = Math.max(y + 1, Math.min(height, point.y + half))
  return { x, y, width: right - x, height: bottom - y }
}

function isSkinLikePixel(r, g, b) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return r > 70 && g > 35 && b > 20 && max - min > 15 && r > g && r > b
}

function sampleMotionBox(box, previousSample) {
  try {
    if (!box || box.width < 8 || box.height < 8 || !video || video.readyState < 2) return null
    const sampleWidth = 24
    const sampleHeight = 24
    motionSampleCanvas.width = sampleWidth
    motionSampleCanvas.height = sampleHeight
    const cx = motionSampleCtx
    cx.drawImage(video, box.x, box.y, box.width, box.height, 0, 0, sampleWidth, sampleHeight)
    const data = cx.getImageData(0, 0, sampleWidth, sampleHeight).data
    let changed = 0
    let nonSkin = 0
    const total = sampleWidth * sampleHeight
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      if (!isSkinLikePixel(r, g, b)) nonSkin += 1
      if (previousSample?.data) {
        const d = Math.abs(r - previousSample.data[i]) + Math.abs(g - previousSample.data[i + 1]) + Math.abs(b - previousSample.data[i + 2])
        if (d / 3 > (settings.drinkMotionDiffThreshold || DEFAULTS.drinkMotionDiffThreshold)) changed += 1
      }
    }
    return {
      data: new Uint8ClampedArray(data),
      changedRatio: previousSample?.data ? changed / total : 0,
      nonSkinRatio: nonSkin / total
    }
  } catch (err) {
    _log.debug && _log.debug('[DRINK] Motion sample failed', err)
    return null
  }
}

async function ensureHolisticModelLoaded () {
  const result = await modelManager.ensureHolisticModelLoaded()
  syncModelState()
  if (!result) currentHolisticResults = null
  return result
}

function sampleBoxAppearance(box) {
  try {
    if (!box || box.width < 8 || box.height < 8 || !video || video.readyState < 2) return null
    const sampleWidth = 24
    const sampleHeight = 24
    appearanceSampleCanvas.width = sampleWidth
    appearanceSampleCanvas.height = sampleHeight
    const cx = appearanceSampleCtx
    cx.drawImage(video, box.x, box.y, box.width, box.height, 0, 0, sampleWidth, sampleHeight)
    const data = cx.getImageData(0, 0, sampleWidth, sampleHeight).data
    let nonSkin = 0
    const total = sampleWidth * sampleHeight
    for (let i = 0; i < data.length; i += 4) {
      if (!isSkinLikePixel(data[i], data[i + 1], data[i + 2])) nonSkin += 1
    }
    return { nonSkinRatio: nonSkin / total }
  } catch (err) {
    _log.debug && _log.debug('[DRINK] Appearance sample failed', err)
    return null
  }
}

function getHandMotionCandidate(side, wrist, faceBox) {
  if (!wrist || !faceBox) return null
  const roiSize = Math.max(48, faceBox.height * (settings.drinkHandRoiRatio || DEFAULTS.drinkHandRoiRatio))
  const box = getExpandedPointBox(wrist, roiSize, overlay.width, overlay.height)
  const previous = prevDrinkMotionSamples[side]
  const sample = sampleMotionBox(box, previous)
  prevDrinkMotionSamples[side] = sample
  if (!sample || !previous) return null

  const changedEnough = sample.changedRatio >= (settings.drinkMotionMinChangedRatio || DEFAULTS.drinkMotionMinChangedRatio)
  const hasNonSkinObject = sample.nonSkinRatio >= (settings.drinkMotionMinNonSkinRatio || DEFAULTS.drinkMotionMinNonSkinRatio)
  if (!changedEnough || !hasNonSkinObject) return null

  return {
    class: 'hand-motion-drink-candidate',
    label: 'hand-motion-drink-candidate',
    score: Math.min(0.99, sample.changedRatio + sample.nonSkinRatio),
    bbox: [box.x, box.y, box.width, box.height],
    synthetic: true,
    changedRatio: sample.changedRatio,
    nonSkinRatio: sample.nonSkinRatio
  }
}

function getMouthOcclusionCandidate(faceBox, mouthCenter, wristNearMouth) {
  if (!faceBox || !mouthCenter || !wristNearMouth) return null
  const boxWidth = Math.max(36, faceBox.width * (settings.drinkMouthOcclusionRoiWidthRatio || DEFAULTS.drinkMouthOcclusionRoiWidthRatio))
  const boxHeight = Math.max(28, faceBox.height * (settings.drinkMouthOcclusionRoiHeightRatio || DEFAULTS.drinkMouthOcclusionRoiHeightRatio))
  const box = getExpandedPointBox(
    { x: mouthCenter.x, y: mouthCenter.y },
    Math.max(boxWidth, boxHeight),
    overlay.width,
    overlay.height
  )
  box.width = Math.min(box.width, boxWidth)
  box.height = Math.min(box.height, boxHeight)
  const sample = sampleBoxAppearance(box)
  if (!sample) return null
  const threshold = settings.drinkMouthOcclusionNonSkinRatio || DEFAULTS.drinkMouthOcclusionNonSkinRatio
  if (sample.nonSkinRatio < threshold) return null

  return {
    class: 'mouth-occlusion-drink-candidate',
    label: 'mouth-occlusion-drink-candidate',
    score: Math.min(0.99, sample.nonSkinRatio),
    bbox: [box.x, box.y, box.width, box.height],
    synthetic: true,
    mouthOcclusion: true,
    nonSkinRatio: sample.nonSkinRatio
  }
}

function updateDrinkGestureState({ cupEvidence, candidateApproaching, candidateAtMouth }) {
  const now = Date.now()
  const timeout = settings.drinkGestureTimeoutMs || DEFAULTS.drinkGestureTimeoutMs
  if (drinkGestureState.phase !== 'idle' && now - drinkGestureState.lastSeenAt > timeout) {
    resetDrinkGestureState()
  }

  if (cupEvidence) {
    if (drinkGestureState.phase === 'idle') {
      drinkGestureState.phase = 'held'
      drinkGestureState.startedAt = now
      drinkGestureState.heldFrames = 0
      drinkGestureState.approachFrames = 0
      drinkGestureState.atMouthFrames = 0
    }
    drinkGestureState.hadCupEvidence = true
    drinkGestureState.heldFrames += 1
    drinkGestureState.lastSeenAt = now
  }

  if (drinkGestureState.phase !== 'idle' && candidateApproaching) {
    drinkGestureState.phase = 'approaching'
    drinkGestureState.approachFrames += 1
    drinkGestureState.lastSeenAt = now
  }

  if (drinkGestureState.phase !== 'idle' && candidateAtMouth) {
    drinkGestureState.phase = 'at_mouth'
    drinkGestureState.atMouthFrames += 1
    drinkGestureState.lastSeenAt = now
  } else if (drinkGestureState.phase === 'at_mouth') {
    drinkGestureState.atMouthFrames = Math.max(0, drinkGestureState.atMouthFrames - 1)
  }

  return drinkGestureState.hadCupEvidence &&
    drinkGestureState.phase === 'at_mouth' &&
    drinkGestureState.atMouthFrames >= (settings.drinkAtMouthFrames || DEFAULTS.drinkAtMouthFrames) &&
    (drinkGestureState.approachFrames > 0 || drinkGestureState.heldFrames >= 2)
}

function updateDrinkTemplateStatusUI() {
  const groups = getDrinkTemplateGroups()
  const latest = groups.totalCount > 0
    ? drinkActionTemplates.reduce((best, item) => {
        const time = Date.parse(item.createdAt || 0)
        return Number.isFinite(time) && time > best ? time : best
      }, 0)
    : 0
  const latestText = latest ? `，最近 ${new Date(latest).toLocaleString()}` : ''
  const text = groups.totalCount > 0
    ? `已学习喝水模板：正样本 ${groups.positiveCount} 个，防误判样本 ${groups.negativeCount} 个${latestText}`
    : '未学习喝水动作模板'
  if (drinkTemplateStatusEl) drinkTemplateStatusEl.textContent = text
  if (resetDrinkActionTemplatesBtn) resetDrinkActionTemplatesBtn.disabled = groups.totalCount === 0 || drinkTrainingActive
}

function normalizeDrinkActionTemplate(template, index = 0) {
  if (!template || !Array.isArray(template.sequence) || template.sequence.length === 0) return null
  return {
    id: template.id || Date.now() + index,
    label: template.label || `模板 ${index + 1}`,
    kind: template.kind === 'negative' ? 'negative' : 'positive',
    createdAt: template.createdAt || new Date().toISOString(),
    frameCount: template.frameCount || template.sequence.length,
    sequence: template.sequence
  }
}

function getDrinkTrainingFailureAdvice(frameCount, minFrames, kind = 'positive') {
  const isNegativeTemplate = kind === 'negative'
  if (frameCount === 0) {
    return isNegativeTemplate
      ? '未采集到有效关键点。请确认手和嘴都在画面内，并在开始录制后再做手靠脸动作。'
      : '未采集到有效关键点。请确认手和嘴都在画面内，杯子不要完全挡住手部，并在开始录制后再举杯。'
  }
  return isNegativeTemplate
    ? `只采集到 ${frameCount}/${minFrames} 帧。请放慢动作，录制时保持手和嘴部可见，必要时稍微后退一点。`
    : `只采集到 ${frameCount}/${minFrames} 帧。请放慢动作，录制时保持手、杯子和嘴部可见，必要时稍微后退一点。`
}

function evaluateNewDrinkTemplateCoverage(sequence, previousTemplates) {
  if (!previousTemplates.length) {
    return { tooSimilar: false, bestScore: Infinity }
  }
  let bestScore = Infinity
  previousTemplates.forEach(template => {
    if (!template?.sequence?.length) return
    bestScore = Math.min(bestScore, dtwDistance(sequence, template.sequence))
  })
  const threshold = settings.drinkTemplateSimilarityThreshold || DEFAULTS.drinkTemplateSimilarityThreshold
  return {
    tooSimilar: bestScore <= threshold,
    bestScore
  }
}

function getDrinkTemplateSuccessAdvice(templateCount, coverage) {
  if (templateCount < 3) {
    return `建议再学习 ${3 - templateCount} 次不同角度、速度的喝水样本。`
  }
  if (coverage.tooSimilar) {
    return '这次样本和已有模板很相似；建议再学习 1 次不同角度或不同速度的喝水样本。'
  }
  return ''
}

function getDrinkNegativeTemplateSuccessAdvice(negativeCount) {
  if (negativeCount < 2) {
    return '建议再录入 1 次不同手势的如托腮、摸嘴、挠颈等防误判样本。'
  }
  return ''
}

function evaluatePositiveDrinkTemplateQuality(features) {
  const vectors = features.map(item => item.vector || item).filter(Boolean)
  if (vectors.length === 0) {
    return { ok: false, advice: '没有采集到有效动作。请重新录制，并完整包含“举杯靠近嘴边、喝一口、手离开嘴边”的过程。' }
  }

  const distances = vectors.map(vector => vector[0]).filter(Number.isFinite)
  const deltas = vectors.map(vector => vector[2]).filter(Number.isFinite)
  const minDistance = Math.min(...distances)
  const maxDistance = Math.max(...distances)
  const distanceRange = maxDistance - minDistance
  const approachChange = deltas.filter(value => value > 0).reduce((sum, value) => sum + value, 0)
  const leaveChange = Math.abs(deltas.filter(value => value < 0).reduce((sum, value) => sum + value, 0))
  const nearMouthFrames = distances.filter(value => value <= 1.2).length
  const reasons = []

  if (!Number.isFinite(minDistance) || nearMouthFrames < 2) {
    reasons.push('没有稳定靠近嘴边')
  }
  if (distanceRange < 0.2 || approachChange < 0.08) {
    reasons.push('缺少举杯靠近嘴边的过程')
  }
  if (leaveChange < 0.06) {
    reasons.push('缺少手离开嘴边的过程')
  }

  return reasons.length > 0
    ? { ok: false, advice: `${reasons.join('、')}。请重新录制，并完整包含“举杯靠近嘴边、喝一口、手离开嘴边”的步骤。` }
    : { ok: true, advice: '' }
}

async function loadDrinkActionTemplates() {
  try {
    const stored = await getStoreItem('worklyte.drinkActionTemplates')
    drinkActionTemplates = Array.isArray(stored)
      ? stored.map(normalizeDrinkActionTemplate).filter(Boolean)
      : []
    updateDrinkTemplateStatusUI()
    _log.info && _log.info('[DRINK-ML] Loaded drink action templates', drinkActionTemplates.length)
  } catch (err) {
    drinkActionTemplates = []
    updateDrinkTemplateStatusUI()
    _log.warn && _log.warn('[DRINK-ML] Failed to load drink action templates', err)
  }
}

async function saveDrinkActionTemplates() {
  await setStoreItem('worklyte.drinkActionTemplates', drinkActionTemplates)
  updateDrinkTemplateStatusUI()
}

async function clearDrinkActionTemplates() {
  if (drinkTrainingActive) return
  const confirmed = await openConfirmDialog('确定要清空已学习的喝水动作模板吗？')
  if (!confirmed) return
  drinkActionTemplates = []
  lastDrinkTemplateMatch = null
  drinkPendingTemplateMode = 'append'
  drinkPendingTemplateKind = 'positive'
  drinkTemplateDetector.resetRuntime()
  await saveDrinkActionTemplates()
  showStatusMessage('已清空喝水动作模板')
  setTimeout(hideStatusMessage, 1800)
}

function clearDrinkTrainingTimers() {
  drinkTrainingTimers.forEach(timer => clearTimeout(timer))
  drinkTrainingTimers = []
}

function setDrinkTrainingButton(label, disabled = false) {
  if (!trainDrinkActionMainBtn) return
  trainDrinkActionMainBtn.textContent = label
  trainDrinkActionMainBtn.disabled = disabled
  updateDrinkTemplateStatusUI()
}

async function finishDrinkActionTraining(reason = 'manual') {
  clearDrinkTrainingTimers()
  if (!drinkTrainingActive && drinkTrainingSamples.length === 0) {
    setDrinkTrainingButton('学习喝水动作')
    return
  }
  drinkTrainingActive = false
  setDrinkTrainingButton('学习喝水动作')
  const minFrames = settings.drinkTemplateMinFrames || DEFAULTS.drinkTemplateMinFrames
  const sequence = trimDrinkFeatureSequence(drinkTrainingSamples, settings.drinkTemplateWindowFrames || DEFAULTS.drinkTemplateWindowFrames)
  const isNegativeTemplate = drinkPendingTemplateKind === 'negative'
  if (sequence.length < minFrames) {
    showStatusMessage(`学习失败：${getDrinkTrainingFailureAdvice(sequence.length, minFrames, drinkPendingTemplateKind)}`, 'error')
    setTimeout(hideStatusMessage, 3000)
    _log.warn && _log.warn('[DRINK-ML] Training failed: insufficient frames', { frames: sequence.length, reason })
    drinkTrainingSamples = []
    return
  }
  const previousTemplates = drinkPendingTemplateMode === 'replace' ? [] : drinkActionTemplates.slice()
  if (!isNegativeTemplate) {
    const quality = evaluatePositiveDrinkTemplateQuality(drinkTrainingSamples)
    if (!quality.ok) {
      showStatusMessage(`学习失败：${quality.advice}`, 'error')
      setTimeout(hideStatusMessage, 6000)
      _log.warn && _log.warn('[DRINK-ML] Training failed: low-quality positive sample', { frames: sequence.length, reason, advice: quality.advice })
      drinkTrainingSamples = []
      return
    }
  }
  const previousPositiveTemplates = previousTemplates.filter(item => item.kind !== 'negative')
  const coverage = evaluateNewDrinkTemplateCoverage(sequence, previousPositiveTemplates)
  if (drinkPendingTemplateMode === 'replace') {
    drinkActionTemplates = []
  }
  const groupsBeforeSave = getDrinkTemplateGroups()
  const sameKindCount = isNegativeTemplate ? groupsBeforeSave.negativeCount : groupsBeforeSave.positiveCount
  const nextIndex = sameKindCount + 1
  drinkActionTemplates.push({
    id: Date.now(),
    label: isNegativeTemplate ? `防误判样本 ${nextIndex}` : `模板 ${nextIndex}`,
    kind: isNegativeTemplate ? 'negative' : 'positive',
    createdAt: new Date().toISOString(),
    frameCount: sequence.length,
    sequence
  })
  drinkPendingTemplateMode = 'append'
  drinkPendingTemplateKind = 'positive'
  const cappedGroups = getDrinkTemplateGroups()
  drinkActionTemplates = [...cappedGroups.positive.slice(-5), ...cappedGroups.negative.slice(-2)]
  await saveDrinkActionTemplates()
  const savedGroups = getDrinkTemplateGroups()
  const successAdvice = isNegativeTemplate
    ? getDrinkNegativeTemplateSuccessAdvice(savedGroups.negativeCount)
    : getDrinkTemplateSuccessAdvice(savedGroups.positiveCount, coverage)
  const successText = isNegativeTemplate
    ? `防误判样本录入完成：${sequence.length} 帧，当前 ${savedGroups.negativeCount} 个防误判样本。${successAdvice}`
    : `喝水动作学习完成：${sequence.length} 帧，当前 ${savedGroups.positiveCount} 个喝水模板。${successAdvice}`
  showStatusMessage(successText, isNegativeTemplate ? 'negative' : 'positive')
  setTimeout(hideStatusMessage, successAdvice ? 5000 : 2500)
  _log.info && _log.info('[DRINK-ML] Saved drink action template', {
    frames: sequence.length,
    positiveCount: savedGroups.positiveCount,
    negativeCount: savedGroups.negativeCount,
    kind: isNegativeTemplate ? 'negative' : 'positive',
    reason,
    bestTemplateDistance: coverage.bestScore,
    tooSimilar: coverage.tooSimilar
  })
  drinkTrainingSamples = []
}

function startDrinkActionRecording() {
  const isNegativeTemplate = drinkPendingTemplateKind === 'negative'
  drinkTrainingActive = true
  drinkTrainingSamples = []
  drinkTemplateDetector.resetRuntime()
  setDrinkTrainingButton('完成录制')
  if (isNegativeTemplate) {
    showStatusMessage('开始录制防误判样本：请把手靠近脸、托腮或摸嘴、挠颈，但不要拿杯子、不要喝水；完成后可点击“完成录制”', 'negative')
  } else {
    showStatusMessage('开始录制喝水动作，请正常喝一口水；完成后可点击“完成录制”', 'positive')
  }

  const durationMs = settings.drinkTrainingDurationMs || DEFAULTS.drinkTrainingDurationMs
  const startedAt = Date.now()
  for (let elapsed = 1000; elapsed < durationMs; elapsed += 1000) {
    drinkTrainingTimers.push(setTimeout(() => {
      if (!drinkTrainingActive) return
      const remaining = Math.max(0, Math.ceil((durationMs - (Date.now() - startedAt)) / 1000))
      if (isNegativeTemplate) {
        showStatusMessage(`正在录制防误判样本，还剩约 ${remaining} 秒；保持手靠脸但不要喝水，可点击“完成录制”提前结束`, 'negative')
      } else {
        showStatusMessage(`正在录制喝水动作，还剩约 ${remaining} 秒；可点击“完成录制”提前结束`, 'positive')
      }
    }, elapsed))
  }
  drinkTrainingTimers.push(setTimeout(() => finishDrinkActionTraining('timeout'), durationMs))
}

async function trainDrinkActionTemplate() {
  if (drinkTrainingActive) {
    await finishDrinkActionTraining('manual')
    return
  }
  if (drinkTrainingTimers.length > 0) return
  showStatusMessage('正在加载喝水动作学习模型...')
  const holisticModel = await ensureHolisticModelLoaded()
  if (!holisticModel) {
    showStatusMessage('喝水动作学习模型不可用：请确认本地 Holistic 模型文件已下载完整', 'error')
    setTimeout(hideStatusMessage, 3000)
    return
  }
  if (!detectionActive || video.readyState < 2) {
    showStatusMessage('请先开启摄像头，再学习喝水动作')
    setTimeout(hideStatusMessage, 2000)
    return
  }

  const groups = getDrinkTemplateGroups()
  const result = await showModalDialog({
    title: '管理喝水动作模板',
    message: `当前已有 ${groups.positiveCount} 个喝水样本、${groups.negativeCount} 个防误判样本。可以录入喝水样本，也可以录入托腮、摸嘴等防误判样本；覆盖重学会清空现有样本。`,
    buttons: [
      { label: '取消', class: 'secondary' },
      { label: groups.positiveCount > 0 ? '追加喝水样本' : '录入喝水样本', class: 'primary' },
      { label: groups.negativeCount > 0 ? '追加防误判样本' : '录入防误判样本', class: 'secondary' },
      { label: '覆盖重学', class: 'danger' }
    ],
    showCheckbox: false
  })
  if (result.response === 0) return
  if (result.response === 2) {
    drinkPendingTemplateMode = 'append'
    drinkPendingTemplateKind = 'negative'
  } else if (result.response === 3) {
    drinkPendingTemplateMode = 'replace'
    drinkPendingTemplateKind = 'positive'
  } else {
    drinkPendingTemplateMode = 'append'
    drinkPendingTemplateKind = 'positive'
  }

  const prepareMs = settings.drinkTrainingPrepareMs || DEFAULTS.drinkTrainingPrepareMs
  setDrinkTrainingButton('准备中...', true)
  drinkTrainingSamples = []
  drinkTemplateDetector.resetRuntime()

  for (let remaining = Math.ceil(prepareMs / 1000); remaining > 0; remaining--) {
    const delay = (Math.ceil(prepareMs / 1000) - remaining) * 1000
    drinkTrainingTimers.push(setTimeout(() => {
      if (drinkPendingTemplateKind === 'negative') {
        showStatusMessage(`准备录制防误判样本，${remaining} 秒后开始；请做手靠脸/托腮/摸嘴/挠颈等动作，但不要拿杯子喝水`, 'negative')
      } else {
        showStatusMessage(`准备喝水动作，${remaining} 秒后开始录制`, 'positive')
      }
    }, delay))
  }
  drinkTrainingTimers.push(setTimeout(() => {
    clearDrinkTrainingTimers()
    startDrinkActionRecording()
  }, prepareMs))
}
function configureDrinkTemplateDetector() {
  const groups = getDrinkTemplateGroups()
  drinkTemplateDetector.configure({
    windowFrames: settings.drinkTemplateWindowFrames || DEFAULTS.drinkTemplateWindowFrames,
    minFrames: settings.drinkTemplateMinFrames || DEFAULTS.drinkTemplateMinFrames,
    threshold: settings.drinkTemplateThreshold || DEFAULTS.drinkTemplateThreshold,
    negativeThreshold: settings.drinkNegativeTemplateThreshold || DEFAULTS.drinkNegativeTemplateThreshold
  })
  drinkTemplateDetector.setTemplates(
    groups.positive,
    groups.negative
  )
}

function detectPersonalizedDrinking(holisticResults) {
  configureDrinkTemplateDetector()
  if (drinkTrainingActive) {
    const feature = drinkTemplateDetector.extractFeature(holisticResults)
    if (feature) drinkTrainingSamples.push(feature)
    return false
  }

  const result = drinkTemplateDetector.update(holisticResults)
  lastDrinkTemplateMatch = result.match
  if (result.match) {
    _log.debug && _log.debug('[DRINK-ML] Template match', {
      matched: result.match.matched,
      blockedByNegative: result.match.blockedByNegative,
      score: result.match.score,
      negativeScore: result.match.negativeScore,
      threshold: result.match.threshold,
      windowFrames: drinkTemplateDetector.window.length,
      templateFrames: result.match.template?.sequence?.length
    })
  }
  return result.confirmed
}
function detectDrinking (pose, faceLandmarks, detections, holisticResults = null) {
  const templateGroups = getDrinkTemplateGroups()
  if (holisticResults && templateGroups.hasPositive) {
    const personalizedConfirmed = detectPersonalizedDrinking(holisticResults)
    if (lastDrinkTemplateMatch?.blockedByNegative) {
      resetDrinkGestureState()
      drinkDetector.reset()
      _log.debug && _log.debug('[DRINK-ML] Negative template matched; skipping fallback drink rules for this frame')
      return
    }
    if (personalizedConfirmed) {
      resetDrinkGestureState()
      drinkDetector.reset()
      if (isPresent) {
        lastDrinkTime = Date.now()
        _log.info && _log.info('[DRINK-ML] Personalized drink action confirmed')
      }
      return
    }
  } else if (holisticResults && drinkTrainingActive) {
    detectPersonalizedDrinking(holisticResults)
  }

  const keypoints = pose?.keypoints || []
  const noseRaw = keypoints.find(k => k.name === 'nose' || k.part === 'nose') || { x: 0, y: 0 }
  const leftWristRaw = keypoints.find(k => k.name === 'left_wrist' || k.part === 'leftWrist' || k.part === 'left_wrist')
  const rightWristRaw = keypoints.find(k => k.name === 'right_wrist' || k.part === 'rightWrist' || k.part === 'right_wrist')

  const nose = toPixelPoint(noseRaw) || { x: 0, y: 0 }
  const leftWrist = leftWristRaw ? toPixelPoint(leftWristRaw) : null
  const rightWrist = rightWristRaw ? toPixelPoint(rightWristRaw) : null
  const faceBox = faceLandmarks ? getFaceBoundingBox(faceLandmarks) : null
  const mouthCenter = getMouthCenter(faceLandmarks)
  const drinkTarget = mouthCenter || nose
  const thresholdPx = getDrinkDistanceThreshold(faceBox)
  const leftUsable = isUsableWristKeypoint(leftWristRaw, leftWrist)
  const rightUsable = isUsableWristKeypoint(rightWristRaw, rightWrist)
  const approachDelta = getApproachDelta(faceBox)
  const prevLeftD = prevLeftWrist ? distance(drinkTarget, prevLeftWrist) : null
  const prevRightD = prevRightWrist ? distance(drinkTarget, prevRightWrist) : null
  const leftDistance = leftUsable ? distance(drinkTarget, leftWrist) : Infinity
  const rightDistance = rightUsable ? distance(drinkTarget, rightWrist) : Infinity
  const nearestWristDistance = Math.min(leftDistance, rightDistance)
  const wristNearMouth = nearestWristDistance <= thresholdPx
  const wristApproaching = (leftUsable && prevLeftD !== null && (prevLeftD - leftDistance) > approachDelta) || (rightUsable && prevRightD !== null && (prevRightD - rightDistance) > approachDelta)

  const useLegacySyntheticCandidates = !templateGroups.hasPositive
  const leftMotionCandidate = useLegacySyntheticCandidates && leftUsable ? getHandMotionCandidate('left', leftWrist, faceBox) : null
  const rightMotionCandidate = useLegacySyntheticCandidates && rightUsable ? getHandMotionCandidate('right', rightWrist, faceBox) : null
  const mouthOcclusionCandidate = useLegacySyntheticCandidates ? getMouthOcclusionCandidate(faceBox, mouthCenter, wristNearMouth) : null
  if (!useLegacySyntheticCandidates) {
    prevDrinkMotionSamples.left = null
    prevDrinkMotionSamples.right = null
  }
  if (!leftUsable) prevDrinkMotionSamples.left = null
  if (!rightUsable) prevDrinkMotionSamples.right = null
  const motionCandidates = [leftMotionCandidate, rightMotionCandidate, mouthOcclusionCandidate].filter(Boolean)
  const hasHandMotionCandidate = !!(leftMotionCandidate || rightMotionCandidate)

  const allCandidates = [...(detections || []), ...motionCandidates]
  const sampleMatchedDetection = allCandidates.find(d => !d.synthetic && isCupDetectionMatch(d) && isNearHandOrFace(d, leftWrist, rightWrist, faceBox, faceLandmarks))
  const waterDetection = allCandidates.find(d => !d.synthetic && d.score > (settings.objectScoreThreshold || DEFAULTS.objectScoreThreshold) && isWaterObject(d) && isNearHandOrFace(d, leftWrist, rightWrist, faceBox, faceLandmarks))
  const fallbackDetection = allCandidates.find(d => d.score > (settings.objectFallbackScoreThreshold || DEFAULTS.objectFallbackScoreThreshold) && isPotentialDrinkCandidate(d) && isNearHandOrFace(d, leftWrist, rightWrist, faceBox, faceLandmarks))
  const candidateObject = sampleMatchedDetection || waterDetection || fallbackDetection || null
  const candidateUsedFallback = !!fallbackDetection && !sampleMatchedDetection && !waterDetection
  const candidateUsedSampleMatch = !!sampleMatchedDetection
  if (candidateUsedSampleMatch) {
    _log.debug && _log.debug('[DRINK] Saved cup sample matched', sampleMatchedDetection)
  }
  if (candidateUsedFallback) {
    _log.debug && _log.debug('[DRINK] Using fallback drink candidate', fallbackDetection)
  }

  const objectNearFace = candidateObject && faceBox && isObjectNearFace(candidateObject, faceBox, faceLandmarks)
  const cupMatched = candidateUsedSampleMatch || (candidateObject && !candidateObject.synthetic && isCupDetectionMatch(candidateObject))
  const headTilted = isHeadTiltedDown(faceLandmarks)
  const mouthOpen = isMouthOpen(faceLandmarks)

  let objectNearHand = false
  if (candidateObject && faceBox) {
    objectNearHand = (leftUsable && isObjectNearPoint(candidateObject, leftWrist, faceBox)) || (rightUsable && isObjectNearPoint(candidateObject, rightWrist, faceBox))
  }
  const strongCupEvidence = !!candidateObject &&
    !candidateObject.synthetic &&
    (candidateUsedSampleMatch || cupMatched || !!waterDetection) &&
    (objectNearHand || objectNearFace)

  const mouthOcclusionOnly = !!candidateObject?.mouthOcclusion && !hasHandMotionCandidate && !wristApproaching
  const cupEvidence = !!candidateObject && !mouthOcclusionOnly && (
    cupMatched ||
    hasHandMotionCandidate ||
    (!candidateObject.mouthOcclusion && (objectNearHand || objectNearFace || candidateObject.synthetic)) ||
    (candidateObject.mouthOcclusion && (wristApproaching || drinkGestureState.hadCupEvidence))
  )
  const candidateApproaching = cupEvidence && wristApproaching
  const candidateAtMouth = cupEvidence && (objectNearFace || wristNearMouth)

  let drinkScore = 0
  const drinkEvidence = []
  if (wristNearMouth) {
    drinkScore += 0.75
    drinkEvidence.push('wrist-near-mouth')
  }
  if (wristApproaching) {
    drinkScore += 1
    drinkEvidence.push('wrist-approaching')
  }
  if (objectNearHand) {
    drinkScore += 1
    drinkEvidence.push('object-near-hand')
  }
  if (objectNearFace) {
    drinkScore += 2
    drinkEvidence.push('object-near-face')
  }
  if (candidateObject?.synthetic && !candidateObject.mouthOcclusion) {
    drinkScore += 1
    drinkEvidence.push('hand-motion-object')
  }
  if (candidateObject?.mouthOcclusion) {
    drinkScore += 0.5
    drinkEvidence.push('mouth-occlusion')
  }
  if (cupMatched) {
    drinkScore += 1
    drinkEvidence.push('cup-match')
  }
  if (mouthOpen && (objectNearFace || (cupEvidence && wristNearMouth))) {
    drinkScore += 1
    drinkEvidence.push('mouth-open')
  }
  if (headTilted && cupEvidence && (wristNearMouth || objectNearFace || objectNearHand)) {
    drinkScore += 0.5
    drinkEvidence.push('head-tilt')
  }

  const scoreThreshold = Math.max(settings.drinkScoreThreshold || 0, DEFAULTS.drinkScoreThreshold)
  const fallbackAllowed = !templateGroups.hasPositive || strongCupEvidence
  const gestureConfirmed = fallbackAllowed
    ? updateDrinkGestureState({ cupEvidence, candidateApproaching, candidateAtMouth })
    : false
  if (!fallbackAllowed) {
    resetDrinkGestureState()
  }
  const drank = fallbackAllowed && gestureConfirmed && drinkScore >= scoreThreshold
  if (drinkEvidence.length > 0) {
    _log.debug && _log.debug('[DRINK] Drink evidence', {
      score: drinkScore,
      threshold: scoreThreshold,
      fallbackAllowed,
      strongCupEvidence,
      hasPositiveDrinkTemplates: templateGroups.hasPositive,
      gestureConfirmed,
      state: drinkGestureState.phase,
      evidence: drinkEvidence,
      nearestWristDistance,
      distanceThreshold: thresholdPx,
      label: candidateObject?.class || candidateObject?.label,
      objectScore: candidateObject?.score,
      synthetic: !!candidateObject?.synthetic
    })
  }

  const confirmed = drinkDetector.update(drank)
  if (confirmed) {
    resetDrinkGestureState()
    if (isPresent) {
      lastDrinkTime = Date.now()
      _log.info && _log.info('[DRINK] Drink action confirmed while present, resetting lastDrinkTime')
    } else {
      _log.debug && _log.debug('[DRINK] Drink action confirmed while absent - ignoring')
    }
  }

  prevLeftWrist = leftWrist ? { x: leftWrist.x, y: leftWrist.y } : null
  prevRightWrist = rightWrist ? { x: rightWrist.x, y: rightWrist.y } : null

  const sinceDrinkMin = (Date.now() - lastDrinkTime) / 1000 / 60
  if (isPresent && sinceDrinkMin > (settings.drinkTimeoutMin || DEFAULTS.drinkTimeoutMin)) {
    _log.info && _log.info('[DRINK] No drink detected for', sinceDrinkMin.toFixed(2), 'minutes, sending reminder')
    notifyReminder('Worklyte', '请记得喝水', 'drink')
    lastDrinkTime = Date.now()
  }
}

// Use pose landmarks to determine whether the user is sitting.
function detectSittingByPose (pose) {
  // Do not perform sitting detection when no user is present
  if (!isPresent) {
    _log.debug && _log.debug('[POSE] Skipping sitting detection because no user is present')
    // Ensure timers are cleared while absent
    clearSittingTimer()
    return null
  }

  const res = evaluateSittingFromPose(pose, toPixelPoint, overlay.height, { torsoRatioThreshold: settings.sitFaceHeightRatioThreshold || DEFAULTS.sitFaceHeightRatioThreshold })
  if (res == null || res.isSitting === null) {
    _log.debug && _log.debug('[POSE] Not enough keypoints for sitting detection (delegated)')
    return null
  }
  lastPoseSitting = res.isSitting
  _log.debug && _log.debug('[POSE] Sitting detection (delegated)', res)
  updateSitting(res.isSitting)
  return res.isSitting
}

// 使用 pose 判断是否注视（启发式：鼻子与两眼连线中间）
function detectFocusByPose (pose) {
  // If user is not present, do not perform focus detection or force state.
  if (!isPresent) {
    try {
      focusStateDetector?.reset()
    } catch (err) {
      _log.warn && _log.warn('Failed to reset focusStateDetector when not present', err)
    }
    updateFocus(false)
    return
  }
  const res = evaluateFocusFromPose(pose, toPixelPoint, { thresholdPx: settings.focusPixelThreshold || 30 })
  if (!res || res.isFacing === null) {
    const confirmed = focusStateDetector?.update(null)
    if (confirmed === true) updateFocus(true)
    else if (confirmed === false) updateFocus(false)
    return
  }

  // Strong immediate confirmation: if nose is well within half the adaptive threshold
  // and yaw is significantly below configured yaw threshold, accept immediately.
  const yawThresh = settings.yawThresholdDeg || DEFAULTS.yawThresholdDeg
  const strongFacing = res.isFacing && res.diff < (res.thresholdPx * 0.5) && (res.yawDegrees || 0) < (yawThresh * 0.5)
  const strongNotFacing = !res.isFacing && (res.diff > (res.thresholdPx * 1.5) || (res.yawDegrees || 0) > (yawThresh * 1.5))

  // Only apply strong forcing when user is present (extra safety)
  if (isPresent && strongFacing) {
    try {
      focusStateDetector?.forceState(true)
    } catch (err) {
      _log.warn && _log.warn('Failed to force focus state true', err)
    }
    updateFocus(true)
    return
  }

  if (isPresent && strongNotFacing) {
    try {
      focusStateDetector?.forceState(false)
    } catch (err) {
      _log.warn && _log.warn('Failed to force focus state false', err)
    }
    updateFocus(false)
    return
  }

  const confirmed = focusStateDetector?.update(res.isFacing)
  if (confirmed === true) updateFocus(true)
  else if (confirmed === false) updateFocus(false)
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

function distance (p1, p2) {
  if (!p1 || !p2) return 0
  const dx = p1.x - p2.x
  const dy = p1.y - p2.y
  return Math.sqrt(dx * dx + dy * dy)
}

function distance3D (p1, p2) {
  if (!p1 || !p2) return 0
  const dx = ((p1.x || 0) - (p2.x || 0)) * overlay.width
  const dy = ((p1.y || 0) - (p2.y || 0)) * overlay.height
  const dz = ((p1.z || 0) - (p2.z || 0)) * overlay.width
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

function eyeAspectRatio (eye) {
  if (!eye || eye.length < 6) return 0
  // Convert normalized coordinates to pixel coordinates
  const points = eye.map(p => ({
    x: (p?.x || 0) * overlay.width,
    y: (p?.y || 0) * overlay.height
  }))

  const a = distance(points[1], points[5])
  const b = distance(points[2], points[4])
  const c = distance(points[0], points[3])
  return c === 0 ? 0 : (a + b) / (2.0 * c)
}

function eyeAspectRatio3D (eye) {
  if (!eye || eye.length < 6) return 0
  const a = distance3D(eye[1], eye[5])
  const b = distance3D(eye[2], eye[4])
  const c = distance3D(eye[0], eye[3])
  return c === 0 ? 0 : (a + b) / (2.0 * c)
}

function estimateFaceYawFromEyes (leftEye, rightEye) {
  if (!leftEye || !rightEye || leftEye.length < 6 || rightEye.length < 6) return 0

  const leftCenter = {
    x: ((leftEye[0].x || 0) + (leftEye[3].x || 0)) / 2,
    z: ((leftEye[0].z || 0) + (leftEye[3].z || 0)) / 2
  }
  const rightCenter = {
    x: ((rightEye[0].x || 0) + (rightEye[3].x || 0)) / 2,
    z: ((rightEye[0].z || 0) + (rightEye[3].z || 0)) / 2
  }

  const xDiff = Math.abs(rightCenter.x - leftCenter.x)
  if (xDiff === 0) return 0

  const zDiff = leftCenter.z - rightCenter.z
  const yawRadians = Math.atan2(zDiff, xDiff)
  const yawDegrees = Math.abs(yawRadians * 180 / Math.PI)
  return Math.min(45, yawDegrees)
}

function computeEAR (leftEye, rightEye) {
  const leftEAR2D = eyeAspectRatio(leftEye)
  const rightEAR2D = eyeAspectRatio(rightEye)
  const leftEAR3D = eyeAspectRatio3D(leftEye)
  const rightEAR3D = eyeAspectRatio3D(rightEye)

  const ear2D = (leftEAR2D + rightEAR2D) / 2.0
  const ear3D = (leftEAR3D + rightEAR3D) / 2.0

  if (!settings.enable3dEarWeighting) {
    return Math.max(ear2D, ear3D)
  }

  const yaw = estimateFaceYawFromEyes(leftEye, rightEye)
  const weight3D = Math.max(0, Math.min(1, (yaw - 5) / 20))
  const weight2D = 1 - weight3D

  return ear2D * weight2D + ear3D * weight3D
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



function parseTimeToMinutes(timeString) {
  if (!timeString || typeof timeString !== 'string') return null
  const parts = timeString.split(':').map(v => Number(v))
  if (parts.length !== 2 || parts.some(n => Number.isNaN(n))) return null
  return parts[0] * 60 + parts[1]
}

function getWorkTimeRanges() {
  const morningStart = parseTimeToMinutes(settings.workTimeMorningStart ?? DEFAULTS.workTimeMorningStart)
  const morningEnd = parseTimeToMinutes(settings.workTimeMorningEnd ?? DEFAULTS.workTimeMorningEnd)
  const afternoonStart = parseTimeToMinutes(settings.workTimeAfternoonStart ?? DEFAULTS.workTimeAfternoonStart)
  const afternoonEnd = parseTimeToMinutes(settings.workTimeAfternoonEnd ?? DEFAULTS.workTimeAfternoonEnd)
  const ranges = []
  if (morningStart !== null && morningEnd !== null && morningStart < morningEnd) {
    ranges.push([morningStart, morningEnd])
  }
  if (afternoonStart !== null && afternoonEnd !== null && afternoonStart < afternoonEnd) {
    ranges.push([afternoonStart, afternoonEnd])
  }
  if (ranges.length === 0) {
    ranges.push([540, 720], [840, 1050])
  }
  return ranges
}



function isWorkTime() {
  const now = new Date()
  const hour = now.getHours()
  const minute = now.getMinutes()
  const time = hour * 60 + minute
  const ranges = getWorkTimeRanges()
  const inWorkRange = ranges.some(([start, end]) => time >= start && time < end)

  const result = inWorkRange
  console.debug('Work time evaluation', { date: now.toDateString(), time, ranges, result })
  return result
}

function updateWorkTimeDisplay() {
  statusWorkTime.textContent = `正常：${formatDuration(dailyWorkTime, 'm')}\n加班：${formatDuration(dailyOvertime, 'm')}`
  statusWorkTime.style.whiteSpace = "pre-wrap"
}

function updateActivityDisplay() {
  const lastEnter = lastPresenceTime ? new Date(lastPresenceTime).toLocaleTimeString() : '-'
  const lastLeave = lastAbsenceTime ? new Date(lastAbsenceTime).toLocaleTimeString() : '-'
  statusActivity.textContent = `最后进入：${lastEnter}\n最后离开：${lastLeave}`
  statusActivity.style.whiteSpace = "pre-wrap"
}

function updateDrinkStatus() {
  if (!statusDrink) return
  if (!isPresent) {
    statusDrink.textContent = '无人：暂停'
    return
  }
  const sinceLastDrink = (Date.now() - lastDrinkTime) / 1000
  const sinceDrinkMin = sinceLastDrink / 60
  const groups = getDrinkTemplateGroups()
  const matchInfo = lastDrinkTemplateMatch
    ? `，正 ${lastDrinkTemplateMatch.score.toFixed(2)}/${lastDrinkTemplateMatch.threshold}${Number.isFinite(lastDrinkTemplateMatch.negativeScore) ? `，防误判 ${lastDrinkTemplateMatch.negativeScore.toFixed(2)}/${lastDrinkTemplateMatch.negativeThreshold}` : ''}${lastDrinkTemplateMatch.blockedByNegative ? '，已抑制' : ''}`
    : ''
  const templateInfo = groups.totalCount > 0
    ? `\n模板：正 ${groups.positiveCount} 个，防误判 ${groups.negativeCount} 个${matchInfo}`
    : '\n模板：未学习'
  if (sinceLastDrink < 20) {
    statusDrink.textContent = `刚刚喝过水${templateInfo}`
  } else {
    statusDrink.textContent = `未喝水：${formatDuration(sinceDrinkMin, 'm')}${templateInfo}`
  }
  statusDrink.style.whiteSpace = 'pre-wrap'
}

async function setup () {
  settings = await loadSettings()
  // instantiate focusStateDetector with loaded settings
  try {
    focusStateDetector = new FocusStateDetector({ confirmFrames: settings.focusConfirmFrames || DEFAULTS.focusConfirmFrames })
  } catch (err) {
    _log.warn && _log.warn('Failed to instantiate focusStateDetector', err)
    focusStateDetector = null
  }
  // lastDrinkTime is not persisted across launches; initialize from current time like blink tracking.
  lastDrinkTime = Date.now()
  currentMode = settings.mode || 'detect'
  await initI18n('zh-CN')
  await loadPackageInfo()
  await loadModels()
  await ensureObjectDetectorLoaded()
  await ensurePoseModelLoaded()
  await ensureHolisticModelLoaded()
  // attempt to initialize face-api (models served from local model server)
  try {
    if (window.faceapi && window.electronAPI?.getModelServerUrl) {
      const modelServerUrl = await window.electronAPI.getModelServerUrl()
      const faceApiModelsUrl = `${modelServerUrl}/assets/models/face-api`
      const ok = await faceLock.initFaceApi(faceApiModelsUrl)
      _log.info && _log.info('[FACE-LOCK] faceapi init:', ok, 'modelsUrl:', faceApiModelsUrl)
    }
  } catch (err) {
    _log.warn && _log.warn('faceapi init attempt failed', err)
  }
  // load primary face descriptor from store (if any)
  primaryMatchThreshold = settings.primaryMatchThreshold || DEFAULTS.primaryMatchThreshold || PRIMARY_DEFAULT_THRESHOLD
  await loadPrimaryFaceFromStore()
  attachEvents()
  await loadSavedCupDescriptor()
  await loadDrinkActionTemplates()
  initializeConfirmDialog()
  if (window.electronAPI?.onCheckUnsaved) {
    window.electronAPI.onCheckUnsaved(() => {
      console.log('Received check-unsaved request, sending result:', hasUnsavedSettingsChanges)
      window.electronAPI.sendUnsavedResult(hasUnsavedSettingsChanges)
    })
  }
  if (window.electronAPI?.onShowUnsavedDialog) {
    window.electronAPI.onShowUnsavedDialog(async () => {
      console.log('Received show-unsaved-dialog request')
      const result = await showModalDialog({
        title: '未保存的设置',
        message: '您有未保存的设置更改。关闭程序将丢失这些更改。',
        buttons: [
          { label: '保存并关闭', class: 'primary' },
          { label: '放弃更改', class: 'danger' },
          { label: '取消', class: 'secondary' }
        ],
        showCheckbox: false
      })
      if (result.response === 0) { // 保存
        await saveSettings()
        window.electronAPI.sendSettingsSaved()
        window.electronAPI.sendUnsavedDialogResult('save')
      } else if (result.response === 1) { // 放弃
        window.electronAPI.sendUnsavedDialogResult('discard')
      } else { // 取消
        window.electronAPI.sendUnsavedDialogResult('cancel')
      }
    })
  }
  if (window.electronAPI?.onShowCloseDialog) {
    window.electronAPI.onShowCloseDialog(async () => {
      console.log('Received close-dialog request from main process')
      const result = await openCloseDialog()
      console.log('User selected close dialog option:', result)
      window.electronAPI.sendCloseDialogResult(result)
    })
  }
  if (window.electronAPI?.onPostponeDetection) {
    window.electronAPI.onPostponeDetection((option) => {
      console.info('Received postpone detection request from main process:', option)
      applyDelay(option)
    })
  }
  if (window.electronAPI?.onEnterDndMode) {
    window.electronAPI.onEnterDndMode(() => {
      console.info('Received enter DND mode request from main process')
      setMode('dnd', 'system')
    })
  }
  if (window.electronAPI?.onRestoreDetection) {
    window.electronAPI.onRestoreDetection(() => {
      console.info('Received restore detection request from main process')
      setMode('detect', 'restore')
    })
  }
  resizeCanvas(640, 480)
  populateSettingsForm()
  await loadDailyStats()
  updateModeUI()
  updateAutoStartStatus() // Update auto-start status indicator
  updateDrinkStatus()
  if (typeof showPage === 'function') showPage('mainPage')
  await autoStartCamera()

  document.addEventListener('visibilitychange', () => {
    console.info('document visibility changed: ', document.visibilityState)
    if (document.visibilityState === 'visible' && currentMode === 'detect' && !detectionActive) {
      console.info('restoring detection after visibility change')
      startDetectionLoop()
    }
  })

  window.addEventListener('focus', () => {
    console.info('window focused')
    if (currentMode === 'detect' && !detectionActive) {
      console.info('restoring detection after focus')
      startDetectionLoop()
    }
  })

  if (window.electronAPI?.minimizeToTray) {
    if (settings.startMinimized) {
      notifyReminder('Worklyte', '程序已启动')
      console.log('App started in minimized mode, showing notification')
    } else {
      console.log('App started normally, no startup notification')
    }
    //await window.electronAPI.minimizeToTray()
  }
}

async function updateWorkTime() {
  const now = Date.now()
  const currentDate = new Date().toDateString()

  // Check if it's a new day
  if (currentDate !== lastDate) {
    console.log(`New day detected: ${currentDate}, resetting work time stats. Previous work: ${dailyWorkTime.toFixed(2)}m, overtime: ${dailyOvertime.toFixed(2)}m`)
    dailyWorkTime = 0
    dailyOvertime = 0
    lastDate = currentDate
    // Save reset values to store (non-blocking)
    if (window.electronAPI?.setStoreItem) {
      window.electronAPI.setStoreItem('worklyte.dailyWorkTime', '0').catch(() => {})
      window.electronAPI.setStoreItem('worklyte.dailyOvertime', '0').catch(() => {})
      window.electronAPI.setStoreItem('worklyte.lastDate', lastDate).catch(() => {})
    }
  }

  const elapsedMs = now - lastWorkCheckTime
  const elapsedMin = elapsedMs / 60000
  lastWorkCheckTime = now

  if (isPresent) {
    if (isWorkTime()) {
      dailyWorkTime += elapsedMin
      console.debug(`Work time updated: +${elapsedMin.toFixed(3)}m, total: ${dailyWorkTime.toFixed(2)}m`)
    } else {
      dailyOvertime += elapsedMin
      console.debug(`Overtime updated: +${elapsedMin.toFixed(3)}m, total: ${dailyOvertime.toFixed(2)}m`)
    }
    // Persist updated values (non-blocking)
      // Use throttled writes to avoid high-frequency persistence
      setStoreItemThrottled('worklyte.dailyWorkTime', dailyWorkTime.toString(), 30 * 1000)
      setStoreItemThrottled('worklyte.dailyOvertime', dailyOvertime.toString(), 30 * 1000)
      setStoreItemThrottled('worklyte.lastDate', lastDate, 30 * 1000)

    // Save to daily stats (async)
    const today = formatLocalDate(new Date())
    loadDailyStatsForDate(today).then(stats => {
      stats.workTime = dailyWorkTime
      stats.overtime = dailyOvertime
      saveDailyStats(today, stats).catch(err => console.warn('Failed to save daily stats', err))
    }).catch(err => {
      console.warn('Failed to load daily stats for saving', err)
    })

    updateWorkTimeDisplay()
    sendFloatingData()
  }
}

// Global test function for debugging
window.testSitReminder = function() {
  console.log('[TEST] Manually triggering sit reminder...')
  // Simulate sitting for more than threshold
  const thresholdMs = (settings.sitTimeoutMin || DEFAULTS.sitTimeoutMin) * 60 * 1000
  sittingStart = Date.now() - thresholdMs - 1000 // 1 second over threshold
  sitReminderActive = false
  console.log(`[TEST] Set sittingStart to ${new Date(sittingStart).toISOString()}, threshold: ${settings.sitTimeoutMin || DEFAULTS.sitTimeoutMin} min`)

  // Trigger updateSitting with isSitting = true
  updateSitting(true)
  console.log('[TEST] Called updateSitting(true)')
}

initStatsPage()
setup()

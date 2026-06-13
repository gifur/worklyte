import * as stats from './lib/stats.js'
import DrinkDetector from './lib/drink-detector.js'
import { evaluateSittingFromPose } from './lib/sitting-detector.js'
import { evaluateFocusFromPose } from './lib/focus-detector.js'
import FocusStateDetector from './lib/focus-state-detector.js'
import { createPresenceStabilizer } from './lib/presence-stabilizer.js'
import { setStoreItemThrottled, flushStoreWrites, setStoreItem, getStoreItem, deleteStoreItem } from './lib/store.js'
import * as faceLock from './lib/face-lock.js'
import { PersonalizedDrinkTemplateDetector, dtwDistance, trimDrinkFeatureSequence } from './lib/drink-template-detector.js'
import { createDiagnosticsUI, getErrorMessage } from './lib/diagnostics-ui.js'
import { createModelManager } from './lib/model-manager.js'
import logger, { logHotPath } from './lib/logger.js'
import { DEFAULT_SETTINGS } from './lib/default-settings.js'
import { mergeAndNormalizeSettings, normalizeSettings } from './lib/settings-schema.js'
import { formatDuration, formatLocalDateTime } from './lib/time-format.js'
import { getWorkTimeRanges, isWithinWorkTime } from './lib/worktime.js'
import { createStatusMessageController } from './ui/status-message.js'
import { createMainView } from './ui/main-view.js'
import { createDelayCycleController } from './ui/delay-cycle.js'
import { createConfirmDialog, DIALOG_CANCEL_RESPONSE } from './ui/confirm-dialog.js'
import { createNavigation } from './ui/navigation.js'
import { createSettingsPage } from './ui/settings-page.js'
import { createStatsPage } from './ui/stats-page.js'
import { applyDebugModeAtLaunch } from './ui/debug-mode.js'
import { createLoadingOverlay } from './ui/loading-overlay.js'
import { createCameraController } from './lib/camera-controller.js'
import { shouldUseObjectDetectorForDrink } from './lib/detection-policy.js'
import { createReminderService } from './lib/reminder-service.js'
import { createDailyStatsCache } from './lib/daily-stats-cache.js'
import { createRateLimitedLogger } from './lib/rate-limited-logger.js'
import { attachRendererIpcHandlers } from './lib/renderer-ipc.js'
import { createWorktimeTracker } from './lib/worktime-tracker.js'
import { createMotionActivityTracker } from './lib/motion-activity-tracker.js'
import { createDetectionScheduler } from './lib/detection-scheduler.js'
import { createDetectionLoopController } from './lib/detection-loop.js'
import { getDetectionCapabilities } from './lib/detection-capabilities.js'
import { getActivityPolicy } from './lib/activity-policy.js'
import { createSittingStateStabilizer } from './lib/sitting-state-stabilizer.js'
import { createNightActivityDetector } from './lib/night-activity-detector.js'
import { createOnboardingGuide } from './ui/onboarding-guide.js'
import { initializeSettingsCollapsibleSections } from './ui/collapsible-section.js'
import { ICONS, hydrateIcons } from './ui/icons.js'
import { createStartupObserver } from './lib/startup-observer.js'
import { buildFloatingDataPayload as buildFloatingDataSnapshot, getFloatingDataSignature } from './lib/floating-data.js'
import { applyOnboardingBackgroundGuardianSettings } from './lib/onboarding-background-guardian.js'
import { getOnboardingCameraActionState } from './lib/onboarding-camera-actions.js'

const MODEL_LOAD_TIMEOUT_MS = 15000
const STARTUP_OVERLAY_MAX_WAIT_MS = MODEL_LOAD_TIMEOUT_MS + 5000
const STARTUP_OVERLAY_POLL_MS = 100
const ONBOARDING_GUIDE_COMPLETED_KEY = 'worklyte.onboardingGuideCompleted'
const ONBOARDING_MODE_SELECTION_DELAY_MS = 150
const NIGHT_REMINDER_SNOOZE_MINUTES = Object.freeze({
  eyeRestReminder: 5,
  drinkReminder: 10,
  inputReminder: 15
})

const startupOverlay = document.getElementById('startupOverlay')
const video = document.getElementById('video')
const overlay = document.getElementById('overlay')
const ctx = overlay.getContext('2d')
const cameraSelect = document.getElementById('cameraSelect')
const btnStart = document.getElementById('btnStart')
const mainControlsMenuBtn = document.getElementById('mainControlsMenuBtn')
const mainControlsPanel = document.getElementById('mainControlsPanel')
const toggleVideo = document.getElementById('toggleVideo')
const toggleOverlay = document.getElementById('toggleOverlay')
const openSettingsHubBtn = document.getElementById('openSettingsHubBtn')
const updateAvailableBtn = document.getElementById('updateAvailableBtn')
const topBarActions = document.getElementById('topBarActions')
const backToMainBtn = document.getElementById('backToMainBtn')
const navSettings = document.getElementById('navSettings')
const navDiagnostics = document.getElementById('navDiagnostics')
const navStats = document.getElementById('navStats')
const navAbout = document.getElementById('navAbout')
const mainPage = document.getElementById('mainPage')
const secondaryPage = document.getElementById('secondaryPage')
const settingsPage = document.getElementById('settingsPage')
const diagnosticsPage = document.getElementById('diagnosticsPage')
const statsPage = document.getElementById('statsPage')
const aboutPage = document.getElementById('aboutPage')
const settingsForm = document.getElementById('settingsForm')
const restartOnboardingBtn = document.getElementById('restartOnboarding')
const restoreDefaultsBtn = document.getElementById('restoreDefaults')
const registerPrimaryFaceBtn = document.getElementById('registerPrimaryFaceBtn')
const clearPrimaryFaceBtn = document.getElementById('clearPrimaryFaceBtn')
const trainDrinkActionMainBtn = document.getElementById('trainDrinkActionMainBtn')
const resetDrinkActionTemplatesBtn = document.getElementById('resetDrinkActionTemplatesBtn')
const statusPresence = document.getElementById('statusPresence')
const statusBlink = document.getElementById('statusBlink')
const statusDrink = document.getElementById('statusDrink')
const statusSit = document.getElementById('statusSit')
const statusInputActivity = document.getElementById('statusInputActivity')
const statusFocus = document.getElementById('statusFocus')
const diagPresence = document.getElementById('diagPresence')
const diagBlink = document.getElementById('diagBlink')
const diagDrink = document.getElementById('diagDrink')
const diagSit = document.getElementById('diagSit')
const diagInputActivity = document.getElementById('diagInputActivity')
const diagFocus = document.getElementById('diagFocus')
const statusWorkTime = document.getElementById('statusWorkTime')
const statusActivity = document.getElementById('statusActivity')
const guardianStatus = document.getElementById('guardianStatus')
const guardianStatusIcon = document.getElementById('guardianStatusIcon')
const guardianStatusTitle = document.getElementById('guardianStatusTitle')
const guardianStatusDescription = document.getElementById('guardianStatusDescription')
const guardianStatusMeta = document.getElementById('guardianStatusMeta')
const startupObservationCard = document.getElementById('startupObservationCard')
const startupObservationDetails = document.getElementById('startupObservationDetails')
const startupObservationTimeline = document.getElementById('startupObservationTimeline')
const drinkTemplateSummaryEl = document.getElementById('drinkTemplateSummary')
const sitStatusRow = document.getElementById('sitStatusRow')
const inputActivityCard = document.getElementById('inputActivityCard')
const statusMessage = document.getElementById('statusMessage')
const primaryFaceStatusEl = document.getElementById('primaryFaceStatus')
const drinkTemplateStatusEl = document.getElementById('drinkTemplateStatus')
const diagnosticsDetailsEl = document.getElementById('diagnosticsDetails')
const refreshDiagnosticsBtn = document.getElementById('refreshDiagnosticsBtn')
const autoStartStatusEl = document.getElementById('autoStartStatus')
const toggleModeBtn = document.getElementById('toggleMode')
const delayCycleButton = document.getElementById('delayCycleButton')
const delayCycleLabel = document.getElementById('delayCycleLabel')
const delayCountdownText = document.getElementById('delayCountdownText')
const delayHoverText = document.getElementById('delayHoverText')
const videoPane = document.getElementById('videoPane')

hydrateIcons()

if (updateAvailableBtn) topBarActions?.appendChild(updateAvailableBtn)
if (openSettingsHubBtn) topBarActions?.appendChild(openSettingsHubBtn)
if (openSettingsHubBtn) openSettingsHubBtn.innerHTML = ICONS.settings
if (updateAvailableBtn) updateAvailableBtn.innerHTML = ICONS.update
if (delayCycleButton) {
  const iconTemplate = document.createElement('template')
  iconTemplate.innerHTML = ICONS.delayCycle
  const iconEl = iconTemplate.content.firstElementChild
  if (iconEl) delayCycleButton.querySelector('svg')?.replaceWith(iconEl)
}
const loadingOverlay = createLoadingOverlay({ existingEl: startupOverlay })
let currentStartupOverlay = startupOverlay
const STARTUP_ENVIRONMENT_FALLBACK_COUNTDOWN_SEC = 10
let startupDetectionEnvironmentFallbackDeclined = false
let suppressStartupNoCameraDialog = false
let visualDetectionUnavailableNoticeShown = false
const CAMERA_TOGGLE_CAMERA_ICON = ICONS.camera
const CAMERA_TOGGLE_REFRESH_ICON = ICONS.cameraRefresh

const MAIN_CONTROLS_MENU_ICONS = Object.freeze({
  expanded: ICONS.mainControlsMenuExpanded,
  collapsed: ICONS.mainControlsMenuCollapsed
})

function updateMainControlsMenuIcon(expanded = false) {
  if (!mainControlsMenuBtn) return
  mainControlsMenuBtn.innerHTML = expanded ? MAIN_CONTROLS_MENU_ICONS.expanded : MAIN_CONTROLS_MENU_ICONS.collapsed
}

function hideStartupOverlay() {
  loadingOverlay.hide(currentStartupOverlay)
  currentStartupOverlay = null
}

function showStartupOverlay() {
  currentStartupOverlay = loadingOverlay.show()
}

function hideInteractiveLoadingOverlays() {
  const overlays = Array.from(document.querySelectorAll('.loading-overlay'))
    .filter(overlayEl => overlayEl && !overlayEl.classList.contains('loading-overlay-hidden'))
  if (overlays.length === 0) return

  overlays.forEach(overlayEl => loadingOverlay.hide(overlayEl))
  currentStartupOverlay = null
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function waitForNextFrame() {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve())
    else setTimeout(resolve, 0)
  })
}

const startupObserver = createStartupObserver({
  detailsEl: startupObservationDetails,
  timelineEl: startupObservationTimeline
})
const startupClock = startupObserver.clock
const {
  recordStartupEvent,
  startStartupStep,
  endStartupStep,
  isStartupStepEnded,
  observeStartupStep
} = startupObserver

recordStartupEvent('Renderer 脚本开始执行')

let startupVideoNotReadyLogged = false
let startupPrimaryPresenceFastCommitUsed = false

function markStartupDetectionLoopStarted() {
  recordStartupEvent('检测循环已启动')
  startStartupStep('firstDetectionTick', '等待首次检测 tick')
  startStartupStep('videoReadyForDetection', '等待检测视频帧就绪')
}

function markStartupDetectionTickStart() {
  if (!isStartupStepEnded('firstDetectionTick')) {
    endStartupStep('firstDetectionTick', 'ok')
  }
}

function markStartupVideoNotReady(readyState) {
  if (startupVideoNotReadyLogged) return
  startupVideoNotReadyLogged = true
  recordStartupEvent('检测 tick 视频未就绪', `readyState=${readyState}`)
}

function markStartupFaceMeshSendStart() {
  if (!isStartupStepEnded('videoReadyForDetection')) {
    endStartupStep('videoReadyForDetection', `readyState=${video?.readyState ?? '-'}`)
  }
  startStartupStep('firstFaceMeshSend', '首次 FaceMesh send')
  startStartupStep('firstFaceMeshResults', '等待首次 FaceMesh 回调')
}

function markStartupFaceMeshSendEnd() {
  endStartupStep('firstFaceMeshSend', 'ok')
}

function markStartupFaceMeshSendError(err) {
  endStartupStep('firstFaceMeshSend', 'error')
  endStartupStep('firstFaceMeshResults', 'error')
  recordStartupEvent('首次 FaceMesh send 失败', getErrorMessage(err))
}

function markStartupFaceMeshResults(rawHasFace) {
  if (!isStartupStepEnded('firstFaceMeshResults')) {
    endStartupStep('firstFaceMeshResults', rawHasFace ? '有人脸' : '无人脸')
    recordStartupEvent('首次 FaceMesh raw 结果', rawHasFace ? 'rawHasFace=true' : 'rawHasFace=false')
  }
}

function canFastCommitStartupPrimaryPresence(rawHasFace) {
  return !startupPrimaryPresenceFastCommitUsed &&
    settings.presenceStateStabilization &&
    rawHasFace &&
    !isPresent &&
    faceLock.isFaceApiDescriptorPayload(primaryFace) &&
    primaryMatch &&
    isStartupStepEnded('firstPrimaryFaceMatch')
}

function warmupFaceApiForPrimaryLock() {
  if (!faceLock.isFaceApiDescriptorPayload(primaryFace)) return Promise.resolve(false)
  return observeStartupStep('faceApiWarmup', 'face-api 当前用户锁定模型预热', async () => {
    const modelBaseUrl = await getFaceApiModelBaseUrl()
    if (!modelBaseUrl) return false
    return faceLock.initFaceApi(modelBaseUrl, {
      win: window,
      timeoutMs: MODEL_LOAD_TIMEOUT_MS
    })
  })
}

async function waitForStartupDetectionReady({ timeoutMs = STARTUP_OVERLAY_MAX_WAIT_MS } = {}) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    if (currentMode !== 'detect') return 'mode-not-detect'
    if (!video?.srcObject) return 'camera-stopped'
    if (isDetectionLoopActive()) return 'ready'
    await wait(STARTUP_OVERLAY_POLL_MS)
  }
  return 'timeout'
}

async function waitForDetectionLoopActive({ timeoutMs = MODEL_LOAD_TIMEOUT_MS } = {}) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    if (isDetectionLoopActive()) return true
    await wait(100)
  }
  return false
}

// Stats page elements
const dateRangeInput = document.getElementById('dateRange')
const periodSelect = document.getElementById('periodSelect')
const refreshStatsBtn = document.getElementById('refreshStats')
const resetAllStatsBtn = document.getElementById('resetAllStats')
const blinkRemindersCountEl = document.getElementById('blinkRemindersCount')
const sitRemindersCountEl = document.getElementById('sitRemindersCount')
const drinkRemindersCountEl = document.getElementById('drinkRemindersCount')
const inputRemindersCountEl = document.getElementById('inputRemindersCount')
const totalWorkTimeEl = document.getElementById('totalWorkTime')
const totalOvertimeEl = document.getElementById('totalOvertime')
const statsInsightsSummaryEl = document.getElementById('statsInsightsSummary')
const statsInsightsListEl = document.getElementById('statsInsightsList')
const detailsGrid = document.getElementById('detailsGrid')
const statsChartCanvas = document.getElementById('statsLineChart')
const worktimeChartCanvas = document.getElementById('worktimeLineChart')
const aboutAuthorEl = document.getElementById('aboutAuthor')
const aboutVersionEl = document.getElementById('aboutVersion')
const appVersionEl = document.getElementById('appVersion')
const checkUpdateBtn = document.getElementById('checkUpdateBtn')
const offlineUpdateBtn = document.getElementById('offlineUpdateBtn')
const updateStatusEl = document.getElementById('updateStatus')
const donationSection = document.querySelector('.donation-section')
const openOfficialSiteBtn = document.getElementById('openOfficialSiteBtn')
const openGiteeBtn = document.getElementById('openGiteeBtn')
const openReleaseNotesBtn = document.getElementById('openReleaseNotesBtn')
const confirmModal = document.getElementById('confirmModal')
const confirmTitleEl = document.getElementById('confirmTitle')
const confirmMessageEl = document.getElementById('confirmMessage')
const confirmCheckboxLabel = document.getElementById('confirmCheckboxLabel')
const confirmCheckbox = document.getElementById('confirmCheckbox')
const confirmCheckboxText = document.getElementById('confirmCheckboxText')
const confirmActions = document.getElementById('confirmActions')
const onboardingGuideEl = document.getElementById('onboardingGuide')
const onboardingProgressLine = document.getElementById('onboardingProgressLine')
const onboardingPrevBtn = document.getElementById('onboardingPrevBtn')
const onboardingNextBtn = document.getElementById('onboardingNextBtn')
const onboardingSkipBtn = document.getElementById('onboardingSkipBtn')
const onboardingCompleteBtn = document.getElementById('onboardingCompleteBtn')
const onboardingSteps = Array.from(document.querySelectorAll('[data-onboarding-step]'))
const onboardingCameraPreview = document.getElementById('onboardingCameraPreview')
const onboardingCameraPlaceholder = document.getElementById('onboardingCameraPlaceholder')
const onboardingCameraStatus = document.getElementById('onboardingCameraStatus')
const onboardingBackgroundGuardian = document.getElementById('onboardingBackgroundGuardian')
const onboardingEnvironmentChoiceCards = Array.from(document.querySelectorAll('[data-onboarding-environment-choice]'))

const mainView = createMainView({
  elements: {
    statusPresence,
    statusBlink,
    statusDrink,
    statusSit,
    statusInputActivity,
    statusFocus,
    statusWorkTime,
    statusActivity,
    guardianStatus,
    guardianStatusIcon,
    guardianStatusTitle,
    guardianStatusDescription,
    guardianStatusMeta,
    drinkTemplateSummaryEl,
    diagPresence,
    diagBlink,
    diagDrink,
    diagSit,
    diagInputActivity,
    diagFocus,
    diagnosticsDetailsEl,
    toggleModeBtn,
    mainControlsMenuBtn,
    refreshDiagnosticsBtn,
    primaryFaceStatusEl,
    registerPrimaryFaceBtn,
    drinkTemplateStatusEl,
    trainDrinkActionMainBtn,
    aboutAuthorEl,
    aboutVersionEl,
    appVersionEl
  }
})

const statusMessages = createStatusMessageController(statusMessage)
const showStatusMessage = statusMessages.show
const showTimedStatusMessage = statusMessages.showTimed

const PROJECT_HOME_URL = 'https://gitee.com/gifur/worklyte'
const PROJECT_RELEASES_URL = 'https://gitee.com/gifur/worklyte/releases'
const UPDATE_AUTO_CHECK_STATE_KEY = 'worklyte.updateAutoCheckState'
const UPDATE_AUTO_CHECK_STARTUP_DELAY_MS = 20 * 1000
const UPDATE_AUTO_CHECK_DAILY_HOUR = 13
const UPDATE_AUTO_CHECK_MAX_PER_DAY = 1
let appVariantInfo = {
  variant: 'public',
  showDonation: false,
  updateSupported: true,
  offlineUpdateSupported: false,
  projectHomeUrl: PROJECT_HOME_URL,
  projectRepositoryUrl: PROJECT_HOME_URL,
  projectReleasesUrl: PROJECT_RELEASES_URL,
  updateAutoCheck: {
    mode: 'daily-once',
    hour: UPDATE_AUTO_CHECK_DAILY_HOUR,
    startupDelayMs: UPDATE_AUTO_CHECK_STARTUP_DELAY_MS,
    maxPerDay: UPDATE_AUTO_CHECK_MAX_PER_DAY
  }
}
const hideStatusMessage = statusMessages.hide
const confirmDialog = createConfirmDialog({
  modal: confirmModal,
  titleEl: confirmTitleEl,
  messageEl: confirmMessageEl,
  checkboxLabelEl: confirmCheckboxLabel,
  checkboxEl: confirmCheckbox,
  checkboxTextEl: confirmCheckboxText,
  actionsEl: confirmActions,
  win: window
})
const showModalDialog = confirmDialog.show
const openConfirmDialog = confirmDialog.openConfirm
const openCloseDialog = confirmDialog.openClose
const initializeConfirmDialog = confirmDialog.initialize
const onboardingGuide = createOnboardingGuide({
  modal: onboardingGuideEl,
  steps: onboardingSteps,
  progressLine: onboardingProgressLine,
  prevBtn: onboardingPrevBtn,
  nextBtn: onboardingNextBtn,
  completeBtn: onboardingCompleteBtn,
  storeKey: ONBOARDING_GUIDE_COMPLETED_KEY,
  getStoreItem,
  setStoreItem,
  onStepChange: handleOnboardingStepChange,
  onNext: handleOnboardingNext,
  onPrev: handleOnboardingPrev,
  onComplete: handleOnboardingComplete,
  logger
})
const limitedLogger = createRateLimitedLogger(logger)
let hasUnsavedSettingsChanges = false
const dailyStatsCache = createDailyStatsCache({
  statsApi: stats,
  flushIntervalMs: DEFAULT_SETTINGS.statsFlushIntervalMs
})
const worktimeTracker = createWorktimeTracker()
let workStatsPersistTimer = null
let workStatsPersistInFlight = null
let lastFloatingDataSentAt = 0
let lastFloatingDataSignature = ''
let floatingDataTimer = null
const STATUS_UI_UPDATE_INTERVAL_MS = 1000
const statusUiLastUpdatedAt = new Map()
let latestAvailableUpdateResult = null
let autoUpdateStartupTimer = null
let autoUpdateDailyTimer = null
let autoUpdateCheckInFlight = false

function shouldRunStatusUiUpdate(key, { force = false, intervalMs = STATUS_UI_UPDATE_INTERVAL_MS, now = Date.now() } = {}) {
  if (force) {
    statusUiLastUpdatedAt.set(key, now)
    return true
  }
  if (!statusUiLastUpdatedAt.has(key)) {
    statusUiLastUpdatedAt.set(key, now)
    return true
  }
  const lastUpdatedAt = statusUiLastUpdatedAt.get(key)
  if (now - lastUpdatedAt < intervalMs) return false
  statusUiLastUpdatedAt.set(key, now)
  return true
}

async function flushPerformanceWrites(statsDate = formatLocalDate(new Date())) {
  if (workStatsPersistTimer) {
    clearTimeout(workStatsPersistTimer)
    workStatsPersistTimer = null
  }
  await persistWorkStats(statsDate)
  await Promise.allSettled([
    flushStoreWrites(),
    dailyStatsCache.flush()
  ])
}

function resetBlinkTimer() {
  const before = lastBlinkTime
  lastBlinkTime = Date.now()
  logger.info(`[BLINK] Reset blink timer: before=${new Date(before).toISOString()}, after=${new Date(lastBlinkTime).toISOString()}`)
  blinkFrameCount = 0
  eyeClosedFrameCount = 0
  eyeOpenFrameCount = 0
  isEyesClosed = false
}

function isOverlayEnabled() {
  return !!toggleOverlay?.checked
}

function clearOverlay() {
  ctx.clearRect(0, 0, overlay.width, overlay.height)
}

function buildFloatingDataPayload() {
  const worktime = worktimeTracker.getSnapshot()
  return buildFloatingDataSnapshot({
    worktime,
    nightEnvironment: isNightEnvironment(),
    nightActivityState: lastNightActivitySnapshot?.state,
    nightNextReminders: {
      inputReminderMs: lastNightActivitySnapshot?.nextInputReminderMs,
      eyeRestReminderMs: lastNightActivitySnapshot?.nextEyeRestReminderMs,
      drinkReminderMs: lastNightActivitySnapshot?.nextDrinkReminderMs
    },
    currentMode,
    modeLabel: getModeDisplayText(),
    isPresent,
    visualDetectionRunning: Boolean(video?.srcObject),
    lastBlinkTime,
    sittingStart,
    lastDrinkTime,
    thresholds: {
      blinkTimeoutSec: settings.blinkTimeoutSec || DEFAULTS.blinkTimeoutSec,
      sitTimeoutMin: settings.sitTimeoutMin || DEFAULTS.sitTimeoutMin,
      drinkTimeoutMin: settings.drinkTimeoutMin || DEFAULTS.drinkTimeoutMin
    },
    reminders: {
      blink: isSettingEnabled('enableBlinkReminder'),
      sit: isSettingEnabled('enableSittingReminder') && !isNightEnvironment(),
      drink: isSettingEnabled('enableDrinkReminder')
    },
    now: Date.now()
  })
}

function updateGuardianStatus(payload = buildFloatingDataPayload()) {
  mainView.updateGuardianStatus(payload?.runState)
}

function sendFloatingData(force = false) {
  const payload = buildFloatingDataPayload()
  updateGuardianStatus(payload)
  if (!window.electronAPI?.updateFloatingData) return
  const signature = getFloatingDataSignature(payload)
  if (!force && signature === lastFloatingDataSignature) return

  const intervalMs = Math.max(250, Number(settings.floatingUpdateIntervalMs || DEFAULTS.floatingUpdateIntervalMs))
  const now = Date.now()

  if (!force && now - lastFloatingDataSentAt < intervalMs) {
    if (!floatingDataTimer) {
      floatingDataTimer = setTimeout(() => {
        floatingDataTimer = null
        sendFloatingData(false)
      }, intervalMs - (now - lastFloatingDataSentAt))
    }
    return
  }

  if (floatingDataTimer) {
    clearTimeout(floatingDataTimer)
    floatingDataTimer = null
  }
  lastFloatingDataSentAt = now
  lastFloatingDataSignature = signature
  window.electronAPI.updateFloatingData(payload)
} 

function updateModeUI() {
  mainView.updateMode({
    label: getModeDisplayText(),
    manualDndActive,
    delayActive: isDelayActive()
  })
  updateSetupGuidanceUI()
  updateGuardianStatus()
}

function updateSetupGuidanceUI() {
  if (isNightEnvironment()) {
    mainView.updateSetupGuidance({ needsPrimaryFace: false, needsDrinkTemplate: false })
    return
  }
  const cameraRunning = Boolean(video?.srcObject)
  const detectionRunning = currentMode === 'detect' && isDetectionLoopActive()
  const shouldGuide = cameraRunning && detectionRunning
  const needsPrimaryFace = shouldGuide && !faceLock.isFaceApiDescriptorPayload(primaryFace)
  const needsDrinkTemplate = shouldGuide && !getDrinkTemplateGroups().hasPositive

  mainView.updateSetupGuidance({
    needsPrimaryFace,
    needsDrinkTemplate
  })
}

function isNightEnvironment() {
  return (settings.detectionEnvironment || DEFAULTS.detectionEnvironment) === 'night'
}

function hasCameraDevices() {
  return Boolean(cameraSelect?.options?.length)
}

function isSettingEnabled(name) {
  return settings?.[name] !== false
}

function isSettingsFormSwitchEnabled(name) {
  const control = settingsForm?.elements?.[name]
  return control ? !!control.checked : isSettingEnabled(name)
}

function getCurrentDetectionCapabilities({ videoRunning = !!video?.srcObject, now = Date.now() } = {}) {
  const groups = getDrinkTemplateGroups()
  return getDetectionCapabilities({
    settings,
    defaults: DEFAULTS,
    currentMode,
    detectionPaused: isDetectionPaused(now),
    videoRunning,
    isPresent,
    hasPositiveDrinkTemplates: groups.hasPositive,
    drinkTrainingActive
  })
}

function shouldStartVisualDetection() {
  return getCurrentDetectionCapabilities().faceMeshNeeded
}

function hasEnabledCameraDetectionDimensions() {
  return getDetectionCapabilities({
    settings,
    defaults: DEFAULTS,
    currentMode,
    detectionPaused: isDetectionPaused(),
    videoRunning: true,
    isPresent: true,
    hasPositiveDrinkTemplates: getDrinkTemplateGroups().hasPositive,
    drinkTrainingActive
  }).faceMeshNeeded
}

function shouldHideVideoPane(night = isNightEnvironment()) {
  return night || isOnboardingSessionActive() || !toggleVideo?.checked
}

async function revealVideoPaneForCalibration(reason = 'calibration') {
  if (isNightEnvironment()) return false
  const wasVideoVisible = !!toggleVideo?.checked
  const restoreVideoVisibility = () => {
    if (toggleVideo) toggleVideo.checked = wasVideoVisible
    if (video) video.style.display = wasVideoVisible ? 'block' : 'none'
    updateDetectionEnvironmentUI()
  }

  if (toggleVideo) toggleVideo.checked = true
  if (video) video.style.display = 'block'
  updateDetectionEnvironmentUI()

  if (video?.srcObject) return true
  if (cameraSelect?.options?.length) {
    try {
      detectionScheduler.markUserOperation(Date.now())
      motionActivityTracker.markActive(Date.now())
      await startCamera()
      visualDetectionUnavailableNoticeShown = false
      return true
    } catch (err) {
      logger.warn(`Failed to open camera for ${reason}`, err)
      applyUnavailableVisualDetectionState({ notify: true })
      restoreVideoVisibility()
      return false
    }
  }

  const refreshed = await refreshCameraAvailability()
  if (!refreshed) restoreVideoVisibility()
  return refreshed
}

function isDaylightVisualDetectionUnavailable() {
  return !isNightEnvironment() && currentMode === 'detect' && !video?.srcObject
}

function setVisualDetectionStatuses(text) {
  mainView.setPresenceStatus(text)
  mainView.setBlinkStatus(text)
  mainView.setDrinkStatus(text)
  mainView.setSitStatus(text)
  mainView.setFocusStatus(text)
}

function getPausedDetectionStatusText(now = Date.now()) {
  return '已暂停'
}

function consumePausedActivityAccounting(now = Date.now()) {
  worktimeTracker.consumeElapsedMinutes(now)
  lastPresenceChangeTime = now
}

function showVisualDetectionUnavailableNotice() {
  if (visualDetectionUnavailableNoticeShown || isNightEnvironment() || isOnboardingSessionActive()) return
  visualDetectionUnavailableNoticeShown = true
  void notifyReminder('Worklyte', '摄像头没有运行，精准提醒暂不可用。', null, [
    {
      label: '打开主页面',
      class: 'primary',
      callback: () => {
        void window.electronAPI?.showMainWindow?.()
      }
    },
    {
      label: '直接切换到精简模式',
      class: 'secondary',
      callback: () => {
        void setDetectionEnvironmentAndSync('night', { reason: 'camera-unavailable-notification' })
      }
    }
  ])
}

function applyUnavailableVisualDetectionState({ notify = false } = {}) {
  if (!isDaylightVisualDetectionUnavailable()) return
  stopDetectionLoop()
  clearOverlay()
  resetBlinkTimer()
  clearSittingTimer()
  currentFaceLandmarks = null
  lastRawHasFace = false
  setVisualDetectionStatuses('-')
  sendFloatingData(true)
  if (notify) showVisualDetectionUnavailableNotice()
}

function applyDelayPausedRuntimeState(now = Date.now()) {
  consumePausedActivityAccounting(now)
  stopDetectionLoop()
  stopNightActivityLoop()
  clearOverlay()
  resetBlinkTimer()
  clearSittingTimer()
  setVisualDetectionStatuses(isNightEnvironment() ? '-' : getPausedDetectionStatusText(now))
  if (isNightEnvironment()) mainView.setInputActivityStatus('输入活动：已暂停')
  updateActivityDisplay()
  sendFloatingData(true)
}

function updateDetectionEnvironmentUI() {
  const night = isNightEnvironment()
  if (inputActivityCard) {
    inputActivityCard.hidden = !night
    inputActivityCard.setAttribute?.('aria-hidden', String(!night))
  }
  if (sitStatusRow) sitStatusRow.hidden = night
  if (drinkTemplateSummaryEl) drinkTemplateSummaryEl.hidden = night
  if (videoPane) {
    const hideVideoPane = shouldHideVideoPane(night)
    videoPane.hidden = hideVideoPane
    videoPane.setAttribute?.('aria-hidden', String(hideVideoPane))
  }
  if (cameraSelect) cameraSelect.disabled = night
  if (mainControlsMenuBtn) {
    mainControlsMenuBtn.setAttribute('aria-disabled', String(night))
    if (night) {
      mainControlsMenuBtn.setAttribute('data-tooltip', '精简模式下摄像头功能不可用')
      mainControlsMenuBtn.setAttribute('aria-expanded', 'false')
      updateMainControlsMenuIcon(false)
      mainControlsPanel?.classList.add('hidden')
      mainControlsPanel?.setAttribute('aria-hidden', 'true')
    } else {
      mainControlsMenuBtn.removeAttribute('data-tooltip')
      updateMainControlsMenuIcon(mainControlsMenuBtn.getAttribute('aria-expanded') === 'true')
    }
  }
  if (night) {
    setVisualDetectionStatuses('-')
  }
  updateCameraToggleButton()
  refreshSettingsAvailability()
}

function setControlDisabled(control, disabled) {
  if (!control) return
  control.disabled = disabled
  control.setAttribute?.('aria-disabled', String(disabled))
}

function setSettingsItemDisabled(item, disabled) {
  if (!item) return
  item.dataset.disabled = String(disabled)
  item.setAttribute('aria-disabled', String(disabled))
  item.querySelectorAll('input, select, textarea, button').forEach(control => {
    setControlDisabled(control, disabled)
  })
}

function setSettingsPanelDisabled(panel, disabled) {
  if (!panel) return
  panel.dataset.disabled = String(disabled)
  panel.setAttribute('aria-disabled', String(disabled))
  if (disabled) panel.open = false
  panel.querySelectorAll('.settings-collapsible-body input, .settings-collapsible-body select, .settings-collapsible-body textarea, .settings-collapsible-body button').forEach(control => {
    setControlDisabled(control, disabled)
  })
}

function setDetectionEnvironmentOptionDisabled(value, disabled, title = '') {
  const input = settingsForm?.querySelector?.(`input[name="detectionEnvironment"][value="${value}"]`)
  const label = input?.closest?.('label')
  setControlDisabled(input, disabled)
  if (!label) return
  label.dataset.disabled = String(disabled)
  label.setAttribute('aria-disabled', String(disabled))
  label.dataset.tooltip = title || (value === 'daylight' ? '用摄像头识别你的状态' : '不使用摄像头，只看键鼠活动')
  label.removeAttribute('title')
}

function refreshDetectionEnvironmentAvailability() {
  if (!settingsForm) return
  const hasCameras = hasCameraDevices()
  const detectionEnvironmentControl = settingsForm.elements?.detectionEnvironment
  if (!hasCameras && detectionEnvironmentControl?.value === 'daylight' && settings.detectionEnvironment !== 'daylight') {
    detectionEnvironmentControl.value = settings.detectionEnvironment || 'night'
  }
  setDetectionEnvironmentOptionDisabled('daylight', !hasCameras, hasCameras ? '' : '没找到摄像头，暂时不能用摄像头模式')
  setDetectionEnvironmentOptionDisabled('night', false)
}

function refreshSettingsAvailability() {
  if (!settingsForm) return
  const night = isNightEnvironment()
  const panelByName = name => settingsForm.querySelector(`[data-settings-panel="${name}"]`)
  const blinkEnabled = isSettingsFormSwitchEnabled('enableBlinkReminder')
  const drinkEnabled = isSettingsFormSwitchEnabled('enableDrinkReminder')
  const sittingEnabled = isSettingsFormSwitchEnabled('enableSittingReminder')
  const inputEnabled = isSettingsFormSwitchEnabled('enableInputReminder')
  const workStatsEnabled = isSettingsFormSwitchEnabled('enableWorkStats')

  refreshDetectionEnvironmentAvailability()

  setSettingsPanelDisabled(panelByName('night'), !night)
  setSettingsPanelDisabled(panelByName('blink'), night || !blinkEnabled)
  setSettingsPanelDisabled(panelByName('drink'), night || !drinkEnabled)
  setSettingsPanelDisabled(panelByName('sitting'), night || !sittingEnabled)
  setSettingsPanelDisabled(panelByName('stability'), night)
  setSettingsPanelDisabled(panelByName('workStats'), !workStatsEnabled)

  setSettingsItemDisabled(settingsForm.querySelector('[data-settings-option="blinkReminder"]'), night || !blinkEnabled)
  setSettingsItemDisabled(settingsForm.querySelector('[data-settings-option="drinkReminder"]'), night || !drinkEnabled)
  setSettingsItemDisabled(settingsForm.querySelector('[data-settings-option="sittingReminder"]'), night || !sittingEnabled)
  setSettingsItemDisabled(settingsForm.querySelector('[data-settings-option="inputReminder"]'), !night || !inputEnabled)
  setSettingsItemDisabled(settingsForm.querySelector('[data-settings-option="nightEyeRest"]'), !night || !blinkEnabled)
  setSettingsItemDisabled(settingsForm.querySelector('[data-settings-option="nightDrink"]'), !night || !drinkEnabled)
  setSettingsItemDisabled(settingsForm.querySelector('[data-settings-option="primaryMatchThreshold"]'), night)

  const inputReminderControl = settingsForm.elements?.enableInputReminder
  const inputReminderCard = settingsForm.querySelector('[data-night-only-switch="inputReminder"]')
  setControlDisabled(inputReminderControl, !night)
  if (inputReminderCard) {
    inputReminderCard.dataset.disabled = String(!night)
    inputReminderCard.setAttribute('aria-disabled', String(!night))
    if (night) delete inputReminderCard.dataset.tooltip
    else inputReminderCard.dataset.tooltip = '仅精简模式可用'
    inputReminderCard.removeAttribute('title')
  }

  const sittingReminderControl = settingsForm.elements?.enableSittingReminder
  const sittingReminderCard = settingsForm.querySelector('[data-daylight-only-switch="sittingReminder"]')
  setControlDisabled(sittingReminderControl, night)
  if (sittingReminderCard) {
    sittingReminderCard.dataset.disabled = String(night)
    sittingReminderCard.setAttribute('aria-disabled', String(night))
    if (night) sittingReminderCard.dataset.tooltip = '仅摄像头模式可用'
    else delete sittingReminderCard.dataset.tooltip
    sittingReminderCard.removeAttribute('title')
  }
}

function setStatusText(key, text) {
  mainView.setStatus(key, text)
}

function getNightActivityOptions() {
  return {
    inactiveSec: settings.nightIdleInactiveSec ?? DEFAULTS.nightIdleInactiveSec,
    awaySec: settings.nightIdleAwaySec ?? DEFAULTS.nightIdleAwaySec,
    inputReminderMin: settings.nightInputReminderMin ?? DEFAULTS.nightInputReminderMin,
    eyeRestReminderMin: settings.nightEyeRestReminderMin ?? DEFAULTS.nightEyeRestReminderMin,
    drinkReminderMin: settings.nightDrinkReminderMin ?? DEFAULTS.nightDrinkReminderMin
  }
}

function resetNightActivityDetector(now = Date.now()) {
  nightActivityDetector = createNightActivityDetector(getNightActivityOptions())
  nightActivityDetector.reset('away', now)
  lastNightActivitySnapshot = nightActivityDetector.getSnapshot(now)
}

function snoozeNightReminder(type, minutes = NIGHT_REMINDER_SNOOZE_MINUTES[type], now = Date.now()) {
  if (!Number.isFinite(Number(minutes)) || Number(minutes) <= 0) return false
  const snoozed = nightActivityDetector?.snoozeReminder?.(type, Number(minutes), now)
  if (!snoozed) return false
  lastNightActivitySnapshot = nightActivityDetector.getSnapshot(now)
  sendFloatingData(true)
  showTimedStatusMessage(`已稍后 ${Number(minutes)} 分钟提醒`, 'positive', 1600)
  logger.info(`[NIGHT] Snoozed ${type} reminder for ${minutes} minutes`)
  return true
}

function getNightReminderActions(type) {
  const minutes = NIGHT_REMINDER_SNOOZE_MINUTES[type]
  if (!minutes) return []
  return [
    {
      label: '稍后提醒',
      class: 'primary',
      callback: () => {
        snoozeNightReminder(type, minutes)
      }
    }
  ]
}

async function notifyNightReminder(type, message, statType) {
  await notifyReminder('Worklyte', message, statType, getNightReminderActions(type))
}

function getNightActivityLabel(state) {
  if (state === 'active') return '活跃'
  if (state === 'inactive') return '空闲'
  if (state === 'away') return '离开'
  return '未知'
}

function updateNightActivityStatus(snapshot = lastNightActivitySnapshot) {
  if (!isNightEnvironment()) return
  const stateLabel = getNightActivityLabel(snapshot?.state)
  const activeMinutes = (snapshot?.activeSessionMs || 0) / 60000
  mainView.setInputActivityStatus(`输入活动：${stateLabel}（连续 ${formatDuration(activeMinutes, 'm')}）`)
}

function isNightWorkActivityState(state) {
  return state === 'active' || state === 'inactive'
}

async function recordNightInputReminder() {
  await notifyNightReminder('inputReminder', '已连续在电脑前活动较久，请起身活动一下', 'input')
}

async function runNightActivityTick() {
  if (!isNightEnvironment()) return
  if (isDetectionPaused()) {
    mainView.setInputActivityStatus('输入活动：已暂停')
    consumePausedActivityAccounting()
    sendFloatingData(true)
    return
  }
  if (!window.electronAPI?.getSystemIdleTime) {
    mainView.setInputActivityStatus('输入活动：系统空闲时间不可用')
    await updateWorkTime({ now: Date.now(), shouldTrack: false, source: 'night-idle-unavailable' })
    return
  }

  let idleSeconds = 0
  const now = Date.now()
  try {
    idleSeconds = await window.electronAPI.getSystemIdleTime()
  } catch (err) {
    logger.warn('Failed to read system idle time', err)
    mainView.setInputActivityStatus('输入活动：读取失败')
    await updateWorkTime({ now, shouldTrack: false, source: 'night-idle-error' })
    return
  }

  lastNightActivitySnapshot = nightActivityDetector.update(idleSeconds, now, getNightActivityOptions())
  updateNightActivityStatus(lastNightActivitySnapshot)
  await updateWorkTime({
    now,
    shouldTrack: isNightWorkActivityState(lastNightActivitySnapshot.state),
    source: `night-${lastNightActivitySnapshot.state || 'unknown'}`
  })

  for (const event of lastNightActivitySnapshot.events) {
    if (event.type === 'awayReset') {
      resetBlinkTimer()
      lastDrinkTime = now
      clearSittingTimer()
      logger.info('[NIGHT] Away detected; reset night health timers')
    } else if (event.type === 'returnedFromAway') {
      resetBlinkTimer()
      lastDrinkTime = now
      logger.info('[NIGHT] Activity returned after away; replanned reminders')
    } else if (event.type === 'inputReminder' && isSettingEnabled('enableInputReminder')) {
      await recordNightInputReminder()
    } else if (event.type === 'eyeRestReminder' && isSettingEnabled('enableBlinkReminder')) {
      await notifyNightReminder('eyeRestReminder', '到时间休息眼睛了，远眺放松一下', 'blink')
    } else if (event.type === 'drinkReminder' && isSettingEnabled('enableDrinkReminder')) {
      await notifyNightReminder('drinkReminder', '到时间喝点水了', 'drink')
      lastDrinkTime = Date.now()
    }
  }
  sendFloatingData()
}

function getNightPollIntervalMs() {
  return Math.max(250, Number(settings.nightPollIntervalMs || DEFAULTS.nightPollIntervalMs))
}

function startNightActivityLoop() {
  if (nightActivityTimer || !isNightEnvironment()) return
  resetNightActivityDetector()
  mainView.setInputActivityStatus('输入活动：启动中')
  void runNightActivityTick()
  nightActivityTimer = setInterval(() => {
    void runNightActivityTick()
  }, getNightPollIntervalMs())
  logger.info('[NIGHT] Night activity loop started')
}

function stopNightActivityLoop() {
  if (nightActivityTimer) {
    clearInterval(nightActivityTimer)
    nightActivityTimer = null
  }
  logger.info('[NIGHT] Night activity loop stopped')
}

function syncDetectionEnvironment(reason = '') {
  updateDetectionEnvironmentUI()
  if (isNightEnvironment()) {
    visualDetectionUnavailableNoticeShown = false
    consumePausedActivityAccounting()
    stopDetectionLoop()
    if (video?.srcObject) stopCamera()
    clearOverlay()
    resetBlinkTimer()
    clearSittingTimer()
    currentFaceLandmarks = null
    lastRawHasFace = false
    isPresent = false
    lastDrinkTime = Date.now()
    startNightActivityLoop()
    setVisualDetectionStatuses('-')
  } else {
    stopNightActivityLoop()
    if (video?.srcObject) visualDetectionUnavailableNoticeShown = false
    if (currentMode === 'detect' && video?.srcObject && !shouldStartVisualDetection()) {
      stopDetectionLoop()
      setVisualDetectionStatuses('-')
    } else if (currentMode === 'detect' && !isDetectionLoopActive() && video?.srcObject) {
      startDetectionLoop()
    }
  }
  updateDiagnosticsDetailsUI()
  sendFloatingData(true)
  if (reason) logger.info(`[ENV] detection environment synced: ${settings.detectionEnvironment} (${reason})`)
}

function isDelayActive(now = Date.now()) {
  return getCurrentActivityPolicy(now).delayActive
}

function isDetectionPaused(now = Date.now()) {
  return getCurrentActivityPolicy(now).detectionPaused
}

function isOnboardingSessionActive() {
  return onboardingSessionActive
}

function areRemindersMuted(now = Date.now()) {
  if (isOnboardingSessionActive()) return true
  return getCurrentActivityPolicy(now).remindersMuted
}

function shouldRecordReminderStats(now = Date.now()) {
  if (isOnboardingSessionActive()) return false
  return getCurrentActivityPolicy(now).recordReminderStats
}

function isStatsPaused(now = Date.now()) {
  if (isOnboardingSessionActive()) return true
  return getCurrentActivityPolicy(now).statsPaused
}

function getCurrentActivityPolicy(now = Date.now()) {
  return getActivityPolicy({
    manualDndActive,
    systemDndActive,
    monitorDnd: settings.monitorDnd,
    delayEndTime,
    now
  })
}

function clearDelayMode() {
  delayEndTime = null
  delayCycleController?.setSelectedValue?.('none', { clearPending: true })
  clearDelayHoverInfo()
  if (delayTimer) {
    clearTimeout(delayTimer)
    delayTimer = null
  }
  if (delayRefreshTimer) {
    clearInterval(delayRefreshTimer)
    delayRefreshTimer = null
  }
}

function formatDelayRemaining(now = Date.now()) {
  if (!isDelayActive(now)) return ''
  const remainingMs = delayEndTime - now
  const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60000))
  if (remainingMinutes >= 60) {
    const hours = Math.floor(remainingMinutes / 60)
    const minutes = remainingMinutes % 60
    return minutes ? `${hours}小时${minutes}分钟` : `${hours}小时`
  }
  return `${remainingMinutes}分钟`
}

function getEffectiveMode(now = Date.now()) {
  return getCurrentActivityPolicy(now).effectiveMode
}

function getModeDisplayText(now = Date.now()) {
  const parts = []
  if (manualDndActive) parts.push('勿扰')
  if (settings.monitorDnd && systemDndActive) parts.push('系统勿扰')
  if (isDelayActive(now)) parts.push(`延后剩余 ${formatDelayRemaining(now)}`)
  return parts.length ? parts.join(' · ') : '检测'
}

function getDelayHoverInfo(now = Date.now()) {
  if (!isDelayActive(now) || !delayEndTime) return ''
  const endTime = new Date(delayEndTime).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  })
  return `延后检测剩余 ${formatDelayRemaining(now)}，至 ${endTime}`
}

function clearDelayHoverInfo() {
  if (delayHoverRefreshTimer) {
    clearInterval(delayHoverRefreshTimer)
    delayHoverRefreshTimer = null
  }
  if (delayHoverText) {
    delayHoverText.classList.add('is-hiding')
    delayHoverText.classList.remove('is-visible')
    if (delayHoverHideTimer) clearTimeout(delayHoverHideTimer)
    delayHoverHideTimer = setTimeout(() => {
      delayHoverHideTimer = null
      if (!delayHoverText.classList.contains('is-visible')) {
        delayHoverText.textContent = ''
        delayHoverText.classList.remove('is-hiding')
      }
    }, 180)
  }
}

function updateDelayHoverInfo() {
  if (!delayHoverText) return
  const text = getDelayHoverInfo()
  if (!text) {
    clearDelayHoverInfo()
    return
  }
  if (delayHoverHideTimer) {
    clearTimeout(delayHoverHideTimer)
    delayHoverHideTimer = null
  }
  delayHoverText.classList.remove('is-hiding')
  delayHoverText.textContent = text
  requestAnimationFrame(() => {
    delayHoverText.classList.add('is-visible')
  })
}

function showDelayOptionInfo(text) {
  if (!delayHoverText) return
  if (delayHoverRefreshTimer) {
    clearInterval(delayHoverRefreshTimer)
    delayHoverRefreshTimer = null
  }
  if (delayHoverHideTimer) {
    clearTimeout(delayHoverHideTimer)
    delayHoverHideTimer = null
  }
  delayHoverText.classList.remove('is-hiding')
  delayHoverText.textContent = text || ''
  if (!delayHoverText.textContent) return
  requestAnimationFrame(() => {
    delayHoverText.classList.add('is-visible')
  })
}

function showDelayHoverInfo() {
  updateDelayHoverInfo()
  if (!delayHoverText || !delayHoverText.textContent) return
  if (delayHoverRefreshTimer) clearInterval(delayHoverRefreshTimer)
  delayHoverRefreshTimer = setInterval(updateDelayHoverInfo, 1000)
}

function getModeState() {
  return {
    mode: currentMode,
    label: getModeDisplayText(),
    manualDndActive,
    systemDndActive: !!(settings.monitorDnd && systemDndActive),
    delayActive: isDelayActive(),
    delayEndTime
  }
}

function publishModeState() {
  if (window.electronAPI?.notifyModeUpdate) {
    window.electronAPI.notifyModeUpdate(getModeState())
  }
}

function refreshEffectiveMode(reason = '') {
  const previousMode = currentMode
  currentMode = getEffectiveMode()
  currentDndSource = currentMode === 'dnd' && isDelayActive() ? 'delay' : null

  updateModeUI()
  logger.info(`effective mode is ${currentMode}${reason ? ` (${reason})` : ''}`)
  publishModeState()

  if (currentMode === previousMode) {
    if (isDetectionPaused()) {
      applyDelayPausedRuntimeState()
    }
    if (!isNightEnvironment() && currentMode === 'detect' && video?.srcObject && !isDetectionLoopActive() && shouldStartVisualDetection()) {
      logger.info('effective mode remains detect but detection loop was inactive; restoring detection')
      resetBlinkTimer()
      startDetectionLoop()
    } else if (isDaylightVisualDetectionUnavailable()) {
      applyUnavailableVisualDetectionState()
    }
    sendFloatingData(true)
    return
  }

  if (currentMode === 'dnd') {
    applyDelayPausedRuntimeState()
  } else {
    detectionScheduler.markUserOperation(Date.now())
    motionActivityTracker.markActive(Date.now())
    if (isNightEnvironment()) {
      syncDetectionEnvironment(reason || 'detect-mode')
    } else {
      stopNightActivityLoop()
      stopDetectionLoop()
      logger.info('switching to detect mode; resetting blink timer')
      resetBlinkTimer()
      setStatusText('blink', '-')
      setStatusText('sit', '-')
      setStatusText('focus', '-')
      if (video?.srcObject && shouldStartVisualDetection()) startDetectionLoop()
      else applyUnavailableVisualDetectionState()
    }
  }
  sendFloatingData(true)
}

function checkDelayEnd() {
  if (!delayEndTime) return
  const now = Date.now()
  if (now >= delayEndTime) {
    logger.info('delay ended, restoring detect mode')
    consumePausedActivityAccounting(now)
    clearDelayMode()
    clearDelayHoverInfo()
    showTimedStatusMessage('延后检测结束，已恢复检测', 'positive', 1800)
    detectionScheduler.markUserOperation(now)
    motionActivityTracker.markActive(now)
    refreshEffectiveMode('delayEnd')
  } else {
    updateModeUI()
    sendFloatingData(true)
  }
}

function setMode(mode, reason = '') {
  if (reason === 'system') {
    systemDndActive = mode === 'dnd'
  } else if (reason === 'systemRestore') {
    systemDndActive = false
  } else if (reason === 'restore') {
    manualDndActive = false
    clearDelayMode()
  } else if (reason === 'delay') {
    // applyDelay owns delayEndTime; no manual DND state is changed here.
  } else {
    manualDndActive = mode === 'dnd'
    if (mode === 'detect') clearDelayMode()
  }
  refreshEffectiveMode(reason || 'manual')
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
  if (!Number.isFinite(delayMs) || delayMs <= 0) {
    logger.warn('invalid delay mode duration:', minutesOrMidnight)
    return
  }
  logger.info(`delay mode enabled for ${label}`)
  delayEndTime = Date.now() + delayMs
  delayCycleController?.setSelectedValue?.(minutesOrMidnight, { clearPending: true })
  if (delayTimer) clearTimeout(delayTimer)
  if (delayRefreshTimer) clearInterval(delayRefreshTimer)
  delayTimer = setTimeout(checkDelayEnd, delayMs)
  delayRefreshTimer = setInterval(() => {
    if (!isDelayActive()) {
      checkDelayEnd()
      return
    }
    updateModeUI()
    publishModeState()
    sendFloatingData(true)
  }, 60000)
  refreshEffectiveMode('delay')
  showTimedStatusMessage(`已延后检测 ${label}`, 'positive', 1800)
}

const DEFAULTS = DEFAULT_SETTINGS

let settings = {}
let debugModeEnabledAtLaunch = false
let currentMode = 'detect'
let currentDndSource = null
let manualDndActive = false
let systemDndActive = false
let delayEndTime = null
let delayTimer = null
let delayRefreshTimer = null
let delayHoverRefreshTimer = null
let delayHoverHideTimer = null
let delayCycleController = null
let detectionLoop = null
let nightActivityTimer = null
let nightActivityDetector = createNightActivityDetector()
let lastNightActivitySnapshot = nightActivityDetector.getSnapshot()
let coreModelsLoadPromise = null
let modelsLoaded = false
let poseDetector = null
let poseDetectorUnavailable = false
let faceMesh = null
let holistic = null
let holisticUnavailable = false
let objectDetector = null
let currentFaceLandmarks = null
let lastRawHasFace = false
let drinkActionTemplates = []
let objectDetectorUnavailable = false
const motionSampleCanvas = document.createElement('canvas')
const motionSampleCtx = motionSampleCanvas.getContext('2d', { willReadFrequently: true })
const appearanceSampleCanvas = document.createElement('canvas')
const appearanceSampleCtx = appearanceSampleCanvas.getContext('2d', { willReadFrequently: true })

const motionActivityTracker = createMotionActivityTracker()
const detectionScheduler = createDetectionScheduler()
let onboardingCompleteReturnStep = null
let onboardingSessionActive = false
let onboardingSelectedDetectionEnvironment = null
let onboardingNavigationBusy = false
let onboardingModeSelectionInFlight = false
let onboardingCameraCheckFailed = false

const diagnosticsUI = createDiagnosticsUI({
  diagnosticEls: mainView.diagnosticEls,
  statusEls: mainView.statusEls
})

function setDiagnosticStatus(key, status, message = '') {
  diagnosticsUI.setStatus(key, status, message)
  updateDiagnosticsDetailsUI()
}

const modelManager = createModelManager({
  win: window,
  log: logger,
  setDiagnosticStatus,
  timeoutMs: MODEL_LOAD_TIMEOUT_MS,
  onFaceResults,
  onHolisticResults: (results) => {
    detectionLoop?.setHolisticResults(results)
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
  updateDiagnosticsDetailsUI()
}

function isDetectionLoopActive() {
  return !!detectionLoop?.isActive()
}

function getCurrentDetectionSchedule() {
  return detectionLoop?.getSchedule() || null
}

function getDiagnosticStatusLabel(status) {
  const labels = {
    ready: '可用',
    loading: '加载中',
    unavailable: '不可用',
    unknown: '未启动'
  }
  return labels[status] || status || '未知'
}

function updateDiagnosticsDetailsUI() {
  const snapshot = diagnosticsUI.getSnapshot()
  const groups = getDrinkTemplateGroups()
  const capabilities = getCurrentDetectionCapabilities()
  const items = [
    ['Detection dimensions', {
      status: capabilities.visualDetectionNeeded || capabilities.inputEnabled || capabilities.workStatsEnabled ? 'ready' : 'unknown',
      message: `blink=${capabilities.blinkEnabled}; drink=${capabilities.drinkEnabled}; sitting=${capabilities.sittingEnabled}; input=${capabilities.inputEnabled}; workStats=${capabilities.workStatsEnabled}; faceMesh=${capabilities.faceMeshNeeded}; pose=${capabilities.poseNeeded}; object=${capabilities.objectDetectorNeeded}; holistic=${capabilities.holisticNeeded}`
    }],
    ['摄像头', snapshot.camera],
    ['人脸模型', snapshot.faceMesh],
    ['姿态模型', snapshot.pose],
    ['杯具识别', snapshot.object],
    ['喝水模板模型', snapshot.holistic],
    ['检测循环', {
      status: isDetectionLoopActive() ? 'ready' : 'unknown',
      message: `模式：${currentMode}；调度：${getCurrentDetectionSchedule()?.mode || 'normal'}；原因：${getCurrentDetectionSchedule()?.reason || 'initial'}；视频：${video?.readyState >= 2 ? '就绪' : '未就绪'}；间隔：${settings.detectionIntervalMs || DEFAULTS.detectionIntervalMs}ms`
    }],
    ['喝水模板', {
      status: groups.hasPositive ? 'ready' : 'unknown',
      message: `正样本 ${groups.positiveCount} 个，防误判 ${groups.negativeCount} 个；窗口 ${settings.drinkTemplateWindowFrames || DEFAULTS.drinkTemplateWindowFrames} 帧；阈值 ${settings.drinkTemplateThreshold || DEFAULTS.drinkTemplateThreshold}`
    }],
    ['检测节流', {
      status: 'ready',
      message: `姿态每 ${settings.poseDetectionFrameStride || DEFAULTS.poseDetectionFrameStride} 帧；物体每 ${settings.objectDetectionFrameStride || DEFAULTS.objectDetectionFrameStride} 帧`
    }],
    ['模型超时', {
      status: 'ready',
      message: `单个脚本或模型加载超过 ${Math.round(MODEL_LOAD_TIMEOUT_MS / 1000)} 秒会进入不可用降级状态`
    }]
  ]

  mainView.renderDiagnosticsDetails(items, getDiagnosticStatusLabel)
}

async function loadSettings () {
  let merged = mergeAndNormalizeSettings({}, DEFAULTS)
  try {
    if (window.electronAPI && window.electronAPI.getSettings) {
      const stored = await window.electronAPI.getSettings()
      merged = mergeAndNormalizeSettings(stored, DEFAULTS)
    } else {
      // No electronAPI available; keep defaults
    }
  } catch (err) {
    logger.warn('Failed to load settings from main store', err)
  }
  return merged
}

async function saveSettings ({
  validateDetectionEnvironment = true,
  syncEnvironment = true,
  syncEnvironmentReason = 'settings',
  populateForm = true,
  updateAutoStart = true
} = {}) {
  try {
    settings = normalizeSettings({ ...settings, mode: manualDndActive ? 'dnd' : 'detect' }, DEFAULTS)
    if (validateDetectionEnvironment) await ensureUsableDetectionEnvironment()
    if (window.electronAPI && window.electronAPI.setSettings) {
      const savedSettings = await window.electronAPI.setSettings(settings)
      settings = mergeAndNormalizeSettings(savedSettings || settings, DEFAULTS)
    }
    refreshEffectiveMode('settings')
    if (syncEnvironment) syncDetectionEnvironment(syncEnvironmentReason)
    if (populateForm) populateSettingsForm()
    // Update auto-start status indicator
    if (updateAutoStart) updateAutoStartStatus()
    hasUnsavedSettingsChanges = false
    logger.info('Settings saved successfully')
    return true
  } catch (err) {
    logger.warn('settings save failed, fallback to localStorage', err)
    return false
  }
}

function normalizeDetectionEnvironmentChoice(environment) {
  return ['daylight', 'night'].includes(environment) ? environment : DEFAULTS.detectionEnvironment
}

async function setDetectionEnvironmentAndSync(environment, { reason = 'detection-environment' } = {}) {
  const detectionEnvironment = normalizeDetectionEnvironmentChoice(environment || settings.detectionEnvironment)
  settings = normalizeSettings({ ...settings, detectionEnvironment }, DEFAULTS)
  populateSettingsForm()
  await saveSettings({
    validateDetectionEnvironment: false,
    syncEnvironment: false,
    populateForm: false,
    updateAutoStart: false
  })
  syncDetectionEnvironment(reason)
  populateSettingsForm()
  updateAutoStartStatus()
  hasUnsavedSettingsChanges = false
  return settings.detectionEnvironment
}

async function loadDailyStats() {
  try {
    const r = await dailyStatsCache.loadDailyStats()
    worktimeTracker.hydrate({
      work: r.work,
      overtime: r.overtime,
      date: r.lastDate
    })
  } catch (err) {
    logger.warn('Failed to load daily stats', err)
  }
}

// Statistics data management
async function saveDailyStats(date, statsObj) {
  try {
    await dailyStatsCache.saveDailyStats(date, statsObj)
  } catch (err) {
    logger.warn('Failed to save daily stats', err)
  }
}

async function loadDailyStatsForDate(date) {
  return await dailyStatsCache.loadDailyStatsForDate(date)
}

function formatLocalDate(date) {
  return stats.formatLocalDate(date)
}

async function persistWorkStats(date = formatLocalDate(new Date())) {
  if (workStatsPersistInFlight) return workStatsPersistInFlight
  workStatsPersistInFlight = (async () => {
    const worktime = worktimeTracker.getSnapshot()
    await dailyStatsCache.updateDailyStats(date, current => ({
      ...current,
      workTime: worktime.dailyWorkTime,
      overtime: worktime.dailyOvertime
    }))
  })().catch(err => {
    logger.warn('Failed to persist work stats', err)
  }).finally(() => {
    workStatsPersistInFlight = null
  })
  return workStatsPersistInFlight
}

function scheduleWorkStatsPersist(force = false) {
  if (force) {
    if (workStatsPersistTimer) {
      clearTimeout(workStatsPersistTimer)
      workStatsPersistTimer = null
    }
    void persistWorkStats()
    return
  }

  if (workStatsPersistTimer) return
  const intervalMs = Math.max(1000, Number(settings.statsFlushIntervalMs || DEFAULTS.statsFlushIntervalMs))
  workStatsPersistTimer = setTimeout(() => {
    workStatsPersistTimer = null
    void persistWorkStats()
  }, intervalMs)
}

// Ensure pending store writes are flushed when the renderer unloads
window.addEventListener('beforeunload', () => {
  try {
    flushPerformanceWrites()
  } catch (e) {
    // ignore
  }
})

function loadPackageInfo() {
  if (!window.electronAPI?.getPackageInfo) return Promise.resolve(null)
  return window.electronAPI.getPackageInfo().then(info => {
    if (info) {
      applyAppVariantInfo(info)
      mainView.setAboutInfo(info)
      logger.info('Loaded package info:', info)
    }
    return info
  }).catch(err => {
    logger.warn('Failed to load package info', err)
    return null
  })
}

function applyAppVariantInfo(info = {}) {
  appVariantInfo = {
    variant: info.variant || 'public',
    showDonation: info.showDonation !== false,
    updateSupported: info.updateSupported !== false,
    offlineUpdateSupported: !!info.offlineUpdateSupported,
    projectHomeUrl: info.projectHomeUrl || PROJECT_HOME_URL,
    projectRepositoryUrl: info.projectRepositoryUrl || info.projectHomeUrl || PROJECT_HOME_URL,
    projectReleasesUrl: info.projectReleasesUrl || PROJECT_RELEASES_URL,
    updateAutoCheck: {
      mode: info.updateAutoCheck?.mode || 'daily-once',
      hour: Number(info.updateAutoCheck?.hour) || UPDATE_AUTO_CHECK_DAILY_HOUR,
      startupDelayMs: Number(info.updateAutoCheck?.startupDelayMs) || UPDATE_AUTO_CHECK_STARTUP_DELAY_MS,
      maxPerDay: Number(info.updateAutoCheck?.maxPerDay) || UPDATE_AUTO_CHECK_MAX_PER_DAY
    }
  }
  if (donationSection) donationSection.hidden = !appVariantInfo.showDonation
  if (offlineUpdateBtn) offlineUpdateBtn.hidden = !appVariantInfo.offlineUpdateSupported
  applyUpdateSupportUI()
}

function applyUpdateSupportUI() {
  if (!checkUpdateBtn) return
  if (appVariantInfo.updateSupported) {
    checkUpdateBtn.disabled = false
    checkUpdateBtn.removeAttribute('title')
    checkUpdateBtn.removeAttribute('data-tooltip')
    if (updateStatusEl) updateStatusEl.hidden = false
    if (updateStatusEl?.textContent === '暂不支持，敬请期待。') {
      setUpdateStatus('当前版本已就绪，尚未检查更新。')
    }
    setCheckUpdateButtonLabel('检查更新')
    return
  }
  checkUpdateBtn.disabled = true
  checkUpdateBtn.removeAttribute('title')
  checkUpdateBtn.dataset.tooltip = '暂不支持，敬请期待。'
  setCheckUpdateButtonLabel('检查更新')
  if (updateStatusEl) updateStatusEl.hidden = true
  clearUpdateAvailableIndicator()
}

function setUpdateStatus(text, tone = '') {
  if (!updateStatusEl) return
  updateStatusEl.textContent = text || ''
  updateStatusEl.classList.remove('positive', 'error')
  if (tone) updateStatusEl.classList.add(tone)
}

function setCheckUpdateButtonLabel(text) {
  const labelEl = checkUpdateBtn?.querySelector?.('.about-update-button-label')
  if (labelEl) labelEl.textContent = text
  else if (checkUpdateBtn) checkUpdateBtn.textContent = text
}

function getUpdateNotesText(update) {
  const notes = String(update?.notes || '').trim()
  if (!notes) return '暂无更新说明。'
  return notes.length > 500 ? `${notes.slice(0, 500)}...` : notes
}

function setUpdateAvailableIndicator(result) {
  latestAvailableUpdateResult = result || null
  if (!updateAvailableBtn) return
  if (!result?.available) {
    updateAvailableBtn.hidden = true
    updateAvailableBtn.removeAttribute('data-version')
    return
  }
  const version = result.latestVersion || result.update?.version || ''
  const label = version ? `有新版本 ${version} 可用，点击查看` : '有新版本可用，点击查看'
  updateAvailableBtn.hidden = false
  updateAvailableBtn.dataset.version = version
  updateAvailableBtn.dataset.tooltip = label
  updateAvailableBtn.setAttribute('aria-label', label)
}

function clearUpdateAvailableIndicator() {
  latestAvailableUpdateResult = null
  if (!updateAvailableBtn) return
  updateAvailableBtn.hidden = true
  updateAvailableBtn.removeAttribute('data-version')
}

function normalizeAutoUpdateCheckState(value, today = formatLocalDate(new Date())) {
  const state = value && typeof value === 'object' ? value : {}
  if (state.date !== today) {
    return { date: today, count: 0, lastCheckedAt: '', lastReason: '' }
  }
  return {
    date: today,
    count: Math.max(0, Number(state.count) || 0),
    lastCheckedAt: typeof state.lastCheckedAt === 'string' ? state.lastCheckedAt : '',
    lastReason: typeof state.lastReason === 'string' ? state.lastReason : ''
  }
}

async function consumeAutoUpdateCheckSlot(reason) {
  const today = formatLocalDate(new Date())
  const current = normalizeAutoUpdateCheckState(await getStoreItem(UPDATE_AUTO_CHECK_STATE_KEY), today)
  if (current.count >= appVariantInfo.updateAutoCheck.maxPerDay) return false
  const next = {
    date: today,
    count: current.count + 1,
    lastCheckedAt: new Date().toISOString(),
    lastReason: reason
  }
  await setStoreItem(UPDATE_AUTO_CHECK_STATE_KEY, next)
  return true
}

async function runAutomaticUpdateCheck(reason = 'scheduled') {
  if (!appVariantInfo.updateSupported) return null
  if (autoUpdateCheckInFlight || !window.electronAPI?.checkForUpdate) return null
  const shouldRun = await consumeAutoUpdateCheckSlot(reason)
  if (!shouldRun) {
    logger.info(`[UPDATE] Auto check skipped, daily limit reached: ${reason}`)
    return null
  }

  autoUpdateCheckInFlight = true
  try {
    logger.info(`[UPDATE] Auto check started: ${reason}`)
    const result = await window.electronAPI.checkForUpdate()
    if (!result?.success) {
      logger.warn('[UPDATE] Auto check failed:', result?.error || 'unknown error')
      return result
    }
    if (!result.available) {
      clearUpdateAvailableIndicator()
      setUpdateStatus(`已是最新版本：${result.currentVersion}`, 'positive')
      logger.info(`[UPDATE] Auto check finished, already latest: ${result.currentVersion}`)
      return result
    }

    setUpdateAvailableIndicator(result)
    setUpdateStatus(`发现新版本：${result.latestVersion}`, 'positive')
    setCheckUpdateButtonLabel(`更新到 v${result.latestVersion}`)
    showTimedStatusMessage(`发现新版本 ${result.latestVersion}，可在关于页查看`, 'positive', 3500)
    logger.info(`[UPDATE] Auto check found update: ${result.latestVersion}`)
    return result
  } catch (err) {
    logger.warn('[UPDATE] Auto check failed:', err)
    return null
  } finally {
    autoUpdateCheckInFlight = false
  }
}

function getNextDailyUpdateCheckDelay(now = new Date()) {
  const target = new Date(now)
  target.setHours(appVariantInfo.updateAutoCheck.hour, 0, 0, 0)
  if (target <= now) target.setDate(target.getDate() + 1)
  return Math.max(0, target.getTime() - now.getTime())
}

function scheduleDailyAutoUpdateCheck() {
  if (autoUpdateDailyTimer) clearTimeout(autoUpdateDailyTimer)
  autoUpdateDailyTimer = setTimeout(() => {
    void runAutomaticUpdateCheck(`daily-${String(appVariantInfo.updateAutoCheck.hour).padStart(2, '0')}:00`)
    scheduleDailyAutoUpdateCheck()
  }, getNextDailyUpdateCheckDelay())
}

function scheduleAutomaticUpdateChecks() {
  if (!appVariantInfo.updateSupported) return
  if (!window.electronAPI?.checkForUpdate) return
  if (autoUpdateStartupTimer) clearTimeout(autoUpdateStartupTimer)
  if (autoUpdateDailyTimer) clearTimeout(autoUpdateDailyTimer)
  if (appVariantInfo.updateAutoCheck.mode === 'daily-at-hour') {
    scheduleDailyAutoUpdateCheck()
    return
  }
  autoUpdateStartupTimer = setTimeout(() => {
    void runAutomaticUpdateCheck('daily-once')
  }, appVariantInfo.updateAutoCheck.startupDelayMs)
}

async function openAvailableUpdateFromMain() {
  if (latestAvailableUpdateResult?.available) {
    setUpdateStatus(`发现新版本：${latestAvailableUpdateResult.latestVersion}`, 'positive')
    setCheckUpdateButtonLabel(`更新到 v${latestAvailableUpdateResult.latestVersion}`)
  }
  await navigationController?.showSecondaryPage?.('aboutPage')
}

async function checkForAppUpdate() {
  if (!appVariantInfo.updateSupported) {
    setUpdateStatus('暂不支持，敬请期待。')
    showTimedStatusMessage('暂不支持，敬请期待。', 'positive', 2200)
    return
  }
  if (!window.electronAPI?.checkForUpdate) {
    setUpdateStatus('当前版本不支持在线更新', 'error')
    return
  }
  if (checkUpdateBtn) checkUpdateBtn.disabled = true
  setCheckUpdateButtonLabel('检查中...')
  setUpdateStatus('正在检查更新...')

  try {
    const result = await window.electronAPI.checkForUpdate()
    if (!result?.success) {
      setUpdateStatus(result?.error || '检查更新失败', 'error')
      return
    }
    if (!result.available) {
      clearUpdateAvailableIndicator()
      setUpdateStatus(`已是最新版本：${result.currentVersion}`, 'positive')
      setCheckUpdateButtonLabel('检查更新')
      return
    }

    const update = result.update
    setUpdateAvailableIndicator(result)
    setUpdateStatus(`发现新版本：${result.latestVersion}`, 'positive')
    setCheckUpdateButtonLabel(`更新到 v${result.latestVersion}`)
    const confirmed = await showModalDialog({
      title: `发现新版本 ${result.latestVersion}`,
      message: `当前版本：${result.currentVersion}\n最新版本：${result.latestVersion}\n\n${getUpdateNotesText(update)}\n\n更新包将下载到本地目录。由于当前使用 zip 便携包，下载校验完成后请手动解压并替换旧版本。`,
      buttons: [
        { label: '稍后', class: 'secondary' },
        { label: '下载更新', class: 'primary' }
      ],
      showCheckbox: false
    }).then(response => response.response === 1)
    if (!confirmed) {
      setUpdateStatus(`有新版本可用：${result.latestVersion}`)
      return
    }

    await downloadAppUpdate(update)
  } catch (err) {
    logger.warn('Failed to check app update', err)
    setUpdateStatus(`检查更新失败：${getErrorMessage(err)}`, 'error')
  } finally {
    if (checkUpdateBtn) checkUpdateBtn.disabled = false
    if (!updateStatusEl?.classList?.contains('positive')) setCheckUpdateButtonLabel('检查更新')
  }
}

async function downloadAppUpdate(update) {
  if (!window.electronAPI?.downloadUpdate) return
  if (checkUpdateBtn) checkUpdateBtn.disabled = true
  setCheckUpdateButtonLabel('下载中...')
  setUpdateStatus('正在下载更新包...')
  try {
    const result = await window.electronAPI.downloadUpdate(update)
    if (!result?.success) {
      setUpdateStatus(result?.error || '下载更新失败', 'error')
      return
    }

    setUpdateStatus(`更新包已下载并校验：${result.fileName}`, 'positive')
    setCheckUpdateButtonLabel('重启并更新')
    const action = await showModalDialog({
      title: '更新包已准备好',
      message: `更新包已下载并通过校验。\n\n文件：${result.fileName}\n目录：${result.directory}\n\n可以立即重启并自动替换；如果自动更新失败，也可以打开目录后手动解压替换。`,
      buttons: [
        { label: '稍后', class: 'secondary' },
        { label: '打开目录', class: 'secondary' },
        { label: '重启并更新', class: 'primary' }
      ],
      showCheckbox: false
    }).then(response => response.response)

    if (action === 2 && window.electronAPI?.installDownloadedUpdate) {
      setUpdateStatus('正在准备重启并更新...')
      const installed = await window.electronAPI.installDownloadedUpdate(result)
      if (installed?.success) {
        setUpdateStatus('即将退出并安装更新...', 'positive')
        return
      }
      setUpdateStatus(`自动更新失败：${installed?.error || '未知错误'}`, 'error')
    }

    if ((action === 1 || action === 2) && window.electronAPI?.openUpdateDirectory) {
      const opened = await window.electronAPI.openUpdateDirectory(result.directory)
      if (!opened?.success) setUpdateStatus(`打开更新目录失败：${opened?.error || '未知错误'}`, 'error')
    }
  } catch (err) {
    logger.warn('Failed to download app update', err)
    setUpdateStatus(`下载更新失败：${getErrorMessage(err)}`, 'error')
  } finally {
    if (checkUpdateBtn) checkUpdateBtn.disabled = false
  }
}

async function installOfflineUpdatePackage() {
  if (!window.electronAPI?.selectOfflineUpdatePackage || !window.electronAPI?.installDownloadedUpdate) return
  if (offlineUpdateBtn) offlineUpdateBtn.disabled = true
  try {
    const selected = await window.electronAPI.selectOfflineUpdatePackage()
    if (selected?.canceled) return
    if (!selected?.success) {
      showTimedStatusMessage(selected?.error || '离线更新包无效', 'error', 2600)
      return
    }

    const confirmed = await showModalDialog({
      title: '安装离线更新',
      message: `将安装离线更新包：${selected.fileName}\n\n命名约定：Worklyte-版本号-win32-架构.zip\n例如：Worklyte-1.4.2-win32-x64.zip\n\n安装会重启应用并替换当前版本。`,
      buttons: [
        { label: '取消', class: 'secondary' },
        { label: '重启并更新', class: 'primary' }
      ],
      showCheckbox: false
    }).then(response => response.response === 1)
    if (!confirmed) return

    const installed = await window.electronAPI.installDownloadedUpdate(selected)
    if (installed?.success) {
      showTimedStatusMessage('即将退出并安装更新...', 'positive', 2200)
      return
    }
    showTimedStatusMessage(`自动更新失败：${installed?.error || '未知错误'}`, 'error', 3200)
  } catch (err) {
    logger.warn('Failed to install offline update package', err)
    showTimedStatusMessage(`离线更新失败：${getErrorMessage(err)}`, 'error', 3200)
  } finally {
    if (offlineUpdateBtn) offlineUpdateBtn.disabled = false
  }
}

async function openExternalUrl(url) {
  if (!window.electronAPI?.openExternalUrl) return
  const result = await window.electronAPI.openExternalUrl(url)
  if (!result?.success) {
    showTimedStatusMessage(`打开链接失败：${result?.error || '未知错误'}`, 'error', 2500)
  }
}

function hasEnabledPrimaryLock() {
  return Boolean(primaryLockEnabled && faceLock.isFaceApiDescriptorPayload(primaryFace))
}

function updatePrimaryStatusUI() {
  if (!primaryFace) {
    mainView.setPrimaryFaceStatus('可选：多人办公时可以登记当前用户，避免把别人经过或坐下算进你的统计。没登记也可以正常使用。')
    primaryLockEnabled = false
  } else if (!faceLock.isFaceApiDescriptorPayload(primaryFace)) {
    mainView.setPrimaryFaceStatus('当前用户锁定数据来自旧版几何匹配，请重新登记当前用户以启用更准确的人脸识别。')
    primaryLockEnabled = false
  } else {
    const at = formatLocalDateTime(primaryFace.meta?.createdAt)
    mainView.setPrimaryFaceStatus(`当前用户锁定已启用${at ? `，登记时间 ${at}` : ''}。已使用 face-api 人脸识别；如识别不稳定，可点击“停用锁定”后重新登记。`)
    primaryLockEnabled = true
  }
  if (clearPrimaryFaceBtn) clearPrimaryFaceBtn.disabled = !hasEnabledPrimaryLock()
  updateSetupGuidanceUI()
}

async function getFaceApiModelBaseUrl() {
  if (!window.electronAPI?.getModelServerUrl) return null
  if (!faceApiModelBaseUrlPromise) {
    faceApiModelBaseUrlPromise = window.electronAPI.getModelServerUrl()
      .then(modelServerUrl => `${modelServerUrl}/assets/models/face-api`)
      .catch(err => {
        faceApiModelBaseUrlPromise = null
        throw err
      })
  }
  return faceApiModelBaseUrlPromise
}

async function createPrimaryFaceDescriptorFromVideo() {
  const modelBaseUrl = await getFaceApiModelBaseUrl()
  if (!modelBaseUrl) return null
  return faceLock.createFaceApiDescriptor(video, modelBaseUrl, {
    win: window,
    timeoutMs: MODEL_LOAD_TIMEOUT_MS
  })
}

async function lockPrimaryFaceFromCurrentFrame() {
  if (!video?.srcObject || video.readyState < 2) {
    throw new Error('未打开摄像头，请回到上一步')
  }

  detectionScheduler.markUserOperation(Date.now())
  motionActivityTracker.markActive(Date.now())
  const desc = await createPrimaryFaceDescriptorFromVideo()
  if (!desc) {
    throw new Error('拍照锁定失败，请正对摄像头后重试')
  }
  await faceLock.savePrimaryFace(desc, {
    descriptorType: faceLock.FACE_API_DESCRIPTOR_TYPE,
    model: 'face-api.ssdMobilenetv1.faceRecognitionNet',
    threshold: primaryMatchThreshold || PRIMARY_DEFAULT_THRESHOLD
  })
  primaryFace = await faceLock.getPrimaryFace()
  primaryMatch = true
  lastPrimaryFaceCheckAt = Date.now()
  updatePrimaryStatusUI()
  return primaryFace
}

function triggerPrimaryFaceMatchCheck(now, intervalMs = PRIMARY_FACE_API_CHECK_INTERVAL_MS) {
  if (!faceLock.isFaceApiDescriptorPayload(primaryFace)) {
    primaryMatch = false
    lastPrimaryFaceDistance = Infinity
    return false
  }
  if (primaryFaceCheckInFlight) return primaryMatch
  if (now - lastPrimaryFaceCheckAt < intervalMs) return primaryMatch

  lastPrimaryFaceCheckAt = now
  const firstPrimaryMatchAttempt = !startupClock.steps.has('firstPrimaryFaceMatch')
  startStartupStep('firstPrimaryFaceMatch', '首次当前用户锁定匹配')
  if (firstPrimaryMatchAttempt) recordStartupEvent('当前用户锁定匹配开始')
  primaryFaceCheckInFlight = (async () => {
    startStartupStep('firstPrimaryFaceDescriptor', '首次当前帧 face-api descriptor')
    const cand = await createPrimaryFaceDescriptorFromVideo()
    endStartupStep('firstPrimaryFaceDescriptor', cand ? 'ok' : 'no-face')
    if (!cand) {
      primaryMatch = false
      lastPrimaryFaceDistance = Infinity
      endStartupStep('firstPrimaryFaceMatch', 'no-face')
      return false
    }
    const dist = faceLock.compareDescriptors(cand, primaryFace.descriptor)
    lastPrimaryFaceDistance = dist
    primaryMatch = dist <= (primaryMatchThreshold || PRIMARY_DEFAULT_THRESHOLD)
    endStartupStep('firstPrimaryFaceMatch', primaryMatch ? 'matched' : 'not-matched')
    if (firstPrimaryMatchAttempt) {
      recordStartupEvent('当前用户锁定匹配结果', `distance=${dist.toFixed(3)} matched=${primaryMatch}`)
    }
    logHotPath('debug', '[FACE-LOCK] face-api primary match distance', dist, 'matched?', primaryMatch)
    return primaryMatch
  })().catch(err => {
    logger.warn('Face-lock face-api compare failed', err)
    primaryMatch = false
    lastPrimaryFaceDistance = Infinity
    endStartupStep('firstPrimaryFaceDescriptor', 'error')
    endStartupStep('firstPrimaryFaceMatch', 'error')
    return false
  }).finally(() => {
    lastPrimaryFaceCheckAt = Date.now()
    primaryFaceCheckInFlight = null
  })

  return primaryMatch
}

async function loadPrimaryFaceFromStore() {
  try {
    const pf = await faceLock.getPrimaryFace()
    primaryFace = pf
    primaryMatch = false
    lastPrimaryFaceCheckAt = 0
    updatePrimaryStatusUI()
  } catch (err) {
    logger.warn('Failed to load primary face from store', err)
    primaryFace = null
    primaryMatch = false
    lastPrimaryFaceCheckAt = 0
    updatePrimaryStatusUI()
  }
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

async function ensureCoreDetectionModelsLoaded () {
  if (!shouldStartVisualDetection()) {
    setDiagnosticStatus('faceMesh', 'unknown', 'No camera detection dimension is enabled')
    syncModelState()
    return { faceMesh: null, poseDetector }
  }
  if (faceMesh) {
    return { faceMesh, poseDetector }
  }
  if (coreModelsLoadPromise) return coreModelsLoadPromise

  coreModelsLoadPromise = (async () => {
    setDiagnosticStatus('faceMesh', faceMesh ? 'ready' : 'loading', faceMesh ? '人脸模型已加载' : '人脸模型加载中')
    if (!poseDetector && !poseDetectorUnavailable) {
      setDiagnosticStatus('pose', 'unknown', '姿态模型将按需加载')
    }

    const faceLoad = faceMesh ? Promise.resolve(faceMesh) : loadModels()
    const poseLoad = Promise.resolve(poseDetector)

    void poseLoad.then(syncModelState).catch(err => {
      logger.warn('Pose model background warmup failed', err)
      syncModelState()
    })

    await faceLoad
    syncModelState()

    if (faceMesh) {
      resetBlinkTimer()
      clearSittingTimer()
      lastDrinkTime = Date.now()
    }

    return { faceMesh, poseDetector }
  })().finally(() => {
    coreModelsLoadPromise = null
  })

  return coreModelsLoadPromise
}

async function runSmokeModelChecks() {
  const checks = []

  async function check(name, fn) {
    const startedAt = Date.now()
    try {
      await fn()
      checks.push({ name, ok: true, durationMs: Date.now() - startedAt })
    } catch (err) {
      checks.push({
        name,
        ok: false,
        durationMs: Date.now() - startedAt,
        message: getErrorMessage(err)
      })
    }
  }

  await check('model-server:movenet', async () => {
    const modelServerUrl = await window.electronAPI.getModelServerUrl()
    const response = await fetch(`${modelServerUrl}/assets/models/movenet/model.json`, { cache: 'no-store' })
    if (!response.ok) throw new Error(`MoveNet model manifest returned HTTP ${response.status}`)
    await response.json()
  })

  await check('face-mesh', async () => {
    const loadedFaceMesh = await loadModels()
    if (!loadedFaceMesh) throw new Error('FaceMesh did not initialize')
  })

  await check('movenet', async () => {
    const loadedPoseDetector = await ensurePoseModelLoaded()
    if (!loadedPoseDetector) throw new Error('MoveNet did not initialize')
  })

  await check('coco-ssd', async () => {
    const loadedObjectDetector = await ensureObjectDetectorLoaded()
    if (!loadedObjectDetector) throw new Error('COCO-SSD did not initialize')
  })

  await check('holistic', async () => {
    const loadedHolistic = await ensureHolisticModelLoaded()
    if (!loadedHolistic) throw new Error('Holistic did not initialize')
  })

  await check('face-api', async () => {
    const modelBaseUrl = await getFaceApiModelBaseUrl()
    const ready = await faceLock.initFaceApi(modelBaseUrl, {
      win: window,
      timeoutMs: MODEL_LOAD_TIMEOUT_MS
    })
    if (!ready) throw new Error('face-api did not initialize')
  })

  return {
    ok: checks.every(result => result.ok),
    checks
  }
}

async function handleDetectionEnvironmentChangeRequest() {
  const selected = settingsForm?.elements?.['detectionEnvironment']?.value || settings.detectionEnvironment
  if (selected === settings.detectionEnvironment) return
  if (selected === 'daylight' && !hasCameraDevices()) {
    try {
      await cameraController.listCameras()
    } catch (err) {
      logger.warn('Failed to inspect cameras before daylight environment switch', err)
    }
  }
  if (selected === 'daylight' && !hasCameraDevices()) {
    if (settingsForm?.elements?.['detectionEnvironment']) {
      settingsForm.elements['detectionEnvironment'].value = settings.detectionEnvironment
    }
    refreshSettingsAvailability()
    showTimedStatusMessage('没找到摄像头，暂时不能切到摄像头模式', 'error', 2500)
    return
  }

  const result = await showModalDialog({
    title: '检测环境变更',
    message: '切换检测模式需要重启应用才会生效。现在重启吗？',
    buttons: [
      { label: '取消', class: 'secondary' },
      { label: '重启', class: 'primary' }
    ],
    showCheckbox: false
  })

  if (result.response !== 1) {
    if (settingsForm?.elements?.['detectionEnvironment']) {
      settingsForm.elements['detectionEnvironment'].value = settings.detectionEnvironment
    }
    refreshSettingsAvailability()
    return
  }

  try {
    applySettingsFromForm()
    await persistSettingsForRestart()
    if (window.electronAPI?.restartApp) {
      await window.electronAPI.restartApp()
    } else {
      window.location.reload()
    }
  } catch (err) {
    logger.warn('Failed to restart after detection environment change', err)
    showTimedStatusMessage('重启应用失败，请手动重启', 'error', 3000)
  }
}

function attachEvents () {
  settingsForm?.addEventListener('change', (event) => {
    if (event.target?.name !== 'detectionEnvironment') return
    event.stopPropagation()
    event.stopImmediatePropagation?.()
    void handleDetectionEnvironmentChangeRequest()
  }, true)

  settingsForm?.addEventListener('change', (event) => {
    if (![
      'enableBlinkReminder',
      'enableDrinkReminder',
      'enableSittingReminder',
      'enableInputReminder',
      'enableWorkStats'
    ].includes(event.target?.name)) return
    refreshSettingsAvailability()
  })

  btnStart.addEventListener('click', async () => {
    if (btnStart.disabled) return
    if (!isNightEnvironment() && !cameraSelect?.options?.length) {
      await refreshCameraAvailability()
      return
    }
    if (video.srcObject) {
      stopCamera()
      applyUnavailableVisualDetectionState()
      return
    }
    try {
      detectionScheduler.markUserOperation(Date.now())
      motionActivityTracker.markActive(Date.now())
      await startCamera()
      visualDetectionUnavailableNoticeShown = false
    } catch (err) {
      logger.warn('Manual camera start failed', err)
      applyUnavailableVisualDetectionState({ notify: true })
    }
  })

  mainControlsMenuBtn?.addEventListener('click', () => {
    if (isNightEnvironment()) {
      mainControlsMenuBtn.setAttribute('aria-expanded', 'false')
      updateMainControlsMenuIcon(false)
      mainControlsPanel?.classList.add('hidden')
      mainControlsPanel?.setAttribute('aria-hidden', 'true')
      return
    }
    const expanded = mainControlsMenuBtn.getAttribute('aria-expanded') === 'true'
    const nextExpanded = !expanded
    mainControlsMenuBtn.setAttribute('aria-expanded', String(nextExpanded))
    mainControlsMenuBtn.setAttribute('aria-label', nextExpanded ? '收起摄像头扩展菜单' : '展开摄像头扩展菜单')
    updateMainControlsMenuIcon(nextExpanded)
    mainControlsPanel?.classList.toggle('hidden', !nextExpanded)
    mainControlsPanel?.setAttribute('aria-hidden', String(!nextExpanded))
    if (nextExpanded) {
      requestAnimationFrame(() => {
        mainControlsPanel?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
      })
    }
  })

  navigationController.attachNavEvents()
  navigationController.attachRootEvents()
  settingsPageController.attachDirtyTracking()
  mainView.attachRefreshDiagnostics(updateDiagnosticsDetailsUI)

  settingsPageController.attachSubmit(async (event) => {
    event.preventDefault()
    await saveSettingsFromForm({ showStatus: true })
  })

  settingsPageController.attachRestoreDefaults(async () => {
    const confirmed = await openConfirmDialog('要把所有设置恢复成默认值吗？这个操作不能撤销。')
    if (confirmed) {
      logger.info('User confirmed restoring settings to defaults')
      const newSettings = await window.electronAPI.resetSettings()
      logger.info('Reset settings returned:', newSettings)
      settings = mergeAndNormalizeSettings(newSettings, DEFAULTS)
      logger.info('Settings object updated to:', settings)
      manualDndActive = settings.mode === 'dnd'
      refreshEffectiveMode('settings-reset')
      populateSettingsForm()
      updateAutoStartStatus()
      showTimedStatusMessage('已恢复默认设置')
      logger.info('Settings restored to defaults, UI updated')
    } else {
      logger.info('User cancelled restoring settings to defaults')
    }
  })

  settingsPageController.attachRestartOnboarding(async () => {
    const confirmed = await openConfirmDialog('应用会重启，并重新进入新手引导。还没保存的设置不会保留，继续吗？')
    if (!confirmed) {
      logger.info('User cancelled restarting into onboarding guide')
      return
    }

    logger.info('User confirmed restarting into onboarding guide')
    showTimedStatusMessage('正在重启进入新手引导...', 'positive', 3000)
    try {
      if (window.electronAPI?.restartOnboarding) {
        await window.electronAPI.restartOnboarding()
      } else {
        await setStoreItem(ONBOARDING_GUIDE_COMPLETED_KEY, false)
        window.location.reload()
      }
    } catch (err) {
      logger.warn('Failed to restart into onboarding guide', err)
      showTimedStatusMessage('重启进入新手引导失败，请重试', 'error', 3000)
    }
  })

  toggleVideo.addEventListener('change', () => {
    if (toggleVideo.checked) video.style.display = 'block'
    else video.style.display = 'none'
    updateDetectionEnvironmentUI()
  })

  if (toggleOverlay) {
    toggleOverlay.addEventListener('change', () => {
      if (!toggleOverlay.checked) clearOverlay()
      showTimedStatusMessage(toggleOverlay.checked ? '已显示捕获轮廓' : '已隐藏捕获轮廓', 'positive', 1400)
    })
  }

  mainView.attachModeToggle(() => {
    setMode(manualDndActive ? 'detect' : 'dnd', 'manual')
  })
  delayCycleController = createDelayCycleController({
    button: delayCycleButton,
    labelEl: delayCycleLabel,
    countdownEl: delayCountdownText,
    applyDelay,
    restoreDetect: () => setMode('detect', 'restore'),
    showOptionInfo: showDelayOptionInfo,
    clearOptionInfo: clearDelayHoverInfo
  })
  delayCycleController.attach()
  delayCycleButton?.addEventListener('mouseenter', showDelayHoverInfo)
  delayCycleButton?.addEventListener('mouseleave', clearDelayHoverInfo)
  delayCycleButton?.addEventListener('focus', showDelayHoverInfo)
  delayCycleButton?.addEventListener('blur', clearDelayHoverInfo)

  async function registerPrimaryFaceAction() {
    if (!(await revealVideoPaneForCalibration('primary-face-registration'))) return
    const confirmed = await showModalDialog({
      title: '登记当前用户',
      message: '登记后，只有匹配当前用户的人脸才会计入健康统计和提醒；数据仅保存在本地，适用于人多环境。请坐正对摄像头并点击“拍照”。',
      buttons: [
        { label: '取消', class: 'secondary' },
        { label: '拍照', class: 'primary' }
      ],
      showCheckbox: false
    }).then(r => r.response === 1)

    if (!confirmed) return

    try {
      showStatusMessage('正在加载人脸识别模型，请稍候...', 'positive')
      await lockPrimaryFaceFromCurrentFrame()
      showTimedStatusMessage('当前用户登记成功，已启用当前用户锁定', 'positive', 4000)
    } catch (err) {
      logger.warn('Failed to register primary face', err)
      showTimedStatusMessage(getErrorMessage(err) || '注册失败，请重试', 'error', 3500)
    }
  }

  async function clearPrimaryFaceAction() {
    if (!hasEnabledPrimaryLock()) return
    const confirmed = await openConfirmDialog('要停用当前用户锁定吗？本地保存的人脸特征会被删除，之后会恢复普通有人/无人检测。')
    if (!confirmed) return
    try {
      const ok = await faceLock.clearPrimaryFace()
      if (ok) {
        primaryFace = null
        primaryMatch = false
        lastPrimaryFaceCheckAt = 0
        lastPrimaryFaceDistance = Infinity
        updatePrimaryStatusUI()
        showTimedStatusMessage('已停用当前用户锁定')
      } else {
        showTimedStatusMessage('停用失败', 'positive', 1500)
      }
    } catch (err) {
      logger.warn('Failed to clear primary face', err)
      showTimedStatusMessage('停用失败', 'positive', 1500)
    }
  }

  if (registerPrimaryFaceBtn) registerPrimaryFaceBtn.addEventListener('click', registerPrimaryFaceAction)
  if (clearPrimaryFaceBtn) clearPrimaryFaceBtn.addEventListener('click', clearPrimaryFaceAction)
  if (trainDrinkActionMainBtn) trainDrinkActionMainBtn.addEventListener('click', trainDrinkActionTemplate)
  if (resetDrinkActionTemplatesBtn) resetDrinkActionTemplatesBtn.addEventListener('click', clearDrinkActionTemplates)
  if (checkUpdateBtn) checkUpdateBtn.addEventListener('click', checkForAppUpdate)
  if (offlineUpdateBtn) offlineUpdateBtn.addEventListener('click', installOfflineUpdatePackage)
  if (updateAvailableBtn) updateAvailableBtn.addEventListener('click', openAvailableUpdateFromMain)
  if (openOfficialSiteBtn) openOfficialSiteBtn.addEventListener('click', () => openExternalUrl(appVariantInfo.projectHomeUrl))
  if (openGiteeBtn) openGiteeBtn.addEventListener('click', () => openExternalUrl(appVariantInfo.projectRepositoryUrl))
  if (openReleaseNotesBtn) openReleaseNotesBtn.addEventListener('click', () => openExternalUrl(appVariantInfo.projectReleasesUrl))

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
let lastSittingUpdateAt = null
let lastFaceSittingEvaluationAt = null
let lastPoseSittingEvaluationAt = null
let lastPoseSitting = null
let faceSittingSignal = false
let poseSittingSignal = false
let lastPoseSittingSignalAt = 0
const sittingStabilizer = createSittingStateStabilizer({
  confirmMs: DEFAULTS.sitConfirmMs,
  releaseMs: DEFAULTS.sitReleaseMs
})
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
const DRINK_HEAVY_DETECTION_WINDOW_MS = 3500
let drinkHeavyDetectionUntil = 0
let drinkHeavyDetectionReason = ''
let focusStateDetector = null
let primaryFace = null
let primaryLockEnabled = false
let primaryMatch = false
const PRIMARY_DEFAULT_THRESHOLD = DEFAULTS.primaryMatchThreshold
let primaryMatchThreshold = PRIMARY_DEFAULT_THRESHOLD
const PRIMARY_FACE_API_CHECK_INTERVAL_MS = 1000
let faceApiModelBaseUrlPromise = null
let primaryFaceCheckInFlight = null
let lastPrimaryFaceCheckAt = 0
let lastPrimaryFaceDistance = Infinity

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

// store-throttle is implemented in src/lib/store.js

const settingsPageController = createSettingsPage({
  form: settingsForm,
  autoStartStatusEl,
  restartOnboardingBtn,
  restoreDefaultsBtn,
  defaults: DEFAULTS,
  getSettings: () => settings,
  setSettings: nextSettings => {
    settings = normalizeSettings(nextSettings, DEFAULTS)
  },
  normalizeSettings: nextSettings => normalizeSettings(nextSettings, DEFAULTS),
  setUnsavedChanges: value => {
    hasUnsavedSettingsChanges = value
    if (value) logger.info('Settings form changed, unsaved changes detected')
  },
  primaryDefaultThreshold: PRIMARY_DEFAULT_THRESHOLD
})
const applySettingsFromForm = () => {
  settingsPageController.applySettingsFromForm()
  refreshSettingsAvailability()
}
const populateSettingsForm = () => {
  settingsPageController.populateSettingsForm()
  refreshSettingsAvailability()
}
const updateAutoStartStatus = settingsPageController.updateAutoStartStatus

async function saveSettingsFromForm({ showStatus = false } = {}) {
  applySettingsFromForm()
  const saved = await saveSettings()
  if (!saved) return false
  try {
    if (focusStateDetector && settings.focusConfirmFrames) focusStateDetector.setConfirmFrames(settings.focusConfirmFrames)
  } catch (err) {
    logger.warn('Failed to update focusStateDetector confirmFrames', err)
  }
  if (showStatus) showTimedStatusMessage('已保存')
  return true
}

function handleSettingsPageSelected() {
  hideInteractiveLoadingOverlays()
  populateSettingsForm()
}

const statsPageController = createStatsPage({
  elements: {
    dateRangeInput,
    periodSelect,
    refreshStatsBtn,
    resetAllStatsBtn,
    blinkRemindersCountEl,
    sitRemindersCountEl,
    drinkRemindersCountEl,
    inputRemindersCountEl,
    totalWorkTimeEl,
    totalOvertimeEl,
    statsInsightsSummaryEl,
    statsInsightsListEl,
    detailsGrid,
    statsChartCanvas,
    worktimeChartCanvas
  },
  statsApi: dailyStatsCache,
  openConfirmDialog,
  resetDailyTotals: () => {
    worktimeTracker.resetTotals()
  }
})
const initStatsPage = statsPageController.initStatsPage

const reminderService = createReminderService({
  win: window,
  statsApi: dailyStatsCache,
  shouldMuteReminder: () => areRemindersMuted(),
  shouldRecordReminder: () => shouldRecordReminderStats()
})
const notifyReminder = reminderService.notifyReminder

async function recordManualDrinkConfirmation() {
  const today = dailyStatsCache.formatLocalDate(new Date())
  try {
    await dailyStatsCache.updateDailyStats(today, current => ({
      ...current,
      manualDrinkConfirmations: (current.manualDrinkConfirmations || 0) + 1
    }))
    logger.info(`[DRINK] Recorded manual drink confirmation for ${today}`)
  } catch (err) {
    logger.warn('Failed to record manual drink confirmation', err)
  }
}

function getCameraDrinkReminderActions() {
  return [
    {
      label: '我已喝过水啦',
      class: 'primary',
      callback: () => {
        lastDrinkTime = Date.now()
        updateDrinkStatus()
        sendFloatingData(true)
        void recordManualDrinkConfirmation()
      }
    }
  ]
}

const navigationController = createNavigation({
  pages: {
    settingsPage,
    diagnosticsPage,
    statsPage,
    aboutPage
  },
  navItems: {
    settingsPage: navSettings,
    diagnosticsPage: navDiagnostics,
    statsPage: navStats,
    aboutPage: navAbout
  },
  mainPage,
  secondaryPage,
  openSecondaryButton: openSettingsHubBtn,
  backButton: backToMainBtn,
  settingsPage,
  hasUnsavedChanges: () => hasUnsavedSettingsChanges,
  confirmDiscardChanges: () => showModalDialog({
    title: '未保存的设置',
    message: '还有设置没保存。现在切换页面的话，可以先保存再切换，也可以直接继续并丢弃改动。',
    buttons: [
      { label: '取消', class: 'secondary' },
      { label: '保存并切换', class: 'primary' },
      { label: '继续切换', class: 'danger' }
    ],
    showCheckbox: false
  }).then(async result => {
    if (result.response === 1) {
      return saveSettingsFromForm({ showStatus: true })
    }
    return result.response === 2
  }),
  onSettingsPageSelected: handleSettingsPageSelected,
  onStatsPageSelected: () => {
    void initStatsPage()
  },
  onDiagnosticsPageShown: updateDiagnosticsDetailsUI
})

const cameraController = createCameraController({
  video,
  overlay,
  cameraSelect,
  toggleVideo,
  getCurrentMode: () => currentMode,
  shouldStartDetection: shouldStartVisualDetection,
  startDetectionLoop,
  stopDetectionLoop,
  ensureCoreModelsLoaded: ensureCoreDetectionModelsLoaded,
  ensureHolisticModelLoaded,
  ensureObjectDetectorLoaded,
  shouldUseObjectDetector,
  hasDrinkActionTemplates: () => drinkActionTemplates.length > 0,
  isDrinkTrainingActive: () => drinkTrainingActive,
  showStatusMessage,
  hideStatusMessage,
  notifyReminder,
  showNoCameraDialog: () => {
    if (suppressStartupNoCameraDialog) return undefined
    return showModalDialog({
      title: '没找到摄像头',
      message: '先检查一下摄像头或权限，然后点刷新再试。',
      buttons: [
        { label: '知道了', class: 'primary' }
      ],
      showCheckbox: false
    })
  },
  setDiagnosticStatus,
  onCameraStateChange: updateCameraToggleButton,
  getErrorMessage
})
const autoStartCamera = cameraController.autoStartCamera
const ensureVideoPlaying = cameraController.ensureVideoPlaying
const startCamera = cameraController.startCamera
const stopCamera = cameraController.stopCamera
const resizeCanvas = cameraController.resizeCanvas

function setCameraToggleIcon(kind) {
  if (!btnStart || btnStart.dataset.iconKind === kind) return
  btnStart.dataset.iconKind = kind
  btnStart.innerHTML = kind === 'refresh' ? CAMERA_TOGGLE_REFRESH_ICON : CAMERA_TOGGLE_CAMERA_ICON
}

function updateCameraToggleButton({ hasCameras, isRunning, isUnavailable } = {}) {
  if (!btnStart) return
  if (isNightEnvironment()) {
    btnStart.disabled = true
    btnStart.setAttribute('aria-label', '精简模式下摄像头功能不可用')
    btnStart.dataset.tooltip = '精简模式下摄像头功能不可用'
    setCameraToggleIcon('camera')
    btnStart.classList.remove('camera-toggle-running')
    btnStart.classList.add('camera-toggle-unavailable')
    syncOnboardingPreviews()
    updateSetupGuidanceUI()
    updateGuardianStatus()
    refreshSettingsAvailability()
    return
  }
  const cameraAvailable = hasCameras ?? Boolean(cameraSelect?.options?.length)
  const cameraRunning = isRunning ?? Boolean(video.srcObject)
  const cameraUnavailable = Boolean(isUnavailable)
  const label = !cameraAvailable
    ? '没找到摄像头，点一下刷新'
    : (cameraUnavailable ? '摄像头没打开，点一下重试' : (cameraRunning ? '关闭摄像头' : '开启摄像头'))

  btnStart.disabled = false
  btnStart.setAttribute('aria-label', label)
  btnStart.dataset.tooltip = label
  setCameraToggleIcon(cameraAvailable ? 'camera' : 'refresh')
  btnStart.classList.toggle('camera-toggle-running', cameraAvailable && cameraRunning)
  btnStart.classList.toggle('camera-toggle-unavailable', !cameraAvailable || cameraUnavailable)
  syncOnboardingPreviews()
  updateSetupGuidanceUI()
  updateGuardianStatus()
  refreshSettingsAvailability()
}

function getCurrentOnboardingStepKind() {
  return onboardingSteps[onboardingGuide?.getCurrentStep?.()]?.dataset?.onboardingKind || ''
}

function getOnboardingStepIndexByKind(kind) {
  return onboardingSteps.findIndex(step => step?.dataset?.onboardingKind === kind)
}

function setOnboardingStepStatus(element, message, tone = '') {
  if (!element) return
  element.textContent = message || ''
  element.classList.toggle('positive', tone === 'positive')
  element.classList.toggle('error', tone === 'error')
  element.classList.toggle('loading', tone === 'loading')
}

async function refreshCameraAvailability() {
  try {
    showTimedStatusMessage('正在找摄像头...', 'positive', 1200)
    const cameras = await cameraController.listCameras()
    if (!cameras.length) {
      applyUnavailableVisualDetectionState({ notify: true })
      showTimedStatusMessage('还是没找到摄像头，检查一下连接或权限', 'error', 2500)
      return false
    }

    showTimedStatusMessage('找到摄像头了，正在打开...', 'positive', 1600)
    detectionScheduler.markUserOperation(Date.now())
    motionActivityTracker.markActive(Date.now())
    await startCamera()
    visualDetectionUnavailableNoticeShown = false
    return true
  } catch (err) {
    logger.warn('Refresh camera availability failed', err)
    applyUnavailableVisualDetectionState({ notify: true })
    showTimedStatusMessage(`摄像头没打开成功：${getErrorMessage(err)}`, 'error', 3000)
    return false
  }
}

function applyOnboardingNavigationBusyState() {
  if (!onboardingNavigationBusy) return
  ;[onboardingPrevBtn, onboardingNextBtn, onboardingSkipBtn, onboardingCompleteBtn].forEach(button => {
    if (button) button.disabled = true
  })
  setOnboardingModeChoicesDisabled(true)
}

function setOnboardingNavigationBusy(busy) {
  onboardingNavigationBusy = Boolean(busy)
  onboardingGuideEl?.setAttribute?.('aria-busy', String(onboardingNavigationBusy))
  if (onboardingNavigationBusy) {
    applyOnboardingNavigationBusyState()
  } else {
    if (onboardingPrevBtn) onboardingPrevBtn.disabled = onboardingGuide.getCurrentStep() === 0
    if (onboardingCompleteBtn) onboardingCompleteBtn.disabled = false
    setOnboardingModeChoicesDisabled(false)
  }
}

async function persistSettingsForRestart() {
  settings = normalizeSettings({ ...settings, mode: manualDndActive ? 'dnd' : 'detect' }, DEFAULTS)
  if (window.electronAPI?.setSettings) {
    const savedSettings = await window.electronAPI.setSettings(settings)
    settings = mergeAndNormalizeSettings(savedSettings || settings, DEFAULTS)
  }
  populateSettingsForm()
  updateAutoStartStatus()
  hasUnsavedSettingsChanges = false
}

function selectOnboardingDetectionEnvironment(environment) {
  if (!['daylight', 'night'].includes(environment)) return
  onboardingSelectedDetectionEnvironment = environment
}

function setOnboardingModeChoicesDisabled(disabled) {
  onboardingEnvironmentChoiceCards.forEach(card => {
    card.setAttribute('aria-disabled', String(Boolean(disabled)))
    if (disabled) card.setAttribute('tabindex', '-1')
    else card.setAttribute('tabindex', '0')
  })
}

function setOnboardingModeChoiceSelected(environment) {
  onboardingEnvironmentChoiceCards.forEach(card => {
    const selected = card.dataset.onboardingEnvironmentChoice === environment
    card.classList.toggle('onboarding-mode-card-selected', selected)
    card.setAttribute('aria-pressed', String(selected))
  })
}

function clearOnboardingModeChoiceSelection() {
  onboardingEnvironmentChoiceCards.forEach(card => {
    card.classList.remove('onboarding-mode-card-selected')
    card.setAttribute('aria-pressed', 'false')
  })
}

function commitOnboardingDetectionEnvironmentChoice(environment) {
  if (!['daylight', 'night'].includes(environment)) return

  selectOnboardingDetectionEnvironment(environment)
  onboardingCompleteReturnStep = onboardingGuide.getCurrentStep()

  if (environment === 'night') {
    onboardingGuide.goToLastStep()
    return
  }

  const cameraCheckStep = getOnboardingStepIndexByKind('camera-check')
  const nextStep = onboardingGuide.getCurrentStep() + 1
  onboardingGuide.goToStep(cameraCheckStep > nextStep ? nextStep : Math.max(nextStep, 0))
}

function chooseOnboardingDetectionEnvironment(environment) {
  if (onboardingNavigationBusy || onboardingModeSelectionInFlight) return
  if (!['daylight', 'night'].includes(environment)) return

  onboardingModeSelectionInFlight = true
  setOnboardingModeChoiceSelected(environment)
  setOnboardingModeChoicesDisabled(true)

  window.setTimeout(() => {
    try {
      commitOnboardingDetectionEnvironmentChoice(environment)
    } finally {
      onboardingModeSelectionInFlight = false
      setOnboardingModeChoicesDisabled(false)
    }
  }, ONBOARDING_MODE_SELECTION_DELAY_MS)
}

function attachOnboardingModeChoiceEvents() {
  onboardingEnvironmentChoiceCards.forEach(card => {
    card.setAttribute('aria-pressed', 'false')
    card.addEventListener('click', () => {
      if (card.getAttribute('aria-disabled') === 'true') return
      chooseOnboardingDetectionEnvironment(card.dataset.onboardingEnvironmentChoice)
    })
    card.addEventListener('keydown', event => {
      if (card.getAttribute('aria-disabled') === 'true') return
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      chooseOnboardingDetectionEnvironment(card.dataset.onboardingEnvironmentChoice)
    })
  })
}

async function applyOnboardingDetectionEnvironmentChoice() {
  const detectionEnvironment = onboardingSelectedDetectionEnvironment || settings.detectionEnvironment || DEFAULTS.detectionEnvironment
  if (detectionEnvironment === 'night' && video?.srcObject) {
    logger.info('[ONBOARDING] Night mode selected after camera was opened; stopping camera during environment sync')
  }
  await setDetectionEnvironmentAndSync(detectionEnvironment, { reason: 'onboarding-complete' })
}

async function applyOnboardingBackgroundGuardianChoice() {
  const enabled = Boolean(onboardingBackgroundGuardian?.checked)
  if (!enabled) return

  settings = normalizeSettings(applyOnboardingBackgroundGuardianSettings(settings, true), DEFAULTS)
  await saveSettings({
    validateDetectionEnvironment: false,
    syncEnvironment: false,
    populateForm: true,
    updateAutoStart: true
  })
  logger.info('[ONBOARDING] Background guardian recommendation enabled')
}

function setButtonVariant(button, variant) {
  if (!button) return
  button.classList.toggle('primary', variant === 'primary')
  button.classList.toggle('secondary', variant === 'secondary')
  button.classList.toggle('danger', variant === 'danger')
}

function updateOnboardingPreviewAspect(preview) {
  if (!preview) return
  const frame = preview.closest?.('.onboarding-preview-frame')
  if (!frame) return
  const width = Number(preview.videoWidth || video?.videoWidth || 0)
  const height = Number(preview.videoHeight || video?.videoHeight || 0)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return
  const compact = window.innerHeight <= 820
  const maxHeight = Math.min(compact ? 280 : 300, window.innerHeight * (compact ? 0.34 : 0.36))
  const frameWidth = Math.max(240, Math.round(maxHeight * (width / height)))
  frame.style.setProperty('--onboarding-preview-aspect', `${width} / ${height}`)
  frame.style.setProperty('--onboarding-preview-width', `${frameWidth}px`)
}

async function syncOnboardingPreview(preview, placeholder) {
  if (!preview) return
  const stream = video?.srcObject || null
  if (preview.srcObject !== stream) preview.srcObject = stream
  const running = Boolean(stream)
  const frame = preview.closest?.('.onboarding-preview-frame')
  frame?.setAttribute('data-preview-running', String(running))
  if (placeholder) placeholder.hidden = running
  if (running) {
    preview.muted = true
    preview.setAttribute('playsinline', '')
    preview.setAttribute('autoplay', '')
    preview.onloadedmetadata = () => updateOnboardingPreviewAspect(preview)
    updateOnboardingPreviewAspect(preview)
    if (preview.paused || preview.readyState < 2) {
      try {
        await preview.play()
        updateOnboardingPreviewAspect(preview)
      } catch (err) {
        logger.warn('Failed to play onboarding camera preview', err)
      }
    }
  }
}

function clearOnboardingPreview(preview, placeholder) {
  if (!preview) return
  if (preview.srcObject) {
    preview.pause()
    preview.srcObject = null
  }
  preview.onloadedmetadata = null
  const frame = preview.closest?.('.onboarding-preview-frame')
  frame?.setAttribute('data-preview-running', 'false')
  if (placeholder) placeholder.hidden = false
}

function getOnboardingPreviewTargets() {
  return [
    {
      kind: 'camera-check',
      preview: onboardingCameraPreview,
      placeholder: onboardingCameraPlaceholder
    }
  ]
}

function syncOnboardingPreviews() {
  const activeKind = getCurrentOnboardingStepKind()
  for (const target of getOnboardingPreviewTargets()) {
    if (target.kind === activeKind) {
      void syncOnboardingPreview(target.preview, target.placeholder)
    } else {
      clearOnboardingPreview(target.preview, target.placeholder)
    }
  }
}

function getOnboardingPersonalizationState() {
  return {
    cameraRunning: Boolean(video?.srcObject),
    cameraCount: Number(cameraSelect?.options?.length || 0),
    hasCameras: Boolean(cameraSelect?.options?.length),
    cameraCheckFailed: onboardingCameraCheckFailed
  }
}

function updateOnboardingPersonalizationUI({ preserveStatus = false } = {}) {
  const kind = getCurrentOnboardingStepKind()
  const state = getOnboardingPersonalizationState()
  const actionState = getOnboardingCameraActionState({
    stepKind: kind,
    cameraRunning: state.cameraRunning,
    cameraCount: state.cameraCount,
    cameraCheckFailed: state.cameraCheckFailed
  })
  syncOnboardingPreviews()

  if (onboardingSkipBtn) {
    onboardingSkipBtn.hidden = !actionState.secondaryVisible
    onboardingSkipBtn.disabled = false
    onboardingSkipBtn.textContent = actionState.secondaryLabel
    onboardingSkipBtn.dataset.onboardingSecondaryAction = actionState.secondaryAction
    onboardingSkipBtn.closest?.('.onboarding-actions')?.classList.toggle('onboarding-actions-skip-last', false)
  }
  setButtonVariant(onboardingNextBtn, 'primary')
  setButtonVariant(onboardingSkipBtn, actionState.secondaryVariant)
  if (onboardingNextBtn) {
    onboardingNextBtn.disabled = false
    if (kind === 'environment-mode') {
      onboardingNextBtn.hidden = true
    } else if (kind === 'camera-check') {
      onboardingNextBtn.hidden = !actionState.nextVisible
      onboardingNextBtn.textContent = actionState.nextLabel
    } else {
      onboardingNextBtn.hidden = kind === 'complete'
      onboardingNextBtn.textContent = '下一步'
    }
  }

  applyOnboardingNavigationBusyState()
  if (preserveStatus) return

  if (kind === 'camera-check') {
    if (state.cameraRunning) {
      setOnboardingStepStatus(onboardingCameraStatus, '摄像头打开了。确认脸部和上半身在画面里，就可以继续。', 'positive')
    } else if (!state.hasCameras) {
      setOnboardingStepStatus(onboardingCameraStatus, '还没试摄像头。点击“开启摄像头”后会帮你检查。')
    } else {
      setOnboardingStepStatus(onboardingCameraStatus, '找到摄像头了，点击“开启摄像头”看看画面')
    }
  }
  applyOnboardingNavigationBusyState()
}

async function startOnboardingCamera() {
  if (!onboardingNextBtn) return false
  let started = false
  onboardingCameraCheckFailed = false
  startStartupStep('onboardingCamera', '新手向导开启摄像头')
  onboardingNextBtn.disabled = true
  setOnboardingStepStatus(onboardingCameraStatus, '正在找摄像头并打开...')
  try {
    const cams = await cameraController.listCameras()
    if (!cams.length) {
      onboardingCameraCheckFailed = true
      setOnboardingStepStatus(onboardingCameraStatus, '没找到摄像头。可以检查连接，或切换到精简模式继续。', 'error')
      return false
    }
    await startCamera({ startDetection: false })
    await syncOnboardingPreview(onboardingCameraPreview, onboardingCameraPlaceholder)
    setOnboardingStepStatus(onboardingCameraStatus, '摄像头打开了。确认脸部和上半身在画面里，就可以继续。', 'positive')
    onboardingCameraCheckFailed = false
    started = true
    return true
  } catch (err) {
    logger.warn('Onboarding camera start failed', err)
    onboardingCameraCheckFailed = true
    setOnboardingStepStatus(onboardingCameraStatus, `摄像头打开失败：${getErrorMessage(err)}。可以切换到精简模式继续。`, 'error')
    return false
  } finally {
    endStartupStep('onboardingCamera', started ? 'ok' : 'failed')
    updateOnboardingPersonalizationUI({ preserveStatus: true })
  }
}

async function switchOnboardingCamera() {
  if (onboardingNavigationBusy) return false
  const cameraCount = Number(cameraSelect?.options?.length || 0)
  if (cameraCount < 2) return false

  let switched = false
  onboardingCameraCheckFailed = false
  startStartupStep('onboardingCameraSwitch', '新手向导切换摄像头')
  setOnboardingNavigationBusy(true)
  setOnboardingStepStatus(onboardingCameraStatus, '正在切换摄像头...', 'loading')
  try {
    const currentIndex = Math.max(0, Number(cameraSelect.selectedIndex || 0))
    const nextIndex = (currentIndex + 1) % cameraCount
    cameraSelect.selectedIndex = nextIndex
    cameraSelect.value = cameraSelect.options[nextIndex]?.value || cameraSelect.value
    await startCamera({ startDetection: false })
    await syncOnboardingPreview(onboardingCameraPreview, onboardingCameraPlaceholder)
    setOnboardingStepStatus(onboardingCameraStatus, '摄像头已切换。确认脸部和上半身在画面里，就可以继续。', 'positive')
    switched = true
    return true
  } catch (err) {
    logger.warn('Onboarding camera switch failed', err)
    onboardingCameraCheckFailed = true
    setOnboardingStepStatus(onboardingCameraStatus, `摄像头切换失败：${getErrorMessage(err)}。可以切换到精简模式继续。`, 'error')
    return false
  } finally {
    setOnboardingNavigationBusy(false)
    updateOnboardingPersonalizationUI({ preserveStatus: true })
    endStartupStep('onboardingCameraSwitch', switched ? 'ok' : 'failed')
  }
}

async function handleOnboardingNext({ currentStepEl, goToStep }) {
  if (onboardingNavigationBusy) return false
  const kind = currentStepEl?.dataset?.onboardingKind
  if (kind === 'environment-mode') {
    selectOnboardingDetectionEnvironment('daylight')
    return true
  }
  if (kind === 'camera-check') {
    if (video?.srcObject) return true
    await startOnboardingCamera()
    return false
  }
  return true
}

function handleOnboardingPrev({ currentStepEl }) {
  if (onboardingNavigationBusy) return false
  if (currentStepEl?.dataset?.onboardingKind === 'complete' && Number.isInteger(onboardingCompleteReturnStep)) {
    const returnStep = onboardingCompleteReturnStep
    onboardingCompleteReturnStep = null
    return returnStep
  }
  return true
}

function handleOnboardingStepChange() {
  if (getCurrentOnboardingStepKind() === 'environment-mode' && !onboardingModeSelectionInFlight) {
    onboardingSelectedDetectionEnvironment = null
    onboardingCameraCheckFailed = false
    clearOnboardingModeChoiceSelection()
    setOnboardingModeChoicesDisabled(false)
  }
  updateOnboardingPersonalizationUI()
}

async function handleOnboardingComplete() {
  if (onboardingNavigationBusy) return false
  try {
    await applyOnboardingDetectionEnvironmentChoice()
    await applyOnboardingBackgroundGuardianChoice()
    return true
  } catch (err) {
    logger.warn('Failed to apply onboarding detection environment', err)
    showTimedStatusMessage('检测模式没切成功，再试一次', 'error', 3000)
    return false
  }
}

function skipOnboardingPersonalizationStep() {
  if (onboardingNavigationBusy) return
  const kind = getCurrentOnboardingStepKind()
  if (kind === 'environment-mode') {
    selectOnboardingDetectionEnvironment('night')
    onboardingCompleteReturnStep = onboardingGuide.getCurrentStep()
    onboardingGuide.goToLastStep()
  } else if (kind === 'camera-check') {
    selectOnboardingDetectionEnvironment('night')
    onboardingCompleteReturnStep = onboardingGuide.getCurrentStep()
    onboardingGuide.goToLastStep()
  }
}

function handleOnboardingSecondaryAction() {
  const action = onboardingSkipBtn?.dataset?.onboardingSecondaryAction
  if (action === 'switch-camera') {
    void switchOnboardingCamera()
    return
  }
  skipOnboardingPersonalizationStep()
}

detectionLoop = createDetectionLoopController({
  video,
  defaults: DEFAULTS,
  primaryFaceApiCheckIntervalMs: PRIMARY_FACE_API_CHECK_INTERVAL_MS,
  getSettings: () => settings,
  getCurrentMode: () => currentMode,
  getModelsLoaded: () => modelsLoaded,
  getFaceMesh: () => faceMesh,
  getPoseDetector: () => poseDetector,
  getHolistic: () => holistic,
  getObjectDetector: () => objectDetector,
  getModelState: () => modelManager.state,
  getPoseDetectorUnavailable: () => poseDetectorUnavailable,
  getHolisticUnavailable: () => holisticUnavailable,
  getObjectDetectorUnavailable: () => objectDetectorUnavailable,
  getDrinkTrainingActive: () => drinkTrainingActive,
  getDrinkActionTemplatesCount: () => drinkActionTemplates.length,
  getDrinkHeavyDetectionActive: isDrinkHeavyDetectionActive,
  getLastRawHasFace: () => lastRawHasFace,
  getIsPresent: () => isPresent,
  getPrimaryLockEnabled: () => primaryLockEnabled,
  getPrimaryMatch: () => primaryMatch,
  getSystemDndActive: () => systemDndActive,
  getManualDndActive: () => manualDndActive,
  getCurrentFaceLandmarks: () => currentFaceLandmarks,
  setCurrentFaceLandmarks: (landmarks) => {
    currentFaceLandmarks = landmarks
  },
  getDetectionCapabilities: getCurrentDetectionCapabilities,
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
  getDiagnosticStatus: key => diagnosticsUI.getStatus(key),
  getErrorMessage,
  motionActivityTracker,
  detectionScheduler,
  logger,
  limitedLogger,
  logHotPath,
  onStartupDetectionLoopStarted: markStartupDetectionLoopStarted,
  onStartupDetectionTickStart: markStartupDetectionTickStart,
  onStartupVideoNotReady: markStartupVideoNotReady,
  onStartupFaceMeshSendStart: markStartupFaceMeshSendStart,
  onStartupFaceMeshSendEnd: markStartupFaceMeshSendEnd,
  onStartupFaceMeshSendError: markStartupFaceMeshSendError
})

async function onFaceResults(results) {
  const now = Date.now()
  const capabilities = getCurrentDetectionCapabilities({ now })
  const landmarks = results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0 ? results.multiFaceLandmarks[0] : null
  const rawHasFace = !!landmarks
  lastRawHasFace = rawHasFace
  markStartupFaceMeshResults(rawHasFace)
  if (rawHasFace) {
    motionActivityTracker.update(landmarks, {
      now,
      frame: { width: overlay.width, height: overlay.height }
    })
  }

  // If a primary face is registered, try to match against it and only consider
  // the user present when the primary face matches. Otherwise, default to raw presence.
  let hasFace = rawHasFace
  if (rawHasFace && primaryFace && primaryFace.descriptor) {
    try {
      if (!faceLock.isFaceApiDescriptorPayload(primaryFace)) {
        hasFace = true
      } else {
        hasFace = triggerPrimaryFaceMatchCheck(now, getCurrentDetectionSchedule()?.faceApiIntervalMs || PRIMARY_FACE_API_CHECK_INTERVAL_MS)
      }
    } catch (err) {
      logger.warn('Face-lock compare failed', err)
      hasFace = false
    }
  }

  let shouldProcessFaceFrame = hasFace
  let presenceCommittedThisFrame = false
  if (canFastCommitStartupPrimaryPresence(rawHasFace)) {
    startupPrimaryPresenceFastCommitUsed = true
    presenceStabilizer.reset()
    recordStartupEvent('启动期当前用户锁定快速提交有人')
    updatePresence(true)
    presenceCommittedThisFrame = true
    shouldProcessFaceFrame = true
  } else
  if (settings.presenceStateStabilization) {
    const stabilized = presenceStabilizer.update(hasFace, isPresent, now)
    if (stabilized.committed) {
      logger.info(`[PRESENCE] Committing stabilized state change to: ${stabilized.nextPresence ? '有人' : '无人'}`)
      updatePresence(stabilized.nextPresence)
      if (!isOnboardingSessionActive() && !stabilized.nextPresence && now - lastFaceSeenTime > 1000) {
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
    if (capabilities.sittingEnabled) updateFaceSittingSignal(null, now)
    if (!hasFace && !settings.presenceStateStabilization) {
      const now = Date.now()
      if (!isOnboardingSessionActive() && now - lastFaceSeenTime > 1000) {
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

  if (isOverlayEnabled()) {
    //logger.info('faceMesh result count', results.multiFaceLandmarks ? results.multiFaceLandmarks.length : 0)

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

  if (capabilities.blinkEnabled) {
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
            logHotPath('debug', `[BLINK] Blink detected after ${duration}ms`)
          }
        }
      }
    } else {
      // Eyes not detected, pause blink detection
      logHotPath('debug', '[BLINK] Eyes not detected, pausing blink detection')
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
  } else {
    isEyesClosed = false
    eyeClosedFrameCount = 0
    eyeOpenFrameCount = 0
    eyesDetected = false
    mainView.setBlinkStatus('-')
  }

  if (capabilities.sittingEnabled) updateFaceSittingSignal(landmarks, now)

  // Update work time
  if (capabilities.workStatsEnabled) updateWorkTime()

  // After handling face results, try to detect focus using pose if available
  // (focus detection is delegated elsewhere when pose data is available)
}

function startDetectionLoop () {
  detectionLoop?.start()
  updateSetupGuidanceUI()
}

function stopDetectionLoop () {
  detectionLoop?.stop()
  updateSetupGuidanceUI()
}
function updatePresence (present) {
  if (isNightEnvironment()) {
    mainView.setPresenceStatus('-')
    return
  }
  if (isDaylightVisualDetectionUnavailable()) {
    mainView.setPresenceStatus('-')
    return
  }
  mainView.setPresenceStatus(`状态：${present ? '有人' : '无人'}`)
  if (startupClock.steps.get('firstPresence') && !startupClock.steps.get('firstPresence').endPerfMs) {
    endStartupStep('firstPresence', present ? '有人' : '无人')
  }

  const now = Date.now()
  const suppressBackgroundStats = isOnboardingSessionActive()
  // If no change, just update display and return
  if (present === isPresent) {
    return
  }

  // State transition
  const duration = now - lastPresenceChangeTime
  if (isPresent) {
    // present -> absent
    if (!suppressBackgroundStats) {
      presenceDuration += duration
      lastAbsenceTime = now
    }
    logger.info('[PRESENCE] Transition: present -> absent, resetting blink and sitting timers')
    resetBlinkTimer()
    clearSittingTimer()
    drinkHeavyDetectionUntil = 0
    drinkHeavyDetectionReason = ''
    updateSitting(false)
    // Ensure focus state is cleared when no user is present
    try {
      updateFocus(false)
    } catch (err) {
      logger.warn('Failed to clear focus state on absence', err)
    }
  } else {
    // absent -> present
    if (!suppressBackgroundStats) {
      absenceDuration += duration
      lastPresenceTime = now
    }
    logger.info('[PRESENCE] Transition: absent -> present, resetting blink timer and drink timer')
    resetBlinkTimer()
    // Reset drink timer so reminders don't fire for absence period
    lastDrinkTime = Date.now()
    logger.info('[PRESENCE] Presence regained — reset lastDrinkTime')
    // Clear sitting state; face/pose signals will restart it after stabilization.
    clearSittingTimer()
    logger.info('[PRESENCE] Presence regained — cleared sitting timer')
  }

  // Persist a simple presence marker for external inspection when absent
  if (suppressBackgroundStats) {
    logger.info('[PRESENCE] Onboarding active, skipping presence stats and marker writes')
  } else if (!present) {
    getStoreItem('worklyte.presence').then(last => {
      if (!last) {
        setStoreItem('worklyte.presence', { leftAt: now }).catch(() => {})
      }
    }).catch(() => {})
  } else {
    deleteStoreItem('worklyte.presence').catch(() => {})
  }

  isPresent = !!present
  updateBlinkStatus({ force: true })
  updateDrinkStatus({ force: true })
  lastPresenceChangeTime = now
  updateActivityDisplay()
}

function updateBlinkStatus ({ force = false } = {}) {
  if (!shouldRunStatusUiUpdate('blink', { force })) return
  if (isNightEnvironment()) {
    mainView.setBlinkStatus('-')
    sendFloatingData()
    return
  }
  if (!isSettingEnabled('enableBlinkReminder')) {
    mainView.setBlinkStatus('-')
    lastBlinkTime = Date.now()
    blinkFrameCount = 0
    eyeClosedFrameCount = 0
    eyeOpenFrameCount = 0
    isEyesClosed = false
    sendFloatingData()
    return
  }
  if (isDetectionPaused()) {
    mainView.setBlinkStatus(getPausedDetectionStatusText())
    sendFloatingData()
    return
  }
  if (isDaylightVisualDetectionUnavailable()) {
    mainView.setBlinkStatus('-')
    sendFloatingData()
    return
  }
  const sinceBlink = (Date.now() - lastBlinkTime) / 1000
  logHotPath('debug', `[BLINK] Update blink status: lastBlinkTime=${new Date(lastBlinkTime).toISOString()}, sinceBlink=${sinceBlink.toFixed(2)}s, threshold=${settings.blinkTimeoutSec || DEFAULTS.blinkTimeoutSec}s`)
  if (sinceBlink < 3) {
    mainView.setBlinkStatus('刚刚有眨眼')
  } else {
    mainView.setBlinkStatus(`未眨眼：${formatDuration(sinceBlink, 's')}`)
  }
  if (sinceBlink > (settings.blinkTimeoutSec || DEFAULTS.blinkTimeoutSec)) {
    logger.info(`[BLINK] Triggering blink reminder`)
    notifyReminder('Worklyte', '请记得眨眼', 'blink')
    lastBlinkTime = Date.now()
  }
  sendFloatingData()
}

function getSittingStabilizationOptions() {
  return {
    confirmMs: settings.sitConfirmMs ?? DEFAULTS.sitConfirmMs,
    releaseMs: settings.sitReleaseMs ?? DEFAULTS.sitReleaseMs
  }
}

function renderStartupFallbackMessage(message, remainingSec) {
  if (!confirmMessageEl) return
  confirmMessageEl.innerHTML = ''

  const reasonEl = document.createElement('span')
  reasonEl.className = 'startup-fallback-message-reason'
  reasonEl.textContent = message

  const countdownEl = document.createElement('strong')
  countdownEl.className = 'startup-fallback-message-countdown'
  countdownEl.textContent = `${remainingSec} 秒后自动切换到精简模式`

  const hintEl = document.createElement('span')
  hintEl.className = 'startup-fallback-message-hint'
  hintEl.textContent = '点击“取消”将继续使用摄像头模式'

  confirmMessageEl.append(reasonEl, countdownEl, hintEl)
}

function getStartupFallbackMessage(message, remainingSec) {
  return `${message}\n${remainingSec} 秒后自动切换到精简模式。\n点击“取消”将继续使用摄像头模式`
}

async function confirmStartupDetectionEnvironmentFallback(message) {
  initializeConfirmDialog()
  const hadStartupOverlay = Boolean(currentStartupOverlay)
  if (hadStartupOverlay) hideStartupOverlay()

  let remainingSec = STARTUP_ENVIRONMENT_FALLBACK_COUNTDOWN_SEC
  const updateMessage = () => {
    renderStartupFallbackMessage(message, remainingSec)
  }

  const dialogPromise = showModalDialog({
    title: '摄像头不可用',
    message: getStartupFallbackMessage(message, remainingSec),
    buttons: [
      { label: '取消', class: 'secondary' },
      { label: '立即切换', class: 'primary' }
    ],
    showCheckbox: false
  })
  updateMessage()

  const countdownTimer = setInterval(() => {
    remainingSec -= 1
    if (remainingSec <= 0) {
      clearInterval(countdownTimer)
      confirmDialog.close({ response: 1, checkboxChecked: false })
      return
    }
    updateMessage()
  }, 1000)

  const result = await dialogPromise.finally(() => {
    clearInterval(countdownTimer)
    if (hadStartupOverlay && !currentStartupOverlay) showStartupOverlay()
  })

  return result.response === 1
}

async function applyStartupDetectionEnvironmentFallback(message, reason) {
  if (settings.detectionEnvironment === 'night') return false

  const shouldSwitch = await confirmStartupDetectionEnvironmentFallback(message)
  if (!shouldSwitch) {
    startupDetectionEnvironmentFallbackDeclined = true
    applyUnavailableVisualDetectionState()
    logger.info(`[ENV] ${reason}; user cancelled automatic night fallback`)
    return false
  }

  settings = normalizeSettings({ ...settings, detectionEnvironment: 'night' }, DEFAULTS)
  logger.info(`[ENV] ${reason}; switching to simplified detection environment`)
  if (window.electronAPI?.setSettings) {
    const savedSettings = await window.electronAPI.setSettings(settings)
    settings = mergeAndNormalizeSettings(savedSettings || settings, DEFAULTS)
  }
  populateSettingsForm()
  updateDetectionEnvironmentUI()
  return true
}

async function ensureUsableDetectionEnvironment() {
  try {
    const cameras = await cameraController.listCameras()
    if (settings.detectionEnvironment === 'night') return
    if (!cameras.length) {
    await applyStartupDetectionEnvironmentFallback('现在没找到可用摄像头。', 'No cameras found')
    }
  } catch (err) {
    logger.warn('Failed to inspect cameras for detection environment', err)
    if (settings.detectionEnvironment === 'night') {
      refreshSettingsAvailability()
      return
    }
    await applyStartupDetectionEnvironmentFallback('摄像头这次没检测成功。', 'Camera inspection failed')
  }
}


function getSittingUpdateIntervalMs() {
  return Math.max(250, Number(settings.sittingUpdateIntervalMs || DEFAULTS.sittingUpdateIntervalMs))
}

function shouldSkipSittingEvaluation(lastEvaluationAt, now) {
  return lastEvaluationAt !== null && now - lastEvaluationAt < getSittingUpdateIntervalMs()
}

function getPoseSittingSignalMaxAgeMs() {
  const poseIntervalMs = Number(settings.poseDetectionIntervalMs || DEFAULTS.poseDetectionIntervalMs)
  return Math.max(2000, poseIntervalMs * 3)
}

function resetSittingDetectionState() {
  faceSittingSignal = false
  poseSittingSignal = false
  lastPoseSittingSignalAt = 0
  lastPoseSitting = null
  lastSittingUpdateAt = null
  lastFaceSittingEvaluationAt = null
  lastPoseSittingEvaluationAt = null
  sittingStabilizer.reset(false)
}

function updateSittingFromSignals(now = Date.now(), { force = false } = {}) {
  const currentSitting = sittingStabilizer.getSnapshot().current
  if (!force && shouldSkipSittingEvaluation(lastSittingUpdateAt, now)) {
    return currentSitting
  }

  lastSittingUpdateAt = now
  const poseSignalFresh = lastPoseSittingSignalAt > 0 && now - lastPoseSittingSignalAt <= getPoseSittingSignalMaxAgeMs()
  const rawSitting = isPresent && (faceSittingSignal || (poseSignalFresh && poseSittingSignal))
  const stabilized = sittingStabilizer.update(rawSitting, now, getSittingStabilizationOptions())

  logHotPath('debug', '[SITTING] Signal update', {
    rawSitting,
    stableSitting: stabilized.current,
    committed: stabilized.committed,
    pendingSitting: stabilized.pendingSitting,
    elapsedMs: stabilized.elapsedMs,
    requiredDelayMs: stabilized.requiredDelayMs,
    faceSittingSignal,
    poseSittingSignal,
    poseSignalFresh
  })

  if (stabilized.committed) {
    updateSitting(stabilized.nextSitting)
  } else if (stabilized.current) {
    updateSitting(true)
  }

  return stabilized.current
}

function updateFaceSittingSignal(landmarks, now = Date.now()) {
  if (!isPresent || !landmarks) {
    faceSittingSignal = false
    return updateSittingFromSignals(now, { force: !isPresent })
  }

  if (shouldSkipSittingEvaluation(lastFaceSittingEvaluationAt, now)) {
    return sittingStabilizer.getSnapshot().current
  }

  lastFaceSittingEvaluationAt = now
  const faceBox = getFaceBoundingBox(landmarks)
  const ratioThreshold = settings.sitFaceHeightRatioThreshold ?? DEFAULTS.sitFaceHeightRatioThreshold
  const faceHeightRatio = overlay.height > 0 ? faceBox.height / overlay.height : 0
  faceSittingSignal = faceHeightRatio >= ratioThreshold
  logHotPath('debug', '[SITTING] Face sitting signal', {
    faceHeight: faceBox.height,
    overlayHeight: overlay.height,
    faceHeightRatio,
    ratioThreshold,
    faceSittingSignal
  })
  return updateSittingFromSignals(now)
}

function updatePoseSittingSignal(isSitting, now = Date.now()) {
  poseSittingSignal = isPresent && !!isSitting
  lastPoseSittingSignalAt = now
  return updateSittingFromSignals(now)
}

function clearSittingTimer() {
  resetSittingDetectionState()
  sittingStart = null
  sitReminderActive = false
  lastSitReminderAt = null
  logHotPath('debug', '[SITTING] Cleared sitting timer due to absence')
}

function resetPostOnboardingHealthTimers(now = Date.now()) {
  worktimeTracker.consumeElapsedMinutes(now)
  resetBlinkTimer()
  lastDrinkTime = now
  lastFaceSeenTime = now
  lastPresenceChangeTime = now
  clearSittingTimer()
  motionActivityTracker.markActive(now)
  if (isPresent) {
    deleteStoreItem('worklyte.presence').catch(() => {})
  }
  updateBlinkStatus({ force: true })
  updateDrinkStatus({ force: true })
  updateSitting(false)
  updateActivityDisplay()
  sendFloatingData(true)
}

function resetSittingTimer() {
  sittingStart = Date.now()
  sitReminderActive = false
  lastSitReminderAt = null
  logHotPath('debug', '[RESET] Sitting timer reset')
}

function updateSitting (isSitting) {
  if (isNightEnvironment()) {
    mainView.setSitStatus('-')
    sendFloatingData()
    return
  }
  if (!isSettingEnabled('enableSittingReminder')) {
    resetSittingDetectionState()
    sittingStart = null
    sitReminderActive = false
    lastSitReminderAt = null
    mainView.setSitStatus('-')
    sendFloatingData()
    return
  }
  if (isDetectionPaused()) {
    mainView.setSitStatus(getPausedDetectionStatusText())
    sendFloatingData()
    return
  }
  if (isDaylightVisualDetectionUnavailable()) {
    mainView.setSitStatus('-')
    sendFloatingData()
    return
  }
  const now = Date.now()
  const threshold = settings.sitTimeoutMin || DEFAULTS.sitTimeoutMin

  //logger.info(`[SITTING] updateSitting called: isSitting=${isSitting}, sittingStart=${sittingStart ? new Date(sittingStart).toISOString() : 'null'}, sitReminderActive=${sitReminderActive}, threshold=${threshold}`)

  if (isSitting) {
    if (!sittingStart) {
      sittingStart = now
      sitReminderActive = false
      lastSitReminderAt = null
      logHotPath('debug', `[SITTING] Started sitting at ${new Date(sittingStart).toISOString()}`)
    }

    const elapsedMin = (now - sittingStart) / 1000 / 60
    mainView.setSitStatus(`久坐：${formatDuration(elapsedMin, 'm')}`)

    if (currentMode === 'detect') {
      if (!sitReminderActive && elapsedMin >= threshold) {
        sitReminderActive = true
        lastSitReminderAt = now
        logger.info(`[SITTING] Triggering sit reminder: elapsed=${elapsedMin.toFixed(2)}m, threshold=${threshold}m`)
        notifyReminder('Worklyte', '坐得有点久了，请起身活动下', 'sit', [
          {
            label: '重置到下一次',
            class: 'primary',
            callback: () => {
              resetSittingTimer()
              logHotPath('debug', '[SITTING] Resetting sitting timer')
              //notifyReminder('Worklyte', '已重置久坐计时')
            }
          }
        ])
      } else if (sitReminderActive && now - lastSitReminderAt >= 60000) {
        lastSitReminderAt = now
        logger.info(`[SITTING] Triggering repeated sit reminder`)
        notifyReminder('Worklyte', '还坐着呀，请起身活动下', 'sit', [
          {
            label: '重置到下一次',
            class: 'primary',
            callback: () => {
              resetSittingTimer()
              logHotPath('debug', '[SITTING] Resetting sitting timer')
              //notifyReminder('Worklyte', '已重置久坐计时')
            }
          }
        ])
      }
    }
  } else {
    logHotPath('debug', '[SITTING] Not sitting, resetting timers')
    sittingStart = null
    sitReminderActive = false
    lastSitReminderAt = null
    mainView.setSitStatus('久坐：0秒')
  }

  sendFloatingData()
}

function updateFocus (isFocused) {
  if (isNightEnvironment()) {
    mainView.setFocusStatus('-')
    sendFloatingData()
    return
  }
  if (isDetectionPaused()) {
    mainView.setFocusStatus(getPausedDetectionStatusText())
    sendFloatingData()
    return
  }
  if (isDaylightVisualDetectionUnavailable()) {
    mainView.setFocusStatus('-')
    sendFloatingData()
    return
  }
  mainView.setFocusStatus(isFocused ? '注视中' : '未注视')
  if (!isFocused && currentMode === 'detect') {
    // 在检测模式下，未注视也可以继续跟踪状态
    logHotPath('debug', 'focus lost, continuing detection')
  }
  sendFloatingData()
}

function renderPose (pose) {
  if (!pose.keypoints || !isOverlayEnabled()) return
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
  if (!isOverlayEnabled()) return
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
  const threshold = (faceBox.height || overlay.height) * (settings.objectToHandDistanceRatio || DEFAULTS.objectToHandDistanceRatio)
  return dist <= threshold
}

function getBoxFromDetection(detection) {
  const [x, y, width, height] = detection.bbox || [0, 0, 0, 0]
  return { x, y, width, height }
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
  const overlapThreshold = (settings.objectOverlapThreshold || DEFAULTS.objectOverlapThreshold)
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

function shouldUseObjectDetector() {
  const groups = getDrinkTemplateGroups()
  const capabilities = getCurrentDetectionCapabilities()
  if (!capabilities.objectDetectorNeeded) return false
  return shouldUseObjectDetectorForDrink({
    currentMode,
    isPresent,
    enableDrinkReminder: settings.enableDrinkReminder,
    drinkTimeoutMin: settings.drinkTimeoutMin,
    defaultDrinkTimeoutMin: DEFAULTS.drinkTimeoutMin,
    hasPositiveDrinkTemplates: groups.hasPositive,
    enableObjectDrinkAssist: settings.enableObjectDrinkAssist
  })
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
    logHotPath('debug', '[DRINK] Motion sample failed', err)
    return null
  }
}

async function ensureHolisticModelLoaded () {
  const result = await modelManager.ensureHolisticModelLoaded()
  syncModelState()
  if (!result) detectionLoop?.setHolisticResults(null)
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
    logHotPath('debug', '[DRINK] Appearance sample failed', err)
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
    ? `已学习喝水动作模板：正样本 ${groups.positiveCount} 个，防误判样本 ${groups.negativeCount} 个${latestText}`
    : '未学习喝水动作模板'
  mainView.setDrinkTemplateStatus(text)
  if (resetDrinkActionTemplatesBtn) resetDrinkActionTemplatesBtn.disabled = groups.totalCount === 0 || drinkTrainingActive
  updateSetupGuidanceUI()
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
  if (negativeCount < 3) {
    return `建议再录入 ${3 - negativeCount} 次不同手势的如托腮、摸嘴、挠颈等防误判样本。`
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
    logger.info('[DRINK-ML] Loaded drink action templates', drinkActionTemplates.length)
  } catch (err) {
    drinkActionTemplates = []
    updateDrinkTemplateStatusUI()
    logger.warn('[DRINK-ML] Failed to load drink action templates', err)
  }
}

async function saveDrinkActionTemplates() {
  await setStoreItem('worklyte.drinkActionTemplates', drinkActionTemplates)
  updateDrinkTemplateStatusUI()
}

async function clearDrinkActionTemplates() {
  if (drinkTrainingActive) return
  if (getDrinkTemplateGroups().totalCount === 0) return
  const confirmed = await openConfirmDialog('确定要清空已学习的喝水动作模板吗？')
  if (!confirmed) return
  drinkActionTemplates = []
  lastDrinkTemplateMatch = null
  drinkPendingTemplateMode = 'append'
  drinkPendingTemplateKind = 'positive'
  drinkTemplateDetector.resetRuntime()
  await saveDrinkActionTemplates()
  showTimedStatusMessage('已清空喝水动作模板')
}

function clearDrinkTrainingTimers() {
  drinkTrainingTimers.forEach(timer => clearTimeout(timer))
  drinkTrainingTimers = []
}

function setDrinkTrainingButton(label, disabled = false) {
  if (!trainDrinkActionMainBtn) return
  mainView.setTrainDrinkActionLabel(label)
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
    const failureText = `学习失败：${getDrinkTrainingFailureAdvice(sequence.length, minFrames, drinkPendingTemplateKind)}`
    showTimedStatusMessage(failureText, 'error', 3000)
    logger.warn('[DRINK-ML] Training failed: insufficient frames', { frames: sequence.length, reason })
    drinkTrainingSamples = []
    return
  }
  const previousTemplates = drinkPendingTemplateMode === 'replace' ? [] : drinkActionTemplates.slice()
  if (!isNegativeTemplate) {
    const quality = evaluatePositiveDrinkTemplateQuality(drinkTrainingSamples)
    if (!quality.ok) {
      const failureText = `学习失败：${quality.advice}`
      showTimedStatusMessage(failureText, 'error', 6000)
      logger.warn('[DRINK-ML] Training failed: low-quality positive sample', { frames: sequence.length, reason, advice: quality.advice })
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
  drinkActionTemplates = [...cappedGroups.positive.slice(-5), ...cappedGroups.negative.slice(-3)]
  await saveDrinkActionTemplates()
  const savedGroups = getDrinkTemplateGroups()
  const successAdvice = isNegativeTemplate
    ? getDrinkNegativeTemplateSuccessAdvice(savedGroups.negativeCount)
    : getDrinkTemplateSuccessAdvice(savedGroups.positiveCount, coverage)
  const successText = isNegativeTemplate
    ? `防误判样本录入完成：${sequence.length} 帧，当前 ${savedGroups.negativeCount} 个防误判样本。${successAdvice}`
    : `喝水动作学习完成：${sequence.length} 帧，当前 ${savedGroups.positiveCount} 个喝水模板。${successAdvice}`
  showTimedStatusMessage(successText, isNegativeTemplate ? 'negative' : 'positive', successAdvice ? 5000 : 2500)
  logger.info('[DRINK-ML] Saved drink action template', {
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
    const recordingText = '开始录制防误判样本：请把手靠近脸、托腮或摸嘴、挠颈，但不要拿杯子、不要喝水；完成后可点击“完成录制”'
    showStatusMessage(recordingText, 'negative')
  } else {
    const recordingText = '开始录制喝水动作，请正常喝一口水；完成后可点击“完成录制”'
    showStatusMessage(recordingText, 'positive')
  }

  const durationMs = settings.drinkTrainingDurationMs || DEFAULTS.drinkTrainingDurationMs
  const startedAt = Date.now()
  for (let elapsed = 1000; elapsed < durationMs; elapsed += 1000) {
    drinkTrainingTimers.push(setTimeout(() => {
      if (!drinkTrainingActive) return
      const remaining = Math.max(0, Math.ceil((durationMs - (Date.now() - startedAt)) / 1000))
      if (isNegativeTemplate) {
        const recordingText = `正在录制防误判样本，还剩约 ${remaining} 秒；保持手靠脸但不要喝水，可点击“完成录制”提前结束`
        showStatusMessage(recordingText, 'negative')
      } else {
        const recordingText = `正在录制喝水动作，还剩约 ${remaining} 秒；可点击“完成录制”提前结束`
        showStatusMessage(recordingText, 'positive')
      }
    }, elapsed))
  }
  drinkTrainingTimers.push(setTimeout(() => finishDrinkActionTraining('timeout'), durationMs))
}

async function beginDrinkActionTemplateTraining({ mode = 'append', kind = 'positive' } = {}) {
  if (drinkTrainingActive) {
    await finishDrinkActionTraining('manual')
    return { completed: true }
  }
  if (drinkTrainingTimers.length > 0) return { started: false, pending: true }
  detectionScheduler.markUserOperation(Date.now())
  motionActivityTracker.markActive(Date.now())
  if (!video?.srcObject || video.readyState < 2) {
    const errorText = '请先开启摄像头，再学习喝水动作'
    showTimedStatusMessage(errorText, 'positive', 2000)
    return { started: false, error: errorText }
  }
  showStatusMessage('正在加载喝水动作学习模型...')
  const holisticModel = await ensureHolisticModelLoaded()
  if (!holisticModel) {
    const errorText = '喝水动作学习模型不可用：请确认本地 Holistic 模型文件已下载完整'
    showTimedStatusMessage(errorText, 'error', 3000)
    return { started: false, error: errorText }
  }
  if (!isDetectionLoopActive()) {
    showStatusMessage('正在准备喝水动作采集模块...')
    const { faceMesh: loadedFaceMesh } = await ensureCoreDetectionModelsLoaded()
    if (loadedFaceMesh) startDetectionLoop()
    const detectionReady = await waitForDetectionLoopActive()
    if (!detectionReady) {
      const errorText = '喝水动作采集模块暂未就绪，请稍后重试'
      showTimedStatusMessage(errorText, 'error', 3000)
      return { started: false, error: errorText }
    }
  }

  hideStatusMessage()
  drinkPendingTemplateMode = mode
  drinkPendingTemplateKind = kind
  const prepareMs = settings.drinkTrainingPrepareMs || DEFAULTS.drinkTrainingPrepareMs
  setDrinkTrainingButton('准备中...', true)
  drinkTrainingSamples = []
  drinkTemplateDetector.resetRuntime()

  for (let remaining = Math.ceil(prepareMs / 1000); remaining > 0; remaining--) {
    const delay = (Math.ceil(prepareMs / 1000) - remaining) * 1000
    drinkTrainingTimers.push(setTimeout(() => {
      if (drinkPendingTemplateKind === 'negative') {
        const prepareText = `准备录制防误判样本，${remaining} 秒后开始；请做手靠脸/托腮/摸嘴/挠颈等动作，但不要拿杯子喝水`
        showStatusMessage(prepareText, 'negative')
      } else {
        const prepareText = `准备喝水动作，${remaining} 秒后开始录制`
        showStatusMessage(prepareText, 'positive')
      }
    }, delay))
  }
  drinkTrainingTimers.push(setTimeout(() => {
    clearDrinkTrainingTimers()
    startDrinkActionRecording()
  }, prepareMs))
  return { started: true }
}

async function trainDrinkActionTemplate() {
  if (drinkTrainingActive) {
    await finishDrinkActionTraining('manual')
    return
  }
  if (drinkTrainingTimers.length > 0) return

  hideStatusMessage()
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
  if (result.response === DIALOG_CANCEL_RESPONSE || result.response === 0) {
    hideStatusMessage()
    return
  }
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

  if (!(await revealVideoPaneForCalibration('drink-template-training'))) return
  await beginDrinkActionTemplateTraining({
    mode: drinkPendingTemplateMode,
    kind: drinkPendingTemplateKind
  })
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
    logHotPath('debug', '[DRINK-ML] Template match', {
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

function markDrinkHeavyDetectionCandidate(reason, now = Date.now()) {
  if (!isPresent || !reason) return false
  drinkHeavyDetectionUntil = Math.max(drinkHeavyDetectionUntil, now + DRINK_HEAVY_DETECTION_WINDOW_MS)
  drinkHeavyDetectionReason = reason
  return true
}

function isDrinkHeavyDetectionActive(now = Date.now()) {
  return drinkTrainingActive || (isPresent && now < drinkHeavyDetectionUntil)
}
function detectDrinking (pose, faceLandmarks, detections, holisticResults = null) {
  if (!getCurrentDetectionCapabilities().drinkEnabled) {
    resetDrinkGestureState()
    drinkDetector.reset()
    return
  }
  const templateGroups = getDrinkTemplateGroups()
  if (holisticResults && templateGroups.hasPositive) {
    const personalizedConfirmed = detectPersonalizedDrinking(holisticResults)
    if (lastDrinkTemplateMatch?.blockedByNegative) {
      resetDrinkGestureState()
      drinkDetector.reset()
      logHotPath('debug', '[DRINK-ML] Negative template matched; skipping fallback drink rules for this frame')
      return
    }
    if (personalizedConfirmed) {
      resetDrinkGestureState()
      drinkDetector.reset()
      if (isPresent) {
        lastDrinkTime = Date.now()
        drinkHeavyDetectionUntil = 0
        drinkHeavyDetectionReason = ''
        logger.info('[DRINK-ML] Personalized drink action confirmed')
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
  const heavyCandidateReasons = []
  if (wristNearMouth) heavyCandidateReasons.push('wrist-near-mouth')
  if (wristApproaching) heavyCandidateReasons.push('wrist-approaching')
  if (mouthOcclusionCandidate) heavyCandidateReasons.push('mouth-occlusion')
  if (drinkGestureState.phase !== 'idle') heavyCandidateReasons.push(`gesture-${drinkGestureState.phase}`)
  if (heavyCandidateReasons.length > 0) {
    markDrinkHeavyDetectionCandidate(heavyCandidateReasons.join('+'))
  }
  const motionCandidates = [leftMotionCandidate, rightMotionCandidate, mouthOcclusionCandidate].filter(Boolean)
  const hasHandMotionCandidate = !!(leftMotionCandidate || rightMotionCandidate)

  const allCandidates = [...(detections || []), ...motionCandidates]
  const waterDetection = allCandidates.find(d => !d.synthetic && d.score > (settings.objectScoreThreshold || DEFAULTS.objectScoreThreshold) && isWaterObject(d) && isNearHandOrFace(d, leftWrist, rightWrist, faceBox, faceLandmarks))
  const fallbackDetection = allCandidates.find(d => d.score > (settings.objectFallbackScoreThreshold || DEFAULTS.objectFallbackScoreThreshold) && isPotentialDrinkCandidate(d) && isNearHandOrFace(d, leftWrist, rightWrist, faceBox, faceLandmarks))
  const candidateObject = waterDetection || fallbackDetection || null
  const candidateUsedFallback = !!fallbackDetection && !waterDetection
  if (candidateUsedFallback) {
    logHotPath('debug', '[DRINK] Using fallback drink candidate', fallbackDetection)
  }

  const objectNearFace = candidateObject && faceBox && isObjectNearFace(candidateObject, faceBox, faceLandmarks)
  const headTilted = isHeadTiltedDown(faceLandmarks)
  const mouthOpen = isMouthOpen(faceLandmarks)

  let objectNearHand = false
  if (candidateObject && faceBox) {
    objectNearHand = (leftUsable && isObjectNearPoint(candidateObject, leftWrist, faceBox)) || (rightUsable && isObjectNearPoint(candidateObject, rightWrist, faceBox))
  }
  const strongCupEvidence = !!candidateObject &&
    !candidateObject.synthetic &&
    !!waterDetection &&
    (objectNearHand || objectNearFace)

  const mouthOcclusionOnly = !!candidateObject?.mouthOcclusion && !hasHandMotionCandidate && !wristApproaching
  const cupEvidence = !!candidateObject && !mouthOcclusionOnly && (
    !!waterDetection ||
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
  if (waterDetection) {
    drinkScore += 1
    drinkEvidence.push('water-object')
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
    logHotPath('debug', '[DRINK] Drink evidence', {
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
      drinkHeavyDetectionUntil = 0
      drinkHeavyDetectionReason = ''
      logger.info('[DRINK] Drink action confirmed while present, resetting lastDrinkTime')
    } else {
      logHotPath('debug', '[DRINK] Drink action confirmed while absent - ignoring')
    }
  }

  prevLeftWrist = leftWrist ? { x: leftWrist.x, y: leftWrist.y } : null
  prevRightWrist = rightWrist ? { x: rightWrist.x, y: rightWrist.y } : null

  const sinceDrinkMin = (Date.now() - lastDrinkTime) / 1000 / 60
  if (isSettingEnabled('enableDrinkReminder') && isPresent && sinceDrinkMin > (settings.drinkTimeoutMin || DEFAULTS.drinkTimeoutMin)) {
    logger.info('[DRINK] No drink detected for', sinceDrinkMin.toFixed(2), 'minutes, sending reminder')
    notifyReminder('Worklyte', '请记得喝水', 'drink', getCameraDrinkReminderActions())
    lastDrinkTime = Date.now()
  }
}

// Use pose landmarks to determine whether the user is sitting.
function detectSittingByPose (pose) {
  if (!getCurrentDetectionCapabilities().sittingEnabled) {
    clearSittingTimer()
    return null
  }
  const now = Date.now()
  // Do not perform sitting detection when no user is present
  if (!isPresent) {
    logHotPath('debug', '[POSE] Skipping sitting detection because no user is present')
    // Ensure timers are cleared while absent
    clearSittingTimer()
    return null
  }

  if (shouldSkipSittingEvaluation(lastPoseSittingEvaluationAt, now)) {
    return lastPoseSitting
  }

  lastPoseSittingEvaluationAt = now
  const res = evaluateSittingFromPose(pose, toPixelPoint, overlay.height, {
    torsoRatioThreshold: settings.sitTorsoRatioThreshold || DEFAULTS.sitTorsoRatioThreshold,
    kneeHipRatio: settings.sitKneeHipRatioThreshold || DEFAULTS.sitKneeHipRatioThreshold
  })
  if (res == null || res.isSitting === null) {
    logHotPath('debug', '[POSE] Not enough keypoints for sitting detection (delegated)')
    updatePoseSittingSignal(false)
    return null
  }
  lastPoseSitting = res.isSitting
  logHotPath('debug', '[POSE] Sitting detection (delegated)', res)
  updatePoseSittingSignal(res.isSitting, now)
  return res.isSitting
}

// 使用 pose 判断是否注视（启发式：鼻子与两眼连线中间）
function detectFocusByPose (pose) {
  if (!getCurrentDetectionCapabilities().focusEnabled) {
    mainView.setFocusStatus('-')
    return
  }
  // If user is not present, do not perform focus detection or force state.
  if (!isPresent) {
    try {
      focusStateDetector?.reset()
    } catch (err) {
      logger.warn('Failed to reset focusStateDetector when not present', err)
    }
    updateFocus(false)
    return
  }
  const res = evaluateFocusFromPose(pose, toPixelPoint, { thresholdPx: settings.focusPixelThreshold || DEFAULTS.focusPixelThreshold })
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
      logger.warn('Failed to force focus state true', err)
    }
    updateFocus(true)
    return
  }

  if (isPresent && strongNotFacing) {
    try {
      focusStateDetector?.forceState(false)
    } catch (err) {
      logger.warn('Failed to force focus state false', err)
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



function isWorkTime(date = new Date()) {
  const now = date instanceof Date ? date : new Date(date)
  const ranges = getWorkTimeRanges(settings, DEFAULTS)
  const result = isWithinWorkTime(now, ranges)
  const time = now.getHours() * 60 + now.getMinutes()
  logHotPath('debug', 'Work time evaluation', { date: now.toDateString(), time, ranges, result })
  return result
}

function updateWorkTimeDisplay({ force = false } = {}) {
  if (!shouldRunStatusUiUpdate('workTime', { force })) return false
  const worktime = worktimeTracker.getSnapshot()
  mainView.setWorkTimeStatus(`正常：${formatDuration(worktime.dailyWorkTime, 'm')}\n加班：${formatDuration(worktime.dailyOvertime, 'm')}`)
  return true
}

function updateActivityDisplay() {
  const lastEnter = lastPresenceTime ? new Date(lastPresenceTime).toLocaleTimeString() : '-'
  const lastLeave = lastAbsenceTime ? new Date(lastAbsenceTime).toLocaleTimeString() : '-'
  mainView.setActivityStatus(`最后进入：${lastEnter}\n最后离开：${lastLeave}`)
}

function updateDrinkStatus({ force = false } = {}) {
  if (!shouldRunStatusUiUpdate('drink', { force })) return
  if (isNightEnvironment()) {
    mainView.setDrinkStatus('-')
    return
  }
  if (!isSettingEnabled('enableDrinkReminder')) {
    mainView.setDrinkStatus('-')
    return
  }
  if (isDetectionPaused()) {
    mainView.setDrinkStatus(getPausedDetectionStatusText())
    return
  }
  if (isDaylightVisualDetectionUnavailable()) {
    mainView.setDrinkStatus('-')
    return
  }
  if (!isPresent) {
    mainView.setDrinkStatus('无人：暂停')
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
    mainView.setDrinkStatus(`刚刚喝过水${templateInfo}`)
  } else {
    mainView.setDrinkStatus(`未喝水：${formatDuration(sinceDrinkMin, 'm')}${templateInfo}`)
  }
}

async function setup () {
  startStartupStep('setup', '启动初始化总耗时')
  startStartupStep('firstPresence', '等待首次有人/无人显示')
  onboardingGuide.attach()
  attachOnboardingModeChoiceEvents()
  onboardingSkipBtn?.addEventListener('click', handleOnboardingSecondaryAction)

  settings = await observeStartupStep('settings', '读取设置', loadSettings)
  // First-run onboarding owns camera/mode selection. Do not show startup camera
  // fallback dialogs before the guide has had a chance to explain the choices.
  const onboardingCompleted = await observeStartupStep('onboardingState', '读取新手向导状态', () => onboardingGuide.hasCompleted())
  if (onboardingCompleted) {
    await observeStartupStep('detectionEnvironment', '检测环境检查', ensureUsableDetectionEnvironment)
  } else {
    recordStartupEvent('检测环境检查已延后', '等待新手向导完成')
  }
  debugModeEnabledAtLaunch = !!settings.debugMode
  applyDebugModeAtLaunch({
    enabled: debugModeEnabledAtLaunch,
    navDiagnostics,
    drinkTemplateSummaryEl,
    startupObservationCard,
    toggleOverlay,
    clearOverlay
  })
  recordStartupEvent('调试模式状态已应用', debugModeEnabledAtLaunch ? '开启' : '关闭')
  // instantiate focusStateDetector with loaded settings
  try {
    focusStateDetector = new FocusStateDetector({ confirmFrames: settings.focusConfirmFrames || DEFAULTS.focusConfirmFrames })
  } catch (err) {
    logger.warn('Failed to instantiate focusStateDetector', err)
    focusStateDetector = null
  }
  // lastDrinkTime is not persisted across launches; initialize from current time like blink tracking.
  lastDrinkTime = Date.now()
  manualDndActive = (settings.mode || DEFAULTS.mode) === 'dnd'
  currentMode = manualDndActive ? 'dnd' : 'detect'
  updateModeUI()
  publishModeState()
  initializeSettingsCollapsibleSections()
  initializeConfirmDialog()
  attachEvents()
  recordStartupEvent('主界面事件已绑定')

  if (!isNightEnvironment() && currentMode === 'detect' && hasEnabledCameraDetectionDimensions()) {
    void observeStartupStep('faceMeshWarmup', 'FaceMesh 预热', loadModels).catch(err => {
      logger.warn('FaceMesh warmup failed during startup', err)
      return null
    })
  }

  await observeStartupStep('packageInfo', '读取应用信息', loadPackageInfo)
  // load primary face descriptor from store (if any)
  primaryMatchThreshold = settings.primaryMatchThreshold || DEFAULTS.primaryMatchThreshold || PRIMARY_DEFAULT_THRESHOLD
  const primaryFaceLoadPromise = observeStartupStep('primaryFace', '读取当前用户锁定', loadPrimaryFaceFromStore)
  void primaryFaceLoadPromise
    .then(() => warmupFaceApiForPrimaryLock())
    .catch(err => {
      logger.warn('face-api primary lock warmup failed during startup', err)
    })
  const drinkTemplatesLoadPromise = observeStartupStep('drinkTemplates', '读取喝水动作模板', async () => {
    await loadDrinkActionTemplates()
    if ((isSettingEnabled('enableDrinkReminder') && drinkActionTemplates.length > 0) || drinkTrainingActive) {
      void ensureHolisticModelLoaded()
    }
  })
  attachRendererIpcHandlers({
    electronAPI: window.electronAPI,
    logger,
    getHasUnsavedSettingsChanges: () => hasUnsavedSettingsChanges,
    showUnsavedDialog: async () => {
      const result = await showModalDialog({
        title: '未保存的设置',
        message: '还有设置没保存。现在关闭程序的话，这些改动会丢掉。',
        buttons: [
          { label: '保存并关闭', class: 'primary' },
          { label: '放弃更改', class: 'danger' },
          { label: '取消', class: 'secondary' }
        ],
        showCheckbox: false
      })
      if (result.response === 0) {
        await saveSettings()
        return 'save'
      }
      if (result.response === 1) return 'discard'
      return 'cancel'
    },
    openCloseDialog,
    applyDelay,
    setMode,
    flushPerformanceWrites
  })
  resizeCanvas(640, 480)
  populateSettingsForm()
  recordStartupEvent('设置表单已填充')
  const dailyStatsLoadPromise = observeStartupStep('dailyStats', '读取每日统计', loadDailyStats)
  await observeStartupStep('localState', '本地状态并行加载', () => Promise.allSettled([
    primaryFaceLoadPromise,
    drinkTemplatesLoadPromise,
    dailyStatsLoadPromise
  ]))
  updateModeUI()
  updateAutoStartStatus() // Update auto-start status indicator
  updateDrinkStatus()
  updateDetectionEnvironmentUI()

  document.addEventListener('visibilitychange', () => {
    logger.info('document visibility changed: ', document.visibilityState)
    if (document.visibilityState === 'visible' && !isNightEnvironment() && currentMode === 'detect' && video?.srcObject && !isDetectionLoopActive() && shouldStartVisualDetection()) {
      logger.info('restoring detection after visibility change')
      startDetectionLoop()
    } else if (document.visibilityState === 'visible' && isDaylightVisualDetectionUnavailable()) {
      applyUnavailableVisualDetectionState()
    }
  })

  window.addEventListener('focus', () => {
    logger.info('window focused')
    if (!isNightEnvironment() && currentMode === 'detect' && video?.srcObject && !isDetectionLoopActive() && shouldStartVisualDetection()) {
      logger.info('restoring detection after focus')
      startDetectionLoop()
    } else if (isDaylightVisualDetectionUnavailable()) {
      applyUnavailableVisualDetectionState()
    }
  })

  // Startup invariant: first-run onboarding owns camera startup. Model warmup may
  // happen earlier, but normal auto-start must wait until the guide is done.
  if (!onboardingCompleted) {
    await observeStartupStep('onboardingGuide', '新手向导流程', async () => {
      onboardingSessionActive = true
      onboardingSelectedDetectionEnvironment = null
      updateDetectionEnvironmentUI()
      hideStartupOverlay()
      try {
        await onboardingGuide.maybeShow()
      } finally {
        onboardingSessionActive = false
        resetPostOnboardingHealthTimers()
        updateDetectionEnvironmentUI()
        showStartupOverlay()
      }
    })
  } else {
    recordStartupEvent('新手向导已完成，跳过')
  }

  let cameraStarted = false
  const startupCameraDetectionNeeded = !isNightEnvironment() && hasEnabledCameraDetectionDimensions()
  if (startupCameraDetectionNeeded && !startupDetectionEnvironmentFallbackDeclined) {
    cameraStarted = video?.srcObject
      ? true
      : await observeStartupStep('autoStartCamera', '自动开启摄像头', async () => {
        suppressStartupNoCameraDialog = true
        try {
          return await autoStartCamera().catch(err => {
            logger.warn('Auto camera start failed', err)
            return false
          })
        } finally {
          suppressStartupNoCameraDialog = false
        }
      })
  }
  if (!cameraStarted && startupCameraDetectionNeeded && !startupDetectionEnvironmentFallbackDeclined) {
    await applyStartupDetectionEnvironmentFallback('当前摄像头打开失败。', 'Camera open failed')
  }
  if (video?.srcObject) {
    recordStartupEvent('摄像头流已就绪', cameraStarted ? '已打开' : '未打开')
  }
  if (isNightEnvironment() && currentMode === 'detect') {
    startNightActivityLoop()
    recordStartupEvent('精简模式已启动', '输入活动检测')
  } else if (cameraStarted && currentMode === 'detect') {
    const startupState = await observeStartupStep('detectionReady', '等待检测循环就绪', () => waitForStartupDetectionReady())
    if (startupState !== 'ready') {
      logger.warn(`Startup overlay dismissed before detection loop became active: ${startupState}`)
      recordStartupEvent('检测循环等待结束', startupState)
    }
  }
  hideStartupOverlay()
  recordStartupEvent('启动遮罩已隐藏')
  scheduleAutomaticUpdateChecks()
  recordStartupEvent(
    'update auto check state',
    appVariantInfo.updateSupported
      ? (appVariantInfo.updateAutoCheck.mode === 'daily-at-hour'
          ? 'daily at configured hour'
          : 'daily once')
      : 'unsupported'
  )
  if (window.electronAPI?.minimizeToTray) {
    if (settings.startMinimized) {
      notifyReminder('Worklyte', '程序已启动')
      logger.info('App started in minimized mode, showing notification')
    } else {
      logger.info('App started normally, no startup notification')
    }
    //await window.electronAPI.minimizeToTray()
  }
  endStartupStep('setup', 'ok')
}

async function updateWorkTime({ now = Date.now(), shouldTrack = isPresent, source = 'visual' } = {}) {
  const currentDate = new Date(now).toDateString()
  let worktime = worktimeTracker.getSnapshot()

  // Check if it's a new day
  if (currentDate !== worktime.lastDate) {
    logger.info(`New day detected: ${currentDate}, resetting work time stats. Previous work: ${worktime.dailyWorkTime.toFixed(2)}m, overtime: ${worktime.dailyOvertime.toFixed(2)}m`)
    await flushPerformanceWrites(formatLocalDate(new Date(worktime.lastDate)))
    worktimeTracker.resetTotals(currentDate)
    worktime = worktimeTracker.getSnapshot()
    // Save reset values to store (non-blocking)
    setStoreItem('worklyte.dailyWorkTime', '0').catch(() => {})
    setStoreItem('worklyte.dailyOvertime', '0').catch(() => {})
    setStoreItem('worklyte.lastDate', worktime.lastDate).catch(() => {})
  }

  const elapsedMin = worktimeTracker.consumeElapsedMinutes(now)

  if (!isSettingEnabled('enableWorkStats')) {
    updateWorkTimeDisplay()
    sendFloatingData(true)
    return
  }

  if (isStatsPaused(now)) {
    updateWorkTimeDisplay()
    sendFloatingData(true)
    return
  }

  if (shouldTrack) {
    if (isWorkTime(new Date(now))) {
      worktimeTracker.addWork(elapsedMin)
      worktime = worktimeTracker.getSnapshot()
      logHotPath('debug', `Work time updated (${source}): +${elapsedMin.toFixed(3)}m, total: ${worktime.dailyWorkTime.toFixed(2)}m`)
    } else {
      worktimeTracker.addOvertime(elapsedMin)
      worktime = worktimeTracker.getSnapshot()
      logHotPath('debug', `Overtime updated (${source}): +${elapsedMin.toFixed(3)}m, total: ${worktime.dailyOvertime.toFixed(2)}m`)
    }
    // Persist updated values (non-blocking)
      // Use throttled writes to avoid high-frequency persistence
      setStoreItemThrottled('worklyte.dailyWorkTime', worktime.dailyWorkTime.toString(), 30 * 1000)
      setStoreItemThrottled('worklyte.dailyOvertime', worktime.dailyOvertime.toString(), 30 * 1000)
      setStoreItemThrottled('worklyte.lastDate', worktime.lastDate, 30 * 1000)

    scheduleWorkStatsPersist()

    updateWorkTimeDisplay()
    sendFloatingData()
  }
}

// Global test function for debugging
window.testSitReminder = function() {
  logger.info('[TEST] Manually triggering sit reminder...')
  // Simulate sitting for more than threshold
  const thresholdMs = (settings.sitTimeoutMin || DEFAULTS.sitTimeoutMin) * 60 * 1000
  sittingStart = Date.now() - thresholdMs - 1000 // 1 second over threshold
  sitReminderActive = false
  logger.info(`[TEST] Set sittingStart to ${new Date(sittingStart).toISOString()}, threshold: ${settings.sitTimeoutMin || DEFAULTS.sitTimeoutMin} min`)

  // Trigger updateSitting with isSitting = true
  updateSitting(true)
  logger.info('[TEST] Called updateSitting(true)')
}

window.worklyteSmokeTest = {
  runModelChecks: runSmokeModelChecks
}

setup()
  .catch(err => {
    logger.error('Setup failed', err)
    hideStartupOverlay()
  })

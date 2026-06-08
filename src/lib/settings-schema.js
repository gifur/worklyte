import { DEFAULT_SETTINGS } from './default-settings.js'

const NUMBER_RULES = Object.freeze({
  blinkTimeoutSec: { min: 5, max: 120 },
  sitTimeoutMin: { min: 1, max: 120 },
  sitFaceHeightRatioThreshold: { min: 0.1, max: 0.5 },
  sitTorsoRatioThreshold: { min: 0.1, max: 0.5 },
  sitKneeHipRatioThreshold: { min: 0.05, max: 0.5 },
  sitConfirmMs: { min: 0, max: 30000, integer: true },
  sitReleaseMs: { min: 0, max: 30000, integer: true },
  sittingUpdateIntervalMs: { min: 250, max: 10000, integer: true },
  focusPixelThreshold: { min: 1, max: 300 },
  yawThresholdDeg: { min: 1, max: 90 },
  focusConfirmFrames: { min: 1, max: 60, integer: true },
  drinkTimeoutMin: { min: 1, max: 240 },
  nightIdleInactiveSec: { min: 5, max: 600, integer: true },
  nightIdleAwaySec: { min: 60, max: 3600, integer: true },
  nightPollIntervalMs: { min: 250, max: 10000, integer: true },
  nightInputReminderMin: { min: 1, max: 240 },
  nightEyeRestReminderMin: { min: 1, max: 240 },
  nightDrinkReminderMin: { min: 1, max: 240 },
  detectionIntervalMs: { min: 50, max: 5000, integer: true },
  poseDetectionFrameStride: { min: 1, max: 60, integer: true },
  objectDetectionFrameStride: { min: 1, max: 120, integer: true },
  poseDetectionIntervalMs: { min: 50, max: 10000, integer: true },
  objectDetectionIntervalMs: { min: 50, max: 30000, integer: true },
  holisticDetectionIntervalMs: { min: 50, max: 10000, integer: true },
  floatingUpdateIntervalMs: { min: 250, max: 10000, integer: true },
  statsFlushIntervalMs: { min: 1000, max: 300000, integer: true },
  earThreshold: { min: 0.05, max: 0.6 },
  primaryMatchThreshold: { min: 0.2, max: 1 },
  earConsecutiveFrames: { min: 1, max: 30, integer: true },
  drinkDistanceThresholdPx: { min: 20, max: 300 },
  drinkDistanceRatio: { min: 0.1, max: 3 },
  drinkScoreThreshold: { min: 1, max: 20, integer: true },
  wristScoreThreshold: { min: 0, max: 1 },
  drinkApproachRatio: { min: 0, max: 1 },
  drinkGestureTimeoutMs: { min: 250, max: 30000, integer: true },
  drinkAtMouthFrames: { min: 1, max: 30, integer: true },
  drinkMotionDiffThreshold: { min: 1, max: 255 },
  drinkMotionMinChangedRatio: { min: 0, max: 1 },
  drinkMotionMinNonSkinRatio: { min: 0, max: 1 },
  drinkHandRoiRatio: { min: 0.1, max: 5 },
  drinkMouthOcclusionNonSkinRatio: { min: 0, max: 1 },
  drinkMouthOcclusionRoiWidthRatio: { min: 0.1, max: 3 },
  drinkMouthOcclusionRoiHeightRatio: { min: 0.1, max: 3 },
  drinkTemplateWindowFrames: { min: 8, max: 120, integer: true },
  drinkTemplateMinFrames: { min: 1, max: 120, integer: true },
  drinkTemplateThreshold: { min: 0, max: 5 },
  drinkNegativeTemplateThreshold: { min: 0, max: 5 },
  drinkTemplateSimilarityThreshold: { min: 0, max: 5 },
  drinkTrainingPrepareMs: { min: 0, max: 30000, integer: true },
  drinkTrainingDurationMs: { min: 1000, max: 60000, integer: true },
  objectScoreThreshold: { min: 0, max: 1 },
  objectFallbackScoreThreshold: { min: 0, max: 1 },
  objectFaceProximityRatio: { min: 0, max: 3 },
  objectToHandDistanceRatio: { min: 0, max: 3 },
  objectOverlapThreshold: { min: 0, max: 1 },
  mouthProximityRatio: { min: 0, max: 2 },
  floatingOpacity: { min: 0.1, max: 1 }
})

const BOOLEAN_KEYS = Object.freeze([
  'enableBlinkReminder',
  'enableDrinkReminder',
  'enableSittingReminder',
  'enableInputReminder',
  'enableWorkStats',
  'enableObjectDrinkAssist',
  'showFloatingBall',
  'showFloatingBallOnMain',
  'monitorDnd',
  'autoStartOnBoot',
  'startMinimized',
  'dontAskCloseAction',
  'debugMode',
  'eyeBasedBlinkDetection',
  'presenceStateStabilization',
  'enable3dEarWeighting'
])

const TIME_KEYS = Object.freeze([
  'workTimeMorningStart',
  'workTimeMorningEnd',
  'workTimeAfternoonStart',
  'workTimeAfternoonEnd'
])

const MODE_VALUES = new Set(['detect', 'dnd'])
const CLOSE_ACTION_VALUES = new Set(['ask', 'quit', 'minimize'])
const DETECTION_ENVIRONMENT_VALUES = new Set(['daylight', 'night'])

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

function normalizeNumber(value, fallback, rule) {
  let next = Number(value)
  if (!Number.isFinite(next)) next = fallback
  next = clamp(next, rule.min, rule.max)
  return rule.integer ? Math.round(next) : next
}

function normalizeTime(value, fallback) {
  if (typeof value !== 'string') return fallback
  const match = value.match(/^(\d{2}):(\d{2})$/)
  if (!match) return fallback
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return fallback
  return value
}

function normalizeNullableNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const next = Number(value)
  return Number.isFinite(next) ? next : null
}

export function normalizeSettings(input = {}, defaults = DEFAULT_SETTINGS) {
  const source = input && typeof input === 'object' ? input : {}
  const normalized = { ...defaults }

  for (const [key, rule] of Object.entries(NUMBER_RULES)) {
    normalized[key] = normalizeNumber(source[key], defaults[key], rule)
  }

  for (const key of BOOLEAN_KEYS) {
    normalized[key] = typeof source[key] === 'boolean' ? source[key] : !!defaults[key]
  }

  for (const key of TIME_KEYS) {
    normalized[key] = normalizeTime(source[key], defaults[key])
  }

  normalized.floatingBackgroundColor = typeof source.floatingBackgroundColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(source.floatingBackgroundColor)
    ? source.floatingBackgroundColor
    : defaults.floatingBackgroundColor

  normalized.floatingWindowX = normalizeNullableNumber(source.floatingWindowX)
  normalized.floatingWindowY = normalizeNullableNumber(source.floatingWindowY)
  normalized.mode = MODE_VALUES.has(source.mode) ? source.mode : defaults.mode
  normalized.detectionEnvironment = DETECTION_ENVIRONMENT_VALUES.has(source.detectionEnvironment) ? source.detectionEnvironment : defaults.detectionEnvironment
  normalized.closeAction = CLOSE_ACTION_VALUES.has(source.closeAction) ? source.closeAction : defaults.closeAction
  normalized.dontAskCloseAction = normalized.closeAction === 'ask' ? false : normalized.dontAskCloseAction

  return normalized
}

export function mergeAndNormalizeSettings(stored = {}, defaults = DEFAULT_SETTINGS) {
  return normalizeSettings({ ...defaults, ...(stored || {}) }, defaults)
}

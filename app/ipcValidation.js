import path from 'path'

const MAX_URL_LENGTH = 2048
const MAX_NOTIFICATION_TITLE_LENGTH = 120
const MAX_NOTIFICATION_BODY_LENGTH = 1000
const MAX_NOTIFICATION_ACTIONS = 3
const MAX_NOTIFICATION_ACTION_LENGTH = 32
const MAX_UPDATE_FILE_NAME_LENGTH = 180
const MAX_MODE_LABEL_LENGTH = 80
const MAX_FLOATING_MODE_LABEL_LENGTH = 80
const MAX_FLOATING_RUN_STATE_TEXT_LENGTH = 120
const MAX_FLOATING_TIMER_VALUE = 365 * 24 * 60 * 60
const TRUSTED_UPDATE_HOSTS = new Set(['gitee.com'])
const MODE_VALUES = new Set(['detect', 'dnd'])
const FLOATING_RUN_STATE_VALUES = new Set([
  'camera-active',
  'simplified-active',
  'paused',
  'away',
  'camera-needed',
  'unknown'
])
const FLOATING_RUN_STATE_TONES = new Set(['positive', 'info', 'warning', 'neutral'])

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function boundedString(value, maxLength, fallback = '') {
  if (value === null || value === undefined) return fallback
  const text = String(value)
  return text.length > maxLength ? text.slice(0, maxLength) : text
}

function finiteNumber(value, fallback = 0, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const next = Number(value)
  if (!Number.isFinite(next)) return fallback
  return Math.min(Math.max(next, min), max)
}

function isInsideDirectory(rootPath, targetPath) {
  const resolvedRoot = path.resolve(rootPath)
  const resolvedTarget = path.resolve(targetPath)
  const relativePath = path.relative(resolvedRoot, resolvedTarget)
  return relativePath === '' || (!relativePath.startsWith('..') && !path.isAbsolute(relativePath))
}

function parseTrustedUpdateUrl(value) {
  const text = boundedString(value, MAX_URL_LENGTH).trim()
  if (!text) return ''
  try {
    const parsed = new URL(text)
    const trustedHost = TRUSTED_UPDATE_HOSTS.has(parsed.hostname) || parsed.hostname.endsWith('.gitee.com')
    if (!['https:', 'http:'].includes(parsed.protocol) || !trustedHost) return ''
    return parsed.toString()
  } catch {
    return ''
  }
}

export function normalizeExternalUrl(value) {
  const text = boundedString(value, MAX_URL_LENGTH).trim()
  if (!text) return null
  try {
    const parsed = new URL(text)
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed : null
  } catch {
    return null
  }
}

export function normalizeUpdateDownloadRequest(update) {
  if (!isPlainObject(update) || !isPlainObject(update.assets)) return null

  const packageUrl = parseTrustedUpdateUrl(update.assets.packageUrl)
  if (!packageUrl) return null

  const sha256Url = parseTrustedUpdateUrl(update.assets.sha256Url)
  const file = isPlainObject(update.file) ? update.file : {}
  const fileName = boundedString(file.name, MAX_UPDATE_FILE_NAME_LENGTH).trim()
  if (fileName && (!fileName.toLowerCase().endsWith('.zip') || /[\\/]/.test(fileName))) return null

  const sha256 = boundedString(file.sha256, 64).trim().toLowerCase()
  if (sha256 && !/^[a-f0-9]{64}$/.test(sha256)) return null

  return {
    version: boundedString(update.version, 64).trim(),
    channel: boundedString(update.channel, 32).trim() || 'stable',
    platform: boundedString(update.platform, 32).trim(),
    arch: boundedString(update.arch, 32).trim(),
    mandatory: !!update.mandatory,
    minVersion: boundedString(update.minVersion, 64).trim(),
    notes: boundedString(update.notes, 10000),
    file: {
      name: fileName,
      size: Number(file.size) || 0,
      sha256
    },
    assets: {
      packageUrl,
      sha256Url
    }
  }
}

export function normalizeDownloadedUpdate(download, { baseDir }) {
  if (!isPlainObject(download) || !download.filePath || !baseDir) return null
  const resolvedFilePath = path.resolve(String(download.filePath))
  if (!isInsideDirectory(baseDir, resolvedFilePath)) return null
  return {
    ...download,
    filePath: resolvedFilePath
  }
}

export function normalizeOpenDirectoryRequest(directory, { baseDir }) {
  if (!directory || !baseDir) return null
  const resolvedDirectory = path.resolve(String(directory))
  return isInsideDirectory(baseDir, resolvedDirectory) ? resolvedDirectory : null
}

export function normalizeNotificationPayload(payload) {
  if (!isPlainObject(payload)) return null
  const options = isPlainObject(payload.options) ? payload.options : {}
  const actions = Array.isArray(options.actions)
    ? options.actions
        .map(action => boundedString(action, MAX_NOTIFICATION_ACTION_LENGTH).trim())
        .filter(Boolean)
        .slice(0, MAX_NOTIFICATION_ACTIONS)
    : []
  const notificationId = boundedString(options.notificationId, 120).trim()

  return {
    title: boundedString(payload.title, MAX_NOTIFICATION_TITLE_LENGTH, 'Worklyte'),
    body: boundedString(payload.body, MAX_NOTIFICATION_BODY_LENGTH),
    options: {
      actions,
      notificationId: /^[\w:.-]{1,120}$/.test(notificationId) ? notificationId : ''
    }
  }
}

export function normalizeModeStatePayload(payload, { defaultMode = 'detect' } = {}) {
  if (typeof payload === 'string') {
    const mode = MODE_VALUES.has(payload) ? payload : defaultMode
    return { mode }
  }
  if (!isPlainObject(payload)) return { mode: defaultMode }

  const mode = MODE_VALUES.has(payload.mode) ? payload.mode : defaultMode
  const delayEndTime = payload.delayEndTime == null
    ? null
    : finiteNumber(payload.delayEndTime, null, { min: 0, max: Number.MAX_SAFE_INTEGER })

  return {
    mode,
    label: boundedString(payload.label, MAX_MODE_LABEL_LENGTH),
    manualDndActive: !!payload.manualDndActive,
    systemDndActive: !!payload.systemDndActive,
    delayActive: !!payload.delayActive,
    delayEndTime
  }
}

export function normalizeFloatingDataPayload(payload) {
  if (!isPlainObject(payload)) return null
  const mode = MODE_VALUES.has(payload.mode) ? payload.mode : 'detect'
  const runStateSource = isPlainObject(payload.runState) ? payload.runState : {}
  const runStateKind = FLOATING_RUN_STATE_VALUES.has(runStateSource.kind) ? runStateSource.kind : 'unknown'
  const runStateTone = FLOATING_RUN_STATE_TONES.has(runStateSource.tone) ? runStateSource.tone : 'neutral'

  return {
    blinkSeconds: finiteNumber(payload.blinkSeconds, 0, { min: 0, max: MAX_FLOATING_TIMER_VALUE }),
    sittingMinutes: finiteNumber(payload.sittingMinutes, 0, { min: 0, max: MAX_FLOATING_TIMER_VALUE / 60 }),
    drinkMinutes: finiteNumber(payload.drinkMinutes, 0, { min: 0, max: MAX_FLOATING_TIMER_VALUE / 60 }),
    workTime: finiteNumber(payload.workTime, 0, { min: 0, max: MAX_FLOATING_TIMER_VALUE / 60 }),
    overtime: finiteNumber(payload.overtime, 0, { min: 0, max: MAX_FLOATING_TIMER_VALUE / 60 }),
    nightEnvironment: !!payload.nightEnvironment,
    mode,
    modeLabel: boundedString(payload.modeLabel, MAX_FLOATING_MODE_LABEL_LENGTH),
    present: !!payload.present,
    personalTimersPaused: !!payload.personalTimersPaused,
    runState: {
      kind: runStateKind,
      label: boundedString(runStateSource.label, MAX_FLOATING_RUN_STATE_TEXT_LENGTH),
      description: boundedString(runStateSource.description, MAX_FLOATING_RUN_STATE_TEXT_LENGTH),
      tone: runStateTone
    },
    nightNextReminders: {
      inputReminderMs: finiteNumber(payload.nightNextReminders?.inputReminderMs, 0, { min: 0, max: MAX_FLOATING_TIMER_VALUE * 1000 }),
      eyeRestReminderMs: finiteNumber(payload.nightNextReminders?.eyeRestReminderMs, 0, { min: 0, max: MAX_FLOATING_TIMER_VALUE * 1000 }),
      drinkReminderMs: finiteNumber(payload.nightNextReminders?.drinkReminderMs, 0, { min: 0, max: MAX_FLOATING_TIMER_VALUE * 1000 })
    },
    thresholds: {
      blinkTimeoutSec: finiteNumber(payload.thresholds?.blinkTimeoutSec, 30, { min: 5, max: 120 }),
      sitTimeoutMin: finiteNumber(payload.thresholds?.sitTimeoutMin, 30, { min: 1, max: 120 }),
      drinkTimeoutMin: finiteNumber(payload.thresholds?.drinkTimeoutMin, 10, { min: 1, max: 240 })
    },
    reminders: {
      blink: payload.reminders?.blink !== false,
      sit: payload.reminders?.sit !== false,
      drink: payload.reminders?.drink !== false
    }
  }
}

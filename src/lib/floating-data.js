export function buildFloatingRunState({
  nightEnvironment = false,
  nightActivityState = undefined,
  currentMode = 'detect',
  modeLabel = '',
  present = false,
  visualDetectionRunning = false
} = {}) {
  if (currentMode === 'dnd') {
    return {
      kind: 'paused',
      label: modeLabel || '已暂停提醒',
      description: '当前处于暂停状态，健康提醒和状态判断先不打扰你。',
      tone: 'neutral'
    }
  }

  if (!nightEnvironment && !visualDetectionRunning) {
    return {
      kind: 'camera-needed',
      label: '需要开启摄像头',
      description: '摄像头没有运行，打开摄像头后才能继续做精准提醒。',
      tone: 'warning'
    }
  }

  if (!present) {
    return {
      kind: 'away',
      label: '休息中',
      description: '现在像是离开了，回来后会继续看办公节奏。',
      tone: 'neutral'
    }
  }

  if (nightEnvironment) {
    return {
      kind: 'simplified-active',
      label: '精简模式运行中',
      description: '正在根据键盘和鼠标活动判断你是否还在电脑前。',
      tone: 'positive'
    }
  }

  return {
    kind: 'camera-active',
    label: '摄像头守护中',
    description: '正在本地通过摄像头判断状态，并在需要时提醒你。',
    tone: 'positive'
  }
}

export function buildFloatingDataPayload({
  worktime = {},
  nightEnvironment = false,
  nightActivityState = undefined,
  nightNextReminders = {},
  currentMode = 'detect',
  modeLabel = '',
  isPresent = false,
  visualDetectionRunning = false,
  lastBlinkTime = 0,
  sittingStart = null,
  lastDrinkTime = 0,
  thresholds = {},
  reminders = {},
  now = Date.now()
} = {}) {
  const nightActive = Boolean(nightEnvironment && nightActivityState !== 'away')
  const shouldShowPersonalTimers = currentMode === 'detect' && (isPresent || nightActive)
  const present = isPresent || nightActive
  const runState = buildFloatingRunState({
    nightEnvironment,
    nightActivityState,
    currentMode,
    modeLabel,
    present,
    visualDetectionRunning
  })
  return {
    nightEnvironment,
    blinkSeconds: shouldShowPersonalTimers ? (now - lastBlinkTime) / 1000 : 0,
    sittingMinutes: shouldShowPersonalTimers && sittingStart ? (now - sittingStart) / 60000 : 0,
    drinkMinutes: shouldShowPersonalTimers ? (now - lastDrinkTime) / 60000 : 0,
    workTime: worktime.dailyWorkTime,
    overtime: worktime.dailyOvertime,
    mode: currentMode,
    modeLabel,
    present,
    personalTimersPaused: !shouldShowPersonalTimers,
    runState,
    nightNextReminders: {
      inputReminderMs: nightNextReminders.inputReminderMs,
      eyeRestReminderMs: nightNextReminders.eyeRestReminderMs,
      drinkReminderMs: nightNextReminders.drinkReminderMs
    },
    thresholds: {
      blinkTimeoutSec: thresholds.blinkTimeoutSec,
      sitTimeoutMin: thresholds.sitTimeoutMin,
      drinkTimeoutMin: thresholds.drinkTimeoutMin
    },
    reminders: {
      blink: reminders.blink !== false,
      sit: reminders.sit !== false,
      drink: reminders.drink !== false
    }
  }
}

function roundFinite(value, fallback = 0) {
  const next = Number(value)
  return Number.isFinite(next) ? Math.max(0, Math.round(next)) : fallback
}

function roundDurationSeconds(value, unit = 's') {
  const multiplier = unit === 'm' ? 60 : unit === 'h' ? 3600 : 1
  return roundFinite(Number(value) * multiplier)
}

function roundCountdownMinutes(ms) {
  const next = Number(ms)
  if (!Number.isFinite(next) || next <= 0) return 0
  return Math.ceil(next / 60000)
}

export function getFloatingDataSignature(payload = {}) {
  const runState = payload.runState || {}
  return JSON.stringify({
    nightEnvironment: !!payload.nightEnvironment,
    mode: payload.mode || '',
    modeLabel: payload.modeLabel || '',
    present: !!payload.present,
    personalTimersPaused: !!payload.personalTimersPaused,
    runState: {
      kind: runState.kind || '',
      label: runState.label || '',
      description: runState.description || '',
      tone: runState.tone || ''
    },
    timers: {
      blinkSeconds: roundDurationSeconds(payload.blinkSeconds, 's'),
      sittingSeconds: roundDurationSeconds(payload.sittingMinutes, 'm'),
      drinkSeconds: roundDurationSeconds(payload.drinkMinutes, 'm'),
      workSeconds: roundDurationSeconds(payload.workTime, 'm'),
      overtimeSeconds: roundDurationSeconds(payload.overtime, 'm')
    },
    nightNextReminders: {
      inputReminderMinutes: roundCountdownMinutes(payload.nightNextReminders?.inputReminderMs),
      eyeRestReminderMinutes: roundCountdownMinutes(payload.nightNextReminders?.eyeRestReminderMs),
      drinkReminderMinutes: roundCountdownMinutes(payload.nightNextReminders?.drinkReminderMs)
    },
    thresholds: {
      blinkTimeoutSec: roundFinite(payload.thresholds?.blinkTimeoutSec),
      sitTimeoutMin: roundFinite(payload.thresholds?.sitTimeoutMin),
      drinkTimeoutMin: roundFinite(payload.thresholds?.drinkTimeoutMin)
    },
    reminders: {
      blink: payload.reminders?.blink !== false,
      sit: payload.reminders?.sit !== false,
      drink: payload.reminders?.drink !== false
    }
  })
}

export default buildFloatingDataPayload

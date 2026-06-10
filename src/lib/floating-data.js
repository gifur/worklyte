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

export default buildFloatingDataPayload

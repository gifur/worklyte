export const NIGHT_ACTIVITY_STATES = Object.freeze({
  active: 'active',
  inactive: 'inactive',
  away: 'away'
})

function minutesToMs(value) {
  return Math.max(0, Number(value || 0)) * 60 * 1000
}

function normalizeIntervalMs(value, fallback) {
  const next = Number(value)
  return Number.isFinite(next) && next > 0 ? next : fallback
}

const REMINDER_TIMER_FIELDS = Object.freeze({
  inputReminder: 'inputReminderStartedAt',
  eyeRestReminder: 'eyeRestReminderStartedAt',
  drinkReminder: 'drinkReminderStartedAt'
})

export function getNightActivityState(idleSeconds, {
  inactiveSec = 20,
  awaySec = 300
} = {}) {
  const idle = Math.max(0, Number(idleSeconds || 0))
  if (idle >= Number(awaySec || 0)) return NIGHT_ACTIVITY_STATES.away
  if (idle >= Number(inactiveSec || 0)) return NIGHT_ACTIVITY_STATES.inactive
  return NIGHT_ACTIVITY_STATES.active
}

export function createNightActivityDetector({
  inactiveSec = 20,
  awaySec = 300,
  inputReminderMin = 30,
  eyeRestReminderMin = 5,
  drinkReminderMin = 10,
  now = () => Date.now()
} = {}) {
  let state = NIGHT_ACTIVITY_STATES.away
  let activeSessionStartedAt = null
  let awayStartedAt = null
  let inputReminderStartedAt = null
  let eyeRestReminderStartedAt = null
  let drinkReminderStartedAt = null
  let awayResetEmitted = false

  function readReminderStartedAt(type) {
    if (type === 'inputReminder') return inputReminderStartedAt
    if (type === 'eyeRestReminder') return eyeRestReminderStartedAt
    if (type === 'drinkReminder') return drinkReminderStartedAt
    return null
  }

  function writeReminderStartedAt(type, value) {
    if (type === 'inputReminder') inputReminderStartedAt = value
    else if (type === 'eyeRestReminder') eyeRestReminderStartedAt = value
    else if (type === 'drinkReminder') drinkReminderStartedAt = value
  }

  function resetSession(startedAt) {
    activeSessionStartedAt = startedAt
    inputReminderStartedAt = startedAt
    eyeRestReminderStartedAt = startedAt
    drinkReminderStartedAt = startedAt
  }

  function clearSession() {
    activeSessionStartedAt = null
    inputReminderStartedAt = null
    eyeRestReminderStartedAt = null
    drinkReminderStartedAt = null
  }

  function update(idleSeconds, at = now(), options = {}) {
    const nextState = getNightActivityState(idleSeconds, {
      inactiveSec: options.inactiveSec ?? inactiveSec,
      awaySec: options.awaySec ?? awaySec
    })
    const previousState = state
    const events = []

    if (nextState === NIGHT_ACTIVITY_STATES.away) {
      if (state !== NIGHT_ACTIVITY_STATES.away) {
        awayStartedAt = at
        awayResetEmitted = false
      }
      state = nextState
      clearSession()
      if (!awayResetEmitted) {
        events.push({ type: 'awayReset' })
        awayResetEmitted = true
      }
      return getSnapshot(at, events, previousState)
    }

    if (state === NIGHT_ACTIVITY_STATES.away || activeSessionStartedAt === null) {
      resetSession(at)
      if (awayStartedAt !== null) {
        events.push({ type: 'returnedFromAway', awayMs: Math.max(0, at - awayStartedAt) })
      }
      awayStartedAt = null
      awayResetEmitted = false
    }

    state = nextState

    if (state === NIGHT_ACTIVITY_STATES.active) {
      const due = [
        ['inputReminder', inputReminderStartedAt, minutesToMs(options.inputReminderMin ?? inputReminderMin)],
        ['eyeRestReminder', eyeRestReminderStartedAt, minutesToMs(options.eyeRestReminderMin ?? eyeRestReminderMin)],
        ['drinkReminder', drinkReminderStartedAt, minutesToMs(options.drinkReminderMin ?? drinkReminderMin)]
      ]
      for (const [type, startedAt, intervalMs] of due) {
        if (startedAt !== null && intervalMs > 0 && at - startedAt >= intervalMs) {
          events.push({ type, elapsedMs: at - startedAt })
          writeReminderStartedAt(type, at)
        }
      }
    }

    return getSnapshot(at, events, previousState)
  }

  function getSnapshot(at = now(), events = [], previousState = state) {
    return {
      state,
      previousState,
      events,
      activeSessionStartedAt,
      activeSessionMs: activeSessionStartedAt === null ? 0 : Math.max(0, at - activeSessionStartedAt),
      awayStartedAt,
      nextInputReminderMs: inputReminderStartedAt === null ? 0 : Math.max(0, minutesToMs(inputReminderMin) - (at - inputReminderStartedAt)),
      nextEyeRestReminderMs: eyeRestReminderStartedAt === null ? 0 : Math.max(0, minutesToMs(eyeRestReminderMin) - (at - eyeRestReminderStartedAt)),
      nextDrinkReminderMs: drinkReminderStartedAt === null ? 0 : Math.max(0, minutesToMs(drinkReminderMin) - (at - drinkReminderStartedAt))
    }
  }

  function reset(nextState = NIGHT_ACTIVITY_STATES.away, at = now()) {
    state = nextState
    awayStartedAt = nextState === NIGHT_ACTIVITY_STATES.away ? at : null
    awayResetEmitted = nextState === NIGHT_ACTIVITY_STATES.away
    if (nextState === NIGHT_ACTIVITY_STATES.away) clearSession()
    else resetSession(at)
  }

  function snoozeReminder(type, minutes, at = now()) {
    if (!Object.prototype.hasOwnProperty.call(REMINDER_TIMER_FIELDS, type)) return false
    const currentStartedAt = readReminderStartedAt(type)
    if (currentStartedAt === null) return false
    const delayMs = minutesToMs(minutes)
    writeReminderStartedAt(type, at + delayMs)
    return true
  }

  function getPollIntervalMs(value, fallback = 1000) {
    return normalizeIntervalMs(value, fallback)
  }

  return {
    update,
    reset,
    snoozeReminder,
    getSnapshot,
    getPollIntervalMs
  }
}

export default createNightActivityDetector

export function buildFloatingDataPayload({
  worktime = {},
  nightEnvironment = false,
  nightActivityState = undefined,
  currentMode = 'detect',
  modeLabel = '',
  isPresent = false,
  lastBlinkTime = 0,
  sittingStart = null,
  lastDrinkTime = 0,
  now = Date.now()
} = {}) {
  const nightActive = Boolean(nightEnvironment && nightActivityState !== 'away')
  const shouldShowPersonalTimers = currentMode === 'detect' && (isPresent || nightActive)
  return {
    blinkSeconds: shouldShowPersonalTimers ? (now - lastBlinkTime) / 1000 : 0,
    sittingMinutes: shouldShowPersonalTimers && sittingStart ? (now - sittingStart) / 60000 : 0,
    drinkMinutes: shouldShowPersonalTimers ? (now - lastDrinkTime) / 60000 : 0,
    workTime: worktime.dailyWorkTime,
    overtime: worktime.dailyOvertime,
    mode: currentMode,
    modeLabel,
    present: isPresent || nightActive,
    personalTimersPaused: !shouldShowPersonalTimers
  }
}

export default buildFloatingDataPayload

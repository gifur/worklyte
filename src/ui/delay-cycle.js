export const DELAY_CYCLE_OPTIONS = [
  { label: '--', value: 'none', aria: '延后检测：不延迟' },
  { label: '30m', value: 30, aria: '延后检测：延迟30分钟' },
  { label: '1h', value: 60, aria: '延后检测：延迟1小时' },
  { label: '2h', value: 120, aria: '延后检测：延迟2小时' },
  { label: '00h', value: 'midnight', aria: '延后检测：延迟到第二天0点' }
]

export function createDelayCycleController({
  button,
  labelEl,
  countdownEl,
  applyDelay,
  restoreDetect,
  idleMs = 3000,
  countdownSeconds = 5,
  timers = globalThis
}) {
  let currentIndex = 0
  let idleTimer = null
  let countdownTimer = null
  let countdownRemaining = 0

  function getOption() {
    return DELAY_CYCLE_OPTIONS[currentIndex] || DELAY_CYCLE_OPTIONS[0]
  }

  function updateUI() {
    const option = getOption()
    if (labelEl) labelEl.textContent = option.label
    if (button) button.setAttribute('aria-label', option.aria)
  }

  function clearTimers({ clearText = true } = {}) {
    if (idleTimer) {
      timers.clearTimeout(idleTimer)
      idleTimer = null
    }
    if (countdownTimer) {
      timers.clearInterval(countdownTimer)
      countdownTimer = null
    }
    countdownRemaining = 0
    if (clearText && countdownEl) countdownEl.textContent = ''
  }

  function commit() {
    const option = getOption()
    clearTimers()

    if (option.value === 'none') {
      restoreDetect()
      return
    }

    applyDelay(option.value)
  }

  function startCountdown() {
    countdownRemaining = countdownSeconds
    if (countdownEl) countdownEl.textContent = `${countdownRemaining} 秒后执行`

    countdownTimer = timers.setInterval(() => {
      countdownRemaining -= 1
      if (countdownRemaining <= 0) {
        commit()
        return
      }
      if (countdownEl) countdownEl.textContent = `${countdownRemaining} 秒后执行`
    }, 1000)
  }

  function scheduleCommit() {
    clearTimers()
    idleTimer = timers.setTimeout(() => {
      idleTimer = null
      if (getOption().value === 'none') {
        commit()
        return
      }
      startCountdown()
    }, idleMs)
  }

  function click() {
    currentIndex = (currentIndex + 1) % DELAY_CYCLE_OPTIONS.length
    updateUI()
    scheduleCommit()
  }

  function attach() {
    if (!button) return
    updateUI()
    button.addEventListener('click', click)
  }

  return {
    attach,
    click,
    clearTimers,
    getCurrentOption: getOption
  }
}

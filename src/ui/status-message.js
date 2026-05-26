export function createStatusMessageController(element) {
  let currentToken = 0
  let hideTimer = null

  function clearHideTimer() {
    if (!hideTimer) return
    clearTimeout(hideTimer)
    hideTimer = null
  }

  function show(message, type = 'positive', options = {}) {
    const token = currentToken + 1
    currentToken = token
    clearHideTimer()
    if (!element) return token

    element.textContent = message
    element.classList.remove('positive', 'negative', 'error')
    element.classList.add(type)
    element.setAttribute('aria-hidden', 'false')

    const duration = typeof options === 'number' ? options : options.duration
    if (Number.isFinite(duration) && duration > 0) {
      hideTimer = setTimeout(() => {
        hide(token)
      }, duration)
    }

    return token
  }

  function showTimed(message, type = 'positive', duration = 1800) {
    return show(message, type, { duration })
  }

  function hide(token = null) {
    if (token !== null && token !== currentToken) return false
    clearHideTimer()
    if (!element) return false
    element.setAttribute('aria-hidden', 'true')
    element.classList.remove('positive', 'negative', 'error')
    return true
  }

  return {
    show,
    showTimed,
    hide
  }
}

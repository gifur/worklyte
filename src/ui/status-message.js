export function createStatusMessageController(element) {
  function show(message, type = 'positive') {
    if (!element) return
    element.textContent = message
    element.classList.remove('positive', 'negative', 'error')
    element.classList.add(type)
    element.setAttribute('aria-hidden', 'false')
  }

  function hide() {
    if (!element) return
    element.setAttribute('aria-hidden', 'true')
    element.classList.remove('positive', 'negative', 'error')
  }

  return {
    show,
    hide
  }
}

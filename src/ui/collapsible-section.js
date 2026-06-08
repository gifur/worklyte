export const SETTINGS_COLLAPSIBLE_ANIMATION_MS = 320

function getDefaultRuntime() {
  return {
    matchMedia: globalThis.window?.matchMedia?.bind(globalThis.window),
    requestAnimationFrame: globalThis.requestAnimationFrame?.bind(globalThis) ||
      globalThis.window?.requestAnimationFrame?.bind(globalThis.window) ||
      (callback => globalThis.setTimeout(callback, 0)),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis)
  }
}

function resetCollapsibleAnimationStyles(body, content) {
  body.style.height = ''
  body.style.opacity = ''
  content.style.opacity = ''
  content.style.transform = ''
}

function finishCollapsibleAnimation(body, callback, runtime) {
  let finished = false
  const timeoutId = runtime.setTimeout(done, SETTINGS_COLLAPSIBLE_ANIMATION_MS + 80)

  function done(event) {
    if (event && event.target !== body) return
    if (finished) return
    finished = true
    runtime.clearTimeout(timeoutId)
    body.removeEventListener('transitionend', done)
    callback()
  }

  body.addEventListener('transitionend', done)
}

export function initializeSettingsCollapsibleSections(root = document, options = {}) {
  const runtime = { ...getDefaultRuntime(), ...options.runtime }
  const prefersReducedMotion = runtime.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches

  root.querySelectorAll('.settings-collapsible-section').forEach(section => {
    const summary = section.querySelector('.settings-collapsible-summary')
    const body = section.querySelector('.settings-collapsible-body')
    const content = section.querySelector('.settings-collapsible-content')
    if (!summary || !body || !content || summary.dataset.collapsibleBound === 'true') return
    summary.dataset.collapsibleBound = 'true'

    summary.addEventListener('click', event => {
      event.preventDefault()
      if (section.dataset.disabled === 'true' || section.getAttribute?.('aria-disabled') === 'true') {
        section.open = false
        delete section.dataset.collapsibleState
        resetCollapsibleAnimationStyles(body, content)
        return
      }
      if (section.dataset.collapsibleState) return

      if (prefersReducedMotion) {
        section.open = !section.open
        return
      }

      if (section.open) {
        section.dataset.collapsibleState = 'closing'
        body.style.height = `${body.scrollHeight}px`
        body.style.opacity = '1'
        content.style.opacity = '1'
        content.style.transform = 'translateY(0)'
        body.getBoundingClientRect()
        runtime.requestAnimationFrame(() => {
          body.style.height = '0px'
          body.style.opacity = '0'
          content.style.opacity = '0'
          content.style.transform = 'translateY(-8px)'
        })
        finishCollapsibleAnimation(body, () => {
          section.open = false
          delete section.dataset.collapsibleState
          resetCollapsibleAnimationStyles(body, content)
        }, runtime)
        return
      }

      section.open = true
      section.dataset.collapsibleState = 'opening'
      body.style.height = '0px'
      body.style.opacity = '0'
      content.style.opacity = '0'
      content.style.transform = 'translateY(-8px)'
      body.getBoundingClientRect()
      runtime.requestAnimationFrame(() => {
        body.style.height = `${body.scrollHeight}px`
        body.style.opacity = '1'
        content.style.opacity = '1'
        content.style.transform = 'translateY(0)'
      })
      finishCollapsibleAnimation(body, () => {
        delete section.dataset.collapsibleState
        resetCollapsibleAnimationStyles(body, content)
      }, runtime)
    })
  })
}

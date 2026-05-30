const DEFAULT_ICON_SRC = '../assets/app-icons/trayon.jpeg'
const HIDE_TRANSITION_MS = 320

// 通用加载过渡遮罩。启动阶段和后续耗时操作都应复用这一处结构与关闭动画。
export function getLoadingOverlayMarkup(iconSrc = DEFAULT_ICON_SRC) {
  return `
    <div class="loading-content">
      <div class="loading-visual" aria-hidden="true">
        <img src="${iconSrc}" alt="" class="loading-feather-gray" />
        <img src="${iconSrc}" alt="" class="loading-feather-color" />
      </div>
    </div>
  `
}

export function createLoadingOverlay({ doc = document, existingEl = null, iconSrc = DEFAULT_ICON_SRC } = {}) {
  let activeEl = existingEl

  function createElement() {
    const overlayEl = doc.createElement('div')
    overlayEl.className = 'loading-overlay'
    overlayEl.setAttribute('role', 'status')
    overlayEl.setAttribute('aria-live', 'polite')
    overlayEl.setAttribute('aria-label', '加载中')
    overlayEl.innerHTML = getLoadingOverlayMarkup(iconSrc)
    return overlayEl
  }

  function hide(overlayEl = activeEl) {
    if (!overlayEl) return
    overlayEl.classList.add('loading-overlay-hidden')
    overlayEl.setAttribute('aria-hidden', 'true')
    setTimeout(() => {
      overlayEl.remove()
    }, HIDE_TRANSITION_MS)
  }

  function show({ parent = doc.body, dismissOnBackdrop = false } = {}) {
    activeEl = createElement()
    if (dismissOnBackdrop) {
      activeEl.addEventListener('click', event => {
        if (event.target === activeEl) hide(activeEl)
      })
    }
    parent.appendChild(activeEl)
    return activeEl
  }

  return {
    createElement,
    show,
    hide
  }
}

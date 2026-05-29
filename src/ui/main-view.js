export function createMainView({ elements = {}, doc = globalThis.document } = {}) {
  const statusEls = {
    presence: elements.statusPresence,
    blink: elements.statusBlink,
    drink: elements.statusDrink,
    sit: elements.statusSit,
    focus: elements.statusFocus,
    workTime: elements.statusWorkTime,
    activity: elements.statusActivity
  }

  const diagnosticEls = {
    presence: elements.diagPresence,
    blink: elements.diagBlink,
    drink: elements.diagDrink,
    sit: elements.diagSit,
    focus: elements.diagFocus
  }

  function setText(element, text, { preWrap = false } = {}) {
    if (!element) return
    element.textContent = text
    if (preWrap && element.style) element.style.whiteSpace = 'pre-wrap'
  }

  function setStatus(key, text, options) {
    setText(statusEls[key], text, options)
  }

  function updateMode({ label, manualDndActive }) {
    setText(elements.modeStatus, label)
    setText(elements.toggleModeBtn, manualDndActive ? '切换到检测' : '切换到勿扰')
  }

  function attachRefreshDiagnostics(handler) {
    elements.refreshDiagnosticsBtn?.addEventListener('click', handler)
  }

  function attachModeToggle(handler) {
    elements.toggleModeBtn?.addEventListener('click', handler)
  }

  function attachDelay(handler) {
    if (!elements.delayButton || !elements.delayModeSelect) return
    elements.delayButton.addEventListener('click', () => {
      handler(elements.delayModeSelect.value)
    })
  }

  function createDiagnosticDetailItem(title, status, message, getStatusLabel) {
    const item = doc.createElement('div')
    item.className = 'diagnostics-detail-item'
    item.dataset.status = status || 'unknown'

    const label = doc.createElement('strong')
    label.textContent = `${title}：${getStatusLabel(status)}`

    const detail = doc.createElement('span')
    detail.textContent = message || '暂无详情'

    item.appendChild(label)
    item.appendChild(detail)
    return item
  }

  function renderDiagnosticsDetails(items, getStatusLabel) {
    if (!elements.diagnosticsDetailsEl) return
    elements.diagnosticsDetailsEl.replaceChildren(...items.map(([title, info]) => (
      createDiagnosticDetailItem(title, info?.status, info?.message, getStatusLabel)
    )))
  }

  return {
    statusEls,
    diagnosticEls,
    setText,
    setStatus,
    updateMode,
    attachRefreshDiagnostics,
    attachModeToggle,
    attachDelay,
    renderDiagnosticsDetails,
    setPresenceStatus: text => setStatus('presence', text),
    setBlinkStatus: text => setStatus('blink', text),
    setDrinkStatus: text => setStatus('drink', text, { preWrap: true }),
    setSitStatus: text => setStatus('sit', text),
    setFocusStatus: text => setStatus('focus', text),
    setWorkTimeStatus: text => setStatus('workTime', text, { preWrap: true }),
    setActivityStatus: text => setStatus('activity', text, { preWrap: true }),
    setPrimaryFaceStatus: text => setText(elements.primaryFaceStatusEl, text),
    setDrinkTemplateStatus: text => setText(elements.drinkTemplateStatusEl, text),
    setTrainDrinkActionLabel: text => setText(elements.trainDrinkActionMainBtn, text),
    setAboutInfo({ author, version }) {
      setText(elements.aboutAuthorEl, author || '未知')
      setText(elements.aboutVersionEl, version || '1.0.0')
      setText(elements.appVersionEl, version || '1.0.0')
    }
  }
}

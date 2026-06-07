const MODE_TOGGLE_ICONS = {
  dnd: '<svg class="mode-toggle-icon" viewBox="0 0 1109 1024" focusable="false" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="M557.293411 75.099832a342.117974 342.117974 0 0 1 453.388593 22.724281 332.558104 332.558104 0 0 1 94.031509 185.86895 344.7822 344.7822 0 0 1 0 104.610054 45.99708 45.99708 0 0 1-51.090453 38.552919 43.567933 43.567933 0 0 1-37.377525-50.228498 256.079143 256.079143 0 0 0 0-77.419276 245.422239 245.422239 0 0 0-69.348238-137.364363 253.649996 253.649996 0 0 0-358.651848 4.153058l-32.049073 32.049073-31.343836-31.343836a256.62766 256.62766 0 0 0-362.804906 362.804906l417.108103 417.186462a45.291844 45.291844 0 0 1-64.019786 64.019786L98.027848 593.526886A347.681505 347.681505 0 0 1 557.606849 74.943113z m467.650038 440.380901a193.234751 193.234751 0 0 1-1.332113 272.377938q-101.47567 113.621407-155.857226 168.081323a584.954346 584.954346 0 0 1-45.448563 42.00074 112.759451 112.759451 0 0 1-20.216774 13.39949 44.978405 44.978405 0 0 1-57.045782-7.365801l-208.514872-208.514872a196.682573 196.682573 0 0 1 246.127475-302.781459 192.921313 192.921313 0 0 1 242.366215 22.881001z m-211.570895 65.743697l-31.970713 32.049073-31.343837-31.343837a105.707088 105.707088 0 0 0-149.35338 149.43174l183.048005 183.048004q9.324791-8.697915 21.705606-21.078729c34.791658-34.791658 85.647033-89.643372 153.976596-166.122333a103.199581 103.199581 0 1 0-145.983917-145.983918z"></path></svg>',
  detect: '<svg class="mode-toggle-icon" viewBox="0 0 1024 1024" focusable="false" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="M640 938.666667a42.666667 42.666667 0 1 1 0 85.333333h-256a42.666667 42.666667 0 1 1 0-85.333333h256zM512 0a85.333333 85.333333 0 0 1 84.736 75.349333L597.333333 85.333333a256 256 0 0 1 256 256v416l10.581334 10.581334L981.333333 768a42.666667 42.666667 0 1 1 0 85.333333h-32l28.586667 28.586667a42.666667 42.666667 0 1 1-60.330667 60.330667L828.672 853.333333h-0.341333l-85.333334-85.333333h0.085334-0.085334l0.256-0.085333-479.061333-478.976v0.170666l-65.109333-65.109333v-0.256l-126.293334-126.293333a42.666667 42.666667 0 0 1 60.416-60.245334l117.76 117.845334A255.146667 255.146667 0 0 1 426.666667 85.333333a85.333333 85.333333 0 0 1 85.333333-85.333333zM171.776 317.44L256 401.578667V768h366.250667l85.418666 85.333333H42.666667a42.666667 42.666667 0 0 1 0-85.333333H170.666667V341.333333c0-8.021333 0.341333-16.042667 1.109333-23.893333zM597.333333 170.666667H426.666667c-44.373333 0-84.821333 16.981333-115.2 44.8L768 672V341.333333a170.666667 170.666667 0 0 0-170.666667-170.666666z"></path></svg>',
  delay: '<svg class="mode-toggle-icon" viewBox="0 0 1024 1024" focusable="false" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="M512 68.266667a443.733333 443.733333 0 0 1 434.090667 536.32 241.92 241.92 0 0 0-71.68-34.986667 366.933333 366.933333 0 1 0-304.725334 304.810667c7.68 25.941333 19.541333 50.090667 34.816 71.68A443.733333 443.733333 0 1 1 512 68.266667z" fill="#ef4444"></path><path d="M802.133333 605.866667a196.266667 196.266667 0 1 1 0 392.533333 196.266667 196.266667 0 0 1 0-392.533333z m2.474667 279.125333a29.269333 29.269333 0 1 0 0 58.538667 29.269333 29.269333 0 0 0 0-58.538667z m0-212.053333a29.269333 29.269333 0 0 0-29.269333 29.269333V833.706667a29.269333 29.269333 0 0 0 58.453333 0V702.293333a29.269333 29.269333 0 0 0-29.184-29.269333zM344.661333 638.634667L487.253333 535.466667v-247.466667c0-4.437333 3.584-8.021333 8.021334-8.021333h48.042666c4.437333 0 8.021333 3.584 8.021334 8.021333v275.370667c0 2.56-1.194667 5.034667-3.242667 6.570666L382.634667 690.517333a8.106667 8.106667 0 0 1-11.178667-1.706666l-28.586667-38.997334a7.936 7.936 0 0 1 1.792-11.178666z" fill="#ef4444"></path></svg>'
}

const WORKTIME_PROGRESS_TOTAL_MINUTES = 12 * 60
const WORKTIME_PROGRESS_SEGMENTS = 24
const WORKTIME_PROGRESS_SEGMENT_MINUTES = WORKTIME_PROGRESS_TOTAL_MINUTES / WORKTIME_PROGRESS_SEGMENTS

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function getStatusValue(text, label) {
  const line = String(text || '').split(/\n+/).find(item => item.trim().startsWith(`${label}：`))
  if (!line) return '—'
  return line.slice(line.indexOf('：') + 1).trim() || '—'
}

function parseDurationToMinutes(value) {
  const text = String(value || '').trim()
  if (!text || text === '—' || text === '-') return 0

  let minutes = 0
  const days = text.match(/([\d.]+)\s*天/)
  const hours = text.match(/([\d.]+)\s*时/)
  const minutesMatch = text.match(/([\d.]+)\s*分/)
  const seconds = text.match(/([\d.]+)\s*秒/)
  const plainMinutes = text.match(/^([\d.]+)\s*m$/i)

  if (days) minutes += Number(days[1]) * 24 * 60
  if (hours) minutes += Number(hours[1]) * 60
  if (minutesMatch) minutes += Number(minutesMatch[1])
  if (seconds) minutes += Number(seconds[1]) / 60
  if (!minutes && plainMinutes) minutes = Number(plainMinutes[1])

  return Number.isFinite(minutes) ? Math.max(0, minutes) : 0
}

function getProgressPercent(durationText) {
  return Math.min(100, (parseDurationToMinutes(durationText) / WORKTIME_PROGRESS_TOTAL_MINUTES) * 100)
}

function renderProgressSegments(durationText, variant) {
  const minutes = Math.min(WORKTIME_PROGRESS_TOTAL_MINUTES, parseDurationToMinutes(durationText))
  return Array.from({ length: WORKTIME_PROGRESS_SEGMENTS }, (_, index) => {
    const segmentStart = index * WORKTIME_PROGRESS_SEGMENT_MINUTES
    const fillRatio = Math.min(1, Math.max(0, (minutes - segmentStart) / WORKTIME_PROGRESS_SEGMENT_MINUTES))
    const fillPercent = (fillRatio * 100).toFixed(2)
    return `<span class="worktime-progress-segment worktime-progress-segment-${variant}" style="--worktime-segment-fill: ${fillPercent}%" aria-hidden="true"></span>`
  }).join('')
}

function renderWorkTimeStatus(element, text) {
  if (!element) return
  const normal = getStatusValue(text, '正常')
  const overtime = getStatusValue(text, '加班')
  const normalPercent = getProgressPercent(normal).toFixed(2)
  const overtimePercent = getProgressPercent(overtime).toFixed(2)

  element.innerHTML = `
    <div class="worktime-progress-item">
      <div class="worktime-progress-header"><span>正常工作</span><strong>${escapeHtml(normal)}</strong></div>
      <div class="worktime-progress-track" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${normalPercent}" aria-label="正常工作进度">${renderProgressSegments(normal, 'normal')}</div>
    </div>
    <div class="worktime-progress-item">
      <div class="worktime-progress-header"><span>加班时长</span><strong>${escapeHtml(overtime)}</strong></div>
      <div class="worktime-progress-track" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${overtimePercent}" aria-label="加班时长进度">${renderProgressSegments(overtime, 'overtime')}</div>
    </div>
  `
}

function renderActivityStatus(element, text) {
  if (!element) return
  const lastEnter = getStatusValue(text, '最后进入')
  const lastLeave = getStatusValue(text, '最后离开')
  element.innerHTML = `
    <span>最后进入：<strong>${escapeHtml(lastEnter)}</strong></span>
    <span>最后离开：<strong>${escapeHtml(lastLeave)}</strong></span>
  `
}

function renderDrinkStatus(element, templateElement, text) {
  if (!element) return
  const lines = String(text || '').split(/\n+/).map(line => line.trim()).filter(Boolean)
  const main = normalizePausedStatus(lines.find(line => !line.startsWith('模板：')) || '-')
  const template = lines.find(line => line.startsWith('模板：')) || '模板：-'

  element.textContent = stripStatusPrefix(main, ['未喝水', '无人'])
  if (templateElement) {
    templateElement.textContent = template.startsWith('喝水模板') ? template : `喝水${template}`
  }
}

function normalizePausedStatus(text) {
  const value = String(text || '').trim()
  if (/延后剩余\s+.+已暂停$/.test(value)) return '已暂停'
  return value
}

function stripStatusPrefix(text, labels) {
  const value = normalizePausedStatus(text)
  for (const label of labels) {
    const prefix = `${label}：`
    if (value.startsWith(prefix)) return value.slice(prefix.length).trim() || '—'
  }
  return value || '—'
}

export function createMainView({ elements = {}, doc = globalThis.document } = {}) {
  const statusEls = {
    presence: elements.statusPresence,
    blink: elements.statusBlink,
    drink: elements.statusDrink,
    sit: elements.statusSit,
    inputActivity: elements.statusInputActivity,
    focus: elements.statusFocus,
    workTime: elements.statusWorkTime,
    activity: elements.statusActivity
  }

  const diagnosticEls = {
    presence: elements.diagPresence,
    blink: elements.diagBlink,
    drink: elements.diagDrink,
    sit: elements.diagSit,
    inputActivity: elements.diagInputActivity,
    focus: elements.diagFocus
  }

  function setText(element, text, { preWrap = false } = {}) {
    if (!element) return
    element.textContent = text
    if (preWrap && element.style) element.style.whiteSpace = 'pre-wrap'
  }

  function toggleClass(element, className, enabled) {
    if (!element) return
    if (element.classList?.toggle) {
      element.classList.toggle(className, Boolean(enabled))
      return
    }

    const names = new Set(String(element.className || '').split(/\s+/).filter(Boolean))
    if (enabled) names.add(className)
    else names.delete(className)
    element.className = Array.from(names).join(' ')
  }

  function setDataAttribute(element, name, value) {
    if (!element) return
    if (value == null || value === '') {
      if (element.removeAttribute) element.removeAttribute(`data-${name}`)
      else if (element.dataset) delete element.dataset[name]
      return
    }
    if (element.dataset) element.dataset[name] = value
    else element.setAttribute?.(`data-${name}`, value)
  }

  function getDisplayStatusText(key, text) {
    if (key === 'presence') return stripStatusPrefix(text, ['状态'])
    if (key === 'blink') return stripStatusPrefix(text, ['未眨眼'])
    if (key === 'sit') return stripStatusPrefix(text, ['久坐'])
    if (key === 'inputActivity') return stripStatusPrefix(text, ['输入活动'])
    if (key === 'focus') return normalizePausedStatus(text)
    return text
  }

  function setStatus(key, text, options) {
    setText(statusEls[key], getDisplayStatusText(key, text), options)
  }

  function updateMode({ manualDndActive, delayActive = false }) {
    const action = delayActive ? 'delay' : (manualDndActive ? 'detect' : 'dnd')
    const tooltip = manualDndActive ? '恢复检测' : '开启勿扰模式'
    const effectiveTooltip = delayActive ? '延后检测中，暂不可切换' : tooltip
    if (!elements.toggleModeBtn) return
    elements.toggleModeBtn.innerHTML = MODE_TOGGLE_ICONS[action]
    elements.toggleModeBtn.setAttribute?.('aria-label', effectiveTooltip)
    elements.toggleModeBtn.setAttribute?.('data-tooltip', effectiveTooltip)
    elements.toggleModeBtn.setAttribute?.('data-mode-action', action)
    elements.toggleModeBtn.setAttribute?.('aria-disabled', String(delayActive))
  }

  function attachRefreshDiagnostics(handler) {
    elements.refreshDiagnosticsBtn?.addEventListener('click', handler)
  }

  function attachModeToggle(handler) {
    elements.toggleModeBtn?.addEventListener('click', event => {
      if (elements.toggleModeBtn?.getAttribute?.('aria-disabled') === 'true') {
        event?.preventDefault?.()
        return
      }
      handler(event)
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

  function updateSetupGuidance({ needsPrimaryFace = false, needsDrinkTemplate = false } = {}) {
    const hasGuidance = Boolean(needsPrimaryFace || needsDrinkTemplate)
    toggleClass(elements.mainControlsMenuBtn, 'main-controls-menu-needs-setup', hasGuidance)
    toggleClass(elements.registerPrimaryFaceBtn, 'setup-guidance-needed', needsPrimaryFace)
    toggleClass(elements.trainDrinkActionMainBtn, 'setup-guidance-needed', needsDrinkTemplate)
    setDataAttribute(elements.registerPrimaryFaceBtn, 'guideLabel', needsPrimaryFace ? '建议设置' : '')
    setDataAttribute(elements.trainDrinkActionMainBtn, 'guideLabel', needsDrinkTemplate ? '建议设置' : '')
  }

  return {
    statusEls,
    diagnosticEls,
    setText,
    setStatus,
    updateMode,
    attachRefreshDiagnostics,
    attachModeToggle,
    renderDiagnosticsDetails,
    updateSetupGuidance,
    setPresenceStatus: text => setStatus('presence', text),
    setBlinkStatus: text => setStatus('blink', text),
    setDrinkStatus: text => renderDrinkStatus(statusEls.drink, elements.drinkTemplateSummaryEl, text),
    setSitStatus: text => setStatus('sit', text),
    setInputActivityStatus: text => setStatus('inputActivity', text),
    setFocusStatus: text => setStatus('focus', text),
    setWorkTimeStatus: text => renderWorkTimeStatus(statusEls.workTime, text),
    setActivityStatus: text => renderActivityStatus(statusEls.activity, text),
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

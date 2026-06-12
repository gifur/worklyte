import { ICONS } from './icons.js'

const MODE_TOGGLE_ICONS = {
  dnd: ICONS.dnd,
  detect: ICONS.modeDetect,
  delay: ICONS.delay
}

const GUARDIAN_STATUS_ICONS = {
  'camera-active': ICONS.environmentDayMain,
  'camera-needed': ICONS.environmentDayMain,
  'simplified-active': ICONS.environmentNight,
  paused: ICONS.dnd,
  away: ICONS.detect,
  default: ICONS.detect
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

function renderWorkTimeProgressItem({ kind, label, duration, percent }) {
  return `
    <div class="worktime-progress-item" data-worktime-kind="${kind}">
      <div class="worktime-progress-header"><span>${label}</span><strong class="worktime-progress-duration">${escapeHtml(duration)}</strong></div>
      <div class="worktime-progress-track" role="meter" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-label="${label}进度：${escapeHtml(duration)}">${renderProgressSegments(duration, kind)}</div>
    </div>
  `
}

function renderWorkTimeMarkup(normal, overtime, normalPercent, overtimePercent) {
  return `
    ${renderWorkTimeProgressItem({ kind: 'normal', label: '正常工作', duration: normal, percent: normalPercent })}
    ${renderWorkTimeProgressItem({ kind: 'overtime', label: '加班时长', duration: overtime, percent: overtimePercent })}
  `
}

function updateWorkTimeProgressItem(element, kind, duration, percent, label) {
  const item = element.querySelector?.(`[data-worktime-kind="${kind}"]`)
  if (!item) return false

  const durationEl = item.querySelector?.('.worktime-progress-duration')
  if (durationEl && durationEl.textContent !== duration) durationEl.textContent = duration

  const track = item.querySelector?.('.worktime-progress-track')
  if (track) {
    if (track.getAttribute?.('aria-valuenow') !== percent) track.setAttribute('aria-valuenow', percent)
    track.setAttribute('aria-label', `${label}进度：${duration}`)
  }

  const minutes = Math.min(WORKTIME_PROGRESS_TOTAL_MINUTES, parseDurationToMinutes(duration))
  item.querySelectorAll?.(`.worktime-progress-segment-${kind}`).forEach((segment, index) => {
    const segmentStart = index * WORKTIME_PROGRESS_SEGMENT_MINUTES
    const fillRatio = Math.min(1, Math.max(0, (minutes - segmentStart) / WORKTIME_PROGRESS_SEGMENT_MINUTES))
    segment.style.setProperty('--worktime-segment-fill', `${(fillRatio * 100).toFixed(2)}%`)
  })
  return true
}

function renderWorkTimeStatus(element, text) {
  if (!element) return
  const cacheKey = String(text || '')
  if (element.dataset?.worktimeStatusText === cacheKey) return
  const normal = getStatusValue(text, '正常')
  const overtime = getStatusValue(text, '加班')
  const normalPercent = getProgressPercent(normal).toFixed(2)
  const overtimePercent = getProgressPercent(overtime).toFixed(2)

  if (typeof element.querySelector !== 'function') {
    element.innerHTML = renderWorkTimeMarkup(normal, overtime, normalPercent, overtimePercent)
    if (element.dataset) element.dataset.worktimeStatusText = cacheKey
    return
  }

  if (!element.querySelector('[data-worktime-kind="normal"]') || !element.querySelector('[data-worktime-kind="overtime"]')) {
    element.innerHTML = renderWorkTimeMarkup(normal, overtime, normalPercent, overtimePercent)
    if (element.dataset) element.dataset.worktimeStatusText = cacheKey
    return
  }

  updateWorkTimeProgressItem(element, 'normal', normal, normalPercent, '正常工作')
  updateWorkTimeProgressItem(element, 'overtime', overtime, overtimePercent, '加班时长')
  if (element.dataset) element.dataset.worktimeStatusText = cacheKey
}

function renderActivityStatus(element, text) {
  if (!element) return
  const cacheKey = String(text || '')
  if (element.dataset?.activityStatusText === cacheKey) return
  const lastEnter = getStatusValue(text, '最后进入')
  const lastLeave = getStatusValue(text, '最后离开')
  element.innerHTML = `
    <span>最后进入：<strong>${escapeHtml(lastEnter)}</strong></span>
    <span>最后离开：<strong>${escapeHtml(lastLeave)}</strong></span>
  `
  if (element.dataset) element.dataset.activityStatusText = cacheKey
}

function getGuardianStatusDisplay(runState = {}) {
  if (runState.kind === 'camera-active') {
    return {
      title: '正在后台运行',
      description: 'Worklyte 会安静地关注你的办公节奏，需要时再提醒你。',
      meta: '摄像头模式',
      icon: GUARDIAN_STATUS_ICONS['camera-active']
    }
  }
  if (runState.kind === 'simplified-active') {
    return {
      title: '正在后台运行',
      description: 'Worklyte 会根据键盘和鼠标活动判断节奏，需要时再提醒你。',
      meta: '精简模式',
      icon: GUARDIAN_STATUS_ICONS['simplified-active']
    }
  }
  if (runState.kind === 'camera-needed') {
    return {
      title: '需要开启摄像头',
      description: '开启摄像头后，Worklyte 才能继续提供更准确的提醒。',
      meta: '摄像头模式',
      icon: GUARDIAN_STATUS_ICONS['camera-needed']
    }
  }
  if (runState.kind === 'paused') {
    return {
      title: '已暂停提醒',
      description: '当前不会打扰你，恢复后会继续关注办公节奏。',
      meta: '暂停中',
      icon: GUARDIAN_STATUS_ICONS.paused
    }
  }
  if (runState.kind === 'away') {
    return {
      title: '休息中',
      description: '现在像是离开了，回来后会继续帮你看节奏。',
      meta: '未在电脑前',
      icon: GUARDIAN_STATUS_ICONS.away
    }
  }
  return {
    title: runState.label || '正在后台运行',
    description: runState.description || 'Worklyte 会安静地关注你的办公节奏，需要时再提醒你。',
    meta: '状态会显示在悬浮球',
    icon: GUARDIAN_STATUS_ICONS.default
  }
}

function renderDrinkStatus(element, templateElement, text) {
  if (!element) return
  const cacheKey = String(text || '')
  if (element.dataset?.drinkStatusText === cacheKey) return
  const lines = String(text || '').split(/\n+/).map(line => line.trim()).filter(Boolean)
  const main = normalizePausedStatus(lines.find(line => !line.startsWith('模板：')) || '-')
  const template = lines.find(line => line.startsWith('模板：')) || '模板：-'

  element.textContent = stripStatusPrefix(main, ['未喝水', '无人'])
  if (templateElement) {
    templateElement.textContent = template.startsWith('喝水模板') ? template : `喝水${template}`
  }
  if (element.dataset) element.dataset.drinkStatusText = cacheKey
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
    const nextText = String(text ?? '')
    if (element.textContent !== nextText) element.textContent = nextText
    if (preWrap && element.style && element.style.whiteSpace !== 'pre-wrap') element.style.whiteSpace = 'pre-wrap'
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
      if (element.dataset?.[name] === undefined && !element.getAttribute?.(`data-${name}`)) return
      if (element.removeAttribute) element.removeAttribute(`data-${name}`)
      else if (element.dataset) delete element.dataset[name]
      return
    }
    const nextValue = String(value)
    if (element.dataset) {
      if (element.dataset[name] !== nextValue) element.dataset[name] = nextValue
    } else if (element.getAttribute?.(`data-${name}`) !== nextValue) {
      element.setAttribute?.(`data-${name}`, nextValue)
    }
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
    const tooltip = manualDndActive ? '恢复提醒' : '开启勿扰模式'
    const effectiveTooltip = delayActive ? '延后检测中，暂不可切换' : tooltip
    if (!elements.toggleModeBtn) return
    const iconMarkup = MODE_TOGGLE_ICONS[action]
    if (elements.toggleModeBtn.innerHTML !== iconMarkup) elements.toggleModeBtn.innerHTML = iconMarkup
    if (elements.toggleModeBtn.getAttribute?.('aria-label') !== effectiveTooltip) elements.toggleModeBtn.setAttribute?.('aria-label', effectiveTooltip)
    if (elements.toggleModeBtn.getAttribute?.('data-tooltip') !== effectiveTooltip) elements.toggleModeBtn.setAttribute?.('data-tooltip', effectiveTooltip)
    if (elements.toggleModeBtn.getAttribute?.('data-mode-action') !== action) elements.toggleModeBtn.setAttribute?.('data-mode-action', action)
    const disabledText = String(delayActive)
    if (elements.toggleModeBtn.getAttribute?.('aria-disabled') !== disabledText) elements.toggleModeBtn.setAttribute?.('aria-disabled', disabledText)
  }

  function updateGuardianStatus(runState = {}, { meta = '' } = {}) {
    const display = getGuardianStatusDisplay(runState)
    const title = display.title
    const description = display.description
    const tone = runState.tone || 'neutral'

    setText(elements.guardianStatusTitle, title)
    setText(elements.guardianStatusDescription, description)
    setText(elements.guardianStatusMeta, meta || display.meta)
    if (elements.guardianStatusIcon) {
      const iconMarkup = display.icon || GUARDIAN_STATUS_ICONS.default
      if (elements.guardianStatusIcon.innerHTML !== iconMarkup) elements.guardianStatusIcon.innerHTML = iconMarkup
    }
    setDataAttribute(elements.guardianStatus, 'tone', tone)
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
    updateGuardianStatus,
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

export function createStartupObserver({
  doc = globalThis.document,
  performance = globalThis.performance,
  detailsEl = null,
  timelineEl = null,
  now = () => Date.now()
} = {}) {
  const perfNow = () => performance?.now?.() || 0
  const originWallMs = now() - perfNow()
  const clock = {
    originWallMs,
    originPerfMs: perfNow(),
    steps: new Map(),
    timeline: []
  }

  function getPerfMs() {
    return performance?.now?.() || (now() - clock.originWallMs)
  }

  function getWallMs(perfMs = getPerfMs()) {
    return clock.originWallMs + perfMs
  }

  function formatTimestamp(wallMs) {
    if (!Number.isFinite(wallMs)) return '-'
    const date = new Date(wallMs)
    const pad = (value, size = 2) => String(value).padStart(size, '0')
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  }

  function formatDuration(ms) {
    if (!Number.isFinite(ms)) return '-'
    return `${Math.round(ms)}ms`
  }

  function appendText(parent, tagName, className, text) {
    const el = doc.createElement(tagName)
    el.className = className
    el.textContent = text
    parent.appendChild(el)
    return el
  }

  function render() {
    if (!detailsEl || !timelineEl || !doc?.createElement) return

    const detailRows = Array.from(clock.steps.values()).map(step => {
      const row = doc.createElement('div')
      row.className = 'startup-observation-row'
      appendText(row, 'span', 'startup-observation-label', step.label)

      const startText = formatTimestamp(step.startWallMs)
      const endText = step.endWallMs ? formatTimestamp(step.endWallMs) : '进行中'
      const durationText = step.endPerfMs ? formatDuration(step.endPerfMs - step.startPerfMs) : '进行中'
      const statusText = step.status && step.status !== 'ok' ? `，${step.status}` : ''
      appendText(row, 'span', 'startup-observation-time', `开始 ${startText} / 结束 ${endText} / 耗时 ${durationText}${statusText}`)
      return row
    })

    const timelineRows = clock.timeline.map(item => {
      const row = doc.createElement('li')
      const time = doc.createElement('time')
      time.textContent = `+${formatDuration(item.perfMs - clock.originPerfMs)}`
      row.appendChild(time)
      appendText(row, 'span', '', item.detail ? `${item.label}：${item.detail}` : item.label)
      return row
    })

    detailsEl.replaceChildren(...detailRows)
    timelineEl.replaceChildren(...timelineRows)
  }

  function recordStartupEvent(label, detail = '') {
    const perfMs = getPerfMs()
    clock.timeline.push({
      label,
      detail,
      perfMs,
      wallMs: getWallMs(perfMs)
    })
    render()
  }

  function startStartupStep(id, label) {
    if (clock.steps.has(id)) return
    const perfMs = getPerfMs()
    clock.steps.set(id, {
      id,
      label,
      startPerfMs: perfMs,
      startWallMs: getWallMs(perfMs),
      endPerfMs: null,
      endWallMs: null,
      status: 'running'
    })
    recordStartupEvent(`${label}开始`)
  }

  function isStartupStepEnded(id) {
    return Boolean(clock.steps.get(id)?.endPerfMs)
  }

  function endStartupStep(id, status = 'ok') {
    const step = clock.steps.get(id)
    if (!step || step.endPerfMs) return
    const perfMs = getPerfMs()
    step.endPerfMs = perfMs
    step.endWallMs = getWallMs(perfMs)
    step.status = status
    recordStartupEvent(`${step.label}结束`, `耗时 ${formatDuration(step.endPerfMs - step.startPerfMs)}`)
  }

  async function observeStartupStep(id, label, fn) {
    startStartupStep(id, label)
    try {
      const result = await fn()
      endStartupStep(id, 'ok')
      return result
    } catch (err) {
      endStartupStep(id, 'error')
      throw err
    }
  }

  return {
    clock,
    render,
    recordStartupEvent,
    startStartupStep,
    endStartupStep,
    isStartupStepEnded,
    observeStartupStep
  }
}

export default createStartupObserver

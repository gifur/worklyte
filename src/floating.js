import logger from './lib/logger.js'
import { formatDuration } from './lib/time-format.js'
import { buildFloatingHealthTip } from './lib/floating-health-tip.js'

const floatTipIconEl = document.getElementById('floatTipIcon')
const floatTipTitleEl = document.getElementById('floatTipTitle')
const floatTipMessageEl = document.getElementById('floatTipMessage')
const floatTipMetaEl = document.getElementById('floatTipMeta')
const blinkTimeEl = document.getElementById('blinkTime')
const sitTimeEl = document.getElementById('sitTime')
const workTimeEl = document.getElementById('workTime')
const drinkTimeEl = document.getElementById('drinkTime')
const overtimeEl = document.getElementById('overtime')
const floatModeEl = document.getElementById('floatMode')
const floatCard = document.getElementById('floatCard')

window.addEventListener('DOMContentLoaded', () => {
  logger.info('Floating window DOM loaded, window size:', window.innerWidth, window.innerHeight)
})

floatCard.addEventListener('dblclick', async (event) => {
  event.preventDefault()
  logger.info('Double-click detected, showing main window')
  await window.electronAPI.showMainWindow()
})

function getTipIcon(kind) {
  return {
    'camera-active': '守',
    'simplified-active': '简',
    'camera-needed': '摄',
    overtime: '休',
    sit: '起',
    blink: '眼',
    drink: '水',
    paused: '停',
    away: '离',
    steady: '好'
  }[kind] || '提'
}

function renderHealthTip(tip) {
  if (!tip) return
  if (floatTipIconEl) floatTipIconEl.textContent = getTipIcon(tip.kind)
  if (floatTipTitleEl) floatTipTitleEl.textContent = tip.title
  if (floatTipMessageEl) floatTipMessageEl.textContent = tip.message
  if (floatTipMetaEl) floatTipMetaEl.textContent = tip.meta || ''
  floatCard.dataset.tone = tip.tone || 'neutral'
  floatCard.dataset.kind = tip.kind || 'steady'
}

window.electronAPI.onFloatingData((payload) => {
  const { blinkSeconds, sittingMinutes, drinkMinutes, workTime, overtime, mode, modeLabel, present, personalTimersPaused, runState } = payload
  const personalValue = value => personalTimersPaused ? '暂停' : value
  renderHealthTip(buildFloatingHealthTip(payload))
  blinkTimeEl.textContent = personalValue(formatDuration(blinkSeconds, 's'))
  sitTimeEl.textContent = personalValue(formatDuration(sittingMinutes, 'm'))
  workTimeEl.textContent = formatDuration(workTime, 'm')
  drinkTimeEl.textContent = personalValue(formatDuration(drinkMinutes, 'm'))
  overtimeEl.textContent = formatDuration(overtime, 'm')
  const modeText = modeLabel || (mode === 'dnd' ? '勿扰' : '检测')
  const presenceText = present ? '有人' : '无人'
  const stateText = runState?.label || modeText
  floatModeEl.textContent = `${stateText} · ${presenceText}`
})

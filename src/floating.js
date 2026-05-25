import logger from './lib/logger.js'
import { formatDuration } from './lib/time-format.js'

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

window.electronAPI.onFloatingData(({ blinkSeconds, sittingMinutes, drinkMinutes, workTime, overtime, mode }) => {
  blinkTimeEl.textContent = formatDuration(blinkSeconds, 's')
  sitTimeEl.textContent = formatDuration(sittingMinutes, 'm')
  workTimeEl.textContent = formatDuration(workTime, 'm')
  drinkTimeEl.textContent = formatDuration(drinkMinutes, 'm')
  overtimeEl.textContent = formatDuration(overtime, 'm')
  floatModeEl.textContent = `模式：${mode === 'dnd' ? '勿扰' : '检测'}`
})

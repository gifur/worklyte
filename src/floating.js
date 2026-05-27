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

window.electronAPI.onFloatingData(({ blinkSeconds, sittingMinutes, drinkMinutes, workTime, overtime, mode, modeLabel, present, personalTimersPaused }) => {
  const personalValue = value => personalTimersPaused ? '暂停' : value
  blinkTimeEl.textContent = personalValue(formatDuration(blinkSeconds, 's'))
  sitTimeEl.textContent = personalValue(formatDuration(sittingMinutes, 'm'))
  workTimeEl.textContent = formatDuration(workTime, 'm')
  drinkTimeEl.textContent = personalValue(formatDuration(drinkMinutes, 'm'))
  overtimeEl.textContent = formatDuration(overtime, 'm')
  const modeText = modeLabel || (mode === 'dnd' ? '勿扰' : '检测')
  const presenceText = present ? '有人' : '无人'
  floatModeEl.textContent = `${modeText} · ${presenceText}`
})

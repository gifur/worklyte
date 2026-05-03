const blinkTimeEl = document.getElementById('blinkTime')
const sitTimeEl = document.getElementById('sitTime')
const workTimeEl = document.getElementById('workTime')
const overtimeEl = document.getElementById('overtime')
const floatModeEl = document.getElementById('floatMode')

function formatTime(value, unit) {
  return value == null || value === '' ? '—' : `${value}${unit}`
}

window.electronAPI.onFloatingData(({ blinkSeconds, sittingMinutes, workTime, overtime, mode }) => {
  blinkTimeEl.textContent = formatTime(typeof blinkSeconds === 'number' ? blinkSeconds.toFixed(1) : blinkSeconds, 's')
  sitTimeEl.textContent = formatTime(typeof sittingMinutes === 'number' ? sittingMinutes.toFixed(1) : sittingMinutes, 'm')
  workTimeEl.textContent = formatTime(typeof workTime === 'number' ? workTime.toFixed(1) : workTime, 'm')
  overtimeEl.textContent = formatTime(typeof overtime === 'number' ? overtime.toFixed(1) : overtime, 'm')
  floatModeEl.textContent = `模式：${mode === 'dnd' ? '勿扰' : '检测'}`
})

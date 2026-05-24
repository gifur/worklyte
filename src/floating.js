const blinkTimeEl = document.getElementById('blinkTime')
const sitTimeEl = document.getElementById('sitTime')
const workTimeEl = document.getElementById('workTime')
const drinkTimeEl = document.getElementById('drinkTime')
const overtimeEl = document.getElementById('overtime')
const floatModeEl = document.getElementById('floatMode')
const floatCard = document.getElementById('floatCard')

// Logger shim: use exposed electron logger when available, fallback to console
const _log = (typeof window !== 'undefined' && window.logger) ? window.logger : console

function formatDuration(value, unit) {
  if (value == null || value === '' || Number.isNaN(Number(value))) return '—'
  const seconds = unit === 'm'
    ? Number(value) * 60
    : unit === 'h'
      ? Number(value) * 3600
      : Number(value)
  const totalSeconds = Math.max(0, Math.round(seconds))

  if (totalSeconds < 60) {
    return formatSeconds(totalSeconds)
  }

  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const secondsRemainder = totalSeconds % 60

  const parts = []
  if (days) parts.push(`${days}天`)
  if (days || hours) {
    if (hours) parts.push(`${hours}时`)
  }
  if (days || hours || minutes) {
    if (minutes) parts.push(`${minutes}分`)
  }
  if (secondsRemainder || parts.length === 0) {
    if (secondsRemainder) parts.push(formatSeconds(secondsRemainder))
  }

  return parts.join('')
}

function formatSeconds(secondsValue) {
  return `${Math.round(secondsValue)}秒`
}

window.addEventListener('DOMContentLoaded', () => {
  _log.info && _log.info('Floating window DOM loaded, window size:', window.innerWidth, window.innerHeight)
})

floatCard.addEventListener('dblclick', async (event) => {
  event.preventDefault()
  _log.info && _log.info('Double-click detected, showing main window')
  await window.electronAPI.showMainWindow()
})

window.electronAPI.onFloatingData(({ blinkSeconds, sittingMinutes, drinkMinutes, workTime, overtime, mode }) => {
  //console.log('Received floating data:', { blinkSeconds, sittingMinutes, drinkMinutes, workTime, overtime, mode })
  blinkTimeEl.textContent = formatDuration(blinkSeconds, 's')
  sitTimeEl.textContent = formatDuration(sittingMinutes, 'm')
  workTimeEl.textContent = formatDuration(workTime, 'm')
  drinkTimeEl.textContent = formatDuration(drinkMinutes, 'm')
  overtimeEl.textContent = formatDuration(overtime, 'm')
  floatModeEl.textContent = `模式：${mode === 'dnd' ? '勿扰' : '检测'}`
})

const blinkTimeEl = document.getElementById('blinkTime')
const sitTimeEl = document.getElementById('sitTime')
const workTimeEl = document.getElementById('workTime')
const overtimeEl = document.getElementById('overtime')
const floatModeEl = document.getElementById('floatMode')
const floatCard = document.getElementById('floatCard')
const floatContextMenu = document.getElementById('floatContextMenu')
const menuToggle = document.getElementById('menuToggle')
const colorPicker = document.getElementById('colorPicker')
const opacitySlider = document.getElementById('opacitySlider')
const opacityLabel = document.getElementById('opacityLabel')
const closeFloatBtn = document.getElementById('closeFloatBtn')
const colorSwatches = Array.from(document.querySelectorAll('.color-swatch'))

const DEFAULT_OPACITY = 0.9
const DEFAULT_BG_COLOR = '#111827'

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

function parseStoredOpacity() {
  const saved = localStorage.getItem('floatOpacity')
  const value = Number(saved)
  return Number.isFinite(value) && value > 0 ? Math.min(1, Math.max(0.3, value)) : DEFAULT_OPACITY
}

function parseStoredBgColor() {
  return localStorage.getItem('floatBackgroundColor') || DEFAULT_BG_COLOR
}

function rgbaFromHex(hex, alpha) {
  const result = /^#?([a-f\d]{6})$/i.exec(hex)
  if (!result) return `rgba(17, 24, 39, ${alpha})`
  const int = parseInt(result[1], 16)
  const r = (int >> 16) & 255
  const g = (int >> 8) & 255
  const b = int & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function updateFloatStyle(opacity, backgroundColor) {
  const colorValue = rgbaFromHex(backgroundColor, opacity)
  floatCard.style.setProperty('--float-bg', colorValue)
  opacitySlider.value = Math.round(opacity * 100)
  opacityLabel.textContent = `${Math.round(opacity * 100)}%`
  if (colorPicker) {
    colorPicker.value = backgroundColor
  }
  console.info('Float style updated:', { opacity, backgroundColor, colorValue })
}

function closeContextMenu() {
  if (!floatContextMenu.hidden) {
    floatContextMenu.hidden = true
  }
}

function showContextMenu(x, y) {
  floatContextMenu.hidden = false
  const rect = floatCard.getBoundingClientRect()
  const left = Math.min(Math.max(8, x), rect.width - 232)
  const top = Math.min(Math.max(8, y), rect.height - 260)
  floatContextMenu.style.left = `${left}px`
  floatContextMenu.style.top = `${top}px`
}

window.addEventListener('DOMContentLoaded', () => {
  const currentOpacity = parseStoredOpacity()
  const currentBgColor = parseStoredBgColor()
  updateFloatStyle(currentOpacity, currentBgColor)
  if (opacitySlider) {
    opacitySlider.value = Math.round(currentOpacity * 100)
    opacityLabel.textContent = `${Math.round(currentOpacity * 100)}%`
  }
})

floatCard.addEventListener('dblclick', async (event) => {
  event.preventDefault()
  await window.electronAPI.showMainWindow()
})

floatCard.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  event.stopPropagation()
  showContextMenu(event.offsetX, event.offsetY)
})

menuToggle.addEventListener('click', (event) => {
  event.preventDefault()
  event.stopPropagation()
  if (floatContextMenu.hidden) {
    showContextMenu(event.offsetX, event.offsetY)
  } else {
    closeContextMenu()
  }
})

window.addEventListener('click', (event) => {
  if (!floatContextMenu.contains(event.target) && event.target !== menuToggle) {
    closeContextMenu()
  }
})

closeFloatBtn.addEventListener('click', async () => {
  await window.electronAPI.closeFloatingWindow()
  closeContextMenu()
})

opacitySlider.addEventListener('pointerdown', (event) => {
  event.stopPropagation()
})
opacitySlider.addEventListener('input', (event) => {
  const opacity = Number(event.target.value) / 100
  const bgColor = parseStoredBgColor()
  localStorage.setItem('floatOpacity', opacity.toString())
  updateFloatStyle(opacity, bgColor)
})

if (colorPicker) {
  colorPicker.addEventListener('pointerdown', (event) => {
    event.stopPropagation()
  })
  colorPicker.addEventListener('input', (event) => {
    const color = event.target.value
    const opacity = parseStoredOpacity()
    localStorage.setItem('floatBackgroundColor', color)
    updateFloatStyle(opacity, color)
  })
}

colorSwatches.forEach((button) => {
  button.addEventListener('pointerdown', (event) => {
    event.stopPropagation()
  })
  button.addEventListener('click', (event) => {
    const color = event.currentTarget.dataset.color
    const opacity = parseStoredOpacity()
    localStorage.setItem('floatBackgroundColor', color)
    updateFloatStyle(opacity, color)
  })
})

window.electronAPI.onFloatingData(({ blinkSeconds, sittingMinutes, workTime, overtime, mode }) => {
  blinkTimeEl.textContent = formatDuration(blinkSeconds, 's')
  sitTimeEl.textContent = formatDuration(sittingMinutes, 'm')
  workTimeEl.textContent = formatDuration(workTime, 'm')
  overtimeEl.textContent = formatDuration(overtime, 'm')
  floatModeEl.textContent = `模式：${mode === 'dnd' ? '勿扰' : '检测'}`
})

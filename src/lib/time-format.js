export function formatDuration(value, unit) {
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

export function formatSeconds(secondsValue) {
  return `${Math.round(secondsValue)}秒`
}

export function formatLocalDateTime(value) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  const pad = number => String(number).padStart(2, '0')
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  ].join(' ')
}

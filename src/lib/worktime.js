export function parseTimeToMinutes(timeString) {
  if (!timeString || typeof timeString !== 'string') return null
  const parts = timeString.split(':')
  if (parts.length !== 2) return null
  const [hour, minute] = parts.map(value => Number(value))
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return hour * 60 + minute
}

export function getWorkTimeRanges(settings = {}, defaults = {}) {
  const morningStart = parseTimeToMinutes(settings.workTimeMorningStart ?? defaults.workTimeMorningStart)
  const morningEnd = parseTimeToMinutes(settings.workTimeMorningEnd ?? defaults.workTimeMorningEnd)
  const afternoonStart = parseTimeToMinutes(settings.workTimeAfternoonStart ?? defaults.workTimeAfternoonStart)
  const afternoonEnd = parseTimeToMinutes(settings.workTimeAfternoonEnd ?? defaults.workTimeAfternoonEnd)
  const ranges = []

  if (morningStart !== null && morningEnd !== null && morningStart < morningEnd) {
    ranges.push([morningStart, morningEnd])
  }
  if (afternoonStart !== null && afternoonEnd !== null && afternoonStart < afternoonEnd) {
    ranges.push([afternoonStart, afternoonEnd])
  }
  if (ranges.length === 0) {
    ranges.push([540, 720], [840, 1050])
  }

  return ranges
}

export function isWithinWorkTime(date, ranges) {
  const now = new Date(date)
  const time = now.getHours() * 60 + now.getMinutes()
  return ranges.some(([start, end]) => time >= start && time < end)
}

export function isWorkTimeAt(date, settings = {}, defaults = {}) {
  return isWithinWorkTime(date, getWorkTimeRanges(settings, defaults))
}

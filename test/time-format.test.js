import { describe, expect, it } from 'vitest'
import { formatDuration, formatLocalDateTime, formatSeconds } from '../src/lib/time-format.js'

describe('time formatting', () => {
  it('formats missing values as a placeholder', () => {
    expect(formatDuration(null, 's')).toBe('—')
    expect(formatDuration('', 'm')).toBe('—')
    expect(formatDuration(Number.NaN, 'm')).toBe('—')
  })

  it('formats seconds, minutes, hours, and days', () => {
    expect(formatSeconds(8.4)).toBe('8秒')
    expect(formatDuration(75, 's')).toBe('1分15秒')
    expect(formatDuration(90, 'm')).toBe('1时30分')
    expect(formatDuration(26, 'h')).toBe('1天2时')
  })

  it('formats local date time without exposing UTC ISO notation', () => {
    const formatted = formatLocalDateTime(new Date(2026, 5, 8, 19, 57, 53))

    expect(formatted).toBe('2026-06-08 19:57:53')
    expect(formatted).not.toContain('T')
    expect(formatted).not.toContain('Z')
  })

  it('converts stored ISO timestamps through local date accessors', () => {
    const value = '2026-06-08T11:57:53.085Z'
    const date = new Date(value)
    const pad = number => String(number).padStart(2, '0')
    const expected = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`

    expect(formatLocalDateTime(value)).toBe(expected)
  })
})

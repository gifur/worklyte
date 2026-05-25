import { describe, it, expect } from 'vitest'
import { formatDuration, formatSeconds } from '../src/lib/time-format.js'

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
})

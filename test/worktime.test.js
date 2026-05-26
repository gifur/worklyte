import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/lib/default-settings.js'
import {
  getWorkTimeRanges,
  isWithinWorkTime,
  isWorkTimeAt,
  parseTimeToMinutes
} from '../src/lib/worktime.js'

describe('work time utilities', () => {
  it('parses valid HH:mm values and rejects invalid values', () => {
    expect(parseTimeToMinutes('09:30')).toBe(570)
    expect(parseTimeToMinutes('00:00')).toBe(0)
    expect(parseTimeToMinutes('23:59')).toBe(1439)

    expect(parseTimeToMinutes('24:00')).toBeNull()
    expect(parseTimeToMinutes('09:60')).toBeNull()
    expect(parseTimeToMinutes('09')).toBeNull()
    expect(parseTimeToMinutes(null)).toBeNull()
  })

  it('builds valid work ranges from settings', () => {
    expect(getWorkTimeRanges(DEFAULT_SETTINGS, DEFAULT_SETTINGS)).toEqual([
      [540, 720],
      [840, 1050]
    ])
  })

  it('falls back to default ranges when configured ranges are invalid', () => {
    const ranges = getWorkTimeRanges({
      workTimeMorningStart: '12:00',
      workTimeMorningEnd: '09:00',
      workTimeAfternoonStart: 'bad',
      workTimeAfternoonEnd: '17:30'
    }, DEFAULT_SETTINGS)

    expect(ranges).toEqual([
      [540, 720],
      [840, 1050]
    ])
  })

  it('treats range start as inclusive and range end as exclusive', () => {
    const ranges = [[540, 720]]

    expect(isWithinWorkTime(new Date('2026-05-25T09:00:00'), ranges)).toBe(true)
    expect(isWithinWorkTime(new Date('2026-05-25T11:59:00'), ranges)).toBe(true)
    expect(isWithinWorkTime(new Date('2026-05-25T12:00:00'), ranges)).toBe(false)
  })

  it('evaluates work time for custom settings', () => {
    const settings = {
      workTimeMorningStart: '10:00',
      workTimeMorningEnd: '11:00',
      workTimeAfternoonStart: '15:00',
      workTimeAfternoonEnd: '16:00'
    }

    expect(isWorkTimeAt(new Date('2026-05-25T10:30:00'), settings, DEFAULT_SETTINGS)).toBe(true)
    expect(isWorkTimeAt(new Date('2026-05-25T14:30:00'), settings, DEFAULT_SETTINGS)).toBe(false)
    expect(isWorkTimeAt(new Date('2026-05-25T15:30:00'), settings, DEFAULT_SETTINGS)).toBe(true)
  })
})

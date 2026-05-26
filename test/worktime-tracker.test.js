import { describe, expect, it } from 'vitest'
import { createWorktimeTracker } from '../src/lib/worktime-tracker.js'

describe('worktime tracker', () => {
  it('hydrates and exposes daily totals', () => {
    const tracker = createWorktimeTracker({ now: () => 1000, initialDate: 'Tue May 26 2026' })
    tracker.hydrate({ work: 10, overtime: 2, date: 'Mon May 25 2026' })
    expect(tracker.getSnapshot()).toEqual({
      dailyWorkTime: 10,
      dailyOvertime: 2,
      lastDate: 'Mon May 25 2026'
    })
  })

  it('tracks elapsed minutes between checks', () => {
    const tracker = createWorktimeTracker({ now: () => 0 })
    expect(tracker.consumeElapsedMinutes(120000)).toBe(2)
    expect(tracker.consumeElapsedMinutes(180000)).toBe(1)
  })

  it('adds work and overtime independently', () => {
    const tracker = createWorktimeTracker()
    expect(tracker.addWork(1.5)).toBe(1.5)
    expect(tracker.addOvertime(2)).toBe(2)
    expect(tracker.getSnapshot()).toMatchObject({
      dailyWorkTime: 1.5,
      dailyOvertime: 2
    })
  })

  it('resets totals and moves to a new date', () => {
    const tracker = createWorktimeTracker({ initialDate: 'old' })
    tracker.addWork(5)
    tracker.addOvertime(3)
    tracker.resetTotals('new')
    expect(tracker.getSnapshot()).toEqual({
      dailyWorkTime: 0,
      dailyOvertime: 0,
      lastDate: 'new'
    })
  })
})

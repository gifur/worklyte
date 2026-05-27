import { describe, expect, it } from 'vitest'
import { createMotionActivityTracker } from '../src/lib/motion-activity-tracker.js'

describe('motion activity tracker', () => {
  it('reports active after a large landmark movement', () => {
    const tracker = createMotionActivityTracker({ activeThreshold: 0.05, activeHoldMs: 5000 })
    tracker.update([{ x: 0.1, y: 0.1 }], { now: 1000, indices: [] })
    const snapshot = tracker.update([{ x: 0.3, y: 0.1 }], { now: 1100, indices: [] })

    expect(snapshot.level).toBe('active')
    expect(snapshot.activeUntil).toBe(6100)
  })

  it('reports quiet after a long stable period', () => {
    const tracker = createMotionActivityTracker({ activeThreshold: 0.05, quietAfterMs: 1000 })
    tracker.update([{ x: 0.1, y: 0.1 }], { now: 1000, indices: [] })
    const snapshot = tracker.getSnapshot(2200)

    expect(snapshot.level).toBe('quiet')
    expect(snapshot.quiet).toBe(true)
  })

  it('normalizes pixel coordinates when a frame size is provided', () => {
    const tracker = createMotionActivityTracker({ activeThreshold: 0.05, activeHoldMs: 5000 })
    tracker.update([{ x: 100, y: 100 }], { now: 1000, frame: { width: 1000, height: 1000 }, indices: [] })
    const snapshot = tracker.update([{ x: 110, y: 100 }], { now: 1100, frame: { width: 1000, height: 1000 }, indices: [] })

    expect(snapshot.level).toBe('normal')
    expect(snapshot.score).toBeCloseTo(0.01)
  })
})

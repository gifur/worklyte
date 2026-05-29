import { describe, expect, it } from 'vitest'
import { createSittingStateStabilizer } from '../src/lib/sitting-state-stabilizer.js'

describe('sitting-state-stabilizer', () => {
  it('requires a stable sitting signal before committing sitting', () => {
    const stabilizer = createSittingStateStabilizer({ confirmMs: 3000, releaseMs: 5000 })

    expect(stabilizer.update(true, 1000).committed).toBe(false)
    expect(stabilizer.update(true, 3999).committed).toBe(false)

    const result = stabilizer.update(true, 4000)
    expect(result.committed).toBe(true)
    expect(result.nextSitting).toBe(true)
  })

  it('requires a stable release signal before committing not sitting', () => {
    const stabilizer = createSittingStateStabilizer({ confirmMs: 0, releaseMs: 5000 })
    stabilizer.update(true, 1000)

    expect(stabilizer.update(false, 2000).committed).toBe(false)
    expect(stabilizer.update(false, 6999).committed).toBe(false)

    const result = stabilizer.update(false, 7000)
    expect(result.committed).toBe(true)
    expect(result.nextSitting).toBe(false)
  })

  it('cancels pending transitions when the raw signal returns to the current state', () => {
    const stabilizer = createSittingStateStabilizer({ confirmMs: 3000, releaseMs: 5000 })

    stabilizer.update(true, 1000)
    const cancelled = stabilizer.update(false, 2000)
    expect(cancelled.pendingSitting).toBeNull()
    expect(cancelled.current).toBe(false)

    const restarted = stabilizer.update(true, 3000)
    expect(restarted.pendingSitting).toBe(true)
    expect(restarted.elapsedMs).toBe(0)
  })
})

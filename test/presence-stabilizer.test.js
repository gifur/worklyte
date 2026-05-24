import { describe, it, expect, beforeEach } from 'vitest'
import { createPresenceStabilizer } from '../src/lib/presence-stabilizer.js'

describe('presence stabilizer', () => {
  let stabilizer
  let currentPresence
  let now

  beforeEach(() => {
    stabilizer = createPresenceStabilizer({ presentDelayMs: 3000, absentDelayMs: 5000 })
    currentPresence = false
    now = 0
  })

  it('commits presence only after the configured delay', () => {
    let result = stabilizer.update(true, currentPresence, now)
    expect(result.committed).toBe(false)
    expect(result.nextPresence).toBe(false)

    now += 2999
    result = stabilizer.update(true, currentPresence, now)
    expect(result.committed).toBe(false)
    expect(result.nextPresence).toBe(false)

    now += 1
    result = stabilizer.update(true, currentPresence, now)
    expect(result.committed).toBe(true)
    expect(result.nextPresence).toBe(true)
    currentPresence = result.nextPresence
  })

  it('commits absence only after the configured delay', () => {
    currentPresence = true

    let result = stabilizer.update(false, currentPresence, now)
    expect(result.committed).toBe(false)
    expect(result.nextPresence).toBe(true)

    now += 4999
    result = stabilizer.update(false, currentPresence, now)
    expect(result.committed).toBe(false)
    expect(result.nextPresence).toBe(true)

    now += 1
    result = stabilizer.update(false, currentPresence, now)
    expect(result.committed).toBe(true)
    expect(result.nextPresence).toBe(false)
  })
})

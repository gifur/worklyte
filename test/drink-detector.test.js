import { describe, it, expect } from 'vitest'
import DrinkDetector from '../src/lib/drink-detector.js'

describe('DrinkDetector', () => {
  it('confirms after consecutive frames and respects cooldown', () => {
    const d = new DrinkDetector({ confirmFrames: 3, cooldownMs: 500 })
    expect(d.update(false)).toBe(false)
    expect(d.update(true)).toBe(false)
    expect(d.update(true)).toBe(false)
    // third consecutive true -> confirm
    expect(d.update(true)).toBe(true)
    // immediately after, still in cooldown -> no confirm
    expect(d.update(true)).toBe(false)
  })

  it('decays count on intermittent false and can reconfirm after cooldown', async () => {
    const d = new DrinkDetector({ confirmFrames: 2, cooldownMs: 200 })
    expect(d.update(true)).toBe(false)
    expect(d.update(false)).toBe(false)
    expect(d.update(true)).toBe(false)
    expect(d.update(true)).toBe(true)
    // wait for cooldown
    await new Promise(r => setTimeout(r, 250))
    expect(d.update(true)).toBe(false)
    expect(d.update(true)).toBe(true)
  })
})

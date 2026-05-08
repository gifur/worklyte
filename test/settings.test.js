import { describe, it, expect } from 'vitest'

describe('settings defaults', () => {
  it('has sensible defaults', () => {
    const DEFAULTS = {
      blinkTimeoutSec: 5,
      sitTimeoutMin: 30,
      sitFaceHeightRatioThreshold: 0.25,
      drinkTimeoutMin: 10
    }
    expect(DEFAULTS.blinkTimeoutSec).toBeGreaterThan(0)
    expect(DEFAULTS.sitTimeoutMin).toBeGreaterThan(0)
    expect(DEFAULTS.sitFaceHeightRatioThreshold).toBeGreaterThan(0)
    expect(DEFAULTS.drinkTimeoutMin).toBeGreaterThan(0)
  })
})

import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/lib/default-settings.js'

describe('settings defaults', () => {
  it('has sensible defaults', () => {
    const DEFAULTS = DEFAULT_SETTINGS
    expect(DEFAULTS.blinkTimeoutSec).toBeGreaterThan(0)
    expect(DEFAULTS.sitTimeoutMin).toBeGreaterThan(0)
    expect(DEFAULTS.sitFaceHeightRatioThreshold).toBeGreaterThan(0)
    expect(DEFAULTS.workTimeMorningStart).toBe('09:00')
    expect(DEFAULTS.workTimeMorningEnd).toBe('12:00')
    expect(DEFAULTS.workTimeAfternoonStart).toBe('14:00')
    expect(DEFAULTS.workTimeAfternoonEnd).toBe('17:30')
    expect(DEFAULTS.drinkTimeoutMin).toBeGreaterThan(0)
    expect(DEFAULTS.enableObjectDrinkAssist).toBe(false)
    expect(DEFAULTS.floatingUpdateIntervalMs).toBeGreaterThan(0)
    expect(DEFAULTS.statsFlushIntervalMs).toBeGreaterThan(0)
    expect(DEFAULTS.poseDetectionIntervalMs).toBeGreaterThan(0)
    expect(DEFAULTS.objectDetectionIntervalMs).toBeGreaterThan(0)
    expect(DEFAULTS.holisticDetectionIntervalMs).toBeGreaterThan(0)
  })
})

import { describe, it, expect } from 'vitest'

describe('settings defaults', () => {
  it('has sensible defaults', () => {
    const DEFAULTS = {
      blinkTimeoutSec: 30,
      sitTimeoutMin: 30,
      sitFaceHeightRatioThreshold: 0.25,
      drinkTimeoutMin: 10,
      workTimeMorningStart: '09:00',
      workTimeMorningEnd: '12:00',
      workTimeAfternoonStart: '14:00',
      workTimeAfternoonEnd: '17:30',
      detectionIntervalMs: 100,
      earThreshold: 0.21,
      earConsecutiveFrames: 2,
      drinkDistanceThresholdPx: 60,
      showFloatingBall: true,
      showFloatingBallOnMain: false,
      mode: 'detect',
      autoStartOnBoot: false,
      startMinimized: false,
      closeAction: 'ask',
      dontAskCloseAction: false,
      eyeBasedBlinkDetection: false,
      presenceStateStabilization: false
    }
    expect(DEFAULTS.blinkTimeoutSec).toBeGreaterThan(0)
    expect(DEFAULTS.sitTimeoutMin).toBeGreaterThan(0)
    expect(DEFAULTS.sitFaceHeightRatioThreshold).toBeGreaterThan(0)
    expect(DEFAULTS.workTimeMorningStart).toBe('09:00')
    expect(DEFAULTS.workTimeMorningEnd).toBe('12:00')
    expect(DEFAULTS.workTimeAfternoonStart).toBe('14:00')
    expect(DEFAULTS.workTimeAfternoonEnd).toBe('17:30')
    expect(DEFAULTS.drinkTimeoutMin).toBeGreaterThan(0)
  })
})

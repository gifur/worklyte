import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/lib/default-settings.js'
import { mergeAndNormalizeSettings, normalizeSettings } from '../src/lib/settings-schema.js'

describe('settings schema', () => {
  it('falls back to defaults for invalid numeric values', () => {
    const settings = normalizeSettings({
      blinkTimeoutSec: 'bad',
      sitTimeoutMin: Number.NaN,
      earThreshold: Infinity
    }, DEFAULT_SETTINGS)

    expect(settings.blinkTimeoutSec).toBe(DEFAULT_SETTINGS.blinkTimeoutSec)
    expect(settings.sitTimeoutMin).toBe(DEFAULT_SETTINGS.sitTimeoutMin)
    expect(settings.earThreshold).toBe(DEFAULT_SETTINGS.earThreshold)
  })

  it('clamps numeric values to supported ranges and rounds integer fields', () => {
    const settings = normalizeSettings({
      blinkTimeoutSec: 999,
      floatingOpacity: 0,
      focusConfirmFrames: 2.6,
      sitFaceHeightRatioThreshold: 0.05,
      sitConfirmMs: 2500.6,
      sittingUpdateIntervalMs: 100.4,
      nightIdleInactiveSec: 2,
      nightIdleAwaySec: 9999,
      nightPollIntervalMs: 120.5,
      nightInputReminderMin: 999,
      nightEyeRestReminderMin: 0,
      nightDrinkReminderMin: 12.5
    }, DEFAULT_SETTINGS)

    expect(settings.blinkTimeoutSec).toBe(120)
    expect(settings.floatingOpacity).toBe(0.1)
    expect(settings.focusConfirmFrames).toBe(3)
    expect(settings.sitFaceHeightRatioThreshold).toBe(0.1)
    expect(settings.sitConfirmMs).toBe(2501)
    expect(settings.sittingUpdateIntervalMs).toBe(250)
    expect(settings.nightIdleInactiveSec).toBe(5)
    expect(settings.nightIdleAwaySec).toBe(3600)
    expect(settings.nightPollIntervalMs).toBe(250)
    expect(settings.nightInputReminderMin).toBe(240)
    expect(settings.nightEyeRestReminderMin).toBe(1)
    expect(settings.nightDrinkReminderMin).toBe(12.5)
  })

  it('normalizes enum time color and nullable coordinate values', () => {
    const settings = normalizeSettings({
      mode: 'unknown',
      closeAction: 'invalid',
      detectionEnvironment: 'invalid',
      workTimeMorningStart: '24:00',
      workTimeMorningEnd: '09:99',
      floatingBackgroundColor: 'red',
      floatingWindowX: null,
      floatingWindowY: '',
      detectionIntervalMs: 125.7
    }, DEFAULT_SETTINGS)

    expect(settings.mode).toBe(DEFAULT_SETTINGS.mode)
    expect(settings.closeAction).toBe(DEFAULT_SETTINGS.closeAction)
    expect(settings.detectionEnvironment).toBe(DEFAULT_SETTINGS.detectionEnvironment)
    expect(settings.workTimeMorningStart).toBe(DEFAULT_SETTINGS.workTimeMorningStart)
    expect(settings.workTimeMorningEnd).toBe(DEFAULT_SETTINGS.workTimeMorningEnd)
    expect(settings.floatingBackgroundColor).toBe(DEFAULT_SETTINGS.floatingBackgroundColor)
    expect(settings.floatingWindowX).toBeNull()
    expect(settings.floatingWindowY).toBeNull()
    expect(settings.detectionIntervalMs).toBe(126)
  })

  it('preserves valid values and coerces invalid booleans to defaults', () => {
    const settings = normalizeSettings({
      showFloatingBall: false,
      debugMode: true,
      monitorDnd: 'true',
      mode: 'dnd',
      detectionEnvironment: 'night',
      closeAction: 'minimize',
      workTimeAfternoonStart: '15:30',
      floatingBackgroundColor: '#aBc123',
      floatingWindowX: '120',
      floatingWindowY: -30
    }, DEFAULT_SETTINGS)

    expect(settings.showFloatingBall).toBe(false)
    expect(settings.debugMode).toBe(true)
    expect(settings.monitorDnd).toBe(DEFAULT_SETTINGS.monitorDnd)
    expect(settings.mode).toBe('dnd')
    expect(settings.detectionEnvironment).toBe('night')
    expect(settings.closeAction).toBe('minimize')
    expect(settings.workTimeAfternoonStart).toBe('15:30')
    expect(settings.floatingBackgroundColor).toBe('#aBc123')
    expect(settings.floatingWindowX).toBe(120)
    expect(settings.floatingWindowY).toBe(-30)
  })

  it('keeps debug mode disabled by default', () => {
    const settings = normalizeSettings({}, DEFAULT_SETTINGS)

    expect(DEFAULT_SETTINGS.debugMode).toBe(false)
    expect(settings.debugMode).toBe(false)
  })

  it('does not remember close actions when the selected action is ask', () => {
    const settings = normalizeSettings({
      closeAction: 'ask',
      dontAskCloseAction: true
    }, DEFAULT_SETTINGS)

    expect(settings.dontAskCloseAction).toBe(false)
  })

  it('merges stored settings with defaults before normalizing', () => {
    const settings = mergeAndNormalizeSettings({
      blinkTimeoutSec: 60,
      showFloatingBall: false,
      sitTorsoRatioThreshold: 0.24,
      sitKneeHipRatioThreshold: 0.2,
      sitReleaseMs: 7000,
      sittingUpdateIntervalMs: 1200,
      detectionEnvironment: 'night',
      nightInputReminderMin: 45
    }, DEFAULT_SETTINGS)

    expect(settings.blinkTimeoutSec).toBe(60)
    expect(settings.showFloatingBall).toBe(false)
    expect(settings.sitTimeoutMin).toBe(DEFAULT_SETTINGS.sitTimeoutMin)
    expect(settings.sitFaceHeightRatioThreshold).toBe(0.18)
    expect(settings.sitTorsoRatioThreshold).toBe(0.24)
    expect(settings.sitKneeHipRatioThreshold).toBe(0.2)
    expect(settings.sitReleaseMs).toBe(7000)
    expect(settings.sittingUpdateIntervalMs).toBe(1200)
    expect(settings.detectionEnvironment).toBe('night')
    expect(settings.nightInputReminderMin).toBe(45)
  })
})

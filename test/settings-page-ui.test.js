import { describe, expect, it, vi } from 'vitest'
import { createSettingsPage } from '../src/ui/settings-page.js'

function input(value = '', checked = false) {
  return { value, checked }
}

function createForm(elements) {
  return {
    elements,
    listeners: {},
    addEventListener(event, handler) {
      this.listeners[event] = handler
    }
  }
}

function baseSettings() {
  return {
    blinkTimeoutSec: 30,
    sitTimeoutMin: 20,
    sitFaceHeightRatioThreshold: 0.2,
    sitTorsoRatioThreshold: 0.4,
    sitKneeHipRatioThreshold: 0.3,
    sitConfirmMs: 1500,
    sitReleaseMs: 1000,
    detectionEnvironment: 'daylight',
    nightIdleInactiveSec: 20,
    nightIdleAwaySec: 300,
    nightPollIntervalMs: 1000,
    nightInputReminderMin: 30,
    nightEyeRestReminderMin: 5,
    nightDrinkReminderMin: 10,
    workTimeMorningStart: '09:00',
    workTimeMorningEnd: '12:00',
    workTimeAfternoonStart: '14:00',
    workTimeAfternoonEnd: '17:30',
    drinkTimeoutMin: 45,
    detectionIntervalMs: 200,
    earThreshold: 0.21,
    drinkDistanceThresholdPx: 80,
    focusPixelThreshold: 30,
    yawThresholdDeg: 18,
    focusConfirmFrames: 5,
    primaryMatchThreshold: 0.6,
    showFloatingBall: false,
    showFloatingBallOnMain: true,
    eyeBasedBlinkDetection: false,
    presenceStateStabilization: true,
    enable3dEarWeighting: false,
    enableObjectDrinkAssist: false,
    autoStartOnBoot: false,
    startMinimized: true,
    debugMode: false,
    closeAction: 'ask'
  }
}

function createElements(overrides = {}) {
  return {
    blinkTimeoutSec: input('40'),
    sitTimeoutMin: input('25'),
    sitFaceHeightRatioThreshold: input('0.25'),
    sitTorsoRatioThreshold: input('0.45'),
    sitKneeHipRatioThreshold: input('0.35'),
    sitConfirmMs: input('2000'),
    sitReleaseMs: input('1200'),
    detectionEnvironment: { value: 'night' },
    nightIdleInactiveSec: input('15'),
    nightIdleAwaySec: input('600'),
    nightPollIntervalMs: input('1500'),
    nightInputReminderMin: input('35'),
    nightEyeRestReminderMin: input('6'),
    nightDrinkReminderMin: input('12'),
    workTimeMorningStart: input('08:30'),
    workTimeMorningEnd: input('11:30'),
    workTimeAfternoonStart: input('13:30'),
    workTimeAfternoonEnd: input('18:00'),
    drinkTimeoutMin: input('50'),
    detectionIntervalMs: input('250'),
    earThreshold: input('0.22'),
    drinkDistanceThresholdPx: input('90'),
    focusPixelThreshold: input('35'),
    yawThresholdDeg: input('20'),
    focusConfirmFrames: input('6'),
    primaryMatchThreshold: input('0.7'),
    showFloatingBall: input('', true),
    showFloatingBallOnMain: input('', false),
    eyeBasedBlinkDetection: input('', true),
    presenceStateStabilization: input('', false),
    enable3dEarWeighting: input('', true),
    enableObjectDrinkAssist: input('', true),
    autoStartOnBoot: input('', true),
    startMinimized: input('', false),
    debugMode: input('', true),
    closeAction: { value: 'minimize' },
    ...overrides
  }
}

describe('settings page adapter', () => {
  it('keeps the existing form-to-settings field mapping', () => {
    let settings = baseSettings()
    const form = createForm(createElements())
    const page = createSettingsPage({
      form,
      defaults: baseSettings(),
      getSettings: () => settings,
      setSettings: next => { settings = next },
      normalizeSettings: next => next
    })

    page.applySettingsFromForm()

    expect(settings).toMatchObject({
      blinkTimeoutSec: 40,
      sitTimeoutMin: 25,
      sitFaceHeightRatioThreshold: 0.25,
      detectionEnvironment: 'night',
      nightIdleInactiveSec: 15,
      nightIdleAwaySec: 600,
      nightPollIntervalMs: 1500,
      nightInputReminderMin: 35,
      nightEyeRestReminderMin: 6,
      nightDrinkReminderMin: 12,
      workTimeMorningStart: '08:30',
      workTimeAfternoonEnd: '18:00',
      drinkTimeoutMin: 50,
      detectionIntervalMs: 250,
      earThreshold: 0.22,
      drinkDistanceThresholdPx: 90,
      focusPixelThreshold: 35,
      yawThresholdDeg: 20,
      focusConfirmFrames: 6,
      primaryMatchThreshold: 0.7,
      showFloatingBall: true,
      showFloatingBallOnMain: false,
      eyeBasedBlinkDetection: true,
      presenceStateStabilization: false,
      enable3dEarWeighting: true,
      enableObjectDrinkAssist: true,
      autoStartOnBoot: true,
      startMinimized: false,
      debugMode: true,
      closeAction: 'minimize',
      dontAskCloseAction: true
    })
  })

  it('populates controls from settings and clears dirty state', () => {
    const settings = baseSettings()
    const setUnsavedChanges = vi.fn()
    const closeRadios = [{ value: 'ask', checked: false }, { value: 'quit', checked: false }]
    const elements = createElements({ closeAction: closeRadios })
    const form = createForm(elements)
    const page = createSettingsPage({
      form,
      defaults: baseSettings(),
      getSettings: () => ({ ...settings, closeAction: 'quit' }),
      setSettings: () => {},
      setUnsavedChanges
    })

    page.populateSettingsForm()

    expect(elements.blinkTimeoutSec.value).toBe(30)
    expect(elements.detectionEnvironment.value).toBe('daylight')
    expect(elements.nightIdleInactiveSec.value).toBe(20)
    expect(elements.nightIdleAwaySec.value).toBe(300)
    expect(elements.nightPollIntervalMs.value).toBe(1000)
    expect(elements.nightInputReminderMin.value).toBe(30)
    expect(elements.nightEyeRestReminderMin.value).toBe(5)
    expect(elements.nightDrinkReminderMin.value).toBe(10)
    expect(elements.showFloatingBall.checked).toBe(false)
    expect(elements.debugMode.checked).toBe(false)
    expect(closeRadios[1].checked).toBe(true)
    expect(setUnsavedChanges).toHaveBeenCalledWith(false)
  })

  it('wires submit, restore, onboarding restart, dirty tracking, and autostart status through UI-only callbacks', () => {
    const form = createForm(createElements())
    const autoStartStatusEl = { className: '', title: '' }
    const restartOnboardingBtn = { listeners: {}, addEventListener(event, handler) { this.listeners[event] = handler } }
    const restoreDefaultsBtn = { listeners: {}, addEventListener(event, handler) { this.listeners[event] = handler } }
    const onSubmit = vi.fn()
    const onRestore = vi.fn()
    const onRestartOnboarding = vi.fn()
    const setUnsavedChanges = vi.fn()
    const page = createSettingsPage({
      form,
      autoStartStatusEl,
      restartOnboardingBtn,
      restoreDefaultsBtn,
      defaults: baseSettings(),
      getSettings: () => ({ ...baseSettings(), autoStartOnBoot: true }),
      setSettings: () => {},
      setUnsavedChanges
    })

    page.attachSubmit(onSubmit)
    page.attachRestoreDefaults(onRestore)
    page.attachRestartOnboarding(onRestartOnboarding)
    page.attachDirtyTracking()
    page.updateAutoStartStatus()

    form.listeners.submit('event')
    form.listeners.change()
    restartOnboardingBtn.listeners.click()
    restoreDefaultsBtn.listeners.click()

    expect(onSubmit).toHaveBeenCalledWith('event')
    expect(setUnsavedChanges).toHaveBeenCalledWith(true)
    expect(onRestartOnboarding).toHaveBeenCalledTimes(1)
    expect(onRestore).toHaveBeenCalledTimes(1)
    expect(autoStartStatusEl.className).toBe('status-indicator success')
  })
})

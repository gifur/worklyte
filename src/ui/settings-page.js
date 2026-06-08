const NUMBER_SETTING_FIELDS = Object.freeze([
  'blinkTimeoutSec',
  'sitTimeoutMin',
  'sitFaceHeightRatioThreshold',
  'sitTorsoRatioThreshold',
  'sitKneeHipRatioThreshold',
  'sitConfirmMs',
  'sitReleaseMs',
  'nightIdleInactiveSec',
  'nightIdleAwaySec',
  'nightPollIntervalMs',
  'nightInputReminderMin',
  'nightEyeRestReminderMin',
  'nightDrinkReminderMin',
  'drinkTimeoutMin',
  'detectionIntervalMs',
  'earThreshold',
  'drinkDistanceThresholdPx',
  'focusPixelThreshold',
  'yawThresholdDeg',
  'focusConfirmFrames',
  'primaryMatchThreshold'
])

const TIME_SETTING_FIELDS = Object.freeze([
  'workTimeMorningStart',
  'workTimeMorningEnd',
  'workTimeAfternoonStart',
  'workTimeAfternoonEnd'
])

const BOOLEAN_SETTING_FIELDS = Object.freeze([
  'enableBlinkReminder',
  'enableDrinkReminder',
  'enableSittingReminder',
  'enableInputReminder',
  'enableWorkStats',
  'showFloatingBall',
  'showFloatingBallOnMain',
  'eyeBasedBlinkDetection',
  'presenceStateStabilization',
  'enable3dEarWeighting',
  'enableObjectDrinkAssist',
  'autoStartOnBoot',
  'startMinimized',
  'debugMode'
])

function getControl(form, name) {
  return form?.elements?.[name]
}

function readNumber(form, name, fallback) {
  const control = getControl(form, name)
  const value = control?.value
  return Number(value === undefined || value === null || value === '' ? fallback : value)
}

function readValue(form, name, fallback) {
  const control = getControl(form, name)
  return control?.value || fallback
}

function readChecked(form, name, fallback = false) {
  const control = getControl(form, name)
  return control ? !!control.checked : !!fallback
}

function writeValue(form, name, value) {
  const control = getControl(form, name)
  if (!control) return
  control.value = value
}

function writeChecked(form, name, value) {
  const control = getControl(form, name)
  if (!control) return
  control.checked = !!value
}

function writeRadioValue(form, name, value) {
  const control = getControl(form, name)
  if (!control) return
  if (typeof control.value !== 'undefined' && !Array.isArray(control)) {
    control.value = value
    return
  }
  Array.from(control).forEach(radio => {
    if (radio.value === value) radio.checked = true
  })
}

export function createSettingsPage({
  form,
  autoStartStatusEl,
  restartOnboardingBtn,
  restoreDefaultsBtn,
  defaults,
  getSettings,
  setSettings,
  setUnsavedChanges = () => {},
  normalizeSettings = settings => settings,
  primaryDefaultThreshold
}) {
  function updateAutoStartStatus() {
    const statusEl = autoStartStatusEl
    if (!statusEl) return

    const settings = getSettings()
    if (settings.autoStartOnBoot) {
      statusEl.className = 'status-indicator success'
      statusEl.title = '开机自启动已启用'
    } else {
      statusEl.className = 'status-indicator'
      statusEl.title = '开机自启动已禁用'
    }
  }

  function applySettingsFromForm() {
    if (!form) return
    const settings = { ...getSettings() }
    const nextSettings = { ...settings }
    NUMBER_SETTING_FIELDS.forEach(name => {
      nextSettings[name] = readNumber(form, name, settings[name])
    })
    TIME_SETTING_FIELDS.forEach(name => {
      nextSettings[name] = readValue(form, name, defaults[name])
    })
    BOOLEAN_SETTING_FIELDS.forEach(name => {
      nextSettings[name] = readChecked(form, name, settings[name])
    })
    nextSettings.detectionEnvironment = readValue(form, 'detectionEnvironment', settings.detectionEnvironment)
    nextSettings.closeAction = readValue(form, 'closeAction', defaults.closeAction)
    nextSettings.dontAskCloseAction = nextSettings.closeAction !== 'ask'
    setSettings(normalizeSettings(nextSettings))
  }

  function populateSettingsForm() {
    if (!form) return
    const settings = getSettings()
    NUMBER_SETTING_FIELDS.forEach(name => {
      const value = name === 'primaryMatchThreshold'
        ? (settings.primaryMatchThreshold || primaryDefaultThreshold)
        : settings[name]
      writeValue(form, name, value)
    })
    TIME_SETTING_FIELDS.forEach(name => {
      writeValue(form, name, settings[name])
    })
    BOOLEAN_SETTING_FIELDS.forEach(name => {
      writeChecked(form, name, settings[name])
    })
    writeValue(form, 'detectionEnvironment', settings.detectionEnvironment)
    writeRadioValue(form, 'closeAction', settings.closeAction || defaults.closeAction)

    setUnsavedChanges(false)
  }

  function attachDirtyTracking() {
    if (!form) return
    form.addEventListener('change', () => {
      setUnsavedChanges(true)
    })
  }

  function attachSubmit(handler) {
    if (!form) return
    form.addEventListener('submit', handler)
  }

  function attachRestoreDefaults(handler) {
    restoreDefaultsBtn?.addEventListener('click', handler)
  }

  function attachRestartOnboarding(handler) {
    restartOnboardingBtn?.addEventListener('click', handler)
  }

  return {
    applySettingsFromForm,
    populateSettingsForm,
    updateAutoStartStatus,
    attachDirtyTracking,
    attachSubmit,
    attachRestoreDefaults,
    attachRestartOnboarding
  }
}

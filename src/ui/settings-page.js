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
    const nextSettings = {
      ...settings,
      blinkTimeoutSec: Number(form.elements['blinkTimeoutSec'].value),
      sitTimeoutMin: Number(form.elements['sitTimeoutMin'].value),
      sitFaceHeightRatioThreshold: Number(form.elements['sitFaceHeightRatioThreshold'].value),
      sitTorsoRatioThreshold: Number(form.elements['sitTorsoRatioThreshold']?.value || settings.sitTorsoRatioThreshold),
      sitKneeHipRatioThreshold: Number(form.elements['sitKneeHipRatioThreshold']?.value || settings.sitKneeHipRatioThreshold),
      sitConfirmMs: Number(form.elements['sitConfirmMs']?.value || settings.sitConfirmMs),
      sitReleaseMs: Number(form.elements['sitReleaseMs']?.value || settings.sitReleaseMs),
      detectionEnvironment: form.elements['detectionEnvironment']?.value || settings.detectionEnvironment,
      nightIdleInactiveSec: Number(form.elements['nightIdleInactiveSec']?.value || settings.nightIdleInactiveSec),
      nightIdleAwaySec: Number(form.elements['nightIdleAwaySec']?.value || settings.nightIdleAwaySec),
      nightPollIntervalMs: Number(form.elements['nightPollIntervalMs']?.value || settings.nightPollIntervalMs),
      nightInputReminderMin: Number(form.elements['nightInputReminderMin']?.value || settings.nightInputReminderMin),
      nightEyeRestReminderMin: Number(form.elements['nightEyeRestReminderMin']?.value || settings.nightEyeRestReminderMin),
      nightDrinkReminderMin: Number(form.elements['nightDrinkReminderMin']?.value || settings.nightDrinkReminderMin),
      workTimeMorningStart: form.elements['workTimeMorningStart'].value || defaults.workTimeMorningStart,
      workTimeMorningEnd: form.elements['workTimeMorningEnd'].value || defaults.workTimeMorningEnd,
      workTimeAfternoonStart: form.elements['workTimeAfternoonStart'].value || defaults.workTimeAfternoonStart,
      workTimeAfternoonEnd: form.elements['workTimeAfternoonEnd'].value || defaults.workTimeAfternoonEnd,
      drinkTimeoutMin: Number(form.elements['drinkTimeoutMin'].value),
      detectionIntervalMs: Number(form.elements['detectionIntervalMs'].value),
      earThreshold: Number(form.elements['earThreshold'].value),
      drinkDistanceThresholdPx: Number(form.elements['drinkDistanceThresholdPx'].value),
      focusPixelThreshold: Number(form.elements['focusPixelThreshold']?.value || settings.focusPixelThreshold),
      yawThresholdDeg: Number(form.elements['yawThresholdDeg']?.value || settings.yawThresholdDeg),
      focusConfirmFrames: Number(form.elements['focusConfirmFrames']?.value || settings.focusConfirmFrames),
      primaryMatchThreshold: Number(form.elements['primaryMatchThreshold']?.value || settings.primaryMatchThreshold),
      showFloatingBall: form.elements['showFloatingBall'].checked,
      showFloatingBallOnMain: form.elements['showFloatingBallOnMain'].checked,
      eyeBasedBlinkDetection: form.elements['eyeBasedBlinkDetection'].checked,
      presenceStateStabilization: form.elements['presenceStateStabilization'].checked,
      enable3dEarWeighting: form.elements['enable3dEarWeighting'].checked,
      enableObjectDrinkAssist: !!form.elements['enableObjectDrinkAssist']?.checked,
      autoStartOnBoot: form.elements['autoStartOnBoot'].checked,
      startMinimized: form.elements['startMinimized'].checked,
      debugMode: !!form.elements['debugMode']?.checked,
      closeAction: form.elements['closeAction']?.value || defaults.closeAction
    }
    nextSettings.dontAskCloseAction = nextSettings.closeAction !== 'ask'
    setSettings(normalizeSettings(nextSettings))
  }

  function populateSettingsForm() {
    if (!form) return
    const settings = getSettings()
    form.elements['blinkTimeoutSec'].value = settings.blinkTimeoutSec
    form.elements['sitTimeoutMin'].value = settings.sitTimeoutMin
    form.elements['sitFaceHeightRatioThreshold'].value = settings.sitFaceHeightRatioThreshold
    if (form.elements['sitTorsoRatioThreshold']) form.elements['sitTorsoRatioThreshold'].value = settings.sitTorsoRatioThreshold
    if (form.elements['sitKneeHipRatioThreshold']) form.elements['sitKneeHipRatioThreshold'].value = settings.sitKneeHipRatioThreshold
    if (form.elements['sitConfirmMs']) form.elements['sitConfirmMs'].value = settings.sitConfirmMs
    if (form.elements['sitReleaseMs']) form.elements['sitReleaseMs'].value = settings.sitReleaseMs
    if (form.elements['detectionEnvironment']) form.elements['detectionEnvironment'].value = settings.detectionEnvironment
    if (form.elements['nightIdleInactiveSec']) form.elements['nightIdleInactiveSec'].value = settings.nightIdleInactiveSec
    if (form.elements['nightIdleAwaySec']) form.elements['nightIdleAwaySec'].value = settings.nightIdleAwaySec
    if (form.elements['nightPollIntervalMs']) form.elements['nightPollIntervalMs'].value = settings.nightPollIntervalMs
    if (form.elements['nightInputReminderMin']) form.elements['nightInputReminderMin'].value = settings.nightInputReminderMin
    if (form.elements['nightEyeRestReminderMin']) form.elements['nightEyeRestReminderMin'].value = settings.nightEyeRestReminderMin
    if (form.elements['nightDrinkReminderMin']) form.elements['nightDrinkReminderMin'].value = settings.nightDrinkReminderMin
    form.elements['workTimeMorningStart'].value = settings.workTimeMorningStart
    form.elements['workTimeMorningEnd'].value = settings.workTimeMorningEnd
    form.elements['workTimeAfternoonStart'].value = settings.workTimeAfternoonStart
    form.elements['workTimeAfternoonEnd'].value = settings.workTimeAfternoonEnd

    form.elements['drinkTimeoutMin'].value = settings.drinkTimeoutMin
    form.elements['detectionIntervalMs'].value = settings.detectionIntervalMs
    form.elements['earThreshold'].value = settings.earThreshold
    form.elements['drinkDistanceThresholdPx'].value = settings.drinkDistanceThresholdPx
    if (form.elements['focusPixelThreshold']) form.elements['focusPixelThreshold'].value = settings.focusPixelThreshold
    if (form.elements['yawThresholdDeg']) form.elements['yawThresholdDeg'].value = settings.yawThresholdDeg
    if (form.elements['focusConfirmFrames']) form.elements['focusConfirmFrames'].value = settings.focusConfirmFrames
    if (form.elements['primaryMatchThreshold']) form.elements['primaryMatchThreshold'].value = settings.primaryMatchThreshold || primaryDefaultThreshold
    form.elements['showFloatingBall'].checked = !!settings.showFloatingBall
    form.elements['showFloatingBallOnMain'].checked = !!settings.showFloatingBallOnMain
    form.elements['eyeBasedBlinkDetection'].checked = !!settings.eyeBasedBlinkDetection
    form.elements['presenceStateStabilization'].checked = !!settings.presenceStateStabilization
    form.elements['enable3dEarWeighting'].checked = !!settings.enable3dEarWeighting
    if (form.elements['enableObjectDrinkAssist']) form.elements['enableObjectDrinkAssist'].checked = !!settings.enableObjectDrinkAssist
    form.elements['autoStartOnBoot'].checked = !!settings.autoStartOnBoot
    form.elements['startMinimized'].checked = !!settings.startMinimized
    if (form.elements['debugMode']) form.elements['debugMode'].checked = !!settings.debugMode
    if (form.elements['closeAction']) {
      const selected = settings.closeAction || defaults.closeAction
      Array.from(form.elements['closeAction']).forEach(radio => {
        if (radio.value === selected) radio.checked = true
      })
    }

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

export function createSettingsPage({
  form,
  defaults,
  getSettings,
  setSettings,
  setUnsavedChanges = () => {},
  primaryDefaultThreshold
}) {
  function updateAutoStartStatus() {
    const statusEl = document.getElementById('autoStartStatus')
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
    const settings = getSettings()
    settings.blinkTimeoutSec = Number(form.elements['blinkTimeoutSec'].value)
    settings.sitTimeoutMin = Number(form.elements['sitTimeoutMin'].value)
    settings.sitFaceHeightRatioThreshold = Number(form.elements['sitFaceHeightRatioThreshold'].value)
    settings.workTimeMorningStart = form.elements['workTimeMorningStart'].value || defaults.workTimeMorningStart
    settings.workTimeMorningEnd = form.elements['workTimeMorningEnd'].value || defaults.workTimeMorningEnd
    settings.workTimeAfternoonStart = form.elements['workTimeAfternoonStart'].value || defaults.workTimeAfternoonStart
    settings.workTimeAfternoonEnd = form.elements['workTimeAfternoonEnd'].value || defaults.workTimeAfternoonEnd
    settings.drinkTimeoutMin = Number(form.elements['drinkTimeoutMin'].value)
    settings.detectionIntervalMs = Number(form.elements['detectionIntervalMs'].value)
    settings.earThreshold = Number(form.elements['earThreshold'].value)
    settings.drinkDistanceThresholdPx = Number(form.elements['drinkDistanceThresholdPx'].value)
    settings.focusPixelThreshold = Number(form.elements['focusPixelThreshold']?.value || settings.focusPixelThreshold)
    settings.yawThresholdDeg = Number(form.elements['yawThresholdDeg']?.value || settings.yawThresholdDeg)
    settings.focusConfirmFrames = Number(form.elements['focusConfirmFrames']?.value || settings.focusConfirmFrames)
    settings.primaryMatchThreshold = Number(form.elements['primaryMatchThreshold']?.value || settings.primaryMatchThreshold)
    settings.showFloatingBall = form.elements['showFloatingBall'].checked
    settings.showFloatingBallOnMain = form.elements['showFloatingBallOnMain'].checked
    settings.eyeBasedBlinkDetection = form.elements['eyeBasedBlinkDetection'].checked
    settings.presenceStateStabilization = form.elements['presenceStateStabilization'].checked
    settings.enable3dEarWeighting = form.elements['enable3dEarWeighting'].checked
    settings.enableObjectDrinkAssist = !!form.elements['enableObjectDrinkAssist']?.checked
    settings.autoStartOnBoot = form.elements['autoStartOnBoot'].checked
    settings.startMinimized = form.elements['startMinimized'].checked
    settings.closeAction = form.elements['closeAction']?.value || defaults.closeAction
    settings.dontAskCloseAction = settings.closeAction !== 'ask'
    setSettings(settings)
  }

  function populateSettingsForm() {
    if (!form) return
    const settings = getSettings()
    form.elements['blinkTimeoutSec'].value = settings.blinkTimeoutSec
    form.elements['sitTimeoutMin'].value = settings.sitTimeoutMin
    form.elements['sitFaceHeightRatioThreshold'].value = settings.sitFaceHeightRatioThreshold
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

  return {
    applySettingsFromForm,
    populateSettingsForm,
    updateAutoStartStatus,
    attachDirtyTracking
  }
}

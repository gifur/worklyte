export function getDetectionCapabilities({
  settings = {},
  defaults = {},
  currentMode = 'detect',
  detectionPaused = false,
  videoRunning = false,
  isPresent = false,
  hasPositiveDrinkTemplates = false,
  drinkTrainingActive = false,
  enableObjectDrinkAssist = settings.enableObjectDrinkAssist
} = {}) {
  const detectionEnvironment = settings.detectionEnvironment || defaults.detectionEnvironment || 'daylight'
  const cameraMode = detectionEnvironment !== 'night'
  const simplifiedMode = detectionEnvironment === 'night'
  const detecting = currentMode === 'detect' && !detectionPaused
  const cameraDetecting = cameraMode && detecting && !!videoRunning
  const simplifiedDetecting = simplifiedMode && detecting

  const blinkEnabled = settings.enableBlinkReminder !== false && detecting && (
    cameraDetecting || simplifiedDetecting
  )
  const drinkEnabled = settings.enableDrinkReminder !== false && detecting && (
    cameraDetecting || simplifiedDetecting
  )
  const sittingEnabled = settings.enableSittingReminder !== false && cameraDetecting
  const inputEnabled = settings.enableInputReminder !== false && simplifiedDetecting
  const workStatsEnabled = settings.enableWorkStats !== false && detecting

  const visualDetectionNeeded = cameraDetecting && (blinkEnabled || drinkEnabled || sittingEnabled)
  const faceMeshNeeded = visualDetectionNeeded
  const drinkPoseFallbackNeeded = drinkEnabled && (
    !hasPositiveDrinkTemplates || enableObjectDrinkAssist === true
  )
  const poseNeeded = cameraDetecting && (
    sittingEnabled ||
    (drinkPoseFallbackNeeded && (isPresent || drinkTrainingActive))
  )
  const objectDetectorNeeded = cameraDetecting &&
    drinkEnabled &&
    !!isPresent &&
    (!hasPositiveDrinkTemplates || enableObjectDrinkAssist === true)
  const holisticNeeded = cameraDetecting &&
    (drinkTrainingActive || (drinkEnabled && hasPositiveDrinkTemplates))

  return {
    cameraMode,
    simplifiedMode,
    detecting,
    cameraDetecting,
    simplifiedDetecting,
    blinkEnabled,
    drinkEnabled,
    sittingEnabled,
    inputEnabled,
    workStatsEnabled,
    visualDetectionNeeded,
    faceMeshNeeded,
    poseNeeded,
    objectDetectorNeeded,
    holisticNeeded,
    focusEnabled: poseNeeded
  }
}

export default getDetectionCapabilities

export function applyOnboardingBackgroundGuardianSettings(settings = {}, enabled = false) {
  if (!enabled) return { ...settings }
  return {
    ...settings,
    autoStartOnBoot: true,
    startMinimized: true,
    showFloatingBall: true,
    showFloatingBallOnMain: false
  }
}

export default applyOnboardingBackgroundGuardianSettings

import { describe, expect, it } from 'vitest'
import { applyOnboardingBackgroundGuardianSettings } from '../src/lib/onboarding-background-guardian.js'

describe('onboarding background guardian settings', () => {
  it('keeps settings unchanged when the recommendation is not selected', () => {
    const settings = {
      autoStartOnBoot: false,
      startMinimized: false,
      showFloatingBall: false,
      showFloatingBallOnMain: true
    }

    expect(applyOnboardingBackgroundGuardianSettings(settings, false)).toEqual(settings)
  })

  it('enables the recommended background guardian combination when selected', () => {
    const settings = applyOnboardingBackgroundGuardianSettings({
      autoStartOnBoot: false,
      startMinimized: false,
      showFloatingBall: false,
      showFloatingBallOnMain: true
    }, true)

    expect(settings).toMatchObject({
      autoStartOnBoot: true,
      startMinimized: true,
      showFloatingBall: true,
      showFloatingBallOnMain: false
    })
  })
})

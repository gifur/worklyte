import { describe, expect, it } from 'vitest'
import { getDetectionCapabilities } from '../src/lib/detection-capabilities.js'
import { DEFAULT_SETTINGS } from '../src/lib/default-settings.js'

function capabilities(overrides = {}) {
  return getDetectionCapabilities({
    settings: { ...DEFAULT_SETTINGS, ...overrides.settings },
    defaults: DEFAULT_SETTINGS,
    currentMode: overrides.currentMode || 'detect',
    detectionPaused: overrides.detectionPaused || false,
    videoRunning: overrides.videoRunning ?? true,
    isPresent: overrides.isPresent ?? true,
    hasPositiveDrinkTemplates: overrides.hasPositiveDrinkTemplates || false,
    drinkTrainingActive: overrides.drinkTrainingActive || false
  })
}

describe('detection capabilities', () => {
  it('does not need visual models when all camera dimensions are disabled', () => {
    const result = capabilities({
      settings: {
        enableBlinkReminder: false,
        enableDrinkReminder: false,
        enableSittingReminder: false,
        enableWorkStats: true
      }
    })

    expect(result.visualDetectionNeeded).toBe(false)
    expect(result.faceMeshNeeded).toBe(false)
    expect(result.poseNeeded).toBe(false)
    expect(result.objectDetectorNeeded).toBe(false)
    expect(result.holisticNeeded).toBe(false)
    expect(result.workStatsEnabled).toBe(true)
  })

  it('keeps blink as a FaceMesh-only camera dimension', () => {
    const result = capabilities({
      settings: {
        enableBlinkReminder: true,
        enableDrinkReminder: false,
        enableSittingReminder: false
      }
    })

    expect(result.blinkEnabled).toBe(true)
    expect(result.faceMeshNeeded).toBe(true)
    expect(result.poseNeeded).toBe(false)
  })

  it('needs pose for sitting and drink posture paths', () => {
    const sitting = capabilities({
      settings: {
        enableBlinkReminder: false,
        enableDrinkReminder: false,
        enableSittingReminder: true
      }
    })
    const drink = capabilities({
      settings: {
        enableBlinkReminder: false,
        enableDrinkReminder: true,
        enableSittingReminder: false
      }
    })

    expect(sitting.poseNeeded).toBe(true)
    expect(drink.poseNeeded).toBe(true)
  })

  it('uses object and Holistic models only for enabled drink detection paths', () => {
    const withoutTemplates = capabilities({
      settings: {
        enableDrinkReminder: true
      },
      hasPositiveDrinkTemplates: false
    })
    const withTemplates = capabilities({
      settings: {
        enableDrinkReminder: true
      },
      hasPositiveDrinkTemplates: true
    })
    const disabled = capabilities({
      settings: {
        enableDrinkReminder: false
      },
      hasPositiveDrinkTemplates: true,
      drinkTrainingActive: false
    })

    expect(withoutTemplates.objectDetectorNeeded).toBe(true)
    expect(withoutTemplates.holisticNeeded).toBe(false)
    expect(withTemplates.objectDetectorNeeded).toBe(false)
    expect(withTemplates.holisticNeeded).toBe(true)
    expect(disabled.objectDetectorNeeded).toBe(false)
    expect(disabled.holisticNeeded).toBe(false)
  })

  it('keeps simplified mode on input and lightweight reminders without visual models', () => {
    const result = capabilities({
      settings: {
        detectionEnvironment: 'night'
      },
      videoRunning: false
    })

    expect(result.simplifiedMode).toBe(true)
    expect(result.inputEnabled).toBe(true)
    expect(result.blinkEnabled).toBe(true)
    expect(result.drinkEnabled).toBe(true)
    expect(result.faceMeshNeeded).toBe(false)
    expect(result.poseNeeded).toBe(false)
  })
})

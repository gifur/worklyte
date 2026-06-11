import { describe, expect, it } from 'vitest'
import { shouldUseObjectDetectorForDrink } from '../src/lib/detection-policy.js'

const base = {
  currentMode: 'detect',
  isPresent: true,
  drinkTimeoutMin: 10,
  defaultDrinkTimeoutMin: 10,
  hasPositiveDrinkTemplates: false,
  enableObjectDrinkAssist: false
}

describe('detection policy', () => {
  it('uses object detection when no personalized drink template exists', () => {
    expect(shouldUseObjectDetectorForDrink(base)).toBe(true)
  })

  it('stops object detection after templates exist unless assist is enabled', () => {
    expect(shouldUseObjectDetectorForDrink({ ...base, hasPositiveDrinkTemplates: true })).toBe(false)
    expect(shouldUseObjectDetectorForDrink({ ...base, hasPositiveDrinkTemplates: true, enableObjectDrinkAssist: true })).toBe(true)
  })

  it('does not use object detection when not detecting, absent, or drink reminder is disabled', () => {
    expect(shouldUseObjectDetectorForDrink({ ...base, currentMode: 'dnd' })).toBe(false)
    expect(shouldUseObjectDetectorForDrink({ ...base, isPresent: false })).toBe(false)
    expect(shouldUseObjectDetectorForDrink({ ...base, enableDrinkReminder: false })).toBe(false)
    expect(shouldUseObjectDetectorForDrink({ ...base, drinkTimeoutMin: 0 })).toBe(false)
  })
})

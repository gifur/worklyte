import { describe, expect, it, vi } from 'vitest'
import { applyDebugModeAtLaunch } from '../src/ui/debug-mode.js'

function element() {
  return {
    hidden: false,
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = value
    }
  }
}

describe('debug mode launch UI', () => {
  it('hides diagnostics and drink template details and disables overlay when debug mode is off', () => {
    const navDiagnostics = element()
    const drinkTemplateSummaryEl = element()
    const startupObservationCard = element()
    const toggleOverlay = { checked: true, disabled: false }
    const clearOverlay = vi.fn()

    applyDebugModeAtLaunch({
      enabled: false,
      navDiagnostics,
      drinkTemplateSummaryEl,
      startupObservationCard,
      toggleOverlay,
      clearOverlay
    })

    expect(navDiagnostics.hidden).toBe(true)
    expect(navDiagnostics.attributes['aria-hidden']).toBe('true')
    expect(drinkTemplateSummaryEl.hidden).toBe(true)
    expect(drinkTemplateSummaryEl.attributes['aria-hidden']).toBe('true')
    expect(startupObservationCard.hidden).toBe(true)
    expect(startupObservationCard.attributes['aria-hidden']).toBe('true')
    expect(toggleOverlay.checked).toBe(false)
    expect(toggleOverlay.disabled).toBe(true)
    expect(clearOverlay).toHaveBeenCalledTimes(1)
  })

  it('shows debug-only UI and leaves overlay off but operable when debug mode is on', () => {
    const navDiagnostics = element()
    const drinkTemplateSummaryEl = element()
    const startupObservationCard = element()
    const toggleOverlay = { checked: false, disabled: true }
    const clearOverlay = vi.fn()

    applyDebugModeAtLaunch({
      enabled: true,
      navDiagnostics,
      drinkTemplateSummaryEl,
      startupObservationCard,
      toggleOverlay,
      clearOverlay
    })

    expect(navDiagnostics.hidden).toBe(false)
    expect(navDiagnostics.attributes['aria-hidden']).toBe('false')
    expect(drinkTemplateSummaryEl.hidden).toBe(false)
    expect(drinkTemplateSummaryEl.attributes['aria-hidden']).toBe('false')
    expect(startupObservationCard.hidden).toBe(false)
    expect(startupObservationCard.attributes['aria-hidden']).toBe('false')
    expect(toggleOverlay.checked).toBe(false)
    expect(toggleOverlay.disabled).toBe(false)
    expect(clearOverlay).not.toHaveBeenCalled()
  })
})

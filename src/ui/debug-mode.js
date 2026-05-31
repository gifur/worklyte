export function applyDebugModeAtLaunch({
  enabled,
  navDiagnostics,
  drinkTemplateSummaryEl,
  startupObservationCard,
  toggleOverlay,
  clearOverlay = () => {}
} = {}) {
  const debugEnabled = !!enabled

  if (navDiagnostics) {
    navDiagnostics.hidden = !debugEnabled
    navDiagnostics.setAttribute?.('aria-hidden', String(!debugEnabled))
  }

  if (drinkTemplateSummaryEl) {
    drinkTemplateSummaryEl.hidden = !debugEnabled
    drinkTemplateSummaryEl.setAttribute?.('aria-hidden', String(!debugEnabled))
  }

  if (startupObservationCard) {
    startupObservationCard.hidden = !debugEnabled
    startupObservationCard.setAttribute?.('aria-hidden', String(!debugEnabled))
  }

  if (toggleOverlay) {
    toggleOverlay.disabled = !debugEnabled
    if (!debugEnabled) {
      toggleOverlay.checked = false
      clearOverlay()
    }
  }
}

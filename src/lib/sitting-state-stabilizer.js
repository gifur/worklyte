function normalizeDelay(value, fallback) {
  const next = Number(value)
  if (!Number.isFinite(next) || next < 0) return fallback
  return next
}

export function createSittingStateStabilizer({
  confirmMs = 3000,
  releaseMs = 5000
} = {}) {
  let current = false
  let pending = null
  let pendingSince = 0

  function reset(nextCurrent = false) {
    current = !!nextCurrent
    pending = null
    pendingSince = 0
  }

  function update(rawSitting, now = Date.now(), options = {}) {
    const nextRaw = !!rawSitting
    const effectiveConfirmMs = normalizeDelay(options.confirmMs, confirmMs)
    const effectiveReleaseMs = normalizeDelay(options.releaseMs, releaseMs)

    if (nextRaw === current) {
      pending = null
      pendingSince = 0
      return {
        current,
        committed: false,
        pendingSitting: null,
        elapsedMs: 0,
        requiredDelayMs: 0
      }
    }

    if (pending !== nextRaw) {
      pending = nextRaw
      pendingSince = now
    }

    const requiredDelayMs = nextRaw ? effectiveConfirmMs : effectiveReleaseMs
    const elapsedMs = now - pendingSince
    if (elapsedMs >= requiredDelayMs) {
      current = nextRaw
      pending = null
      pendingSince = 0
      return {
        current,
        committed: true,
        nextSitting: current,
        pendingSitting: null,
        elapsedMs,
        requiredDelayMs
      }
    }

    return {
      current,
      committed: false,
      pendingSitting: pending,
      elapsedMs,
      requiredDelayMs
    }
  }

  function getSnapshot() {
    return {
      current,
      pending,
      pendingSince
    }
  }

  return {
    reset,
    update,
    getSnapshot
  }
}

export default createSittingStateStabilizer

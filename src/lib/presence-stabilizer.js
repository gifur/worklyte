export const DEFAULT_PRESENCE_STABILIZATION_MS = {
  present: 3000,
  absent: 5000
}

export function createPresenceStabilizer({
  presentDelayMs = DEFAULT_PRESENCE_STABILIZATION_MS.present,
  absentDelayMs = DEFAULT_PRESENCE_STABILIZATION_MS.absent
} = {}) {
  let pendingPresence = null
  let pendingSince = 0
  let stable = false

  function reset() {
    pendingPresence = null
    pendingSince = 0
    stable = false
  }

  function update(rawPresence, currentPresence, now = Date.now()) {
    if (rawPresence !== pendingPresence) {
      pendingPresence = rawPresence
      pendingSince = now
      stable = false
    }

    const requiredDelay = pendingPresence ? presentDelayMs : absentDelayMs
    if (!stable && now - pendingSince >= requiredDelay) {
      stable = true
    }

    const committed = stable && pendingPresence !== currentPresence
    return {
      pendingPresence,
      stable,
      committed,
      nextPresence: committed ? pendingPresence : currentPresence,
      elapsedMs: now - pendingSince,
      requiredDelayMs: requiredDelay
    }
  }

  return {
    reset,
    update
  }
}

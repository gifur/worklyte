import { describe, it, expect, beforeEach } from 'vitest'

const settings = {
  presenceStateStabilization: true
}

let lastBlinkTime
let isPresent
let presenceStateStable
let presenceStateStartTime
let pendingPresenceState
let lastPresenceChangeTime
let blinkResetCount
let sittingClearCount
let currentTime

function now() {
  return currentTime
}

function resetBlinkTimer() {
  lastBlinkTime = now()
  blinkResetCount += 1
}

function clearSittingTimer() {
  sittingClearCount += 1
}

function simulatePresenceState(hasFace) {
  if (settings.presenceStateStabilization) {
    if (hasFace !== pendingPresenceState) {
      pendingPresenceState = hasFace
      presenceStateStartTime = now()
      presenceStateStable = false
    }

    const stabilizationTime = hasFace ? 3000 : 5000
    if (!presenceStateStable && now() - presenceStateStartTime >= stabilizationTime) {
      presenceStateStable = true
    }

    if (presenceStateStable && hasFace !== isPresent) {
      if (isPresent && !hasFace) {
        resetBlinkTimer()
        clearSittingTimer()
      }
      if (!isPresent && hasFace) {
        resetBlinkTimer()
      }
      isPresent = hasFace
      lastPresenceChangeTime = now()
    }
  }
}

describe('Presence state and timer reset', () => {
  beforeEach(() => {
    currentTime = 0
    lastBlinkTime = 0
    isPresent = true
    presenceStateStable = false
    presenceStateStartTime = 0
    pendingPresenceState = true
    lastPresenceChangeTime = 0
    blinkResetCount = 0
    sittingClearCount = 0
  })

  it('resets blink and sitting timers after stable absence for 5 seconds', () => {
    simulatePresenceState(false)
    currentTime += 5000
    simulatePresenceState(false)

    expect(isPresent).toBe(false)
    expect(blinkResetCount).toBe(1)
    expect(sittingClearCount).toBe(1)
  })

  it('resets blink timer again when presence is regained', () => {
    simulatePresenceState(false)
    currentTime += 5000
    simulatePresenceState(false)

    simulatePresenceState(true)
    currentTime += 3000
    simulatePresenceState(true)

    expect(isPresent).toBe(true)
    expect(blinkResetCount).toBe(2)
    expect(sittingClearCount).toBe(1)
  })
})

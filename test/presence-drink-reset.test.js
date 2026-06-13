import { describe, it, expect, beforeEach } from 'vitest'

// This test models the minimal presence->drink timer logic from renderer.js
// to assert that when presence is regained, lastDrinkTime is reset to "now".

let currentTime
let isPresent
let lastDrinkTime
let lastPresenceChangeTime
let presenceDuration
let absenceDuration

function now() {
  return currentTime
}

function updatePresence(present) {
  const nowTs = now()
  // no change -> keep the original transition baseline
  if (present === isPresent) {
    return
  }

  const duration = nowTs - lastPresenceChangeTime
  if (isPresent) {
    // present -> absent
    presenceDuration += duration
    // reset timers as renderer does
    lastPresenceChangeTime = nowTs
  } else {
    // absent -> present
    absenceDuration += duration
    // reset drink timer when presence is regained
    lastDrinkTime = nowTs
    lastPresenceChangeTime = nowTs
  }

  isPresent = !!present
}

describe('Presence -> Drink timer reset', () => {
  beforeEach(() => {
    currentTime = 1000
    isPresent = false
    lastDrinkTime = 0
    lastPresenceChangeTime = 0
    presenceDuration = 0
    absenceDuration = 0
  })

  it('resets lastDrinkTime when presence regained', () => {
    // Start absent at t=1000
    updatePresence(false)
    // Advance 5 seconds
    currentTime += 5000
    // Regain presence
    updatePresence(true)

    expect(isPresent).toBe(true)
    expect(lastDrinkTime).toBe(currentTime)
  })

  it('does not keep old lastDrinkTime after regain', () => {
    // Simulate an earlier drink time
    lastDrinkTime = 500
    isPresent = false
    lastPresenceChangeTime = 0

    currentTime = 2000
    updatePresence(false)
    currentTime += 3000
    updatePresence(true)

    expect(isPresent).toBe(true)
    expect(lastDrinkTime).toBe(currentTime)
    expect(lastDrinkTime).not.toBe(500)
  })

  it('keeps the full presence duration when same-state detections repeat', () => {
    isPresent = true
    lastPresenceChangeTime = 1000
    currentTime = 2000
    updatePresence(true)

    currentTime = 6000
    updatePresence(false)

    expect(isPresent).toBe(false)
    expect(presenceDuration).toBe(5000)
  })
})

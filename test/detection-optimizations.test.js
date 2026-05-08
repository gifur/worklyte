import { describe, it, expect, beforeEach } from 'vitest'

const settings = {
  eyeBasedBlinkDetection: true,
  presenceStateStabilization: true
}

let eyesDetected
let isEyesClosed
let eyeClosedFrameCount
let eyeOpenFrameCount
let blinkStartTime
let lastBlinkTime
let isPresent
let presenceStateStable
let presenceStateStartTime
let pendingPresenceState
let currentTime

function now() {
  return currentTime
}

function simulateBlinkDetection(hasEyes, ear) {
  if (hasEyes) {
    eyesDetected = true
  } else {
    eyesDetected = false
  }

  if (settings.eyeBasedBlinkDetection) {
    if (eyesDetected) {
      const earThresh = 0.21
      const reopenThresh = earThresh + 0.05
      const closed = isEyesClosed ? ear < reopenThresh : ear < earThresh

      if (closed) {
        eyeClosedFrameCount += 1
        eyeOpenFrameCount = 0
        if (!isEyesClosed) {
          isEyesClosed = true
          blinkStartTime = now()
        }
      } else {
        eyeOpenFrameCount += 1
        if (isEyesClosed && eyeOpenFrameCount >= 2) {
          const duration = now() - blinkStartTime
          isEyesClosed = false
          eyeClosedFrameCount = 0
          if (duration >= 40 && duration < 1400) {
            lastBlinkTime = now()
          }
        }
      }
    } else {
      isEyesClosed = false
      eyeClosedFrameCount = 0
      eyeOpenFrameCount = 0
    }
  }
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
      isPresent = hasFace
    }
  } else {
    if (hasFace !== isPresent) {
      isPresent = hasFace
    }
  }
}

describe('Detection optimizations', () => {
  beforeEach(() => {
    currentTime = 0
    eyesDetected = false
    isEyesClosed = false
    eyeClosedFrameCount = 0
    eyeOpenFrameCount = 0
    blinkStartTime = 0
    lastBlinkTime = 0
    isPresent = false
    presenceStateStable = false
    presenceStateStartTime = 0
    pendingPresenceState = null
  })

  it('pauses blink detection when eyes are not detected', () => {
    simulateBlinkDetection(true, 0.15)
    expect(eyesDetected).toBe(true)
    expect(isEyesClosed).toBe(true)

    simulateBlinkDetection(false, 0.15)
    expect(eyesDetected).toBe(false)
    expect(isEyesClosed).toBe(false)
    expect(eyeClosedFrameCount).toBe(0)
    expect(eyeOpenFrameCount).toBe(0)
  })

  it('stabilizes presence state correctly', () => {
    pendingPresenceState = true
    simulatePresenceState(true)
    simulatePresenceState(false)
    currentTime += 5000
    simulatePresenceState(false)

    expect(isPresent).toBe(false)
    expect(presenceStateStable).toBe(true)
  })
})

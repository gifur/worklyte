import { describe, it, expect } from 'vitest'
import { evaluateFocusFromPixels } from '../src/lib/focus-detector.js'

describe('focus-detector yaw+pixel combination', () => {
  it('returns facing when nose near eye center and low yaw', () => {
    const nose = { x: 100, y: 50 }
    const leftEye = { x: 90, y: 45, z: 0 }
    const rightEye = { x: 110, y: 45, z: 0 }
    const r = evaluateFocusFromPixels(nose, leftEye, rightEye, { thresholdPx: 15, yawThresholdDeg: 15 })
    expect(r.isFacing).toBe(true)
    expect(r.yawDegrees).toBeLessThan(15)
  })

  it('returns not facing when nose near eye center but yaw is large', () => {
    const nose = { x: 100, y: 50 }
    // make z difference large to simulate head turned
    const leftEye = { x: 90, y: 45, z: 10 }
    const rightEye = { x: 110, y: 45, z: 0 }
    const r = evaluateFocusFromPixels(nose, leftEye, rightEye, { thresholdPx: 15, yawThresholdDeg: 15 })
    expect(r.isFacing).toBe(false)
    expect(r.yawDegrees).toBeGreaterThan(15)
  })

  it('returns not facing when nose far from eye center even with low yaw', () => {
    const nose = { x: 40, y: 50 }
    const leftEye = { x: 90, y: 45, z: 0 }
    const rightEye = { x: 110, y: 45, z: 0 }
    const r = evaluateFocusFromPixels(nose, leftEye, rightEye, { thresholdPx: 15, yawThresholdDeg: 15 })
    expect(r.isFacing).toBe(false)
  })
})

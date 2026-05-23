import { describe, it, expect } from 'vitest'
import { evaluateFocusFromPixels } from '../src/lib/focus-detector.js'

describe('focus-detector', () => {
  it('returns facing when nose near eye center', () => {
    const nose = { x: 100, y: 50 }
    const leftEye = { x: 90, y: 45 }
    const rightEye = { x: 110, y: 45 }
    const r = evaluateFocusFromPixels(nose, leftEye, rightEye, { thresholdPx: 15 })
    expect(r.isFacing).toBe(true)
  })

  it('returns not facing when nose far from eye center', () => {
    const nose = { x: 40, y: 50 }
    const leftEye = { x: 90, y: 45 }
    const rightEye = { x: 110, y: 45 }
    const r = evaluateFocusFromPixels(nose, leftEye, rightEye, { thresholdPx: 15 })
    expect(r.isFacing).toBe(false)
  })
})

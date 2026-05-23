import { describe, it, expect } from 'vitest'
import { toPixelPoint, distance, isFacing, isWithinThreshold } from '../src/lib/detection-utils.js'

describe('detection-utils', () => {
  it('toPixelPoint converts normalized coords to pixels', () => {
    const p = { x: 0.5, y: 0.25, z: 0.1 }
    const out = toPixelPoint(p, 800, 600)
    expect(out.x).toBeCloseTo(400)
    expect(out.y).toBeCloseTo(150)
    expect(out.z).toBeCloseTo(0.1 * 800)
  })

  it('toPixelPoint leaves pixel coords unchanged', () => {
    const p = { x: 200, y: 100 }
    const out = toPixelPoint(p, 800, 600)
    expect(out.x).toBe(200)
    expect(out.y).toBe(100)
  })

  it('distance computes Euclidean distance', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 3, y: 4 }
    expect(distance(a, b)).toBeCloseTo(5)
  })

  it('isFacing returns true when nose is near eye center', () => {
    const nose = { x: 100, y: 50 }
    const leftEye = { x: 90, y: 50 }
    const rightEye = { x: 110, y: 50 }
    expect(isFacing(nose, leftEye, rightEye, 15)).toBe(true)
    expect(isFacing({ x: 200, y: 50 }, leftEye, rightEye, 15)).toBe(false)
  })

  it('isWithinThreshold uses distance and threshold', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 0, y: 9 }
    expect(isWithinThreshold(a, b, 10)).toBe(true)
    expect(isWithinThreshold(a, b, 5)).toBe(false)
  })
})

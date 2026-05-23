import { describe, it, expect } from 'vitest'
import { evaluateSittingFromPixels } from '../src/lib/sitting-detector.js'

describe('sitting-detector', () => {
  it('detects sitting by torso ratio', () => {
    const height = 480
    // shoulder at y=100, hips at y=200 -> hipShoulderDist=100 torsoRatio=100/480~0.208 < 0.28 => sitting
    const points = {
      leftHip: { x: 100, y: 200 },
      rightHip: { x: 120, y: 200 },
      leftShoulder: { x: 90, y: 100 },
      rightShoulder: { x: 130, y: 100 }
    }
    const r = evaluateSittingFromPixels(points, height)
    expect(r.isSitting).toBe(true)
    expect(r.sittingByTorso).toBe(true)
  })

  it('detects sitting by knees when torso ambiguous', () => {
    const height = 480
    // shoulders and hips are farther apart, but knees close to hips
    const points = {
      leftHip: { x: 100, y: 160 },
      rightHip: { x: 120, y: 160 },
      leftShoulder: { x: 90, y: 80 },
      rightShoulder: { x: 130, y: 80 },
      leftKnee: { x: 95, y: 230 },
      rightKnee: { x: 125, y: 230 }
    }
    const r = evaluateSittingFromPixels(points, height)
    expect(r.isSitting).toBe(true)
    expect(r.sittingByKnees).toBe(true)
  })
})

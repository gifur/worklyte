import { describe, it, expect } from 'vitest'
import {
  PersonalizedDrinkTemplateDetector,
  dtwDistance,
  extractHolisticDrinkFeature,
  trimDrinkFeatureSequence
} from '../src/lib/drink-template-detector.js'

function makeFaceLandmarks() {
  const face = Array.from({ length: 15 }, () => ({ x: 0.5, y: 0.5, z: 0 }))
  face[0] = { x: 0.5, y: 0.2, z: 0 }
  face[1] = { x: 0.5, y: 0.8, z: 0 }
  face[13] = { x: 0.5, y: 0.48, z: 0 }
  face[14] = { x: 0.5, y: 0.52, z: 0 }
  return face
}

function makeHandLandmarks(offsetX = 0.02, offsetY = 0.02) {
  return Array.from({ length: 21 }, (_, i) => ({
    x: 0.5 + offsetX + (i % 5) * 0.005,
    y: 0.5 + offsetY + Math.floor(i / 5) * 0.005,
    z: 0
  }))
}

function makeHolisticResults(offsetX = 0.02, offsetY = 0.02) {
  return {
    faceLandmarks: makeFaceLandmarks(),
    rightHandLandmarks: makeHandLandmarks(offsetX, offsetY)
  }
}

describe('drink template detector', () => {
  it('extracts a normalized drink feature vector from Holistic landmarks', () => {
    const feature = extractHolisticDrinkFeature(makeHolisticResults())
    expect(feature).toBeTruthy()
    expect(feature.side).toBe('right')
    expect(feature.vector).toHaveLength(17)
    expect(Number.isFinite(feature.handMouthDistance)).toBe(true)
  })

  it('trims feature sequences around the center window', () => {
    const sequence = Array.from({ length: 10 }, (_, i) => [i])
    expect(trimDrinkFeatureSequence(sequence, 4)).toEqual([[3], [4], [5], [6]])
  })

  it('returns zero DTW distance for identical sequences', () => {
    const sequence = [[0, 1], [1, 2], [2, 3]]
    expect(dtwDistance(sequence, sequence)).toBe(0)
  })

  it('confirms after repeated template matches', () => {
    const first = extractHolisticDrinkFeature(makeHolisticResults())
    const detector = new PersonalizedDrinkTemplateDetector({
      templates: [{ id: 1, sequence: [first.vector] }],
      minFrames: 1,
      threshold: 0.001,
      confirmFrames: 2,
      confirmWindowSize: 2,
      cooldownMs: 1000
    })

    expect(detector.update(makeHolisticResults()).confirmed).toBe(false)
    expect(detector.update(makeHolisticResults()).confirmed).toBe(true)
  })

  it('suppresses positive matches when a negative hand-near-face template is closer', () => {
    const positive = extractHolisticDrinkFeature(makeHolisticResults(0.1, 0.1))
    const negative = extractHolisticDrinkFeature(makeHolisticResults(0.02, 0.02))
    const detector = new PersonalizedDrinkTemplateDetector({
      templates: [{ id: 1, sequence: [positive.vector] }],
      negativeTemplates: [{ id: 2, sequence: [negative.vector] }],
      minFrames: 1,
      threshold: 1,
      negativeThreshold: 0.001,
      confirmFrames: 1,
      confirmWindowSize: 1,
      cooldownMs: 1000
    })

    const result = detector.update(makeHolisticResults(0.02, 0.02))

    expect(result.confirmed).toBe(false)
    expect(result.match.blockedByNegative).toBe(true)
    expect(result.match.negativeMatched).toBe(true)
  })

  it('uses a more sensitive negative threshold independently from the positive threshold', () => {
    const positive = extractHolisticDrinkFeature(makeHolisticResults(0.1, 0.1))
    const negative = extractHolisticDrinkFeature(makeHolisticResults(0.02, 0.02))
    const detector = new PersonalizedDrinkTemplateDetector({
      templates: [{ id: 1, sequence: [positive.vector] }],
      negativeTemplates: [{ id: 2, sequence: [negative.vector] }],
      minFrames: 1,
      threshold: 0.001,
      negativeThreshold: 1,
      confirmFrames: 1,
      confirmWindowSize: 1,
      cooldownMs: 1000
    })

    const result = detector.update(makeHolisticResults(0.02, 0.02))

    expect(result.match.positiveMatched).toBe(false)
    expect(result.match.negativeMatched).toBe(true)
    expect(result.match.blockedByNegative).toBe(true)
  })

  it('applies zero thresholds and trims the runtime window when reconfigured', () => {
    const detector = new PersonalizedDrinkTemplateDetector({
      windowFrames: 4,
      threshold: 1,
      negativeThreshold: 1
    })
    detector.window = [[1], [2], [3], [4]]

    const changed = detector.configure({
      windowFrames: 2,
      threshold: 0,
      negativeThreshold: 0
    })

    expect(changed).toBe(true)
    expect(detector.threshold).toBe(0)
    expect(detector.negativeThreshold).toBe(0)
    expect(detector.window).toEqual([[3], [4]])
  })
})

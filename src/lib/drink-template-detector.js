import DrinkDetector from './drink-detector.js'

export function getLandmarkDistance(a, b) {
  if (!a || !b) return Infinity
  const dx = (a.x || 0) - (b.x || 0)
  const dy = (a.y || 0) - (b.y || 0)
  const dz = (a.z || 0) - (b.z || 0)
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

export function getNormalizedMouthCenter(faceLandmarks) {
  if (!faceLandmarks || faceLandmarks.length === 0) return null
  const upper = faceLandmarks[13] || faceLandmarks[0]
  const lower = faceLandmarks[14] || faceLandmarks[17]
  if (!upper || !lower) return null
  return {
    x: ((upper.x || 0) + (lower.x || 0)) / 2,
    y: ((upper.y || 0) + (lower.y || 0)) / 2,
    z: ((upper.z || 0) + (lower.z || 0)) / 2
  }
}

export function getNormalizedFaceScale(faceLandmarks) {
  if (!faceLandmarks || faceLandmarks.length === 0) return 0.2
  let minY = Infinity
  let maxY = -Infinity
  faceLandmarks.forEach(point => {
    if (typeof point.y !== 'number') return
    minY = Math.min(minY, point.y)
    maxY = Math.max(maxY, point.y)
  })
  const height = maxY - minY
  return height > 0.02 ? height : 0.2
}

export function getHandScale(handLandmarks, faceScale) {
  if (!handLandmarks || handLandmarks.length < 18) return faceScale
  const palm = getLandmarkDistance(handLandmarks[5], handLandmarks[17])
  return Math.max(palm, faceScale * 0.15, 0.01)
}

export function extractHandShapeFeatures(handLandmarks, handScale) {
  const wrist = handLandmarks?.[0]
  if (!wrist) return new Array(13).fill(0)
  const selected = [4, 8, 12, 16, 20]
  const shape = []
  selected.forEach(index => {
    const point = handLandmarks[index]
    shape.push(point ? ((point.x || 0) - (wrist.x || 0)) / handScale : 0)
    shape.push(point ? ((point.y || 0) - (wrist.y || 0)) / handScale : 0)
  })
  const thumbIndex = getLandmarkDistance(handLandmarks[4], handLandmarks[8]) / handScale
  const palmWidth = getLandmarkDistance(handLandmarks[5], handLandmarks[17]) / handScale
  const middleCurl = getLandmarkDistance(handLandmarks[12], handLandmarks[0]) / handScale
  shape.push(thumbIndex, palmWidth, middleCurl)
  return shape
}

export function extractHolisticDrinkFeature(results, previousFeature = null) {
  if (!results?.faceLandmarks) return null
  const mouth = getNormalizedMouthCenter(results.faceLandmarks)
  if (!mouth) return null
  const faceScale = getNormalizedFaceScale(results.faceLandmarks)
  const hands = [
    { side: 'left', landmarks: results.leftHandLandmarks },
    { side: 'right', landmarks: results.rightHandLandmarks }
  ].filter(item => item.landmarks && item.landmarks.length >= 21)
  if (hands.length === 0) return null

  let best = null
  hands.forEach(hand => {
    const wrist = hand.landmarks[0]
    const dist = getLandmarkDistance(wrist, mouth) / faceScale
    if (!best || dist < best.dist) best = { ...hand, wrist, dist }
  })
  if (!best) return null

  const handScale = getHandScale(best.landmarks, faceScale)
  const prevWrist = previousFeature?.side === best.side ? previousFeature.wrist : null
  const wristSpeed = prevWrist ? getLandmarkDistance(best.wrist, prevWrist) / faceScale : 0
  const distanceDelta = previousFeature?.side === best.side && Number.isFinite(previousFeature.handMouthDistance)
    ? previousFeature.handMouthDistance - best.dist
    : 0
  const shape = extractHandShapeFeatures(best.landmarks, handScale)
  const sideValue = best.side === 'left' ? -1 : 1
  const vector = [
    best.dist,
    wristSpeed,
    distanceDelta,
    sideValue,
    ...shape
  ]
  return {
    vector,
    side: best.side,
    wrist: { x: best.wrist.x || 0, y: best.wrist.y || 0, z: best.wrist.z || 0 },
    handMouthDistance: best.dist
  }
}

export function vectorDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity
  let sum = 0
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i]
    sum += d * d
  }
  return Math.sqrt(sum / a.length)
}

export function dtwDistance(sequenceA, sequenceB) {
  if (!sequenceA?.length || !sequenceB?.length) return Infinity
  const rows = sequenceA.length + 1
  const cols = sequenceB.length + 1
  const dp = Array.from({ length: rows }, () => new Array(cols).fill(Infinity))
  dp[0][0] = 0
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = vectorDistance(sequenceA[i - 1], sequenceB[j - 1])
      dp[i][j] = cost + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
    }
  }
  return dp[sequenceA.length][sequenceB.length] / (sequenceA.length + sequenceB.length)
}

export function trimDrinkFeatureSequence(features, maxFrames = 30) {
  if (!features?.length) return []
  const vectors = features.map(item => item.vector || item).filter(Boolean)
  if (vectors.length <= maxFrames) return vectors
  const start = Math.max(0, Math.floor((vectors.length - maxFrames) / 2))
  return vectors.slice(start, start + maxFrames)
}

export function matchDrinkTemplates(windowVectors, templates, { minFrames = 8, threshold = 0.36 } = {}) {
  if (!templates?.length || windowVectors.length < minFrames) {
    return { matched: false, score: Infinity, template: null }
  }
  let best = { score: Infinity, template: null }
  templates.forEach(template => {
    const score = dtwDistance(windowVectors, template.sequence)
    if (score < best.score) best = { score, template }
  })
  return { matched: best.score <= threshold, score: best.score, template: best.template }
}

function isNegativeMatch(positiveMatch, negativeMatch) {
  if (!negativeMatch?.matched) return false
  if (!positiveMatch?.matched) return true
  return negativeMatch.score <= positiveMatch.score
}

export class PersonalizedDrinkTemplateDetector {
  constructor({
    templates = [],
    negativeTemplates = [],
    windowFrames = 30,
    minFrames = 8,
    threshold = 0.36,
    negativeThreshold = threshold,
    confirmFrames = 2,
    confirmWindowSize = 4,
    cooldownMs = 20 * 1000
  } = {}) {
    this.templates = templates
    this.negativeTemplates = negativeTemplates
    this.windowFrames = windowFrames
    this.minFrames = minFrames
    this.threshold = threshold
    this.negativeThreshold = negativeThreshold
    this.window = []
    this.lastFeature = null
    this.lastMatch = null
    this.confirmDetector = new DrinkDetector({
      confirmFrames,
      windowSize: confirmWindowSize,
      cooldownMs
    })
  }

  configure({ windowFrames, minFrames, threshold, negativeThreshold } = {}) {
    let changed = false
    if (windowFrames !== undefined && windowFrames !== this.windowFrames) {
      this.windowFrames = windowFrames
      changed = true
      if (this.window.length > this.windowFrames) {
        this.window = this.window.slice(-this.windowFrames)
      }
    }
    if (minFrames !== undefined && minFrames !== this.minFrames) {
      this.minFrames = minFrames
      changed = true
    }
    if (threshold !== undefined && threshold !== this.threshold) {
      this.threshold = threshold
      changed = true
    }
    if (negativeThreshold !== undefined && negativeThreshold !== this.negativeThreshold) {
      this.negativeThreshold = negativeThreshold
      changed = true
    }
    return changed
  }

  setTemplates(templates = [], negativeTemplates = []) {
    this.templates = templates
    this.negativeTemplates = negativeTemplates
  }

  resetRuntime() {
    this.window = []
    this.lastFeature = null
    this.lastMatch = null
    this.confirmDetector.reset()
  }

  extractFeature(results) {
    const feature = extractHolisticDrinkFeature(results, this.lastFeature)
    if (!feature) {
      this.lastFeature = null
      return null
    }
    this.lastFeature = feature
    return feature
  }

  update(results) {
    const feature = this.extractFeature(results)
    if (!feature) {
      this.lastMatch = null
      return { confirmed: false, feature: null, match: null }
    }
    if (!this.templates.length) {
      return { confirmed: false, feature, match: null }
    }
    this.window.push(feature.vector)
    if (this.window.length > this.windowFrames) this.window.shift()
    const positiveMatch = matchDrinkTemplates(this.window, this.templates, {
      minFrames: this.minFrames,
      threshold: this.threshold
    })
    const negativeMatch = matchDrinkTemplates(this.window, this.negativeTemplates, {
      minFrames: this.minFrames,
      threshold: this.negativeThreshold
    })
    const blockedByNegative = isNegativeMatch(positiveMatch, negativeMatch)
    const matched = positiveMatch.matched && !blockedByNegative
    this.lastMatch = positiveMatch.score < Infinity
      ? {
          matched,
          positiveMatched: positiveMatch.matched,
          negativeMatched: negativeMatch.matched,
          blockedByNegative,
          score: positiveMatch.score,
          negativeScore: negativeMatch.score,
          threshold: this.threshold,
          negativeThreshold: this.negativeThreshold,
          template: positiveMatch.template,
          negativeTemplate: negativeMatch.template,
          at: Date.now()
        }
      : null
    return {
      confirmed: this.confirmDetector.update(matched),
      feature,
      match: this.lastMatch
    }
  }
}

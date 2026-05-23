// Small utility functions for detection logic (pure, unit-testable)
export function toPixelPoint(p, overlayWidth = 640, overlayHeight = 480) {
  if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return null
  const isNormalized = Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1
  return {
    x: isNormalized ? p.x * overlayWidth : p.x,
    y: isNormalized ? p.y * overlayHeight : p.y,
    z: p.z !== undefined ? (isNormalized ? p.z * overlayWidth : p.z) : undefined
  }
}

export function distance(p1, p2) {
  if (!p1 || !p2) return Infinity
  const dx = p1.x - p2.x
  const dy = p1.y - p2.y
  return Math.sqrt(dx * dx + dy * dy)
}

export function isFacing(nose, leftEye, rightEye, thresholdPx = 30) {
  if (!nose || !leftEye || !rightEye) return false
  const eyeCenterX = (leftEye.x + rightEye.x) / 2
  const diff = Math.abs(nose.x - eyeCenterX)
  return diff < thresholdPx
}

export function isWithinThreshold(p1, p2, thresholdPx) {
  if (!p1 || !p2) return false
  return distance(p1, p2) < thresholdPx
}

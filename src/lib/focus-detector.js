// 纯函数：基于像素坐标判断是否面向摄像头/注视
export function evaluateFocusFromPixels(nose, leftEye, rightEye, options = {}) {
  const opts = Object.assign({ thresholdPx: 30, yawThresholdDeg: 15 }, options)
  if (!nose || !leftEye || !rightEye) return { isFacing: null }

  // eye center horizontal diff
  const eyeCenterX = (leftEye.x + rightEye.x) / 2
  const diff = Math.abs(nose.x - eyeCenterX)

  // estimate face "yaw" from eye z coordinates if available
  let yawDegrees = 0
  if (typeof leftEye.z === 'number' && typeof rightEye.z === 'number') {
    const leftCenterZ = leftEye.z
    const rightCenterZ = rightEye.z
    const xDiff = Math.abs(rightEye.x - leftEye.x) || 1
    const zDiff = leftCenterZ - rightCenterZ
    const yawRadians = Math.atan2(zDiff, xDiff)
    yawDegrees = Math.abs(yawRadians * 180 / Math.PI)
  }

  // derive adaptive threshold from inter-eye distance (face scale)
  const eyeDistance = Math.abs(rightEye.x - leftEye.x) || 0
  const faceWidthEstimate = eyeDistance > 0 ? eyeDistance * 2 : 0
  const adaptiveThreshold = faceWidthEstimate > 0 ? Math.max(10, faceWidthEstimate * 0.12) : opts.thresholdPx

  const thresholdPx = options.thresholdPx || adaptiveThreshold

  // combine horizontal alignment and yaw check
  const isFacing = diff < thresholdPx && yawDegrees < (opts.yawThresholdDeg || 15)
  return { isFacing, diff, thresholdPx, yawDegrees }
}

export function evaluateFocusFromPose(pose, toPixelPoint, options = {}) {
  const keypoints = pose.keypoints || []
  const byName = (names) => keypoints.find(k => names.includes(k.name) || names.includes(k.part))
  const noseRaw = byName(['nose'])
  const leftEyeRaw = byName(['left_eye', 'leftEye'])
  const rightEyeRaw = byName(['right_eye', 'rightEye'])
  if (!noseRaw || !leftEyeRaw || !rightEyeRaw) return { isFacing: null }
  const nose = toPixelPoint(noseRaw)
  const leftEye = toPixelPoint(leftEyeRaw)
  const rightEye = toPixelPoint(rightEyeRaw)
  return evaluateFocusFromPixels(nose, leftEye, rightEye, options)
}

export default { evaluateFocusFromPixels, evaluateFocusFromPose }

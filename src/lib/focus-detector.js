// 纯函数：基于像素坐标判断是否面向摄像头/注视
export function evaluateFocusFromPixels(nose, leftEye, rightEye, options = {}) {
  const opts = Object.assign({ thresholdPx: 30 }, options)
  if (!nose || !leftEye || !rightEye) return { isFacing: null }
  const eyeCenterX = (leftEye.x + rightEye.x) / 2
  const diff = Math.abs(nose.x - eyeCenterX)
  const isFacing = diff < opts.thresholdPx
  return { isFacing, diff, thresholdPx: opts.thresholdPx }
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

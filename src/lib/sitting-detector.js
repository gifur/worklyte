// 纯函数：基于像素坐标判断是否坐着，便于单元测试
export function evaluateSittingFromPixels(points, height, options = {}) {
  const opts = Object.assign({ torsoRatioThreshold: 0.28, kneeHipRatio: 0.22 }, options)
  const { leftHip, rightHip, leftShoulder, rightShoulder, leftKnee, rightKnee } = points
  if (!leftHip || !rightHip || !leftShoulder || !rightShoulder) {
    return { isSitting: null, reason: 'missing_points' }
  }
  const hipY = (leftHip.y + rightHip.y) / 2
  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2
  const hipShoulderDist = hipY - shoulderY
  const torsoRatio = hipShoulderDist / height

  let kneeHipDist = null
  if (leftKnee && rightKnee) {
    const kneeY = (leftKnee.y + rightKnee.y) / 2
    kneeHipDist = kneeY - hipY
  }

  const sittingByTorso = torsoRatio < opts.torsoRatioThreshold
  const sittingByKnees = kneeHipDist !== null ? kneeHipDist < height * opts.kneeHipRatio : false
  const isSitting = sittingByTorso || sittingByKnees

  return {
    isSitting,
    torsoRatio,
    hipShoulderDist,
    kneeHipDist,
    sittingByTorso,
    sittingByKnees
  }
}

// 辅助：从 pose keypoints（可能是 normalized 或 pixel）转换并评估
export function evaluateSittingFromPose(pose, toPixelPoint, overlayHeight, options = {}) {
  const keypoints = pose.keypoints || []
  const byName = (names) => keypoints.find(k => names.includes(k.name) || names.includes(k.part))

  const leftHipRaw = byName(['left_hip', 'leftHip'])
  const rightHipRaw = byName(['right_hip', 'rightHip'])
  const leftShoulderRaw = byName(['left_shoulder', 'leftShoulder'])
  const rightShoulderRaw = byName(['right_shoulder', 'rightShoulder'])
  const leftKneeRaw = byName(['left_knee', 'leftKnee'])
  const rightKneeRaw = byName(['right_knee', 'rightKnee'])

  const leftHip = leftHipRaw ? toPixelPoint(leftHipRaw) : null
  const rightHip = rightHipRaw ? toPixelPoint(rightHipRaw) : null
  const leftShoulder = leftShoulderRaw ? toPixelPoint(leftShoulderRaw) : null
  const rightShoulder = rightShoulderRaw ? toPixelPoint(rightShoulderRaw) : null
  const leftKnee = leftKneeRaw ? toPixelPoint(leftKneeRaw) : null
  const rightKnee = rightKneeRaw ? toPixelPoint(rightKneeRaw) : null

  return evaluateSittingFromPixels({ leftHip, rightHip, leftShoulder, rightShoulder, leftKnee, rightKnee }, overlayHeight, options)
}

export default {
  evaluateSittingFromPixels,
  evaluateSittingFromPose
}

const DEFAULT_MULTIPLIERS = Object.freeze({
  normal: { pose: 1, object: 1, holistic: 1, faceApi: 1 },
  stableLow: { pose: 3, object: 5, holistic: 3, faceApi: 3 },
  awayLow: { pose: 8, object: 20, holistic: 20, faceApi: 6 },
  nonPrimaryLow: { pose: 6, object: 12, holistic: 12, faceApi: 3 },
  dndLow: { pose: 10, object: 20, holistic: 20, faceApi: 6 },
  postponeLow: { pose: 6, object: 12, holistic: 12, faceApi: 4 }
})

const DEFAULT_LIMITS = Object.freeze({
  poseMaxMs: 3000,
  objectMaxMs: 10000,
  holisticMaxMs: 5000,
  faceApiMaxMs: 5000
})

function clampInterval(value, max) {
  const next = Math.max(1, Number(value || 1))
  return Math.min(next, max)
}

function buildIntervals(baseIntervals, multipliers, limits) {
  return {
    poseIntervalMs: clampInterval(baseIntervals.poseIntervalMs * multipliers.pose, limits.poseMaxMs),
    objectIntervalMs: clampInterval(baseIntervals.objectIntervalMs * multipliers.object, limits.objectMaxMs),
    holisticIntervalMs: clampInterval(baseIntervals.holisticIntervalMs * multipliers.holistic, limits.holisticMaxMs),
    faceApiIntervalMs: clampInterval(baseIntervals.faceApiIntervalMs * multipliers.faceApi, limits.faceApiMaxMs)
  }
}

export function createDetectionScheduler({
  now = () => Date.now(),
  stableQuietMs = 120000,
  awayDebounceMs = 5000,
  nonPrimaryDebounceMs = 3000,
  recentOperationHoldMs = 10000,
  multipliers = DEFAULT_MULTIPLIERS,
  limits = DEFAULT_LIMITS
} = {}) {
  let awaySince = null
  let nonPrimarySince = null
  let recentOperationUntil = 0
  let lastMode = 'normal'
  let lastReason = 'initial'

  function markUserOperation(at = now(), holdMs = recentOperationHoldMs) {
    recentOperationUntil = Math.max(recentOperationUntil, at + holdMs)
  }

  function update({
    at = now(),
    baseIntervals,
    currentMode = 'detect',
    appDndActive = currentMode === 'dnd',
    systemDndActive = false,
    monitorDnd = true,
    postponeActive = false,
    drinkTrainingActive = false,
    rawHasFace = false,
    isPresent = false,
    presenceStateStabilization = false,
    primaryLockEnabled = false,
    primaryMatch = false,
    motionActive = false,
    motionQuietMs = 0
  }) {
    const base = {
      poseIntervalMs: Number(baseIntervals?.poseIntervalMs || 1),
      objectIntervalMs: Number(baseIntervals?.objectIntervalMs || 1),
      holisticIntervalMs: Number(baseIntervals?.holisticIntervalMs || 1),
      faceApiIntervalMs: Number(baseIntervals?.faceApiIntervalMs || 1)
    }

    const effectiveDndActive = appDndActive || (monitorDnd && systemDndActive)
    const awayCandidate = presenceStateStabilization
      ? (!isPresent && !rawHasFace)
      : (!rawHasFace)
    const nonPrimaryCandidate = rawHasFace && primaryLockEnabled && !primaryMatch

    awaySince = awayCandidate ? (awaySince ?? at) : null
    nonPrimarySince = nonPrimaryCandidate ? (nonPrimarySince ?? at) : null

    const awayStable = awaySince !== null && at - awaySince >= awayDebounceMs
    const nonPrimaryStable = nonPrimarySince !== null && at - nonPrimarySince >= nonPrimaryDebounceMs

    let mode = 'normal'
    let reason = 'normal'

    if (drinkTrainingActive) {
      reason = 'drink-training'
    } else if (at < recentOperationUntil) {
      reason = 'recent-operation'
    } else if (effectiveDndActive) {
      mode = 'dndLow'
      reason = appDndActive ? 'app-dnd' : 'system-dnd'
    } else if (postponeActive) {
      mode = 'postponeLow'
      reason = 'postpone'
    } else if (awayStable) {
      mode = 'awayLow'
      reason = 'away-stable'
    } else if (nonPrimaryStable) {
      mode = 'nonPrimaryLow'
      reason = 'non-primary-stable'
    } else if (motionActive) {
      reason = 'motion-active'
    } else if (isPresent && motionQuietMs >= stableQuietMs) {
      mode = 'stableLow'
      reason = 'quiet-stable'
    }

    lastMode = mode
    lastReason = reason

    return {
      mode,
      reason,
      ...buildIntervals(base, multipliers[mode] || multipliers.normal, limits),
      allowPose: mode !== 'dndLow',
      allowObject: mode === 'normal' || mode === 'stableLow',
      allowHolistic: mode === 'normal' || mode === 'stableLow',
      allowFaceApi: mode !== 'awayLow'
    }
  }

  function getSnapshot() {
    return {
      mode: lastMode,
      reason: lastReason,
      awaySince,
      nonPrimarySince,
      recentOperationUntil
    }
  }

  return {
    update,
    markUserOperation,
    getSnapshot
  }
}

export default createDetectionScheduler

function getPointPosition(point, frame = {}) {
  if (!point || typeof point.x !== 'number' || typeof point.y !== 'number') return null
  const width = Number(frame.width || frame.videoWidth || 0)
  const height = Number(frame.height || frame.videoHeight || 0)
  const x = width > 0 && Math.abs(point.x) > 1 ? point.x / width : point.x
  const y = height > 0 && Math.abs(point.y) > 1 ? point.y / height : point.y
  return { x, y }
}

function getTrackedPoints(points, indices, frame) {
  if (!Array.isArray(points)) return []
  const source = indices?.length ? indices.map(index => points[index]).filter(Boolean) : points
  return source
    .map(point => getPointPosition(point, frame))
    .filter(Boolean)
}

export function createMotionActivityTracker({
  activeThreshold = 0.035,
  activeHoldMs = 8000,
  quietAfterMs = 120000,
  trackedIndices = [1, 33, 133, 152, 263, 362]
} = {}) {
  let previousPoints = []
  let lastSampleAt = 0
  let lastActiveAt = 0
  let activeUntil = 0
  let lastScore = 0

  function update(points, {
    now = Date.now(),
    frame = {},
    indices = trackedIndices
  } = {}) {
    const nextPoints = getTrackedPoints(points, indices, frame)
    if (!nextPoints.length) {
      previousPoints = []
      lastScore = 0
      return getSnapshot(now)
    }

    if (previousPoints.length) {
      const count = Math.min(previousPoints.length, nextPoints.length)
      let total = 0
      for (let i = 0; i < count; i += 1) {
        const dx = nextPoints[i].x - previousPoints[i].x
        const dy = nextPoints[i].y - previousPoints[i].y
        total += Math.sqrt(dx * dx + dy * dy)
      }
      lastScore = total / count
      if (lastScore >= activeThreshold) {
        lastActiveAt = now
        activeUntil = now + activeHoldMs
      }
    }

    previousPoints = nextPoints
    lastSampleAt = now
    return getSnapshot(now)
  }

  function markActive(now = Date.now(), holdMs = activeHoldMs) {
    lastActiveAt = now
    activeUntil = Math.max(activeUntil, now + holdMs)
    return getSnapshot(now)
  }

  function reset() {
    previousPoints = []
    lastSampleAt = 0
    lastActiveAt = 0
    activeUntil = 0
    lastScore = 0
  }

  function getSnapshot(now = Date.now()) {
    const active = now < activeUntil
    const quietMs = lastActiveAt ? Math.max(0, now - lastActiveAt) : Math.max(0, now - lastSampleAt)
    const quiet = !active && quietMs >= quietAfterMs
    return {
      level: active ? 'active' : quiet ? 'quiet' : 'normal',
      active,
      quiet,
      score: lastScore,
      quietMs,
      lastSampleAt,
      lastActiveAt,
      activeUntil
    }
  }

  return {
    update,
    markActive,
    reset,
    getSnapshot
  }
}

export default createMotionActivityTracker

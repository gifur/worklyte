export function createWorktimeTracker({
  now = () => Date.now(),
  initialDate = new Date().toDateString()
} = {}) {
  let dailyWorkTime = 0
  let dailyOvertime = 0
  let lastWorkCheckTime = now()
  let lastDate = initialDate

  function getSnapshot() {
    return {
      dailyWorkTime,
      dailyOvertime,
      lastDate
    }
  }

  function hydrate({ work = null, overtime = null, date = null } = {}) {
    if (work != null) dailyWorkTime = work
    if (overtime != null) dailyOvertime = overtime
    if (date) lastDate = date
  }

  function resetTotals(date = lastDate) {
    dailyWorkTime = 0
    dailyOvertime = 0
    lastDate = date
  }

  function consumeElapsedMinutes(timestamp = now()) {
    const elapsedMs = timestamp - lastWorkCheckTime
    lastWorkCheckTime = timestamp
    return elapsedMs / 60000
  }

  function addWork(minutes) {
    dailyWorkTime += minutes
    return dailyWorkTime
  }

  function addOvertime(minutes) {
    dailyOvertime += minutes
    return dailyOvertime
  }

  return {
    getSnapshot,
    hydrate,
    resetTotals,
    consumeElapsedMinutes,
    addWork,
    addOvertime
  }
}

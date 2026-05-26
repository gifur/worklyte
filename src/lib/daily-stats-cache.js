import logger from './logger.js'

const EMPTY_DAILY_STATS = Object.freeze({
  blinkReminders: 0,
  sitReminders: 0,
  drinkReminders: 0,
  workTime: 0,
  overtime: 0
})

function normalizeDailyStats(value) {
  return {
    ...EMPTY_DAILY_STATS,
    ...(value || {})
  }
}

export function createDailyStatsCache({
  statsApi,
  flushIntervalMs = 30 * 1000
}) {
  const cache = new Map()
  const dirtyDates = new Set()
  let currentFlushIntervalMs = Math.max(1000, Number(flushIntervalMs) || 30 * 1000)
  let flushTimer = null
  let flushPromise = null

  function scheduleFlush() {
    if (flushTimer) return
    flushTimer = setTimeout(() => {
      flushTimer = null
      flush().catch(err => logger.warn('daily stats cache flush failed', err))
    }, currentFlushIntervalMs)
  }

  function setFlushIntervalMs(nextIntervalMs) {
    const normalized = Math.max(1000, Number(nextIntervalMs) || currentFlushIntervalMs)
    if (normalized === currentFlushIntervalMs) return
    currentFlushIntervalMs = normalized
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
      scheduleFlush()
    }
  }

  async function loadDailyStatsForDate(date) {
    if (cache.has(date)) return { ...cache.get(date) }
    const loaded = normalizeDailyStats(await statsApi.loadDailyStatsForDate(date))
    cache.set(date, loaded)
    return { ...loaded }
  }

  async function saveDailyStats(date, stats) {
    cache.set(date, normalizeDailyStats(stats))
    dirtyDates.add(date)
    scheduleFlush()
    return true
  }

  async function updateDailyStats(date, updater) {
    const current = await loadDailyStatsForDate(date)
    const next = normalizeDailyStats(updater({ ...current }) || current)
    await saveDailyStats(date, next)
    return { ...next }
  }

  async function getStatsForPeriod(startDate, endDate) {
    const totals = {
      blinkReminders: 0,
      sitReminders: 0,
      drinkReminders: 0,
      workTime: 0,
      overtime: 0
    }

    const current = new Date(startDate)
    const end = new Date(endDate)
    while (current <= end) {
      const dateStr = statsApi.formatLocalDate(current)
      const dailyStats = await loadDailyStatsForDate(dateStr)
      totals.blinkReminders += dailyStats.blinkReminders || 0
      totals.sitReminders += dailyStats.sitReminders || 0
      totals.drinkReminders += dailyStats.drinkReminders || 0
      totals.workTime += dailyStats.workTime || 0
      totals.overtime += dailyStats.overtime || 0
      current.setDate(current.getDate() + 1)
    }

    return totals
  }

  async function flush() {
    if (flushPromise) return flushPromise
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
    }

    flushPromise = (async () => {
      const dates = Array.from(dirtyDates)
      for (const date of dates) {
        const value = cache.get(date)
        if (!value) {
          dirtyDates.delete(date)
          continue
        }
        await statsApi.saveDailyStats(date, value)
        dirtyDates.delete(date)
      }
    })().finally(() => {
      flushPromise = null
      if (dirtyDates.size > 0) scheduleFlush()
    })

    return flushPromise
  }

  async function resetAllStats() {
    await flush()
    const ok = await statsApi.resetAllStats()
    if (ok) {
      cache.clear()
      dirtyDates.clear()
    }
    return ok
  }

  return {
    formatLocalDate: statsApi.formatLocalDate,
    loadDailyStats: statsApi.loadDailyStats,
    loadDailyStatsForDate,
    saveDailyStats,
    updateDailyStats,
    getStatsForPeriod,
    resetAllStats,
    flush,
    setFlushIntervalMs
  }
}

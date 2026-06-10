import { getStoreItem, setStoreItem, listStoreKeys, deleteStoreItem } from './store.js'
import logger from './logger.js'

export function formatLocalDate(date) {
  const d = new Date(date)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export async function loadDailyStats() {
  try {
    const savedWork = await getStoreItem('worklyte.dailyWorkTime')
    const savedOvertime = await getStoreItem('worklyte.dailyOvertime')
    const savedDate = await getStoreItem('worklyte.lastDate')
    return {
      work: savedWork != null ? parseFloat(savedWork) : null,
      overtime: savedOvertime != null ? parseFloat(savedOvertime) : null,
      lastDate: savedDate || null
    }
  } catch (err) {
    logger.warn('stats.loadDailyStats failed', err)
    return { work: null, overtime: null, lastDate: null }
  }
}

export async function saveDailyStats(date, stats) {
  const key = `worklyte.stats.${date}`
  try {
    await setStoreItem(key, stats)
    return true
  } catch (err) {
    logger.warn('stats.saveDailyStats failed', err)
    return false
  }
}

export async function loadDailyStatsForDate(date) {
  const key = `worklyte.stats.${date}`
  try {
    const data = await getStoreItem(key)
    return data ? data : {
      blinkReminders: 0,
      sitReminders: 0,
      drinkReminders: 0,
      inputReminders: 0,
      manualDrinkConfirmations: 0,
      workTime: 0,
      overtime: 0
    }
  } catch (err) {
    logger.warn('stats.loadDailyStatsForDate failed', err)
    return {
      blinkReminders: 0,
      sitReminders: 0,
      drinkReminders: 0,
      inputReminders: 0,
      manualDrinkConfirmations: 0,
      workTime: 0,
      overtime: 0
    }
  }
}

export async function getStatsForPeriod(startDate, endDate) {
  const stats = {
    blinkReminders: 0,
    sitReminders: 0,
    drinkReminders: 0,
    inputReminders: 0,
    manualDrinkConfirmations: 0,
    workTime: 0,
    overtime: 0
  }

  const current = new Date(startDate)
  const end = new Date(endDate)

  while (current <= end) {
    const dateStr = formatLocalDate(current)
    const dailyStats = await loadDailyStatsForDate(dateStr)
    stats.blinkReminders += dailyStats.blinkReminders || 0
    stats.sitReminders += dailyStats.sitReminders || 0
    stats.drinkReminders += dailyStats.drinkReminders || 0
    stats.inputReminders += dailyStats.inputReminders || 0
    stats.manualDrinkConfirmations += dailyStats.manualDrinkConfirmations || 0
    stats.workTime += dailyStats.workTime || 0
    stats.overtime += dailyStats.overtime || 0
    current.setDate(current.getDate() + 1)
  }

  return stats
}

export async function resetAllStats() {
  try {
    const keys = await listStoreKeys()
    for (const key of keys) {
      if (key && key.startsWith('worklyte.stats.')) {
        await deleteStoreItem(key)
      }
    }
    await setStoreItem('worklyte.dailyWorkTime', '0')
    await setStoreItem('worklyte.dailyOvertime', '0')
    await setStoreItem('worklyte.lastDate', new Date().toDateString())
    return true
  } catch (err) {
    logger.error('stats.resetAllStats failed', err)
    return false
  }
}


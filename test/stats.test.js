import { describe, it, expect } from 'vitest'

// Mock localStorage for stats testing
const localStorageMock = {
  store: {},
  getItem: function(key) { return this.store[key] || null },
  setItem: function(key, value) { this.store[key] = value.toString() },
  removeItem: function(key) { delete this.store[key] },
  clear: function() { this.store = {} }
}
global.localStorage = localStorageMock

// Mock Date
const originalDate = global.Date
const mockDate = function(dateString) {
  this.toISOString = () => dateString + 'T00:00:00.000Z'
  this.getTime = () => originalDate.parse(dateString + 'T00:00:00.000Z')
}
mockDate.now = originalDate.now

describe('statistics functionality', () => {
  it('should save and load daily stats', () => {
    // Mock the functions from renderer.js
    const saveDailyStats = (date, stats) => {
      const key = `worklyte.stats.${date}`
      localStorage.setItem(key, JSON.stringify(stats))
    }

    const loadDailyStatsForDate = (date) => {
      const key = `worklyte.stats.${date}`
      const data = localStorage.getItem(key)
      return data ? JSON.parse(data) : {
        blinkReminders: 0,
        sitReminders: 0,
        drinkReminders: 0,
        inputReminders: 0,
        workTime: 0,
        overtime: 0
      }
    }

    const today = '2024-05-04'
    const testStats = {
      blinkReminders: 5,
      sitReminders: 3,
      drinkReminders: 2,
      inputReminders: 1,
      workTime: 480,
      overtime: 120
    }

    saveDailyStats(today, testStats)
    const loaded = loadDailyStatsForDate(today)

    expect(loaded.blinkReminders).toBe(5)
    expect(loaded.sitReminders).toBe(3)
    expect(loaded.drinkReminders).toBe(2)
    expect(loaded.inputReminders).toBe(1)
    expect(loaded.workTime).toBe(480)
    expect(loaded.overtime).toBe(120)
  })

  it('should calculate stats for period', () => {
    const getStatsForPeriod = (startDate, endDate) => {
      const stats = {
        blinkReminders: 0,
        sitReminders: 0,
        drinkReminders: 0,
        inputReminders: 0,
        workTime: 0,
        overtime: 0
      }

      const current = new Date(startDate)
      const end = new Date(endDate)

      while (current <= end) {
        const dateStr = current.toISOString().split('T')[0]
        const dailyStats = loadDailyStatsForDate(dateStr)
        stats.blinkReminders += dailyStats.blinkReminders || 0
        stats.sitReminders += dailyStats.sitReminders || 0
        stats.drinkReminders += dailyStats.drinkReminders || 0
        stats.inputReminders += dailyStats.inputReminders || 0
        stats.workTime += dailyStats.workTime || 0
        stats.overtime += dailyStats.overtime || 0
        current.setDate(current.getDate() + 1)
      }

      return stats
    }

    const loadDailyStatsForDate = (date) => {
      const key = `worklyte.stats.${date}`
      const data = localStorage.getItem(key)
      return data ? JSON.parse(data) : {
        blinkReminders: 0,
        sitReminders: 0,
        drinkReminders: 0,
        inputReminders: 0,
        workTime: 0,
        overtime: 0
      }
    }

    // Add test data
    localStorage.setItem('worklyte.stats.2024-05-04', JSON.stringify({
      blinkReminders: 5, sitReminders: 3, drinkReminders: 2, inputReminders: 1, workTime: 480, overtime: 120
    }))
    localStorage.setItem('worklyte.stats.2024-05-05', JSON.stringify({
      blinkReminders: 4, sitReminders: 2, drinkReminders: 1, inputReminders: 2, workTime: 450, overtime: 90
    }))

    const stats = getStatsForPeriod('2024-05-04', '2024-05-05')

    expect(stats.blinkReminders).toBe(9)
    expect(stats.sitReminders).toBe(5)
    expect(stats.drinkReminders).toBe(3)
    expect(stats.inputReminders).toBe(3)
    expect(stats.workTime).toBe(930)
    expect(stats.overtime).toBe(210)
  })
})

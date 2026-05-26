import { describe, expect, it, vi } from 'vitest'
import { createDailyStatsCache } from '../src/lib/daily-stats-cache.js'

describe('daily stats cache', () => {
  it('batches daily stats writes until flush', async () => {
    const saveDailyStats = vi.fn().mockResolvedValue(true)
    const cache = createDailyStatsCache({
      flushIntervalMs: 60 * 1000,
      statsApi: {
        formatLocalDate: date => date.toISOString().slice(0, 10),
        loadDailyStats: vi.fn(),
        loadDailyStatsForDate: vi.fn().mockResolvedValue({ blinkReminders: 1, sitReminders: 0, drinkReminders: 0, workTime: 0, overtime: 0 }),
        saveDailyStats,
        resetAllStats: vi.fn()
      }
    })

    const stats = await cache.loadDailyStatsForDate('2026-05-26')
    stats.workTime = 42
    await cache.saveDailyStats('2026-05-26', stats)

    expect(saveDailyStats).not.toHaveBeenCalled()
    await cache.flush()
    expect(saveDailyStats).toHaveBeenCalledWith('2026-05-26', expect.objectContaining({ workTime: 42 }))
  })

  it('uses cached values for period totals before flushing', async () => {
    const cache = createDailyStatsCache({
      flushIntervalMs: 60 * 1000,
      statsApi: {
        formatLocalDate: date => date.toISOString().slice(0, 10),
        loadDailyStats: vi.fn(),
        loadDailyStatsForDate: vi.fn().mockResolvedValue({ blinkReminders: 0, sitReminders: 0, drinkReminders: 0, workTime: 0, overtime: 0 }),
        saveDailyStats: vi.fn().mockResolvedValue(true),
        resetAllStats: vi.fn()
      }
    })

    await cache.saveDailyStats('2026-05-26', { blinkReminders: 2, sitReminders: 1, drinkReminders: 0, workTime: 30, overtime: 5 })
    const totals = await cache.getStatsForPeriod(new Date('2026-05-26T12:00:00Z'), new Date('2026-05-26T12:00:00Z'))

    expect(totals).toMatchObject({ blinkReminders: 2, sitReminders: 1, workTime: 30, overtime: 5 })
  })

  it('reschedules pending flushes when the flush interval changes', async () => {
    vi.useFakeTimers()
    const saveDailyStats = vi.fn().mockResolvedValue(true)
    const cache = createDailyStatsCache({
      flushIntervalMs: 60 * 1000,
      statsApi: {
        formatLocalDate: date => date.toISOString().slice(0, 10),
        loadDailyStats: vi.fn(),
        loadDailyStatsForDate: vi.fn().mockResolvedValue({ blinkReminders: 0, sitReminders: 0, drinkReminders: 0, workTime: 0, overtime: 0 }),
        saveDailyStats,
        resetAllStats: vi.fn()
      }
    })

    await cache.saveDailyStats('2026-05-26', { workTime: 10 })
    cache.setFlushIntervalMs(1000)
    await vi.advanceTimersByTimeAsync(999)
    expect(saveDailyStats).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(saveDailyStats).toHaveBeenCalledWith('2026-05-26', expect.objectContaining({ workTime: 10 }))
    vi.useRealTimers()
  })
})

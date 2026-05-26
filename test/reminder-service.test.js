import { describe, expect, it, vi } from 'vitest'
import { createReminderService } from '../src/lib/reminder-service.js'

function createStatsApi() {
  const dailyStats = {
    blinkReminders: 0,
    sitReminders: 0,
    drinkReminders: 0
  }

  return {
    dailyStats,
    formatLocalDate: vi.fn(() => '2026-05-26'),
    loadDailyStatsForDate: vi.fn(async () => dailyStats),
    saveDailyStats: vi.fn(async () => {})
  }
}

describe('reminder service', () => {
  it('executes notification action callbacks from async IPC events', async () => {
    let actionHandler = null
    const win = {
      electronAPI: {
        showNotification: vi.fn(async (_title, _message, options) => ({
          success: true,
          notificationId: options.notificationId
        })),
        onNotificationAction: vi.fn(callback => {
          actionHandler = callback
        })
      }
    }
    const statsApi = createStatsApi()
    const callback = vi.fn()
    const service = createReminderService({ win, statsApi })

    await service.notifyReminder('Worklyte', '久坐提醒', 'sit', [
      { label: '重置到下一次', callback }
    ])

    expect(callback).not.toHaveBeenCalled()
    expect(statsApi.dailyStats.sitReminders).toBe(1)
    expect(win.electronAPI.showNotification).toHaveBeenCalledWith(
      'Worklyte',
      '久坐提醒',
      expect.objectContaining({
        actions: ['重置到下一次'],
        notificationId: expect.any(String)
      })
    )

    const notificationId = win.electronAPI.showNotification.mock.calls[0][2].notificationId
    actionHandler({ notificationId, action: '重置到下一次' })

    expect(callback).toHaveBeenCalledTimes(1)
  })

  it('keeps legacy returned actions working for older notification bridges', async () => {
    const win = {
      electronAPI: {
        showNotification: vi.fn(async () => ({
          success: true,
          action: '重置到下一次'
        }))
      }
    }
    const statsApi = createStatsApi()
    const callback = vi.fn()
    const service = createReminderService({ win, statsApi })

    await service.notifyReminder('Worklyte', '久坐提醒', 'sit', [
      { label: '重置到下一次', callback }
    ])

    expect(callback).toHaveBeenCalledTimes(1)
    expect(statsApi.dailyStats.sitReminders).toBe(1)
  })
})

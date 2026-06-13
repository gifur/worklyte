import { describe, expect, it, vi } from 'vitest'
import { createReminderService } from '../src/lib/reminder-service.js'

function createStatsApi(initialStats = {}) {
  const dailyStats = {
    blinkReminders: 0,
    sitReminders: 0,
    drinkReminders: 0,
    inputReminders: 0,
    workTime: 0,
    overtime: 0,
    ...initialStats
  }

  return {
    formatLocalDate: vi.fn(() => '2026-05-27'),
    loadDailyStatsForDate: vi.fn(async () => dailyStats),
    saveDailyStats: vi.fn(async (_date, stats) => stats)
  }
}

describe('reminder service', () => {
  it('mutes popup notifications while still recording reminder stats', async () => {
    const statsApi = createStatsApi({ drinkReminders: 2 })
    const showNotification = vi.fn()
    const service = createReminderService({
      win: { electronAPI: { showNotification } },
      statsApi,
      shouldMuteReminder: () => true,
      shouldRecordReminder: () => true
    })

    await service.notifyReminder('Worklyte', 'drink reminder', 'drink')

    expect(showNotification).not.toHaveBeenCalled()
    expect(statsApi.saveDailyStats).toHaveBeenCalledWith(
      '2026-05-27',
      expect.objectContaining({ drinkReminders: 3 })
    )
  })

  it('skips reminder stats when recording is disabled', async () => {
    const statsApi = createStatsApi({ sitReminders: 1 })
    const showNotification = vi.fn()
    const service = createReminderService({
      win: { electronAPI: { showNotification } },
      statsApi,
      shouldMuteReminder: () => true,
      shouldRecordReminder: () => false
    })

    await service.notifyReminder('Worklyte', 'sit reminder', 'sit')

    expect(showNotification).not.toHaveBeenCalled()
    expect(statsApi.loadDailyStatsForDate).not.toHaveBeenCalled()
    expect(statsApi.saveDailyStats).not.toHaveBeenCalled()
  })

  it('shows popup notifications when reminders are not muted', async () => {
    const statsApi = createStatsApi()
    const showNotification = vi.fn(async () => ({ success: true }))
    const service = createReminderService({
      win: { electronAPI: { showNotification } },
      statsApi,
      shouldMuteReminder: () => false,
      shouldRecordReminder: () => true
    })

    await service.notifyReminder('Worklyte', 'blink reminder', 'blink')

    expect(showNotification).toHaveBeenCalledWith('Worklyte', 'blink reminder', { actions: [], notificationId: null })
    expect(statsApi.saveDailyStats).toHaveBeenCalledWith(
      '2026-05-27',
      expect.objectContaining({ blinkReminders: 1 })
    )
  })

  it('records simplified-mode input reminder stats separately from visual reminders', async () => {
    const statsApi = createStatsApi({ inputReminders: 4, sitReminders: 2 })
    const service = createReminderService({
      win: { electronAPI: { showNotification: vi.fn() } },
      statsApi,
      shouldMuteReminder: () => true,
      shouldRecordReminder: () => true
    })

    await service.notifyReminder('Worklyte', 'input activity reminder', 'input')

    expect(statsApi.saveDailyStats).toHaveBeenCalledWith(
      '2026-05-27',
      expect.objectContaining({ inputReminders: 5, sitReminders: 2 })
    )
  })

  it('runs notification action callbacks from delayed main-process action events', async () => {
    const statsApi = createStatsApi()
    const resetCallback = vi.fn()
    let actionHandler
    const showNotification = vi.fn(async () => ({ success: true, notificationId: 'shown-id' }))
    const service = createReminderService({
      win: {
        electronAPI: {
          showNotification,
          onNotificationAction: vi.fn(callback => {
            actionHandler = callback
          })
        }
      },
      statsApi,
      shouldMuteReminder: () => false,
      shouldRecordReminder: () => true
    })

    await service.notifyReminder('Worklyte', 'sit reminder', 'sit', [
      { label: 'reset', callback: resetCallback }
    ])
    const notificationId = showNotification.mock.calls[0][2].notificationId
    actionHandler({ notificationId, action: 'reset' })

    expect(resetCallback).toHaveBeenCalledTimes(1)
  })

  it('cleans pending notification actions when the main process mutes the notification', async () => {
    const statsApi = createStatsApi()
    const resetCallback = vi.fn()
    let actionHandler
    const showNotification = vi.fn(async () => ({ success: false, muted: true, reason: 'system-dnd', notificationId: 'muted-id' }))
    const service = createReminderService({
      win: {
        electronAPI: {
          showNotification,
          onNotificationAction: vi.fn(callback => {
            actionHandler = callback
          })
        }
      },
      statsApi,
      shouldMuteReminder: () => false,
      shouldRecordReminder: () => true
    })

    await service.notifyReminder('Worklyte', 'sit reminder', 'sit', [
      { label: 'reset', callback: resetCallback }
    ])
    const notificationId = showNotification.mock.calls[0][2].notificationId
    actionHandler({ notificationId, action: 'reset' })

    expect(resetCallback).not.toHaveBeenCalled()
  })
})

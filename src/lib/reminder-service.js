import logger from './logger.js'

const NOTIFICATION_ACTION_TTL_MS = 10 * 60 * 1000

export function createReminderService({
  win = window,
  statsApi,
  shouldMuteReminder = () => false,
  shouldRecordReminder = () => true
}) {
  let nextNotificationId = 0
  const pendingActions = new Map()

  function cleanupPendingAction(notificationId) {
    const pending = notificationId ? pendingActions.get(notificationId) : null
    if (!pending) return
    clearTimeout(pending.cleanupTimer)
    pendingActions.delete(notificationId)
  }

  function executeAction(notificationId, actionLabel, fallbackActions = []) {
    const pending = notificationId ? pendingActions.get(notificationId) : null
    const actions = pending?.actions || fallbackActions
    const matchedAction = actions.find(a => a.label === actionLabel)

    cleanupPendingAction(notificationId)

    if (matchedAction?.callback) {
      logger.info('[NOTIFY] Executing action callback for:', actionLabel)
      try {
        matchedAction.callback()
        logger.info('[NOTIFY] Action callback executed successfully')
      } catch (error) {
        logger.error('[NOTIFY] Action callback failed:', error)
      }
    } else {
      logger.warn('[NOTIFY] No matching action found for:', actionLabel, 'available actions:', actions.map(a => a.label))
    }
  }

  if (win.electronAPI?.onNotificationAction) {
    win.electronAPI.onNotificationAction(({ notificationId, action }) => {
      logger.info('[NOTIFY] Notification action event:', { notificationId, action })
      executeAction(notificationId, action)
    })
  }

  async function notifyReminder(title, message, type = null, actions = []) {
    const externalActions = actions.map(action => action.label)
    const notificationId = actions.length ? `reminder-${Date.now()}-${++nextNotificationId}` : null
    const muted = shouldMuteReminder({ title, message, type, actions })
    logger.info(`[NOTIFY] ${muted ? 'Muting' : 'Showing'} ${type} reminder: "${title}" - "${message}" with actions:`, externalActions)
    if (!muted && win.electronAPI?.showNotification) {
      try {
        if (notificationId) {
          const cleanupTimer = setTimeout(() => {
            pendingActions.delete(notificationId)
          }, NOTIFICATION_ACTION_TTL_MS)
          pendingActions.set(notificationId, { actions, cleanupTimer })
        }

        const result = await win.electronAPI.showNotification(title, message, {
          actions: externalActions,
          notificationId
        })
        logger.info('[NOTIFY] External notification result:', result)
        if (notificationId && (!result?.success || result?.muted)) {
          cleanupPendingAction(notificationId)
        }
        if (result?.success && result?.action) {
          logger.info('[NOTIFY] External notification result:', result)
          logger.info('[NOTIFY] Available actions:', actions.map(a => ({ label: a.label, hasCallback: !!a.callback })))
          if (externalActions.includes(result.action)) {
            executeAction(result.notificationId || notificationId, result.action, actions)
          }
        } else {
          logger.info('[NOTIFY] No action taken by user or notification failed')
        }
      } catch (err) {
        if (notificationId) {
          const pending = pendingActions.get(notificationId)
          if (pending) clearTimeout(pending.cleanupTimer)
          pendingActions.delete(notificationId)
        }
        logger.warn('[NOTIFY] External notification failed:', err)
      }
    }

    if (type && shouldRecordReminder({ title, message, type, actions, muted })) {
      const today = statsApi.formatLocalDate(new Date())
      try {
        const dailyStats = await statsApi.loadDailyStatsForDate(today)
        if (type === 'blink') dailyStats.blinkReminders++
        else if (type === 'sit') dailyStats.sitReminders++
        else if (type === 'drink') dailyStats.drinkReminders++
        else if (type === 'input') dailyStats.inputReminders = (dailyStats.inputReminders || 0) + 1
        await statsApi.saveDailyStats(today, dailyStats)
        logger.info(`[STATS] Recorded ${type} reminder for ${today}, count: ${dailyStats[type + 'Reminders']}`)
      } catch (err) {
        logger.warn('Failed to record reminder stats', err)
      }
    }
  }

  return {
    notifyReminder
  }
}

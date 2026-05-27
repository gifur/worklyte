import logger from './logger.js'

export function createReminderService({
  win = window,
  statsApi,
  shouldMuteReminder = () => false,
  shouldRecordReminder = () => true
}) {
  let notificationSeq = 0
  const pendingActions = new Map()

  if (win.electronAPI?.onNotificationAction) {
    win.electronAPI.onNotificationAction(({ notificationId, action } = {}) => {
      if (!notificationId || !action) return
      const entry = pendingActions.get(notificationId)
      if (!entry) {
        logger.warn('[NOTIFY] No pending notification action entry for:', notificationId)
        return
      }

      const matchedAction = entry.actions.find(item => item.label === action)
      if (!matchedAction?.callback) {
        logger.warn('[NOTIFY] No matching action found for:', action, 'available actions:', entry.actions.map(item => item.label))
        return
      }

      pendingActions.delete(notificationId)
      clearTimeout(entry.cleanupTimer)
      logger.info('[NOTIFY] Executing action callback for:', action)
      try {
        matchedAction.callback()
        logger.info('[NOTIFY] Action callback executed successfully')
      } catch (error) {
        logger.error('[NOTIFY] Action callback failed:', error)
      }
    })
  }

  async function recordReminderStats(type) {
    if (!type) return
    const today = statsApi.formatLocalDate(new Date())
    try {
      const dailyStats = await statsApi.loadDailyStatsForDate(today)
      if (type === 'blink') dailyStats.blinkReminders++
      else if (type === 'sit') dailyStats.sitReminders++
      else if (type === 'drink') dailyStats.drinkReminders++
      await statsApi.saveDailyStats(today, dailyStats)
      logger.info(`[STATS] Recorded ${type} reminder for ${today}, count: ${dailyStats[type + 'Reminders']}`)
    } catch (err) {
      logger.warn('Failed to record reminder stats', err)
    }
  }

  async function notifyReminder(title, message, type = null, actions = []) {
    const externalActions = actions.map(action => action.label)
    const muted = shouldMuteReminder({ title, message, type, actions })
    logger.info(`[NOTIFY] ${muted ? 'Muting' : 'Showing'} ${type} reminder: "${title}" - "${message}" with actions:`, externalActions)
    if (!muted && win.electronAPI?.showNotification) {
      try {
        const result = await win.electronAPI.showNotification(title, message, { actions: externalActions, notificationId })
        logger.info('[NOTIFY] External notification result:', result)
        if (result?.success && result?.action) {
          if (notificationId) {
            const entry = pendingActions.get(notificationId)
            if (entry) {
              pendingActions.delete(notificationId)
              clearTimeout(entry.cleanupTimer)
            }
          }
          logger.info('[NOTIFY] External notification result:', result)
          logger.info('[NOTIFY] Available actions:', actions.map(a => ({ label: a.label, hasCallback: !!a.callback })))
          const matchedAction = actions.find(a => a.label === result.action)
          if (matchedAction?.callback) {
            logger.info('[NOTIFY] Executing action callback for:', result.action)
            try {
              matchedAction.callback()
              logger.info('[NOTIFY] Action callback executed successfully')
            } catch (error) {
              logger.error('[NOTIFY] Action callback failed:', error)
            }
          } else {
            logger.warn('[NOTIFY] No matching action found for:', result.action, 'available actions:', actions.map(a => a.label))
          }
        } else {
          logger.info('[NOTIFY] No action taken by user or notification failed')
        }
      } catch (err) {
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

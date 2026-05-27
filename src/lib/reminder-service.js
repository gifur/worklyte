import logger from './logger.js'

export function createReminderService({
  win = window,
  statsApi,
  shouldMuteReminder = () => false,
  shouldRecordReminder = () => true
}) {
  async function notifyReminder(title, message, type = null, actions = []) {
    const externalActions = actions.map(action => action.label)
    const muted = shouldMuteReminder({ title, message, type, actions })
    logger.info(`[NOTIFY] ${muted ? 'Muting' : 'Showing'} ${type} reminder: "${title}" - "${message}" with actions:`, externalActions)
    if (!muted && win.electronAPI?.showNotification) {
      try {
        const result = await win.electronAPI.showNotification(title, message, { actions: externalActions })
        logger.info('[NOTIFY] External notification result:', result)
        if (result?.success && result?.action) {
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

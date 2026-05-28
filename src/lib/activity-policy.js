export function getActivityPolicy({
  manualDndActive = false,
  systemDndActive = false,
  monitorDnd = true,
  delayEndTime = null,
  now = Date.now()
} = {}) {
  const delayActive = !!delayEndTime && now < delayEndTime
  const effectiveSystemDndActive = !!monitorDnd && !!systemDndActive
  const dndActive = !!manualDndActive || effectiveSystemDndActive
  const remindersMuted = dndActive || delayActive

  return {
    delayActive,
    manualDndActive: !!manualDndActive,
    systemDndActive: effectiveSystemDndActive,
    dndActive,
    detectionPaused: delayActive,
    statsPaused: delayActive,
    remindersMuted,
    recordReminderStats: !delayActive,
    shouldDetect: !delayActive,
    shouldTrackWorkTime: !delayActive,
    shouldShowPopupReminder: !remindersMuted,
    effectiveMode: delayActive ? 'dnd' : 'detect'
  }
}

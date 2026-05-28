import { describe, expect, it } from 'vitest'
import { getActivityPolicy } from '../src/lib/activity-policy.js'

describe('activity policy', () => {
  it('keeps detection and stats active during manual DND while muting popups', () => {
    const policy = getActivityPolicy({
      manualDndActive: true,
      now: 1000
    })

    expect(policy.effectiveMode).toBe('detect')
    expect(policy.shouldDetect).toBe(true)
    expect(policy.shouldTrackWorkTime).toBe(true)
    expect(policy.remindersMuted).toBe(true)
    expect(policy.recordReminderStats).toBe(true)
    expect(policy.shouldShowPopupReminder).toBe(false)
  })

  it('keeps detection and stats active during monitored system DND while muting popups', () => {
    const policy = getActivityPolicy({
      systemDndActive: true,
      monitorDnd: true,
      now: 1000
    })

    expect(policy.effectiveMode).toBe('detect')
    expect(policy.shouldDetect).toBe(true)
    expect(policy.shouldTrackWorkTime).toBe(true)
    expect(policy.remindersMuted).toBe(true)
    expect(policy.recordReminderStats).toBe(true)
  })

  it('ignores system DND when monitoring is disabled', () => {
    const policy = getActivityPolicy({
      systemDndActive: true,
      monitorDnd: false,
      now: 1000
    })

    expect(policy.systemDndActive).toBe(false)
    expect(policy.remindersMuted).toBe(false)
    expect(policy.shouldShowPopupReminder).toBe(true)
  })

  it('pauses detection, work stats, popups, and reminder stats during delay', () => {
    const policy = getActivityPolicy({
      delayEndTime: 2000,
      now: 1000
    })

    expect(policy.effectiveMode).toBe('dnd')
    expect(policy.delayActive).toBe(true)
    expect(policy.shouldDetect).toBe(false)
    expect(policy.shouldTrackWorkTime).toBe(false)
    expect(policy.remindersMuted).toBe(true)
    expect(policy.recordReminderStats).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { createNightActivityDetector, getNightActivityState } from '../src/lib/night-activity-detector.js'

describe('night activity detector', () => {
  it('classifies system idle time into active inactive and away states', () => {
    expect(getNightActivityState(0, { inactiveSec: 20, awaySec: 300 })).toBe('active')
    expect(getNightActivityState(20, { inactiveSec: 20, awaySec: 300 })).toBe('inactive')
    expect(getNightActivityState(299, { inactiveSec: 20, awaySec: 300 })).toBe('inactive')
    expect(getNightActivityState(300, { inactiveSec: 20, awaySec: 300 })).toBe('away')
  })

  it('keeps timers through inactive and resets once when away', () => {
    const detector = createNightActivityDetector({
      inactiveSec: 20,
      awaySec: 300,
      inputReminderMin: 30
    })

    detector.update(0, 1000)
    const inactive = detector.update(30, 11_000)
    expect(inactive.state).toBe('inactive')
    expect(inactive.activeSessionMs).toBe(10_000)
    expect(inactive.events).toEqual([])

    const away = detector.update(300, 20_000)
    expect(away.state).toBe('away')
    expect(away.activeSessionStartedAt).toBeNull()
    expect(away.events.map(event => event.type)).toEqual(['awayReset'])

    const stillAway = detector.update(301, 21_000)
    expect(stillAway.events).toEqual([])
  })

  it('replans reminders after returning from away', () => {
    const detector = createNightActivityDetector({
      inactiveSec: 20,
      awaySec: 300,
      inputReminderMin: 1
    })

    detector.update(0, 0)
    detector.update(300, 10_000)
    const returned = detector.update(0, 20_000)
    expect(returned.events.map(event => event.type)).toEqual(['returnedFromAway'])
    expect(returned.activeSessionStartedAt).toBe(20_000)

    const beforeDue = detector.update(0, 79_000)
    expect(beforeDue.events).toEqual([])
    const due = detector.update(0, 80_000)
    expect(due.events.map(event => event.type)).toEqual(['inputReminder'])
  })

  it('emits input eye-rest and drink reminders only while active', () => {
    const detector = createNightActivityDetector({
      inactiveSec: 20,
      awaySec: 300,
      inputReminderMin: 2,
      eyeRestReminderMin: 1,
      drinkReminderMin: 3
    })

    detector.update(0, 0)
    const inactiveDue = detector.update(30, 60_000)
    expect(inactiveDue.events).toEqual([])

    const activeDue = detector.update(0, 180_000)
    expect(activeDue.events.map(event => event.type)).toEqual([
      'inputReminder',
      'eyeRestReminder',
      'drinkReminder'
    ])
  })

  it('snoozes only the selected reminder and restarts its interval after the snooze ends', () => {
    const detector = createNightActivityDetector({
      inactiveSec: 20,
      awaySec: 300,
      inputReminderMin: 30,
      eyeRestReminderMin: 5,
      drinkReminderMin: 10
    })

    detector.update(0, 0)
    const drinkDue = detector.update(0, 10 * 60_000)
    expect(drinkDue.events.map(event => event.type)).toEqual(['eyeRestReminder', 'drinkReminder'])

    expect(detector.snoozeReminder('drinkReminder', 10, 10 * 60_000)).toBe(true)

    const eyeDueAgain = detector.update(0, 15 * 60_000)
    expect(eyeDueAgain.events.map(event => event.type)).toEqual(['eyeRestReminder'])

    const drinkSnoozeEnded = detector.update(0, 20 * 60_000)
    expect(drinkSnoozeEnded.events.map(event => event.type)).toEqual(['eyeRestReminder'])

    const drinkDueAfterFullInterval = detector.update(0, 30 * 60_000)
    expect(drinkDueAfterFullInterval.events.map(event => event.type)).toEqual(['inputReminder', 'eyeRestReminder', 'drinkReminder'])
  })
})

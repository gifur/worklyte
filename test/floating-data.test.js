import { describe, expect, it } from 'vitest'
import { buildFloatingDataPayload } from '../src/lib/floating-data.js'

describe('floating data payload', () => {
  it('includes personal timers when detection mode sees the user present', () => {
    const payload = buildFloatingDataPayload({
      worktime: { dailyWorkTime: 90, dailyOvertime: 15 },
      currentMode: 'detect',
      modeLabel: '检测',
      isPresent: true,
      visualDetectionRunning: true,
      lastBlinkTime: 1000,
      sittingStart: 2000,
      lastDrinkTime: 3000,
      thresholds: { blinkTimeoutSec: 40, sitTimeoutMin: 25, drinkTimeoutMin: 20 },
      reminders: { blink: true, sit: false, drink: true },
      now: 63000
    })

    expect(payload).toMatchObject({
      blinkSeconds: 62,
      sittingMinutes: 61 / 60,
      drinkMinutes: 1,
      workTime: 90,
      overtime: 15,
      mode: 'detect',
      modeLabel: '检测',
      present: true,
      personalTimersPaused: false,
      runState: {
        kind: 'camera-active',
        label: '摄像头守护中',
        tone: 'positive'
      },
      thresholds: { blinkTimeoutSec: 40, sitTimeoutMin: 25, drinkTimeoutMin: 20 },
      reminders: { blink: true, sit: false, drink: true }
    })
  })

  it('pauses personal timers when the user is absent', () => {
    const payload = buildFloatingDataPayload({
      worktime: { dailyWorkTime: 30, dailyOvertime: 0 },
      currentMode: 'detect',
      isPresent: false,
      visualDetectionRunning: true,
      lastBlinkTime: 1000,
      sittingStart: 2000,
      lastDrinkTime: 3000,
      now: 63000
    })

    expect(payload).toMatchObject({
      blinkSeconds: 0,
      sittingMinutes: 0,
      drinkMinutes: 0,
      present: false,
      personalTimersPaused: true,
      runState: {
        kind: 'away',
        label: '休息中'
      }
    })
  })

  it('treats active simplified mode input as present for floating timers', () => {
    const payload = buildFloatingDataPayload({
      nightEnvironment: true,
      nightActivityState: 'active',
      nightNextReminders: {
        inputReminderMs: 120000,
        eyeRestReminderMs: 60000,
        drinkReminderMs: 180000
      },
      currentMode: 'detect',
      isPresent: false,
      lastBlinkTime: 0,
      lastDrinkTime: 0,
      now: 60000
    })

    expect(payload.present).toBe(true)
    expect(payload.personalTimersPaused).toBe(false)
    expect(payload.blinkSeconds).toBe(60)
    expect(payload.drinkMinutes).toBe(1)
    expect(payload.runState.kind).toBe('simplified-active')
    expect(payload.runState.label).toBe('精简模式运行中')
    expect(payload.nightEnvironment).toBe(true)
    expect(payload.nightNextReminders).toEqual({
      inputReminderMs: 120000,
      eyeRestReminderMs: 60000,
      drinkReminderMs: 180000
    })
  })

  it('keeps personal timers paused in DND mode', () => {
    const payload = buildFloatingDataPayload({
      currentMode: 'dnd',
      isPresent: true,
      lastBlinkTime: 0,
      lastDrinkTime: 0,
      now: 60000
    })

    expect(payload.present).toBe(true)
    expect(payload.personalTimersPaused).toBe(true)
    expect(payload.blinkSeconds).toBe(0)
    expect(payload.drinkMinutes).toBe(0)
    expect(payload.runState.kind).toBe('paused')
  })

  it('reports camera-needed when camera mode has no running visual detection', () => {
    const payload = buildFloatingDataPayload({
      nightEnvironment: false,
      currentMode: 'detect',
      isPresent: false,
      visualDetectionRunning: false
    })

    expect(payload.runState).toMatchObject({
      kind: 'camera-needed',
      label: '需要开启摄像头',
      tone: 'warning'
    })
  })
})

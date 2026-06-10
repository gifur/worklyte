import { describe, expect, it } from 'vitest'
import { buildFloatingHealthTip } from '../src/lib/floating-health-tip.js'

describe('floating health tip', () => {
  it('lets camera-needed status override health reminders', () => {
    const tip = buildFloatingHealthTip({
      overtime: 90,
      sittingMinutes: 60,
      blinkSeconds: 90,
      drinkMinutes: 40,
      present: false,
      runState: {
        kind: 'camera-needed',
        label: '需要开启摄像头',
        description: '摄像头没有运行，打开摄像头后才能继续做精准提醒。',
        tone: 'warning'
      },
      reminders: { sit: true, blink: true, drink: true },
      thresholds: { sitTimeoutMin: 30, blinkTimeoutSec: 30, drinkTimeoutMin: 10 }
    })

    expect(tip.kind).toBe('camera-needed')
    expect(tip.title).toBe('需要开启摄像头')
  })

  it('lets paused status override health reminders', () => {
    const tip = buildFloatingHealthTip({
      overtime: 90,
      sittingMinutes: 60,
      blinkSeconds: 90,
      drinkMinutes: 40,
      present: true,
      runState: {
        kind: 'paused',
        label: '已暂停提醒',
        description: '当前处于暂停状态，健康提醒和状态判断先不打扰你。',
        tone: 'neutral'
      },
      reminders: { sit: true, blink: true, drink: true },
      thresholds: { sitTimeoutMin: 30, blinkTimeoutSec: 30, drinkTimeoutMin: 10 }
    })

    expect(tip.kind).toBe('paused')
    expect(tip.title).toBe('已暂停提醒')
  })

  it('prioritizes supportive overtime wording when overtime is high', () => {
    const tip = buildFloatingHealthTip({
      overtime: 90,
      sittingMinutes: 60,
      blinkSeconds: 90,
      drinkMinutes: 40,
      present: true,
      reminders: { sit: true, blink: true, drink: true },
      thresholds: { sitTimeoutMin: 30, blinkTimeoutSec: 30, drinkTimeoutMin: 10 }
    })

    expect(tip.kind).toBe('overtime')
    expect(tip.message).toContain('辛苦')
    expect(tip.message).toContain('能少加就少加')
    expect(tip.message).not.toContain('勿扰')
    expect(tip.message).not.toContain('延后')
  })

  it('uses configured thresholds and reminder switches for the health priority', () => {
    const tip = buildFloatingHealthTip({
      overtime: 0,
      sittingMinutes: 45,
      blinkSeconds: 80,
      drinkMinutes: 30,
      present: true,
      reminders: { sit: false, blink: true, drink: true },
      thresholds: { sitTimeoutMin: 30, blinkTimeoutSec: 60, drinkTimeoutMin: 10 }
    })

    expect(tip.kind).toBe('blink')
    expect(tip.title).toBe('眨眨眼')
  })

  it('uses fixed-interval eye-rest wording in simplified mode', () => {
    const tip = buildFloatingHealthTip({
      nightEnvironment: true,
      overtime: 0,
      sittingMinutes: 0,
      blinkSeconds: 80,
      drinkMinutes: 0,
      present: true,
      runState: { kind: 'simplified-active' },
      nightNextReminders: { eyeRestReminderMs: 30000 },
      reminders: { sit: true, blink: true, drink: true },
      thresholds: { sitTimeoutMin: 30, blinkTimeoutSec: 60, drinkTimeoutMin: 10 }
    })

    expect(tip.kind).toBe('blink')
    expect(tip.title).toBe('休息眼睛')
    expect(tip.message).toContain('不检测眨眼')
    expect(tip.meta).toContain('护眼提醒')
    expect(tip.meta).not.toContain('没眨眼')
  })

  it('falls back to a steady tip when nothing needs attention', () => {
    const tip = buildFloatingHealthTip({
      overtime: 0,
      sittingMinutes: 5,
      blinkSeconds: 10,
      drinkMinutes: 2,
      present: true,
      modeLabel: '检测',
      runState: {
        kind: 'camera-active',
        label: '摄像头守护中',
        description: '正在本地通过摄像头判断状态，并在需要时提醒你。',
        tone: 'positive'
      }
    })

    expect(tip.kind).toBe('camera-active')
    expect(tip.title).toBe('摄像头守护中')
  })
})

import { describe, expect, it } from 'vitest'
import { buildFloatingHealthTip } from '../src/lib/floating-health-tip.js'

describe('floating health tip', () => {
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

  it('falls back to a steady tip when nothing needs attention', () => {
    const tip = buildFloatingHealthTip({
      overtime: 0,
      sittingMinutes: 5,
      blinkSeconds: 10,
      drinkMinutes: 2,
      present: true,
      modeLabel: '检测'
    })

    expect(tip.kind).toBe('steady')
    expect(tip.title).toBe('状态还不错')
  })
})

import { describe, it, expect } from 'vitest'
import FocusStateDetector from '../src/lib/focus-state-detector.js'

describe('FocusStateDetector debounce', () => {
  it('confirms true after N consecutive true frames', () => {
    const d = new FocusStateDetector({ confirmFrames: 3 })
    expect(d.update(true)).toBe(null)
    expect(d.update(true)).toBe(null)
    expect(d.update(true)).toBe(true)
  })

  it('confirms false after N consecutive false frames', () => {
    const d = new FocusStateDetector({ confirmFrames: 2 })
    expect(d.update(false)).toBe(null)
    expect(d.update(false)).toBe(false)
  })

  it('does not flip prematurely when alternating', () => {
    const d = new FocusStateDetector({ confirmFrames: 2 })
    expect(d.update(true)).toBe(null)
    expect(d.update(false)).toBe(null)
    expect(d.update(true)).toBe(null)
  })
})

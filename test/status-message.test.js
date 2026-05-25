import { afterEach, describe, expect, it, vi } from 'vitest'
import { createStatusMessageController } from '../src/ui/status-message.js'

function createElementStub() {
  const classes = new Set()
  return {
    textContent: '',
    attributes: {},
    classList: {
      add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)),
      contains: (name) => classes.has(name)
    },
    setAttribute(name, value) {
      this.attributes[name] = value
    },
    getAttribute(name) {
      return this.attributes[name]
    }
  }
}

describe('status message controller', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows and hides the active message', () => {
    const element = createElementStub()
    const status = createStatusMessageController(element)

    const token = status.show('Saved', 'positive')

    expect(element.textContent).toBe('Saved')
    expect(element.classList.contains('positive')).toBe(true)
    expect(element.getAttribute('aria-hidden')).toBe('false')
    expect(status.hide(token)).toBe(true)
    expect(element.getAttribute('aria-hidden')).toBe('true')
    expect(element.classList.contains('positive')).toBe(false)
  })

  it('does not let a stale token hide a newer message', () => {
    const element = createElementStub()
    const status = createStatusMessageController(element)

    const firstToken = status.show('First', 'positive')
    status.show('Second', 'error')

    expect(status.hide(firstToken)).toBe(false)
    expect(element.textContent).toBe('Second')
    expect(element.getAttribute('aria-hidden')).toBe('false')
    expect(element.classList.contains('error')).toBe(true)
  })

  it('clears the previous auto-hide timer when a new message is shown', () => {
    vi.useFakeTimers()
    const element = createElementStub()
    const status = createStatusMessageController(element)

    status.showTimed('First', 'positive', 1000)
    vi.advanceTimersByTime(500)
    status.showTimed('Second', 'negative', 1000)
    vi.advanceTimersByTime(500)

    expect(element.textContent).toBe('Second')
    expect(element.getAttribute('aria-hidden')).toBe('false')

    vi.advanceTimersByTime(500)
    expect(element.getAttribute('aria-hidden')).toBe('true')
  })
})

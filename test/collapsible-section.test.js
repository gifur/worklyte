import { describe, expect, it, vi } from 'vitest'
import { initializeSettingsCollapsibleSections } from '../src/ui/collapsible-section.js'

function element({ scrollHeight = 200 } = {}) {
  return {
    dataset: {},
    style: {},
    listeners: {},
    scrollHeight,
    addEventListener(event, handler) {
      this.listeners[event] ||= []
      this.listeners[event].push(handler)
    },
    removeEventListener(event, handler) {
      this.listeners[event] = (this.listeners[event] || []).filter(item => item !== handler)
    },
    dispatchEvent(event) {
      for (const handler of this.listeners[event.type] || []) {
        handler(event)
      }
    },
    getBoundingClientRect: vi.fn(() => ({}))
  }
}

function createSection({ open = false, missing = false } = {}) {
  const summary = element()
  const body = element({ scrollHeight: 240 })
  const content = element()
  const section = element()
  section.open = open
  section.querySelector = selector => {
    if (selector === '.settings-collapsible-summary') return summary
    if (missing) return null
    if (selector === '.settings-collapsible-body') return body
    if (selector === '.settings-collapsible-content') return content
    return null
  }
  return { section, summary, body, content }
}

function createRoot(sections) {
  return {
    querySelectorAll(selector) {
      return selector === '.settings-collapsible-section' ? sections : []
    }
  }
}

function createRuntime({ reducedMotion = false } = {}) {
  return {
    matchMedia: vi.fn(() => ({ matches: reducedMotion })),
    requestAnimationFrame: vi.fn(callback => callback()),
    setTimeout: vi.fn(() => 1),
    clearTimeout: vi.fn()
  }
}

function click(summary) {
  const event = { type: 'click', preventDefault: vi.fn(), target: summary }
  summary.dispatchEvent(event)
  return event
}

describe('settings collapsible sections', () => {
  it('animates closed sections open and clears inline animation styles after transition', () => {
    const { section, summary, body, content } = createSection()
    const runtime = createRuntime()

    initializeSettingsCollapsibleSections(createRoot([section]), { runtime })
    const event = click(summary)

    expect(event.preventDefault).toHaveBeenCalledTimes(1)
    expect(section.open).toBe(true)
    expect(section.dataset.collapsibleState).toBe('opening')
    expect(body.style.height).toBe('240px')
    expect(body.style.opacity).toBe('1')
    expect(content.style.transform).toBe('translateY(0)')

    body.dispatchEvent({ type: 'transitionend', target: body })

    expect(section.dataset.collapsibleState).toBeUndefined()
    expect(body.style.height).toBe('')
    expect(body.style.opacity).toBe('')
    expect(content.style.transform).toBe('')
    expect(runtime.clearTimeout).toHaveBeenCalledWith(1)
  })

  it('animates open sections closed and closes the details element after transition', () => {
    const { section, summary, body, content } = createSection({ open: true })
    const runtime = createRuntime()

    initializeSettingsCollapsibleSections(createRoot([section]), { runtime })
    click(summary)

    expect(section.open).toBe(true)
    expect(section.dataset.collapsibleState).toBe('closing')
    expect(body.style.height).toBe('0px')
    expect(body.style.opacity).toBe('0')
    expect(content.style.transform).toBe('translateY(-8px)')

    body.dispatchEvent({ type: 'transitionend', target: body })

    expect(section.open).toBe(false)
    expect(section.dataset.collapsibleState).toBeUndefined()
    expect(body.style.height).toBe('')
    expect(content.style.opacity).toBe('')
  })

  it('ignores repeated clicks while an animation is in progress', () => {
    const { section, summary, body } = createSection()
    const runtime = createRuntime()

    initializeSettingsCollapsibleSections(createRoot([section]), { runtime })
    click(summary)
    click(summary)

    expect(section.open).toBe(true)
    expect(section.dataset.collapsibleState).toBe('opening')
    expect(runtime.requestAnimationFrame).toHaveBeenCalledTimes(1)

    body.dispatchEvent({ type: 'transitionend', target: body })
    expect(section.dataset.collapsibleState).toBeUndefined()
  })

  it('directly toggles details state when reduced motion is requested', () => {
    const { section, summary } = createSection()
    const runtime = createRuntime({ reducedMotion: true })

    initializeSettingsCollapsibleSections(createRoot([section]), { runtime })
    click(summary)

    expect(section.open).toBe(true)
    expect(section.dataset.collapsibleState).toBeUndefined()
    expect(runtime.requestAnimationFrame).not.toHaveBeenCalled()

    click(summary)
    expect(section.open).toBe(false)
  })

  it('skips malformed sections without binding click handlers', () => {
    const { section, summary } = createSection({ missing: true })

    initializeSettingsCollapsibleSections(createRoot([section]), { runtime: createRuntime() })

    expect(summary.listeners.click).toBeUndefined()
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDelayCycleController } from '../src/ui/delay-cycle.js'

function createButtonStub() {
  return {
    attributes: {},
    listeners: {},
    addEventListener(event, handler) {
      this.listeners[event] = handler
    },
    setAttribute(name, value) {
      this.attributes[name] = value
    },
    getAttribute(name) {
      return this.attributes[name]
    }
  }
}

function createTextStub() {
  return { textContent: '' }
}

function createController() {
  const button = createButtonStub()
  const labelEl = createTextStub()
  const countdownEl = createTextStub()
  const applyDelay = vi.fn()
  const restoreDetect = vi.fn()
  const showOptionInfo = vi.fn()
  const clearOptionInfo = vi.fn()
  const controller = createDelayCycleController({
    button,
    labelEl,
    countdownEl,
    applyDelay,
    restoreDetect,
    showOptionInfo,
    clearOptionInfo
  })

  controller.attach()

  return {
    button,
    labelEl,
    countdownEl,
    applyDelay,
    restoreDetect,
    showOptionInfo,
    clearOptionInfo,
    click: () => button.listeners.click()
  }
}

describe('delay cycle controller', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('cycles through delay labels without applying immediately', () => {
    vi.useFakeTimers()
    const view = createController()

    expect(view.labelEl.textContent).toBe('--')

    view.click()
    expect(view.labelEl.textContent).toBe('30m')
    view.click()
    expect(view.labelEl.textContent).toBe('1h')
    view.click()
    expect(view.labelEl.textContent).toBe('2h')
    view.click()
    expect(view.labelEl.textContent).toBe('00h')
    view.click()
    expect(view.labelEl.textContent).toBe('--')

    expect(view.applyDelay).not.toHaveBeenCalled()
    expect(view.restoreDetect).not.toHaveBeenCalled()
  })

  it('shows the selected option description during the three second grace period', () => {
    vi.useFakeTimers()
    const view = createController()

    view.click()

    expect(view.showOptionInfo).toHaveBeenLastCalledWith('延迟到30分钟后再检测')
    expect(view.clearOptionInfo).not.toHaveBeenCalled()

    vi.advanceTimersByTime(3000)

    expect(view.clearOptionInfo).toHaveBeenCalledTimes(1)
    expect(view.countdownEl.textContent).toBe('5 秒后执行')
  })

  it('waits three seconds, shows a five second countdown, then applies the selected delay', () => {
    vi.useFakeTimers()
    const view = createController()

    view.click()
    vi.advanceTimersByTime(2999)

    expect(view.countdownEl.textContent).toBe('')
    expect(view.applyDelay).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(view.countdownEl.textContent).toBe('5 秒后执行')

    vi.advanceTimersByTime(1000)
    expect(view.countdownEl.textContent).toBe('4 秒后执行')

    vi.advanceTimersByTime(4000)
    expect(view.applyDelay).toHaveBeenCalledTimes(1)
    expect(view.applyDelay).toHaveBeenCalledWith(30)
    expect(view.restoreDetect).not.toHaveBeenCalled()
    expect(view.countdownEl.textContent).toBe('')
  })

  it('restarts the pending action when clicked during countdown', () => {
    vi.useFakeTimers()
    const view = createController()

    view.click()
    vi.advanceTimersByTime(3000)
    expect(view.countdownEl.textContent).toBe('5 秒后执行')

    view.click()
    expect(view.labelEl.textContent).toBe('1h')
    expect(view.countdownEl.textContent).toBe('')

    vi.advanceTimersByTime(3000)
    expect(view.countdownEl.textContent).toBe('5 秒后执行')
    vi.advanceTimersByTime(5000)

    expect(view.applyDelay).toHaveBeenCalledTimes(1)
    expect(view.applyDelay).toHaveBeenCalledWith(60)
  })

  it('uses the dash option to restore detection after three seconds without countdown', () => {
    vi.useFakeTimers()
    const view = createController()

    view.click()
    view.click()
    view.click()
    view.click()
    view.click()

    expect(view.labelEl.textContent).toBe('--')

    vi.advanceTimersByTime(2999)
    expect(view.countdownEl.textContent).toBe('')
    expect(view.restoreDetect).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)

    expect(view.restoreDetect).toHaveBeenCalledTimes(1)
    expect(view.applyDelay).not.toHaveBeenCalled()
    expect(view.countdownEl.textContent).toBe('')
  })
})

import { describe, expect, it, vi } from 'vitest'
import { createOnboardingGuide } from '../src/ui/onboarding-guide.js'

function nextTick() {
  return new Promise(resolve => setTimeout(resolve, 0))
}

function elementStub() {
  const classes = new Set()
  return {
    hidden: false,
    style: {},
    attributes: {},
    listeners: {},
    classList: {
      toggle(name, force) {
        if (force) classes.add(name)
        else classes.delete(name)
      },
      contains(name) {
        return classes.has(name)
      }
    },
    setAttribute(name, value) {
      this.attributes[name] = value
    },
    addEventListener(event, handler) {
      this.listeners[event] = handler
    }
  }
}

describe('onboarding guide controller', () => {
  it('shows only when the completion marker is missing and persists completion', async () => {
    const modal = elementStub()
    const steps = [elementStub(), elementStub()]
    const progressLine = elementStub()
    const prevBtn = elementStub()
    const nextBtn = elementStub()
    const completeBtn = elementStub()
    const getStoreItem = vi.fn().mockResolvedValue(null)
    const setStoreItem = vi.fn().mockResolvedValue(true)
    const guide = createOnboardingGuide({
      modal,
      steps,
      progressLine,
      prevBtn,
      nextBtn,
      completeBtn,
      storeKey: 'worklyte.onboardingGuideCompleted',
      getStoreItem,
      setStoreItem
    })

    guide.attach()
    expect(modal.hidden).toBe(true)

    const completion = guide.maybeShow()
    await nextTick()
    expect(modal.hidden).toBe(false)
    expect(modal.attributes['aria-hidden']).toBe('false')
    expect(steps[0].classList.contains('active')).toBe(true)
    expect(progressLine.style.width).toBe('50%')
    expect(nextBtn.textContent).toBe('下一步')

    guide.next()
    expect(steps[1].classList.contains('active')).toBe(true)
    expect(completeBtn.hidden).toBe(false)

    await guide.complete()
    await expect(completion).resolves.toBe(true)
    expect(setStoreItem).toHaveBeenCalledWith('worklyte.onboardingGuideCompleted', true)
    expect(modal.hidden).toBe(true)
  })

  it('does not show after the completion marker is stored', async () => {
    const modal = elementStub()
    const guide = createOnboardingGuide({
      modal,
      steps: [elementStub()],
      storeKey: 'worklyte.onboardingGuideCompleted',
      getStoreItem: vi.fn().mockResolvedValue(true)
    })

    guide.attach()

    expect(await guide.maybeShow()).toBe(false)
    expect(modal.hidden).toBe(true)
  })
})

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

  it('supports direct step navigation and step change callbacks', () => {
    const onStepChange = vi.fn()
    const guide = createOnboardingGuide({
      modal: elementStub(),
      steps: [elementStub(), elementStub(), elementStub()],
      progressLine: elementStub(),
      prevBtn: elementStub(),
      nextBtn: elementStub(),
      completeBtn: elementStub(),
      onStepChange
    })

    guide.attach()
    guide.show()
    guide.goToStep(1)
    expect(guide.getCurrentStep()).toBe(1)
    guide.goToLastStep()
    expect(guide.getCurrentStep()).toBe(2)
    expect(onStepChange).toHaveBeenLastCalledWith(2, expect.anything())
  })

  it('lets custom next handlers intercept default advance', async () => {
    const onNext = vi.fn().mockResolvedValue(false)
    const guide = createOnboardingGuide({
      modal: elementStub(),
      steps: [elementStub(), elementStub()],
      nextBtn: elementStub(),
      onNext
    })

    guide.attach()
    guide.show()
    await guide.next()

    expect(onNext).toHaveBeenCalled()
    expect(guide.getCurrentStep()).toBe(0)
  })

  it('lets custom previous handlers return to a recorded step', async () => {
    const onPrev = vi.fn().mockResolvedValue(1)
    const guide = createOnboardingGuide({
      modal: elementStub(),
      steps: [elementStub(), elementStub(), elementStub()],
      prevBtn: elementStub(),
      onPrev
    })

    guide.attach()
    guide.show()
    guide.goToLastStep()
    await guide.prev()

    expect(onPrev).toHaveBeenCalled()
    expect(guide.getCurrentStep()).toBe(1)
  })

  it('runs completion hooks before persisting completion and can abort completion', async () => {
    const modal = elementStub()
    const setStoreItem = vi.fn().mockResolvedValue(true)
    const onComplete = vi.fn().mockResolvedValue(false)
    const guide = createOnboardingGuide({
      modal,
      steps: [elementStub()],
      completeBtn: elementStub(),
      storeKey: 'worklyte.onboardingGuideCompleted',
      setStoreItem,
      onComplete
    })

    guide.attach()
    guide.show()
    await guide.complete()

    expect(onComplete).toHaveBeenCalledWith({
      currentStep: 0,
      currentStepEl: expect.anything()
    })
    expect(setStoreItem).not.toHaveBeenCalled()
    expect(modal.hidden).toBe(false)
  })
})

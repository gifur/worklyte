export function createOnboardingGuide({
  modal,
  steps = [],
  progressLine,
  prevBtn,
  nextBtn,
  completeBtn,
  storeKey,
  getStoreItem,
  setStoreItem,
  onStepChange,
  onNext,
  onPrev,
  onComplete,
  logger = console
} = {}) {
  let currentStep = 0
  let completionResolver = null

  function setVisible(visible) {
    if (!modal) return
    modal.hidden = !visible
    modal.setAttribute('aria-hidden', String(!visible))
  }

  function update() {
    const total = Math.max(steps.length, 1)
    steps.forEach((step, index) => {
      step.classList.toggle('active', index === currentStep)
      step.hidden = index !== currentStep
    })

    if (progressLine) progressLine.style.width = `${((currentStep + 1) / total) * 100}%`
    if (prevBtn) prevBtn.disabled = currentStep === 0
    if (nextBtn) {
      nextBtn.hidden = currentStep >= steps.length - 1
      nextBtn.textContent = '下一步'
    }
    if (completeBtn) completeBtn.hidden = currentStep < steps.length - 1
    onStepChange?.(currentStep, steps[currentStep])
  }

  function show() {
    if (!modal || steps.length === 0) return false
    currentStep = 0
    update()
    setVisible(true)
    return true
  }

  function hide() {
    setVisible(false)
  }

  function goToStep(index) {
    const nextStep = Math.max(0, Math.min(steps.length - 1, index))
    if (nextStep !== currentStep) {
      currentStep = nextStep
      update()
    }
  }

  function goToLastStep() {
    goToStep(steps.length - 1)
  }

  function advance() {
    if (currentStep < steps.length - 1) {
      currentStep += 1
      update()
    }
  }

  async function next() {
    if (onNext) {
      const result = await onNext({
        currentStep,
        currentStepEl: steps[currentStep],
        advance,
        goToStep,
        goToLastStep
      })
      if (result === false) return
      if (Number.isInteger(result)) {
        goToStep(result)
        return
      }
    }
    advance()
  }

  async function prev() {
    if (onPrev) {
      const result = await onPrev({
        currentStep,
        currentStepEl: steps[currentStep],
        goToStep,
        goToLastStep
      })
      if (result === false) return
      if (Number.isInteger(result)) {
        goToStep(result)
        return
      }
    }
    if (currentStep > 0) {
      currentStep -= 1
      update()
    }
  }

  async function complete() {
    if (onComplete) {
      const result = await onComplete({
        currentStep,
        currentStepEl: steps[currentStep]
      })
      if (result === false) return
    }
    try {
      if (storeKey && setStoreItem) await setStoreItem(storeKey, true)
    } catch (err) {
      logger.warn?.('Failed to persist onboarding guide completion', err)
    }
    hide()
    const resolve = completionResolver
    completionResolver = null
    if (resolve) resolve(true)
  }

  async function hasCompleted() {
    try {
      const completed = storeKey && getStoreItem ? await getStoreItem(storeKey) : false
      return completed === true
    } catch (err) {
      logger.warn?.('Failed to read onboarding guide completion', err)
    }
    return false
  }

  async function maybeShow() {
    if (await hasCompleted()) return false
    if (!show()) return false
    return new Promise(resolve => {
      completionResolver = resolve
    })
  }

  function attach() {
    prevBtn?.addEventListener('click', () => { prev().catch(() => {}) })
    nextBtn?.addEventListener('click', () => { next().catch(() => {}) })
    completeBtn?.addEventListener('click', () => { complete().catch(() => {}) })
    update()
    hide()
  }

  return {
    attach,
    hasCompleted,
    maybeShow,
    show,
    hide,
    next,
    prev,
    goToStep,
    goToLastStep,
    complete,
    getCurrentStep: () => currentStep
  }
}

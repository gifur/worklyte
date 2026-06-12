import { describe, expect, it, vi } from 'vitest'
import { createMainView } from '../src/ui/main-view.js'

function createElementStub() {
  return {
    textContent: '',
    className: '',
    dataset: {},
    style: {},
    attributes: {},
    innerHTML: '',
    children: [],
    listeners: {},
    setAttribute(name, value) {
      this.attributes[name] = value
    },
    getAttribute(name) {
      return this.attributes[name]
    },
    appendChild(child) {
      this.children.push(child)
    },
    replaceChildren(...children) {
      this.children = children
    },
    addEventListener(event, handler) {
      this.listeners[event] = handler
    }
  }
}

function createCountedTextElementStub() {
  const element = createElementStub()
  let value = ''
  element.textWriteCount = 0
  Object.defineProperty(element, 'textContent', {
    get() {
      return value
    },
    set(next) {
      element.textWriteCount += 1
      value = next
    }
  })
  return element
}

function createDocumentStub() {
  return {
    createElement() {
      return createElementStub()
    }
  }
}

describe('main view adapter', () => {
  it('updates mode action without exposing static mode text', () => {
    const toggleModeBtn = createElementStub()
    const view = createMainView({ elements: { toggleModeBtn } })

    view.updateMode({ label: '检测', manualDndActive: false })
    expect(toggleModeBtn.textContent).toBe('')
    expect(toggleModeBtn.getAttribute('data-tooltip')).toBe('开启勿扰模式')
    expect(toggleModeBtn.getAttribute('aria-label')).toBe('开启勿扰模式')
    expect(toggleModeBtn.getAttribute('data-mode-action')).toBe('dnd')
    expect(toggleModeBtn.innerHTML).toContain('icons8-favorite-64.png')
    expect(toggleModeBtn.innerHTML).toContain('mode-toggle-icon')

    view.updateMode({ label: '勿扰', manualDndActive: true })
    expect(toggleModeBtn.textContent).toBe('')
    expect(toggleModeBtn.getAttribute('data-tooltip')).toBe('恢复提醒')
    expect(toggleModeBtn.getAttribute('aria-label')).toBe('恢复提醒')
    expect(toggleModeBtn.getAttribute('data-mode-action')).toBe('detect')
    expect(toggleModeBtn.innerHTML).toContain('icons8-mute-64.png')
    expect(toggleModeBtn.innerHTML).toContain('mode-toggle-icon')

    view.updateMode({ label: '延迟', manualDndActive: false, delayActive: true })
    expect(toggleModeBtn.getAttribute('data-tooltip')).toBe('延后检测中，暂不可切换')
    expect(toggleModeBtn.getAttribute('aria-label')).toBe('延后检测中，暂不可切换')
    expect(toggleModeBtn.getAttribute('data-mode-action')).toBe('delay')
    expect(toggleModeBtn.getAttribute('aria-disabled')).toBe('true')
    expect(toggleModeBtn.innerHTML).toContain('icons8-time-span-64.png')
    expect(toggleModeBtn.innerHTML).toContain('mode-toggle-icon')
  })

  it('renders compact status values for grouped dashboard cards', () => {
    const statusPresence = createElementStub()
    const statusFocus = createElementStub()
    const statusBlink = createElementStub()
    const statusDrink = createElementStub()
    const statusSit = createElementStub()
    const drinkTemplateSummaryEl = createElementStub()
    const view = createMainView({
      elements: {
        statusPresence,
        statusFocus,
        statusBlink,
        statusDrink,
        statusSit,
        drinkTemplateSummaryEl
      }
    })

    view.setPresenceStatus('状态：有人')
    view.setFocusStatus('延后剩余 30分钟 已暂停')
    view.setBlinkStatus('未眨眼：5秒')
    view.setDrinkStatus('未喝水：1分9秒\n模板：未学习')
    view.setSitStatus('延后剩余 30分钟 已暂停')

    expect(statusPresence.textContent).toBe('有人')
    expect(statusFocus.textContent).toBe('已暂停')
    expect(statusBlink.textContent).toBe('5秒')
    expect(statusDrink.textContent).toBe('1分9秒')
    expect(statusSit.textContent).toBe('已暂停')
    expect(drinkTemplateSummaryEl.textContent).toBe('喝水模板：未学习')
  })

  it('renders the background guardian status summary', () => {
    const guardianStatus = createElementStub()
    const guardianStatusIcon = createElementStub()
    const guardianStatusTitle = createElementStub()
    const guardianStatusDescription = createElementStub()
    const guardianStatusMeta = createElementStub()
    const view = createMainView({
      elements: {
        guardianStatus,
        guardianStatusIcon,
        guardianStatusTitle,
        guardianStatusDescription,
        guardianStatusMeta
      }
    })

    view.updateGuardianStatus({
      kind: 'camera-active',
      label: '摄像头守护中',
      description: '正在本地通过摄像头判断状态，并在需要时提醒你。',
      tone: 'positive'
    })

    expect(guardianStatusTitle.textContent).toBe('正在后台运行')
    expect(guardianStatusDescription.textContent).toBe('Worklyte 会安静地关注你的办公节奏，需要时再提醒你。')
    expect(guardianStatusMeta.textContent).toBe('摄像头模式')
    expect(guardianStatusIcon.innerHTML).toContain('icons8-sun-64.png')
    expect(guardianStatus.dataset.tone).toBe('positive')

    view.updateGuardianStatus({
      kind: 'simplified-active',
      tone: 'positive'
    })

    expect(guardianStatusMeta.textContent).toBe('精简模式')
    expect(guardianStatusIcon.innerHTML).toContain('icons8-moon-and-stars-64.png')
  })

  it('applies compact status formatting through the generic status adapter', () => {
    const statusBlink = createElementStub()
    const view = createMainView({ elements: { statusBlink } })

    view.setStatus('blink', '延后剩余 30分钟 已暂停')

    expect(statusBlink.textContent).toBe('已暂停')
  })

  it('skips repeated text writes for unchanged status values', () => {
    const statusFocus = createCountedTextElementStub()
    const view = createMainView({ elements: { statusFocus } })

    view.setStatus('focus', 'same')
    view.setStatus('focus', 'same')
    view.setStatus('focus', 'changed')

    expect(statusFocus.textWriteCount).toBe(2)
    expect(statusFocus.textContent).toBe('changed')
  })

  it('renders work time and activity text as the combined dashboard card view', () => {
    const statusWorkTime = createElementStub()
    const statusActivity = createElementStub()
    const view = createMainView({ elements: { statusWorkTime, statusActivity } })

    view.setWorkTimeStatus('正常：6时\n加班：3时')
    view.setActivityStatus('最后进入：18:06\n最后离开：-')

    expect(statusWorkTime.innerHTML).toContain('正常工作')
    expect(statusWorkTime.innerHTML).toContain('6时')
    expect(statusWorkTime.innerHTML).toContain('aria-valuenow="50.00"')
    expect(statusWorkTime.innerHTML).toContain('加班时长')
    expect(statusWorkTime.innerHTML).toContain('aria-valuenow="25.00"')
    expect(statusWorkTime.innerHTML.match(/worktime-progress-segment-normal/g)).toHaveLength(24)
    expect(statusWorkTime.innerHTML.match(/worktime-progress-segment-overtime/g)).toHaveLength(24)
    expect(statusWorkTime.innerHTML.match(/--worktime-segment-fill: 100.00%/g)).toHaveLength(18)
    expect(statusActivity.innerHTML).toContain('最后进入')
    expect(statusActivity.innerHTML).toContain('<strong>18:06</strong>')
    expect(statusActivity.innerHTML).toContain('<strong>-</strong>')
  })

  it('renders diagnostics details with status fallback text', () => {
    const diagnosticsDetailsEl = createElementStub()
    const view = createMainView({
      elements: { diagnosticsDetailsEl },
      doc: createDocumentStub()
    })

    view.renderDiagnosticsDetails([
      ['摄像头', { status: 'ready', message: 'ok' }],
      ['模型', { status: 'unknown', message: '' }]
    ], status => ({ ready: '可用', unknown: '未启动' })[status] || status)

    expect(diagnosticsDetailsEl.children).toHaveLength(2)
    expect(diagnosticsDetailsEl.children[0].dataset.status).toBe('ready')
    expect(diagnosticsDetailsEl.children[0].children[0].textContent).toBe('摄像头：可用')
    expect(diagnosticsDetailsEl.children[1].children[1].textContent).toBe('暂无详情')
  })

  it('attaches mode callbacks without interpreting their business meaning', () => {
    const toggleModeBtn = createElementStub()
    const onMode = vi.fn()
    const view = createMainView({ elements: { toggleModeBtn } })

    view.attachModeToggle(onMode)
    toggleModeBtn.listeners.click()

    expect(onMode).toHaveBeenCalledTimes(1)
  })

  it('does not fire mode callbacks while delay mode marks the button unavailable', () => {
    const toggleModeBtn = createElementStub()
    const onMode = vi.fn()
    const preventDefault = vi.fn()
    const view = createMainView({ elements: { toggleModeBtn } })

    view.updateMode({ label: '延迟', manualDndActive: false, delayActive: true })
    view.attachModeToggle(onMode)
    toggleModeBtn.listeners.click({ preventDefault })

    expect(preventDefault).toHaveBeenCalledTimes(1)
    expect(onMode).not.toHaveBeenCalled()
  })

  it('marks setup guidance targets without changing their actions', () => {
    const mainControlsMenuBtn = createElementStub()
    const registerPrimaryFaceBtn = createElementStub()
    const trainDrinkActionMainBtn = createElementStub()
    const view = createMainView({
      elements: {
        mainControlsMenuBtn,
        registerPrimaryFaceBtn,
        trainDrinkActionMainBtn
      }
    })

    view.updateSetupGuidance({ needsPrimaryFace: true, needsDrinkTemplate: false })

    expect(mainControlsMenuBtn.className).toContain('main-controls-menu-needs-setup')
    expect(registerPrimaryFaceBtn.className).toContain('setup-guidance-needed')
    expect(registerPrimaryFaceBtn.dataset.guideLabel).toBe('建议设置')
    expect(trainDrinkActionMainBtn.className).not.toContain('setup-guidance-needed')

    view.updateSetupGuidance({ needsPrimaryFace: false, needsDrinkTemplate: true })

    expect(mainControlsMenuBtn.className).toContain('main-controls-menu-needs-setup')
    expect(registerPrimaryFaceBtn.className).not.toContain('setup-guidance-needed')
    expect(registerPrimaryFaceBtn.dataset.guideLabel).toBeUndefined()
    expect(trainDrinkActionMainBtn.className).toContain('setup-guidance-needed')
    expect(trainDrinkActionMainBtn.dataset.guideLabel).toBe('建议设置')

    view.updateSetupGuidance()

    expect(mainControlsMenuBtn.className).not.toContain('main-controls-menu-needs-setup')
    expect(registerPrimaryFaceBtn.className).not.toContain('setup-guidance-needed')
    expect(trainDrinkActionMainBtn.className).not.toContain('setup-guidance-needed')
  })
})

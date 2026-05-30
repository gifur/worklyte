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

function createDocumentStub() {
  return {
    createElement() {
      return createElementStub()
    }
  }
}

describe('main view adapter', () => {
  it('updates mode text without changing business state', () => {
    const modeStatus = createElementStub()
    const toggleModeBtn = createElementStub()
    const view = createMainView({ elements: { modeStatus, toggleModeBtn } })

    view.updateMode({ label: '检测', manualDndActive: false })
    expect(modeStatus.textContent).toBe('检测')
    expect(toggleModeBtn.textContent).toBe('')
    expect(toggleModeBtn.getAttribute('data-tooltip')).toBe('切换到勿扰')
    expect(toggleModeBtn.getAttribute('aria-label')).toBe('切换到勿扰')
    expect(toggleModeBtn.getAttribute('data-mode-action')).toBe('dnd')
    expect(toggleModeBtn.innerHTML).toContain('viewBox="0 0 1109 1024"')

    view.updateMode({ label: '勿扰', manualDndActive: true })
    expect(modeStatus.textContent).toBe('勿扰')
    expect(toggleModeBtn.textContent).toBe('')
    expect(toggleModeBtn.getAttribute('data-tooltip')).toBe('切换到检测')
    expect(toggleModeBtn.getAttribute('aria-label')).toBe('切换到检测')
    expect(toggleModeBtn.getAttribute('data-mode-action')).toBe('detect')
    expect(toggleModeBtn.innerHTML).toContain('viewBox="0 0 1024 1024"')
    expect(toggleModeBtn.innerHTML).toContain('M640 938.666667')
  })

  it('preserves pre-wrap formatting for multiline status fields', () => {
    const statusDrink = createElementStub()
    const statusWorkTime = createElementStub()
    const view = createMainView({ elements: { statusDrink, statusWorkTime } })

    view.setDrinkStatus('未喝水\n模板：未学习')
    view.setWorkTimeStatus('正常：1m\n加班：0m')

    expect(statusDrink.textContent).toBe('未喝水\n模板：未学习')
    expect(statusDrink.style.whiteSpace).toBe('pre-wrap')
    expect(statusWorkTime.style.whiteSpace).toBe('pre-wrap')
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
})

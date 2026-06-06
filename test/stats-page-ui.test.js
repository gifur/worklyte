import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createStatsPage } from '../src/ui/stats-page.js'
import { formatDuration } from '../src/lib/time-format.js'

function createElementStub(tagName = 'div') {
  return {
    tagName,
    className: '',
    textContent: '',
    children: [],
    listeners: {},
    append(...children) {
      this.children.push(...children)
    },
    appendChild(child) {
      this.children.push(child)
    },
    replaceChildren(...children) {
      this.children = children
    },
    addEventListener(event, handler) {
      this.listeners[event] = handler
    },
    getContext: vi.fn(() => ({}))
  }
}

function createDocumentStub() {
  return {
    head: createElementStub('head'),
    styleSheets: [],
    scripts: [],
    createElement: tagName => createElementStub(tagName)
  }
}

describe('stats page adapter', () => {
  beforeEach(() => {
    global.document = createDocumentStub()
    global.window = {
      location: { href: 'file:///app/src/index.html' }
    }
  })

  it('renders the existing calendar detail structure without touching stats math', async () => {
    const detailsGrid = createElementStub()
    const statsApi = {
      loadDailyStatsForDate: vi.fn(async date => ({
        blinkReminders: date === '2024-05-06' ? 2 : 0,
        sitReminders: 1,
        drinkReminders: 0,
        inputReminders: 3,
        workTime: 30,
        overtime: 5
      })),
      getStatsForPeriod: vi.fn(),
      resetAllStats: vi.fn()
    }
    const page = createStatsPage({
      elements: { detailsGrid },
      statsApi,
      openConfirmDialog: vi.fn()
    })

    await page.renderStatsDetails(new Date('2024-05-06T00:00:00'), new Date('2024-05-06T23:59:59'), 'day')

    expect(detailsGrid.children).toHaveLength(14)
    expect(detailsGrid.children.slice(0, 7).every(child => child.className === 'detail-weekday')).toBe(true)
    const dayCard = detailsGrid.children[7]
    expect(dayCard.className).toBe('detail-card')
    expect(dayCard.children[0].textContent).toBe('2024-05-06')
    expect(dayCard.children[1].children.map(child => child.textContent)).toEqual([
      '眨眼 2',
      '久坐 1',
      '输入 3',
      '工作 30m',
      '加班 5m'
    ])
  })

  it('refreshes day stats using the selected period and updates display fields', async () => {
    const dateRangeInput = {
      _flatpickr: { selectedDates: [new Date('2024-05-06T10:00:00')] },
      addEventListener: vi.fn()
    }
    const periodSelect = { value: 'day', addEventListener: vi.fn() }
    const elements = {
      dateRangeInput,
      periodSelect,
      blinkRemindersCountEl: createElementStub(),
      sitRemindersCountEl: createElementStub(),
      drinkRemindersCountEl: createElementStub(),
      inputRemindersCountEl: createElementStub(),
      totalWorkTimeEl: createElementStub(),
      totalOvertimeEl: createElementStub(),
      detailsGrid: createElementStub()
    }
    const statsApi = {
      getStatsForPeriod: vi.fn(async () => ({
        blinkReminders: 3,
        sitReminders: 2,
        drinkReminders: 1,
        inputReminders: 4,
        workTime: 90,
        overtime: 15
      })),
      loadDailyStatsForDate: vi.fn(async () => ({
        blinkReminders: 3,
        sitReminders: 2,
        drinkReminders: 1,
        inputReminders: 4,
        workTime: 90,
        overtime: 15
      })),
      resetAllStats: vi.fn()
    }
    const page = createStatsPage({
      elements,
      statsApi,
      openConfirmDialog: vi.fn()
    })

    await page.refreshStats()

    expect(statsApi.getStatsForPeriod).toHaveBeenCalledTimes(1)
    const [startDate, endDate] = statsApi.getStatsForPeriod.mock.calls[0]
    expect(startDate.getHours()).toBe(0)
    expect(endDate.getHours()).toBe(23)
    expect(elements.blinkRemindersCountEl.textContent).toBe(3)
    expect(elements.sitRemindersCountEl.textContent).toBe(2)
    expect(elements.drinkRemindersCountEl.textContent).toBe(1)
    expect(elements.inputRemindersCountEl.textContent).toBe(4)
    expect(elements.totalWorkTimeEl.textContent).toBe(formatDuration(90, 'm'))
    expect(elements.totalOvertimeEl.textContent).toBe(formatDuration(15, 'm'))
  })
})

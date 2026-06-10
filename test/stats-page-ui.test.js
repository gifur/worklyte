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
      child.onload?.()
    },
    replaceChildren(...children) {
      this.children = children
    },
    addEventListener(event, handler) {
      this.listeners[event] = handler
    },
    setAttribute: vi.fn(),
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
      statsInsightsSummaryEl: createElementStub(),
      statsInsightsListEl: createElementStub(),
      detailsGrid: createElementStub()
    }
    const statsApi = {
      getStatsForPeriod: vi.fn(async (_start, _end) => {
        if (statsApi.getStatsForPeriod.mock.calls.length === 1) {
          return {
            blinkReminders: 3,
            sitReminders: 2,
            drinkReminders: 1,
            inputReminders: 4,
            workTime: 90,
            overtime: 15
          }
        }
        return {
          blinkReminders: 1,
          sitReminders: 4,
          drinkReminders: 0,
          inputReminders: 2,
          workTime: 80,
          overtime: 20
        }
      }),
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

    expect(statsApi.getStatsForPeriod).toHaveBeenCalledTimes(2)
    const [startDate, endDate] = statsApi.getStatsForPeriod.mock.calls[0]
    expect(startDate.getHours()).toBe(0)
    expect(endDate.getHours()).toBe(23)
    const [previousStartDate, previousEndDate] = statsApi.getStatsForPeriod.mock.calls[1]
    expect(previousStartDate.getDate()).toBe(5)
    expect(previousEndDate.getDate()).toBe(5)
    expect(elements.blinkRemindersCountEl.textContent).toBe(3)
    expect(elements.sitRemindersCountEl.textContent).toBe(2)
    expect(elements.drinkRemindersCountEl.textContent).toBe(1)
    expect(elements.inputRemindersCountEl.textContent).toBe(4)
    expect(elements.totalWorkTimeEl.textContent).toBe(formatDuration(90, 'm'))
    expect(elements.totalOvertimeEl.textContent).toBe(formatDuration(15, 'm'))
    expect(elements.statsInsightsSummaryEl.textContent).toBe('有 2 件事值得稍微留意一下。')
    expect(elements.statsInsightsListEl.children.map(child => child.children[0].textContent)).toEqual([
      '起身活动',
      '护眼提醒',
      '喝水习惯'
    ])
  })

  it('splits reminder counts and work minutes into separate line charts', async () => {
    const chartInstances = []
    class FakeChart {
      constructor(ctx, config) {
        this.ctx = ctx
        this.data = config.data
        this.options = config.options
        this.update = vi.fn()
        chartInstances.push(this)
      }
    }
    global.Chart = FakeChart
    global.window.Chart = FakeChart
    global.window.flatpickr = vi.fn(input => {
      input._flatpickr = { selectedDates: [new Date('2024-05-06T10:00:00')] }
      return input._flatpickr
    })

    const dateRangeInput = createElementStub('input')
    const periodSelect = createElementStub('select')
    periodSelect.value = 'day'
    const statsApi = {
      getStatsForPeriod: vi.fn(async () => ({
        blinkReminders: 2,
        sitReminders: 1,
        drinkReminders: 3,
        inputReminders: 4,
        workTime: 90,
        overtime: 15
      })),
      loadDailyStatsForDate: vi.fn(async () => ({
        blinkReminders: 2,
        sitReminders: 1,
        drinkReminders: 3,
        inputReminders: 4,
        workTime: 90,
        overtime: 15
      })),
      resetAllStats: vi.fn()
    }
    const page = createStatsPage({
      elements: {
        dateRangeInput,
        periodSelect,
        statsChartCanvas: createElementStub('canvas'),
        worktimeChartCanvas: createElementStub('canvas'),
        statsInsightsSummaryEl: createElementStub(),
        statsInsightsListEl: createElementStub(),
        detailsGrid: createElementStub()
      },
      statsApi,
      openConfirmDialog: vi.fn()
    })

    await page.initStatsPage()

    expect(chartInstances).toHaveLength(2)
    const [reminderChart, worktimeChart] = chartInstances
    expect(reminderChart.options.scales.y.title.text).toBe('提醒次数')
    expect(reminderChart.data.datasets.map(dataset => dataset.label)).toEqual([
      '眨眼提醒',
      '久坐提醒',
      '喝水提醒',
      '电脑前活动提醒'
    ])
    expect(reminderChart.data.datasets.map(dataset => dataset.data)).toEqual([[2], [1], [3], [4]])
    expect(worktimeChart.options.scales.y.title.text).toBe('分钟')
    expect(worktimeChart.data.datasets.map(dataset => dataset.label)).toEqual([
      '工作时长',
      '加班时长'
    ])
    expect(worktimeChart.data.datasets.map(dataset => dataset.data)).toEqual([[90], [15]])
    expect(reminderChart.update).toHaveBeenCalledTimes(1)
    expect(worktimeChart.update).toHaveBeenCalledTimes(1)
  })

  it('keeps overtime insight supportive instead of suggesting muted monitoring', () => {
    const elements = {
      statsInsightsSummaryEl: createElementStub(),
      statsInsightsListEl: createElementStub()
    }
    const page = createStatsPage({
      elements,
      statsApi: {
        getStatsForPeriod: vi.fn(),
        loadDailyStatsForDate: vi.fn(),
        resetAllStats: vi.fn()
      },
      openConfirmDialog: vi.fn()
    })

    page.updateStatsInsights({
      blinkReminders: 0,
      sitReminders: 0,
      drinkReminders: 0,
      inputReminders: 0,
      workTime: 0,
      overtime: 180
    }, {
      blinkReminders: 0,
      sitReminders: 0,
      drinkReminders: 0,
      inputReminders: 0,
      workTime: 0,
      overtime: 60
    })

    const overtimeInsight = elements.statsInsightsListEl.children.find(child => child.children[0].textContent === '加班情况')
    expect(overtimeInsight.children[1].textContent).toContain('辛苦')
    expect(overtimeInsight.children[1].textContent).toContain('能少加就少加')
    expect(overtimeInsight.children[1].textContent).not.toContain('勿扰')
    expect(overtimeInsight.children[1].textContent).not.toContain('延后')
  })

  it('renders an empty insight when both current and previous periods have no records', () => {
    const elements = {
      statsInsightsSummaryEl: createElementStub(),
      statsInsightsListEl: createElementStub()
    }
    const page = createStatsPage({
      elements,
      statsApi: {
        getStatsForPeriod: vi.fn(),
        loadDailyStatsForDate: vi.fn(),
        resetAllStats: vi.fn()
      },
      openConfirmDialog: vi.fn()
    })

    page.updateStatsInsights({
      blinkReminders: 0,
      sitReminders: 0,
      drinkReminders: 0,
      inputReminders: 0,
      workTime: 0,
      overtime: 0
    }, {
      blinkReminders: 0,
      sitReminders: 0,
      drinkReminders: 0,
      inputReminders: 0,
      workTime: 0,
      overtime: 0
    })

    expect(elements.statsInsightsSummaryEl.textContent).toBe('先用一会儿，之后这里会慢慢给出提醒。')
    expect(elements.statsInsightsListEl.children).toHaveLength(1)
    expect(elements.statsInsightsListEl.children[0].children[0].textContent).toBe('还没有足够记录')
  })
})

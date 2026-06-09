import logger from '../lib/logger.js'
import { formatDuration } from '../lib/time-format.js'

const STATS_RESOURCE_PATHS = {
  flatpickrCss: '../node_modules/flatpickr/dist/flatpickr.min.css',
  flatpickrScript: '../node_modules/flatpickr/dist/flatpickr.min.js',
  chartScript: '../node_modules/chart.js/dist/chart.umd.min.js'
}

const loadedResourceUrls = new Set()
const loadingResourcePromises = new Map()

function resolveLocalResource(src) {
  return new URL(src, window.location.href).toString()
}

function loadStylesheet(src) {
  const href = resolveLocalResource(src)
  if (loadedResourceUrls.has(href) || Array.from(document.styleSheets).some(sheet => sheet.href === href)) {
    loadedResourceUrls.add(href)
    return Promise.resolve()
  }
  if (loadingResourcePromises.has(href)) return loadingResourcePromises.get(href)
  const promise = new Promise((resolve, reject) => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = href
    link.onload = () => {
      loadedResourceUrls.add(href)
      resolve()
    }
    link.onerror = () => reject(new Error(`Failed to load stylesheet: ${src}`))
    document.head.appendChild(link)
  }).finally(() => {
    loadingResourcePromises.delete(href)
  })
  loadingResourcePromises.set(href, promise)
  return promise
}

function loadScript(src) {
  const resolvedSrc = resolveLocalResource(src)
  if (loadedResourceUrls.has(resolvedSrc) || Array.from(document.scripts).some(script => script.src === resolvedSrc)) {
    loadedResourceUrls.add(resolvedSrc)
    return Promise.resolve()
  }
  if (loadingResourcePromises.has(resolvedSrc)) return loadingResourcePromises.get(resolvedSrc)
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = resolvedSrc
    script.async = true
    script.onload = () => {
      loadedResourceUrls.add(resolvedSrc)
      resolve()
    }
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`))
    document.head.appendChild(script)
  }).finally(() => {
    loadingResourcePromises.delete(resolvedSrc)
  })
  loadingResourcePromises.set(resolvedSrc, promise)
  return promise
}

async function loadStatsResources() {
  await Promise.all([
    loadStylesheet(STATS_RESOURCE_PATHS.flatpickrCss),
    loadScript(STATS_RESOURCE_PATHS.flatpickrScript),
    loadScript(STATS_RESOURCE_PATHS.chartScript)
  ])
}

function formatLocalDate(date) {
  const d = new Date(date)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getWeekRange(date) {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  const start = new Date(d.setDate(diff))
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function getMonthRange(date) {
  const d = new Date(date)
  const start = new Date(d.getFullYear(), d.getMonth(), 1)
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function getQuarterRange(date) {
  const d = new Date(date)
  const quarter = Math.floor(d.getMonth() / 3)
  const start = new Date(d.getFullYear(), quarter * 3, 1)
  const end = new Date(d.getFullYear(), (quarter + 1) * 3, 0)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function getYearRange(date) {
  const d = new Date(date)
  const start = new Date(d.getFullYear(), 0, 1)
  const end = new Date(d.getFullYear(), 11, 31)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function getPreviousRange(startDate, endDate) {
  const durationMs = endDate.getTime() - startDate.getTime()
  const end = new Date(startDate.getTime() - 1)
  const start = new Date(end.getTime() - durationMs)
  return { start, end }
}

function sumStats(stats) {
  return (stats?.blinkReminders || 0) +
    (stats?.sitReminders || 0) +
    (stats?.drinkReminders || 0) +
    (stats?.inputReminders || 0) +
    (stats?.workTime || 0) +
    (stats?.overtime || 0)
}

function createTrendText(current, previous, unit = '次') {
  const currentValue = Number(current || 0)
  const previousValue = Number(previous || 0)
  const delta = currentValue - previousValue
  if (previousValue === 0) {
    if (currentValue === 0) return '与上周期一样暂无记录'
    return `上周期暂无记录，本周期为 ${formatInsightNumber(currentValue)}${unit}`
  }
  if (delta === 0) return `与上周期持平，均为 ${formatInsightNumber(currentValue)}${unit}`
  const direction = delta > 0 ? '增加' : '减少'
  const percent = Math.round((Math.abs(delta) / previousValue) * 100)
  return `比上周期${direction} ${formatInsightNumber(Math.abs(delta))}${unit}（${percent}%）`
}

function formatInsightNumber(value) {
  if (!Number.isFinite(value)) return '0'
  if (Math.abs(value) >= 10) return String(Math.round(value))
  if (Number.isInteger(value)) return String(value)
  return value.toFixed(1)
}

function createInsightCard({ title, message, tone = 'neutral' }) {
  const card = document.createElement('article')
  card.className = `stats-insight-card stats-insight-card-${tone}`
  card.setAttribute?.('role', 'listitem')

  const titleEl = document.createElement('h4')
  titleEl.textContent = title

  const messageEl = document.createElement('p')
  messageEl.textContent = message

  card.append(titleEl, messageEl)
  return card
}

function buildStatsInsights(currentStats, previousStats) {
  if (sumStats(currentStats) === 0 && sumStats(previousStats) === 0) {
    return {
      summary: '开始记录后，会在这里显示趋势洞察。',
      items: [
        {
          title: '暂无可分析数据',
          message: '继续使用 Worklyte 后，统计页会根据提醒、工作时长和加班变化生成建议。',
          tone: 'neutral'
        }
      ]
    }
  }

  const items = []
  const sitDelta = (currentStats.sitReminders || 0) - (previousStats.sitReminders || 0)
  const blinkDelta = (currentStats.blinkReminders || 0) - (previousStats.blinkReminders || 0)
  const drinkDelta = (currentStats.drinkReminders || 0) - (previousStats.drinkReminders || 0)
  const overtimeDelta = (currentStats.overtime || 0) - (previousStats.overtime || 0)

  if ((currentStats.sitReminders || 0) > 0 || (previousStats.sitReminders || 0) > 0) {
    items.push({
      title: '久坐趋势',
      message: `${createTrendText(currentStats.sitReminders, previousStats.sitReminders)}。${sitDelta <= 0 ? '起身节奏保持得不错。' : '可以把水杯或常用物品放远一点，给自己创造起身机会。'}`,
      tone: sitDelta <= 0 ? 'positive' : 'warning'
    })
  }

  if ((currentStats.blinkReminders || 0) > 0 || (previousStats.blinkReminders || 0) > 0) {
    items.push({
      title: '护眼提醒',
      message: `${createTrendText(currentStats.blinkReminders, previousStats.blinkReminders)}。${blinkDelta <= 0 ? '眼部休息节奏比之前更平稳。' : '如果下午更容易触发提醒，可以适当缩短专注时段并主动远眺。'}`,
      tone: blinkDelta <= 0 ? 'positive' : 'warning'
    })
  }

  if ((currentStats.drinkReminders || 0) > 0 || (previousStats.drinkReminders || 0) > 0) {
    items.push({
      title: '喝水习惯',
      message: `${createTrendText(currentStats.drinkReminders, previousStats.drinkReminders)}。${drinkDelta <= 0 ? '喝水节奏有改善。' : '提醒变多通常表示忘记喝水的次数增加，可以把水杯放在视线范围内。'}`,
      tone: drinkDelta <= 0 ? 'positive' : 'warning'
    })
  }

  if ((currentStats.overtime || 0) > 0 || (previousStats.overtime || 0) > 0) {
    items.push({
      title: '加班负荷',
      message: `${createTrendText(currentStats.overtime, previousStats.overtime, '分钟')}。${overtimeDelta <= 0 ? '加班负荷没有继续上升，辛苦了，今晚尽量早点收尾。' : '这段时间辛苦了，加班有点多，能少加就少加，早点休息更重要。'}`,
      tone: overtimeDelta <= 0 ? 'positive' : 'warning'
    })
  }

  if (items.length === 0) {
    items.push({
      title: '本周期有记录',
      message: '提醒次数不多，继续保持当前节奏即可。',
      tone: 'positive'
    })
  }

  const warningCount = items.filter(item => item.tone === 'warning').length
  return {
    summary: warningCount > 0
      ? `发现 ${warningCount} 项需要留意的趋势。`
      : '本周期整体趋势平稳。',
    items: items.slice(0, 3)
  }
}

function createDetailWeekday(day) {
  const cell = document.createElement('div')
  cell.className = 'detail-weekday'
  cell.textContent = day
  return cell
}

function createDetailPlaceholder() {
  const cell = document.createElement('div')
  cell.className = 'detail-card placeholder'
  return cell
}

function createDetailBadge(text) {
  const badge = document.createElement('span')
  badge.className = 'detail-badge'
  badge.textContent = text
  return badge
}

function createDetailCard(dateStr, details) {
  const card = document.createElement('article')
  card.className = `detail-card${details.length === 0 ? ' empty-day' : ''}`

  const dateEl = document.createElement('div')
  dateEl.className = 'detail-date'
  dateEl.textContent = dateStr

  const itemsEl = document.createElement('div')
  itemsEl.className = 'detail-items'
  itemsEl.replaceChildren(...details.map(createDetailBadge))

  card.append(dateEl, itemsEl)
  return card
}

export function createStatsPage({
  elements,
  statsApi,
  openConfirmDialog,
  resetDailyTotals = () => {}
}) {
  let statsChart = null
  let initialized = false
  let initPromise = null

  async function loadDailyStatsForDate(date) {
    return statsApi.loadDailyStatsForDate(date)
  }

  async function getStatsForPeriod(startDate, endDate) {
    return statsApi.getStatsForPeriod(startDate, endDate)
  }

  function updateStatsDisplay(stats) {
    if (elements.blinkRemindersCountEl) elements.blinkRemindersCountEl.textContent = stats.blinkReminders
    if (elements.sitRemindersCountEl) elements.sitRemindersCountEl.textContent = stats.sitReminders
    if (elements.drinkRemindersCountEl) elements.drinkRemindersCountEl.textContent = stats.drinkReminders
    if (elements.inputRemindersCountEl) elements.inputRemindersCountEl.textContent = stats.inputReminders
    if (elements.totalWorkTimeEl) elements.totalWorkTimeEl.textContent = formatDuration(stats.workTime, 'm')
    if (elements.totalOvertimeEl) elements.totalOvertimeEl.textContent = formatDuration(stats.overtime, 'm')
  }

  function updateStatsInsights(currentStats, previousStats) {
    if (!elements.statsInsightsSummaryEl && !elements.statsInsightsListEl) return
    const insights = buildStatsInsights(currentStats, previousStats)
    if (elements.statsInsightsSummaryEl) elements.statsInsightsSummaryEl.textContent = insights.summary
    if (elements.statsInsightsListEl) {
      elements.statsInsightsListEl.replaceChildren(...insights.items.map(createInsightCard))
    }
  }

  function initStatsChart() {
    if (!elements.statsChartCanvas) return
    if (!window.Chart) {
      logger.warn('Chart.js is not loaded, chart will not be displayed')
      return
    }
    const ctx = elements.statsChartCanvas.getContext('2d')
    statsChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: '眨眼提醒',
            borderColor: '#0a89ff',
            backgroundColor: 'rgba(10,137,255,0.12)',
            tension: 0.2,
            borderWidth: 2,
            pointRadius: 2,
            pointHoverRadius: 4,
            data: []
          },
          {
            label: '久坐提醒',
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245,158,11,0.12)',
            tension: 0.2,
            borderWidth: 2,
            pointRadius: 2,
            pointHoverRadius: 4,
            data: []
          },
          {
            label: '喝水提醒',
            borderColor: '#10b981',
            backgroundColor: 'rgba(16,185,129,0.12)',
            tension: 0.2,
            borderWidth: 2,
            pointRadius: 2,
            pointHoverRadius: 4,
            data: []
          },
          {
            label: '输入活动提醒',
            borderColor: '#14b8a6',
            backgroundColor: 'rgba(20,184,166,0.12)',
            tension: 0.2,
            borderWidth: 2,
            pointRadius: 2,
            pointHoverRadius: 4,
            data: []
          },
          {
            label: '工作时长',
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37,99,235,0.1)',
            tension: 0.2,
            borderWidth: 2,
            pointRadius: 2,
            pointHoverRadius: 4,
            data: []
          },
          {
            label: '加班时长',
            borderColor: '#ef4444',
            backgroundColor: 'rgba(239,68,68,0.12)',
            tension: 0.2,
            borderWidth: 2,
            pointRadius: 2,
            pointHoverRadius: 4,
            data: []
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top'
          },
          tooltip: {
            mode: 'index',
            intersect: false
          }
        },
        scales: {
          x: {
            grid: {
              color: 'rgba(148,163,184,0.18)'
            },
            title: {
              display: true,
              text: '日期'
            }
          },
          y: {
            grid: {
              color: 'rgba(148,163,184,0.18)'
            },
            title: {
              display: true,
              text: '数值'
            },
            beginAtZero: true
          }
        }
      }
    })
  }

  async function updateStatsChart(startDate, endDate) {
    if (!statsChart) return
    const labels = []
    const blinkRemindersData = []
    const sitRemindersData = []
    const drinkRemindersData = []
    const inputRemindersData = []
    const workTimeData = []
    const overtimeData = []

    const current = new Date(startDate)
    const end = new Date(endDate)

    while (current <= end) {
      const dateStr = formatLocalDate(current)
      labels.push(dateStr)
      const stats = await loadDailyStatsForDate(dateStr)
      blinkRemindersData.push(stats.blinkReminders || 0)
      sitRemindersData.push(stats.sitReminders || 0)
      drinkRemindersData.push(stats.drinkReminders || 0)
      inputRemindersData.push(stats.inputReminders || 0)
      workTimeData.push(stats.workTime || 0)
      overtimeData.push(stats.overtime || 0)
      current.setDate(current.getDate() + 1)
    }

    statsChart.data.labels = labels
    statsChart.data.datasets[0].data = blinkRemindersData
    statsChart.data.datasets[1].data = sitRemindersData
    statsChart.data.datasets[2].data = drinkRemindersData
    statsChart.data.datasets[3].data = inputRemindersData
    statsChart.data.datasets[4].data = workTimeData
    statsChart.data.datasets[5].data = overtimeData
    statsChart.update()
    logger.info(`Updated stats chart for ${formatLocalDate(startDate)} - ${formatLocalDate(endDate)}`)
  }

  async function refreshStats() {
    let selectedDates = []
    if (elements.dateRangeInput?._flatpickr?.selectedDates) {
      selectedDates = elements.dateRangeInput._flatpickr.selectedDates
    }
    if (selectedDates.length === 0) selectedDates.push(new Date())

    logger.info('Selected date object for stats range:', selectedDates[0], 'local string:', formatLocalDate(selectedDates[0]))
    const period = elements.periodSelect ? elements.periodSelect.value : 'day'
    let startDate, endDate

    if (period === 'day') {
      startDate = new Date(selectedDates[0])
      startDate.setHours(0, 0, 0, 0)
      endDate = new Date(selectedDates[0])
      endDate.setHours(23, 59, 59, 999)
    } else if (period === 'week') {
      const range = getWeekRange(selectedDates[0])
      startDate = range.start
      endDate = range.end
    } else if (period === 'month') {
      const range = getMonthRange(selectedDates[0])
      startDate = range.start
      endDate = range.end
    } else if (period === 'quarter') {
      const range = getQuarterRange(selectedDates[0])
      startDate = range.start
      endDate = range.end
    } else if (period === 'year') {
      const range = getYearRange(selectedDates[0])
      startDate = range.start
      endDate = range.end
    }

    const stats = await getStatsForPeriod(startDate, endDate)
    const previousRange = getPreviousRange(startDate, endDate)
    const previousStats = await getStatsForPeriod(previousRange.start, previousRange.end)
    updateStatsDisplay(stats)
    updateStatsInsights(stats, previousStats)
    await renderStatsDetails(startDate, endDate, period)
    await updateStatsChart(startDate, endDate)
    logger.info(`Refreshed stats for period ${period}:`, stats)
  }

  async function renderStatsDetails(startDate, endDate, period) {
    if (!elements.detailsGrid) {
      logger.warn('detailsGrid element not found, cannot render details')
      return
    }

    const cells = []
    const weekdays = ['一', '二', '三', '四', '五', '六', '日']
    cells.push(...weekdays.map(createDetailWeekday))

    const current = new Date(startDate)
    const end = new Date(endDate)
    const firstDay = new Date(startDate)
    const offset = (firstDay.getDay() + 6) % 7
    for (let i = 0; i < offset; i += 1) {
      cells.push(createDetailPlaceholder())
    }

    let renderedDays = 0
    while (current <= end) {
      const dateStr = formatLocalDate(current)
      const stats = await loadDailyStatsForDate(dateStr)
      const details = []

      if (stats.blinkReminders) details.push(`眨眼 ${stats.blinkReminders}`)
      if (stats.sitReminders) details.push(`久坐 ${stats.sitReminders}`)
      if (stats.drinkReminders) details.push(`喝水 ${stats.drinkReminders}`)
      if (stats.inputReminders) details.push(`输入 ${stats.inputReminders}`)
      if (stats.workTime) details.push(`工作 ${stats.workTime.toFixed(0)}m`)
      if (stats.overtime) details.push(`加班 ${stats.overtime.toFixed(0)}m`)

      cells.push(createDetailCard(dateStr, details))

      renderedDays += 1
      current.setDate(current.getDate() + 1)
    }

    const remainder = (7 - (cells.length % 7)) % 7
    for (let i = 0; i < remainder; i += 1) {
      cells.push(createDetailPlaceholder())
    }

    elements.detailsGrid.replaceChildren(...cells)
    logger.info(`Rendered stats calendar for ${formatLocalDate(startDate)} - ${formatLocalDate(endDate)} with ${renderedDays} day blocks, period=${period}`)
  }

  async function resetAllStats() {
    const confirmed = await openConfirmDialog('确定要重置所有统计数据吗？此操作不可撤销。')
    if (!confirmed) return
    try {
      const ok = await statsApi.resetAllStats()
      if (ok) {
        resetDailyTotals()
        await refreshStats()
        logger.info('All statistics data has been reset')
      } else {
        logger.error('stats.resetAllStats returned false')
      }
    } catch (err) {
      logger.error('Failed to reset stats', err)
    }
  }

  async function initStatsPage() {
    if (!elements.dateRangeInput || !elements.periodSelect) return
    if (initialized) {
      await refreshStats()
      return
    }
    if (initPromise) return initPromise

    initPromise = (async () => {
      try {
        await loadStatsResources()
      } catch (err) {
        logger.warn('Failed to load stats page resources', err)
      }

      if (window.flatpickr) {
        window.flatpickr(elements.dateRangeInput, {
          mode: 'single',
          dateFormat: 'Y-m-d',
          defaultDate: new Date(),
          locale: {
            firstDayOfWeek: 1,
            weekdays: {
              shorthand: ['日', '一', '二', '三', '四', '五', '六'],
              longhand: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
            },
            months: {
              shorthand: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
              longhand: ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
            }
          }
        })
      } else {
        logger.warn('Flatpickr not loaded, date picker will not be available')
      }

      elements.periodSelect?.addEventListener('change', refreshStats)
      elements.refreshStatsBtn?.addEventListener('click', refreshStats)
      elements.resetAllStatsBtn?.addEventListener('click', resetAllStats)
      elements.dateRangeInput?.addEventListener('change', refreshStats)

      initStatsChart()
      initialized = true
      await refreshStats()
    })().finally(() => {
      initPromise = null
    })

    return initPromise
  }

  return {
    initStatsPage,
    refreshStats,
    updateStatsChart,
    renderStatsDetails,
    updateStatsInsights,
    resetAllStats
  }
}

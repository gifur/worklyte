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
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37,99,235,0.2)',
            tension: 0.2,
            borderWidth: 2,
            data: []
          },
          {
            label: '久坐提醒',
            borderColor: '#10b981',
            backgroundColor: 'rgba(16,185,129,0.2)',
            tension: 0.2,
            borderWidth: 2,
            data: []
          },
          {
            label: '喝水提醒',
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245,158,11,0.2)',
            tension: 0.2,
            borderWidth: 2,
            data: []
          },
          {
            label: '输入活动提醒',
            borderColor: '#14b8a6',
            backgroundColor: 'rgba(20,184,166,0.2)',
            tension: 0.2,
            borderWidth: 2,
            data: []
          },
          {
            label: '工作时长',
            borderColor: '#8b5cf6',
            backgroundColor: 'rgba(139,92,246,0.2)',
            tension: 0.2,
            borderWidth: 2,
            data: []
          },
          {
            label: '加班时长',
            borderColor: '#ef4444',
            backgroundColor: 'rgba(239,68,68,0.2)',
            tension: 0.2,
            borderWidth: 2,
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
            title: {
              display: true,
              text: '日期'
            }
          },
          y: {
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
    updateStatsDisplay(stats)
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
    resetAllStats
  }
}

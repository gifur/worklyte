import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'

const rootDir = path.resolve(import.meta.dirname, '..')
const indexHtml = fs.readFileSync(path.join(rootDir, 'src/index.html'), 'utf8')
const floatingHtml = fs.readFileSync(path.join(rootDir, 'src/floating.html'), 'utf8')

function hasId(html, id) {
  return new RegExp(`\\bid=["']${id}["']`).test(html)
}

function hasName(html, name) {
  return new RegExp(`\\bname=["']${name}["']`).test(html)
}

function hasValue(html, value) {
  return new RegExp(`\\bvalue=["']${value}["']`).test(html)
}

describe('UI DOM contract', () => {
  it('keeps main window runtime and navigation ids', () => {
    const ids = [
      'video',
      'overlay',
      'cameraSelect',
      'btnStart',
      'btnStop',
      'toggleVideo',
      'toggleOverlay',
      'navSettings',
      'navDiagnostics',
      'navStats',
      'navAbout',
      'mainPage',
      'secondaryPage',
      'settingsPage',
      'diagnosticsPage',
      'statsPage',
      'aboutPage',
      'openSettingsHubBtn',
      'backToMainBtn',
      'secondaryTitle'
    ]

    ids.forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    expect(indexHtml).toMatch(/<video\b[^>]*\bid=["']video["'][^>]*\bautoplay\b[^>]*\bplaysinline\b[^>]*\bmuted\b/)
    expect(indexHtml).toMatch(/<canvas\b[^>]*\bid=["']overlay["']/)
  })

  it('keeps mode, status, diagnostics, and dialog ids', () => {
    const ids = [
      'modeStatus',
      'toggleMode',
      'delayMode',
      'delayButton',
      'statusPresence',
      'statusFocus',
      'statusBlink',
      'statusDrink',
      'statusSit',
      'statusActivity',
      'statusWorkTime',
      'diagPresence',
      'diagFocus',
      'diagBlink',
      'diagDrink',
      'diagSit',
      'diagnosticsDetails',
      'refreshDiagnosticsBtn',
      'statusMessage',
      'confirmModal',
      'confirmTitle',
      'confirmMessage',
      'confirmCheckboxLabel',
      'confirmCheckbox',
      'confirmCheckboxText',
      'confirmActions'
    ]

    ids.forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    ;['30', '60', '120', 'midnight'].forEach(value => expect(hasValue(indexHtml, value), value).toBe(true))
  })

  it('keeps settings form ids, names, and radio values', () => {
    expect(hasId(indexHtml, 'settingsForm')).toBe(true)

    const names = [
      'blinkTimeoutSec',
      'sitTimeoutMin',
      'sitFaceHeightRatioThreshold',
      'sitTorsoRatioThreshold',
      'sitKneeHipRatioThreshold',
      'sitConfirmMs',
      'sitReleaseMs',
      'drinkTimeoutMin',
      'detectionIntervalMs',
      'earThreshold',
      'drinkDistanceThresholdPx',
      'enableObjectDrinkAssist',
      'eyeBasedBlinkDetection',
      'presenceStateStabilization',
      'enable3dEarWeighting',
      'showFloatingBall',
      'showFloatingBallOnMain',
      'autoStartOnBoot',
      'startMinimized',
      'closeAction',
      'workTimeMorningStart',
      'workTimeMorningEnd',
      'workTimeAfternoonStart',
      'workTimeAfternoonEnd',
      'primaryMatchThreshold'
    ]

    names.forEach(name => expect(hasName(indexHtml, name), name).toBe(true))
    ;['ask', 'quit', 'minimize'].forEach(value => expect(hasValue(indexHtml, value), value).toBe(true))
    ;[
      'autoStartStatus',
      'restoreDefaults',
      'drinkTemplateStatus',
      'registerPrimaryFaceBtn',
      'clearPrimaryFaceBtn',
      'primaryFaceStatus',
      'trainDrinkActionMainBtn',
      'resetDrinkActionTemplatesBtn'
    ].forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
  })

  it('keeps settings page section order', () => {
    const sectionNames = [
      '提醒频次',
      '眨眼检测设置',
      '喝水检测设置',
      '久坐检测设置',
      '高级辅助：当前用户锁定',
      '高级辅助：检测稳定性',
      '窗口行为',
      '高级选项',
      '工作时间设置'
    ]
    const positions = sectionNames.map(name => {
      const position = indexHtml.indexOf(`data-settings-section="${name}"`)
      expect(position, name).toBeGreaterThan(-1)
      return position
    })

    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })

  it('keeps statistics and about page ids', () => {
    const ids = [
      'dateRange',
      'periodSelect',
      'refreshStats',
      'resetAllStats',
      'blinkRemindersCount',
      'sitRemindersCount',
      'drinkRemindersCount',
      'totalWorkTime',
      'totalOvertime',
      'detailsDescription',
      'detailsGrid',
      'statsLineChart',
      'aboutVersion',
      'aboutAuthor',
      'donationQRCode'
    ]

    ids.forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    ;['day', 'week', 'month', 'quarter', 'year'].forEach(value => expect(hasValue(indexHtml, value), value).toBe(true))
  })

  it('keeps floating window ids used by floating.js', () => {
    const ids = [
      'floatCard',
      'blinkTime',
      'sitTime',
      'workTime',
      'drinkTime',
      'overtime',
      'floatMode'
    ]

    ids.forEach(id => expect(hasId(floatingHtml, id), id).toBe(true))
    expect(floatingHtml).toContain('-webkit-app-region: drag')
    expect(floatingHtml).toContain('-webkit-app-region: no-drag')
  })
})

import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'

const rootDir = path.resolve(import.meta.dirname, '..')
const indexHtml = fs.readFileSync(path.join(rootDir, 'src/index.html'), 'utf8')
const floatingHtml = fs.readFileSync(path.join(rootDir, 'src/floating.html'), 'utf8')
const legacyCss = fs.readFileSync(path.join(rootDir, 'src/styles.legacy.css'), 'utf8')
const rendererJs = fs.readFileSync(path.join(rootDir, 'src/renderer.js'), 'utf8')
const statsPageJs = fs.readFileSync(path.join(rootDir, 'src/ui/stats-page.js'), 'utf8')
const collapsibleSectionJs = fs.readFileSync(path.join(rootDir, 'src/ui/collapsible-section.js'), 'utf8')
const faceLockJs = fs.readFileSync(path.join(rootDir, 'src/lib/face-lock.js'), 'utf8')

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
      'startupOverlay',
      'cameraSelect',
      'btnStart',
      'detectionEnvironmentIndicator',
      'mainControlsMenuBtn',
      'mainControlsPanel',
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
      'topBarActions',
      'updateAvailableBtn',
      'openSettingsHubBtn',
      'backToMainBtn',
      'secondaryTitle'
    ]

    ids.forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    expect(hasId(indexHtml, 'btnStop')).toBe(false)
    expect(indexHtml).not.toContain('class="mode-bar"')
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']mainControlsMenuBtn["'])(?=[^>]*\baria-controls=["']mainControlsPanel["'])(?=[^>]*\baria-expanded=["']false["'])[^>]*>/)
    expect(indexHtml).toMatch(/<section\b[^>]*\bid=["']mainControlsPanel["'][^>]*\bclass=["'][^"']*\bhidden\b/)
    const controlsPosition = indexHtml.indexOf('class="controls"')
    const cameraButtonPosition = indexHtml.indexOf('id="btnStart"')
    const environmentIndicatorPosition = indexHtml.indexOf('id="detectionEnvironmentIndicator"')
    const modeTogglePosition = indexHtml.indexOf('id="toggleMode"')
    const delayButtonPosition = indexHtml.indexOf('id="delayCycleButton"')
    const updateButtonPosition = indexHtml.indexOf('id="updateAvailableBtn"')
    const settingsButtonPosition = indexHtml.indexOf('id="openSettingsHubBtn"')
    const delayCountdownPosition = indexHtml.indexOf('id="delayCountdownText"')
    const delayHoverPosition = indexHtml.indexOf('id="delayHoverText"')
    const menuButtonPosition = indexHtml.indexOf('id="mainControlsMenuBtn"')
    ;[
      cameraButtonPosition,
      environmentIndicatorPosition,
      modeTogglePosition,
      delayButtonPosition,
      updateButtonPosition,
      settingsButtonPosition,
      delayHoverPosition,
      menuButtonPosition
    ].forEach(position => expect(position).toBeGreaterThan(controlsPosition))
    expect(settingsButtonPosition).toBeGreaterThan(delayButtonPosition)
    expect(updateButtonPosition).toBeGreaterThan(delayButtonPosition)
    expect(updateButtonPosition).toBeLessThan(settingsButtonPosition)
    expect(environmentIndicatorPosition).toBeLessThan(modeTogglePosition)
    expect(settingsButtonPosition).toBeLessThan(delayCountdownPosition)
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']updateAvailableBtn["'])(?=[^>]*\bclass=["']app-update-notice-button["'])(?=[^>]*\bhidden\b)[^>]*>/)
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']openSettingsHubBtn["'])(?=[^>]*\bclass=["']settings-hub-button["'])(?=[^>]*\baria-label=["']打开设置["'])(?![^>]*\bdata-tooltip=)[^>]*>/)
    expect(delayHoverPosition).toBeGreaterThan(delayButtonPosition)
    expect(delayHoverPosition).toBeGreaterThan(delayCountdownPosition)
    expect(indexHtml).toContain('delay-status-slot')
    expect(indexHtml).toContain('delay-hover-text')
    expect(indexHtml).not.toContain('当前模式：')
    expect(modeTogglePosition).toBeLessThan(menuButtonPosition)
    expect(delayButtonPosition).toBeLessThan(menuButtonPosition)
    const panelPosition = indexHtml.indexOf('id="mainControlsPanel"')
    ;[
      'id="toggleVideo"',
      'id="toggleOverlay"',
      'id="trainDrinkActionMainBtn"',
      'id="resetDrinkActionTemplatesBtn"'
    ].forEach(idSnippet => expect(indexHtml.indexOf(idSnippet)).toBeGreaterThan(panelPosition))
    expect(indexHtml).toMatch(/<video\b[^>]*\bid=["']video["'][^>]*\bautoplay\b[^>]*\bplaysinline\b[^>]*\bmuted\b/)
    expect(hasId(indexHtml, 'videoPane')).toBe(true)
    expect(indexHtml).toMatch(/<canvas\b[^>]*\bid=["']overlay["']/)
    expect(rendererJs).toContain('function shouldHideVideoPane')
    expect(rendererJs).toContain('function isOnboardingSessionActive()')
    expect(rendererJs).toContain('return onboardingSessionActive')
    expect(rendererJs).toContain('!toggleVideo?.checked')
    expect(rendererJs).toContain('updateDetectionEnvironmentUI()')
  })

  it('keeps mode, status, diagnostics, and dialog ids', () => {
    const ids = [
      'toggleMode',
      'delayCycleButton',
      'delayCycleLabel',
      'delayCountdownText',
      'delayHoverText',
      'statusPresence',
      'statusFocus',
      'statusBlink',
      'statusDrink',
      'statusSit',
      'statusInputActivity',
      'statusActivity',
      'statusWorkTime',
      'startupObservationCard',
      'startupObservationBody',
      'startupObservationDetails',
      'startupObservationTimeline',
      'drinkTemplateSummary',
      'sitStatusRow',
      'inputActivityCard',
      'diagPresence',
      'diagFocus',
      'diagBlink',
      'diagDrink',
      'diagSit',
      'diagInputActivity',
      'diagnosticsDetails',
      'statusMessage',
      'confirmModal',
      'confirmTitle',
      'confirmMessage',
      'confirmCheckboxLabel',
      'confirmCheckbox',
      'confirmCheckboxText',
      'confirmActions',
      'onboardingGuide',
      'onboardingProgressLine',
      'onboardingPrevBtn',
      'onboardingNextBtn',
      'onboardingSkipBtn',
      'onboardingCompleteBtn'
    ]

    ids.forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    ;[
      'onboardingCameraPreview',
      'onboardingCameraPlaceholder',
      'onboardingCameraStatus',
      'onboardingPrimaryFacePreview',
      'onboardingPrimaryFacePlaceholder',
      'onboardingPrimaryFaceStatus',
      'onboardingDrinkTemplatePreview',
      'onboardingDrinkTemplatePlaceholder',
      'onboardingDrinkTemplateStatus'
    ].forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    expect(indexHtml).toContain('data-onboarding-step')
    expect(indexHtml).toContain('欢迎使用 Worklyte')
    expect(indexHtml).toMatch(/<img\b(?=[^>]*\bsrc=["']\.\.\/assets\/app-icons\/icon\.ico["'])(?=[^>]*\bclass=["']onboarding-logo["'])[^>]*>/)
    expect(indexHtml).toContain('检测环境模式')
    expect(indexHtml).toContain('隐私安全说明')
    expect(indexHtml).toContain('摄像头检测与回显')
    expect(indexHtml).toContain('登记当前使用用户')
    expect(indexHtml).toContain('录制喝水动作模板')
    expect(indexHtml).toContain('data-onboarding-kind="environment-mode"')
    expect(indexHtml).toContain('data-onboarding-kind="camera-check"')
    expect(indexHtml).toContain('data-onboarding-kind="primary-face"')
    expect(indexHtml).toContain('data-onboarding-kind="drink-template"')
    expect(indexHtml.indexOf('核心功能一览')).toBeLessThan(indexHtml.indexOf('检测环境模式'))
    expect(indexHtml.indexOf('检测环境模式')).toBeLessThan(indexHtml.indexOf('隐私安全说明'))
    expect(indexHtml.indexOf('id="onboardingSkipBtn"')).toBeLessThan(indexHtml.indexOf('id="onboardingNextBtn"'))
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']toggleMode["'])(?=[^>]*\bdata-tooltip=["']开启勿扰模式["'])(?=[^>]*\bdata-mode-action=["']dnd["'])[^>]*>/)
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']detectionEnvironmentIndicator["'])(?=[^>]*\bclass=["'][^"']*\benvironment-indicator\b)[^>]*>/)
    ;['environmentDayMain', 'dnd', 'delayCycle', 'settings', 'update'].forEach(icon => {
      expect(indexHtml).toContain(`data-icon="${icon}"`)
    })
    expect(rendererJs).toContain("import { ICONS, hydrateIcons } from './ui/icons.js'")
    expect(rendererJs).toContain('hydrateIcons()')
    expect(indexHtml).toMatch(/<input\b(?=[^>]*\bid=["']toggleOverlay["'])(?![^>]*\bchecked\b)[^>]*>/)
    expect(indexHtml).not.toMatch(/<button\b[^>]*\bid=["']toggleMode["'][^>]*>\s*切换到勿扰\s*<\/button>/)
    expect(indexHtml).toContain('status-card-grid')
    expect(indexHtml).toContain('常规检测')
    expect(indexHtml).toContain('健康提醒')
    expect(indexHtml).toContain('status-row-list')
    expect(indexHtml).toContain('喝水模板：-')
    expect(indexHtml).toMatch(/\bid=["']drinkTemplateSummary["'][^>]*\bclass=["'][^"']*\bdrink-template-summary\b/)
    expect(indexHtml).toMatch(/<article\b[^>]*\bclass=["'][^"']*\bstatus-card-wide\b[^"']*["'][^>]*>\s*<h2>工作时间统计<\/h2>/)
    expect(indexHtml).toContain('worktime-progress-list')
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bid=["']startupObservationCard["'])(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bhidden\b)(?![^>]*\bopen\b)[^>]*>/)
    expect(indexHtml.indexOf('id="startupObservationCard"')).toBeGreaterThan(indexHtml.indexOf('id="diagnosticsDetails"'))
    expect(indexHtml.indexOf('id="startupObservationCard"')).toBeLessThan(indexHtml.indexOf('id="statsPage"'))
    expect(indexHtml.indexOf('id="startupObservationCard"')).toBeGreaterThan(indexHtml.indexOf('<section id="diagnosticsPage"'))
    expect(indexHtml).toContain('startup-observation-card')
    expect(indexHtml).not.toContain('id="startupObservationToggle"')
    expect(indexHtml).toMatch(/<summary\b[^>]*\bclass=["'][^"']*\bsettings-collapsible-summary\b[^"']*["'][^>]*>[\s\S]*?<h3>启动观察<\/h3>/)
    expect(indexHtml).toContain('startup-observation-body')
    expect(indexHtml).toMatch(/\bid=["']startupObservationBody["'][^>]*\bclass=["'][^"']*\bsettings-collapsible-body\b/)
    expect(indexHtml).toContain('startup-observation-timeline')
    expect(indexHtml).toMatch(/\bid=["']statusActivity["'][^>]*\bclass=["'][^"']*\bactivity-summary\b/)
    ;[
      'statusPresence',
      'statusFocus',
      'statusBlink',
      'statusDrink',
      'statusSit',
      'statusInputActivity',
      'statusWorkTime'
    ].forEach(id => {
      expect(indexHtml).toMatch(new RegExp(`\\bid=["']${id}["'][^>]*\\bclass=["'][^"']*\\bstatus-card-value\\b`))
    })
    expect(hasId(indexHtml, 'delayMode')).toBe(false)
    expect(hasId(indexHtml, 'delayButton')).toBe(false)
    ;['--', 'data-icon="delayCycle"', 'data-icon="chevronDown"'].forEach(text => expect(indexHtml).toContain(text))
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']openSettingsHubBtn["'])[\s\S]*?data-icon=["']settings["']/)
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']updateAvailableBtn["'])[\s\S]*?data-icon=["']update["']/)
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
      'detectionEnvironment',
      'nightIdleInactiveSec',
      'nightIdleAwaySec',
      'nightPollIntervalMs',
      'nightInputReminderMin',
      'nightEyeRestReminderMin',
      'nightDrinkReminderMin',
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
      'debugMode',
      'closeAction',
      'workTimeMorningStart',
      'workTimeMorningEnd',
      'workTimeAfternoonStart',
      'workTimeAfternoonEnd',
      'primaryMatchThreshold'
    ]

    names.forEach(name => expect(hasName(indexHtml, name), name).toBe(true))
    ;['ask', 'quit', 'minimize', 'daylight', 'night'].forEach(value => expect(hasValue(indexHtml, value), value).toBe(true))
    expect(indexHtml).toMatch(/<input\b(?=[^>]*\btype=["']radio["'])(?=[^>]*\bname=["']detectionEnvironment["'])(?=[^>]*\bvalue=["']daylight["'])[^>]*>/)
    expect(indexHtml).toMatch(/<input\b(?=[^>]*\btype=["']radio["'])(?=[^>]*\bname=["']detectionEnvironment["'])(?=[^>]*\bvalue=["']night["'])[^>]*>/)
    expect(indexHtml).toContain('environment-segmented')
    expect(indexHtml).toContain('data-environment-option="daylight"')
    expect(indexHtml).toContain('data-environment-option="night"')
    expect(indexHtml).toContain('data-daylight-only-switch="sittingReminder"')
    expect(indexHtml).not.toMatch(/<select\b[^>]*\bname=["']detectionEnvironment["']/)
    expect(rendererJs).toContain('handleDetectionEnvironmentChangeRequest')
    expect(rendererJs).toContain('未检测到摄像头，无法切换到天亮模式')
    expect(rendererJs).toContain('Failed to inspect cameras before daylight environment switch')
    expect(rendererJs).toContain("if (settings.detectionEnvironment === 'night') return")
    expect(rendererJs).toContain("setSettingsPanelDisabled(panelByName('blink'), night || !blinkEnabled)")
    expect(rendererJs).toContain("setSettingsPanelDisabled(panelByName('drink'), night || !drinkEnabled)")
    expect(rendererJs).toContain("setSettingsPanelDisabled(panelByName('sitting'), night || !sittingEnabled)")
    expect(rendererJs).toContain("settingsForm.querySelector('[data-daylight-only-switch=\"sittingReminder\"]')")
    expect(rendererJs).toContain('检测环境切换需要重启应用后生效，是否立即重启应用？')
    expect(rendererJs).toContain('window.electronAPI?.restartApp')
    expect(indexHtml).not.toContain('天亮模式：使用摄像头视觉检测；夜黑模式：使用系统输入活动检测')
    expect(indexHtml).toContain('data-tooltip="使用摄像头视觉检测"')
    expect(indexHtml).toContain('data-tooltip="使用系统输入活动检测"')
    expect(indexHtml).toContain('无摄像头时仅能使用夜黑模式；有摄像头时两种模式都可使用')
    expect(indexHtml).toContain('基本设置')
    expect(indexHtml).toContain('data-settings-section="提醒开关"')
    expect(indexHtml).toContain('data-settings-section="提醒频率"')
    expect(indexHtml).toContain('settings-advanced-entry')
    expect(indexHtml).toContain('通常无需调整，检测不准时再修改')
    expect(indexHtml).toContain('data-settings-section="夜黑模式设置"')
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']夜黑模式设置["'])[^>]*>/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']眨眼检测设置["'])[^>]*>/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']喝水检测设置["'])[^>]*>/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']久坐检测设置["'])[^>]*>/)
    expect(indexHtml).toContain('settings-collapsible-summary')
    expect(indexHtml).toContain('settings-collapsible-body')
    expect(indexHtml).toContain('settings-collapsible-content')
    expect(indexHtml).toContain('settings-collapsible-chevron')
    expect(indexHtml).toContain('settings-config-grid-two')
    expect(legacyCss).toContain('.environment-segmented label[data-disabled="true"]')
    ;[
      'autoStartStatus',
      'restartOnboarding',
      'restoreDefaults',
      'drinkTemplateStatus',
      'registerPrimaryFaceBtn',
      'clearPrimaryFaceBtn',
      'primaryFaceStatus',
      'trainDrinkActionMainBtn',
      'resetDrinkActionTemplatesBtn'
    ].forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    expect(indexHtml).toContain('primary-status-callout')
    expect(indexHtml.indexOf('id="restartOnboarding"')).toBeLessThan(indexHtml.indexOf('id="restoreDefaults"'))
  })

  it('keeps settings page section order', () => {
    const sectionNames = [
      '检测环境',
      '提醒开关',
      '提醒频率',
      '工作时间设置',
      '窗口行为',
      '高级设置',
      '夜黑模式设置',
      '眨眼检测设置',
      '喝水检测设置',
      '久坐检测设置',
      '通用检测设置',
      '高级辅助：检测稳定性',
      '高级选项'
    ]
    const positions = sectionNames.map(name => {
      const position = indexHtml.indexOf(`data-settings-section="${name}"`)
      expect(position, name).toBeGreaterThan(-1)
      return position
    })

    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })

  it('keeps secondary page switching animation scoped to secondary content panels', () => {
    expect(legacyCss).toContain('@keyframes motion-secondary-panel-in')
    expect(legacyCss).toContain('#secondaryPage > .page.motion-page-enter')
    expect(legacyCss).toContain('transform: translateY(12px);')
    expect(legacyCss).toContain('animation: motion-secondary-panel-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both;')
    expect(legacyCss).toContain('@media (prefers-reduced-motion: reduce)')
    expect(legacyCss).toContain('.page.motion-page-enter,')
  })

  it('keeps sitting detection settings in the shared collapsible two-column pattern', () => {
    expect(indexHtml).toMatch(/data-settings-section=["']提醒频率["'][\s\S]*?name=["']sitTimeoutMin["']/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']久坐检测设置["'])[^>]*>[\s\S]*?<div class=["']settings-config-grid settings-config-grid-two["'][\s\S]*?name=["']sitFaceHeightRatioThreshold["'][\s\S]*?name=["']sitTorsoRatioThreshold["'][\s\S]*?name=["']sitKneeHipRatioThreshold["'][\s\S]*?name=["']sitConfirmMs["'][\s\S]*?name=["']sitReleaseMs["'][\s\S]*?<\/details>/)
    expect(indexHtml).toContain('settings-collapsible-icon-warning')
  })

  it('keeps blink detection settings in the shared collapsible two-column pattern', () => {
    expect(indexHtml).not.toContain('data-settings-section="提醒频次"')
    expect(indexHtml).toMatch(/data-settings-section=["']提醒频率["'][\s\S]*?name=["']blinkTimeoutSec["']/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']眨眼检测设置["'])[^>]*>[\s\S]*?<div class=["']settings-config-grid settings-config-grid-two["'][\s\S]*?name=["']earThreshold["'][\s\S]*?<\/details>/)
  })

  it('keeps drink detection settings in the shared collapsible two-column pattern', () => {
    expect(indexHtml).toMatch(/data-settings-section=["']提醒频率["'][\s\S]*?name=["']drinkTimeoutMin["']/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']喝水检测设置["'])[^>]*>[\s\S]*?<div class=["']settings-config-grid settings-config-grid-two["'][\s\S]*?name=["']drinkDistanceThresholdPx["'][\s\S]*?<div class=["'][^"']*\bpreference-list\b[^"']*\bdrink-assist-preference-list\b[^"']*["'][\s\S]*?name=["']enableObjectDrinkAssist["'][\s\S]*?id=["']drinkTemplateStatus["'][\s\S]*?<\/details>/)
  })

  it('keeps stability assist settings in the shared collapsible pattern below window behavior', () => {
    expect(indexHtml.indexOf('data-settings-section="窗口行为"')).toBeLessThan(indexHtml.indexOf('data-settings-section="高级辅助：检测稳定性"'))
    expect(indexHtml.indexOf('data-settings-section="高级辅助：检测稳定性"')).toBeLessThan(indexHtml.indexOf('data-settings-section="高级选项"'))
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']高级辅助：检测稳定性["'])(?=[^>]*\bdata-settings-panel=["']stability["'])[^>]*>[\s\S]*?<div class=["']preference-list["'][\s\S]*?name=["']eyeBasedBlinkDetection["'][\s\S]*?name=["']presenceStateStabilization["'][\s\S]*?name=["']enable3dEarWeighting["'][\s\S]*?<\/details>/)
    expect(rendererJs).toContain("setSettingsPanelDisabled(panelByName('stability'), night)")
  })

  it('keeps work time settings in the shared collapsible two-column pattern', () => {
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']工作时间设置["'])[^>]*>[\s\S]*?<div class=["']settings-config-grid settings-config-grid-two["'][\s\S]*?name=["']workTimeMorningStart["'][\s\S]*?name=["']workTimeMorningEnd["'][\s\S]*?name=["']workTimeAfternoonStart["'][\s\S]*?name=["']workTimeAfternoonEnd["'][\s\S]*?<\/details>/)
    expect(indexHtml).toContain('settings-collapsible-icon-primary')
  })

  it('keeps window behavior controls in the preference row contract', () => {
    expect(indexHtml).toContain('class="preference-list"')
    expect(indexHtml).toContain('class="switch-control"')
    expect(indexHtml).toContain('class="preference-segmented"')
    expect(legacyCss).toContain('.preference-row:hover,')
    expect(legacyCss).toContain('.preference-row:focus-within')
    expect(legacyCss).toContain('background: hsl(var(--muted) / 0.72);')
    expect(legacyCss).toContain('transition: background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;')
    ;[
      '开机自启',
      '静默启动',
      '关闭窗口时的默认行为',
      '显示悬浮球',
      '主页面显示悬浮球'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '随系统启动自动运行 Worklyte',
      '程序启动时不显示主窗口，仅在系统托盘运行',
      '选择点击关闭按钮后的处理方式',
      '在桌面显示健康状态悬浮窗',
      '主页面打开时仍保持悬浮球可见'
    ].forEach(text => expect(indexHtml).toContain(text))
  })

  it('keeps stability assist controls in the preference row contract', () => {
    ;[
      '人眼眨眼记录',
      '有人无人状态稳定化',
      '3D EAR 权重混合'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '未检测到人眼时暂停眨眼计时，以降低误判',
      '切换有人/无人状态前持续一定时间再确认，减少抖动',
      '根据头部偏转动态切换 2D/3D 眨眼阈值'
    ].forEach(text => expect(indexHtml).toContain(text))
  })

  it('keeps drink detection settings in the config and preference contracts', () => {
    ;[
      '传统检测距离',
      '物体辅助检测',
      'template-status-callout'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '未学习喝水动作模板时使用的距离阈值，用于手腕靠近嘴部判断，单位像素，范围 20-200',
      '已学习喝水动作模板后，继续结合杯子/水瓶等物体进行辅助判断'
    ].forEach(text => expect(indexHtml).toContain(text))
  })

  it('keeps reminder, blink, face lock, and advanced settings in the config item contract', () => {
    ;[
      '眨眼提醒',
      '喝水提醒',
      '久坐提醒',
      'EAR 阈值',
      '相似度阈值',
      '检测间隔'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '摄像头检测模式下，连续未眨眼超过该时间后提醒，单位秒',
      '距离上次喝水超过该时间后提醒，单位分钟',
      '连续坐姿超过该时间后提醒，单位分钟',
      '眼睛纵横比低于该值时倾向判断为闭眼，范围 0.12-0.35',
      '与已登记人脸的匹配阈值，数值越高越严格，范围 0.20-1.00',
      '两次检测循环之间的间隔，单位毫秒，范围 50-1000'
    ].forEach(text => expect(indexHtml).toContain(text))
    expect(indexHtml).toContain('data-settings-option="primaryMatchThreshold"')
    expect(rendererJs).toContain('setSettingsItemDisabled(settingsForm.querySelector(\'[data-settings-option="primaryMatchThreshold"]\'), night)')
  })

  it('keeps sitting detection settings in the config item contract', () => {
    expect(indexHtml).toContain('class="settings-config-grid"')
    ;[
      '人脸框比例',
      '躯干比例',
      '膝髋比例',
      '坐姿确认',
      '坐姿退出'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '通过人脸框占画面高度比例辅助判断坐姿，范围 0.10-0.50',
      '通过姿态躯干高度比例辅助判断坐姿，范围 0.10-0.50',
      '通过膝髋关键点比例辅助判断坐姿，范围 0.05-0.50',
      '连续满足坐姿条件后确认，单位毫秒，范围 0-30000',
      '连续不满足坐姿条件后退出，单位毫秒，范围 0-30000'
    ].forEach(text => expect(indexHtml).toContain(text))
  })

  it('keeps statistics and about page ids', () => {
    const ids = [
      'dateRange',
      'periodSelect',
      'refreshStats',
      'resetAllStats',
      'statsInsightsSummary',
      'statsInsightsList',
      'blinkRemindersCount',
      'sitRemindersCount',
      'drinkRemindersCount',
      'inputRemindersCount',
      'totalWorkTime',
      'totalOvertime',
      'detailsDescription',
      'detailsGrid',
      'statsLineChart',
      'aboutVersion',
      'aboutAuthor',
      'checkUpdateBtn',
      'updateStatus',
      'openOfficialSiteBtn',
      'openGiteeBtn',
      'openReleaseNotesBtn',
      'donationQRCode'
    ]

    ids.forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    ;['day', 'week', 'month', 'quarter', 'year'].forEach(value => expect(hasValue(indexHtml, value), value).toBe(true))
    expect(indexHtml).toMatch(/<option\b(?=[^>]*\bvalue=["']week["'])(?=[^>]*\bselected\b)[^>]*>/)
    expect(indexHtml).toContain('本周期洞察')
    expect(indexHtml).toContain('stats-insights-list')
    expect(legacyCss).toContain('.stats-controls #refreshStats')
    expect(legacyCss).toContain('.stats-controls #resetAllStats')
    expect(legacyCss).toContain('.stats-insights')
    expect(legacyCss).toContain('.stats-insight-card-warning')
    expect(legacyCss).toContain('background: #0a89ff;')
    expect(legacyCss).toContain('box-shadow: 0 8px 20px rgb(10 137 255 / 0.22);')
    expect(legacyCss).toContain('drop-shadow(0 10px 24px hsl(var(--primary) / 0.2))')
    expect(statsPageJs).toContain("borderColor: '#2563eb'")
    expect(statsPageJs).not.toContain("borderColor: '#8b5cf6'")
    expect(statsPageJs).not.toContain('rgba(139,92,246')
    expect(legacyCss).toContain('background: hsl(var(--destructive));')
    expect(legacyCss).toContain('transform: translateY(-1px);')
    expect(indexHtml.indexOf('class="stats-chart"')).toBeLessThan(indexHtml.indexOf('class="stats-details"'))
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

  it('keeps onboarding controls visible within compact startup windows', () => {
    expect(legacyCss).toContain('.onboarding-card')
    expect(legacyCss).toContain('flex-direction: column;')
    expect(legacyCss).toContain('width: min(640px, 100%);')
    expect(legacyCss).not.toContain('min-height: min(640px, calc(100vh - 24px));')
    expect(legacyCss).toContain('overflow-y: auto;')
    expect(legacyCss).toContain('.onboarding-actions')
    expect(legacyCss).toContain('flex: none;')
    expect(legacyCss).toContain('aspect-ratio: var(--onboarding-preview-aspect);')
    expect(legacyCss).toContain('width: min(100%, var(--onboarding-preview-width));')
    expect(legacyCss).toContain('object-fit: contain;')
    expect(legacyCss).toContain('@media (max-height: 820px)')
    expect(rendererJs).toContain('function updateOnboardingPreviewAspect(preview)')
    expect(rendererJs).toContain('preview.videoWidth || video?.videoWidth')
    expect(rendererJs).toContain("frame.style.setProperty('--onboarding-preview-aspect'")
    expect(rendererJs).toContain("frame.style.setProperty('--onboarding-preview-width'")
    expect(rendererJs).toContain('onboardingNavigationBusy')
    expect(rendererJs).toContain('enterPrimaryFaceOnboardingStep')
    expect(rendererJs).toContain('startCamera({ startDetection: false })')
    expect(rendererJs).toContain('waitForDetectionLoopActive')
    expect(rendererJs).toContain('正在准备喝水动作采集模块...')
    expect(rendererJs).toContain('喝水动作采集模块暂未就绪，请稍后重试')
    expect(rendererJs).toContain('正在进入登记当前使用用户，请稍候...')
    expect(rendererJs).toContain('void syncOnboardingPreview(onboardingPrimaryFacePreview, onboardingPrimaryFacePlaceholder)')
    expect(rendererJs).toContain('正在准备登记当前使用用户，请稍候...')
    expect(rendererJs).toContain('系统会在拍照时识别人脸')
    expect(rendererJs).toContain('正在拍照并生成当前用户特征，请保持头部稳定，不要离开画面...')
    expect(legacyCss).toContain('.onboarding-step-status.loading')
    expect(legacyCss).toContain('@keyframes onboarding-status-spin')
    expect(faceLockJs).toContain('face-api descriptor detection')
    expect(rendererJs).toContain('现在可以正常活动头部')
  })

  it('keeps main page guidance controls noticeable and reachable', () => {
    expect(legacyCss).toContain('.mode-toggle-button[data-mode-action="dnd"] .mode-toggle-icon')
    expect(legacyCss).toContain('animation: mode-toggle-breathe 2.8s ease-in-out infinite;')
    expect(legacyCss).toContain('.main-controls-menu-needs-setup[aria-expanded="false"] svg')
    expect(legacyCss).toContain('animation: setup-menu-soft-pulse 3.2s ease-in-out infinite;')
    expect(legacyCss).not.toContain('setup-menu-arrow-push')
    expect(rendererJs).toContain("mainControlsPanel?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })")
  })

  it('styles the restart onboarding action as a warning action', () => {
    expect(legacyCss).toContain('.settings-actions #restartOnboarding')
    expect(legacyCss).toContain('color: hsl(var(--warning));')
  })

  it('keeps segmented controls using filled hover states', () => {
    expect(legacyCss).toContain('.preference-segmented label:hover span')
    expect(legacyCss).toContain('background: hsl(var(--muted));')
    expect(legacyCss).toContain('.preference-segmented label:hover input:checked + span')
    expect(legacyCss).toContain('color-mix(in srgb, hsl(var(--primary)) 90%, black)')
  })

  it('keeps tooltips on a consistent white surface', () => {
    expect(legacyCss).toContain('--tooltip-background: #fff;')
    expect(legacyCss).toContain('background: var(--tooltip-background);')
    expect(indexHtml).not.toContain('title="导入本地安装包"')
    expect(rendererJs).toContain("checkUpdateBtn.dataset.tooltip = '暂不支持，敬请期待。'")
    expect(rendererJs).not.toContain("checkUpdateBtn.title = '暂不支持，敬请期待。'")
    expect(rendererJs).not.toContain('label.title =')
    expect(rendererJs).not.toContain('inputReminderCard.title =')
    expect(rendererJs).not.toContain('sittingReminderCard.title =')
    expect(rendererJs).toContain("label.dataset.tooltip = title || (value === 'daylight' ? '使用摄像头视觉检测' : '使用系统输入活动检测')")
    expect(legacyCss).toContain('.about-update-button[data-tooltip]::before')
    expect(legacyCss).toContain('.detection-switch-card[data-tooltip]::before')
  })

  it('keeps night mode settings as a collapsible settings panel', () => {
    expect(legacyCss).toContain('.settings-collapsible-section')
    expect(legacyCss).toContain('.settings-collapsible-summary')
    expect(legacyCss).toContain('.settings-collapsible-icon-warning')
    expect(legacyCss).toContain('.settings-collapsible-icon-primary')
    expect(legacyCss).toContain('grid-template-columns: auto minmax(0, 1fr) auto;')
    expect(legacyCss).toContain('.settings-collapsible-section:not([open]) .settings-collapsible-summary:hover')
    expect(legacyCss).toContain('background: hsl(var(--muted) / 0.72);')
    expect(legacyCss).toContain('.settings-collapsible-section[open] .settings-collapsible-summary')
    expect(legacyCss).toContain('.settings-collapsible-section[open] .settings-collapsible-summary:hover')
    expect(legacyCss).toContain('background: hsl(var(--muted));')
    expect(legacyCss).toContain('.settings-collapsible-section[open] .settings-collapsible-chevron')
    expect(legacyCss).toContain('.settings-collapsible-body')
    expect(legacyCss).toContain('transition: height 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.18s ease;')
    expect(legacyCss).toContain('.settings-collapsible-content')
    expect(legacyCss).toContain('.drink-assist-preference-list')
    expect(legacyCss).toContain('margin: 22px 0;')
    expect(legacyCss).toContain('transform: translateY(-8px);')
    expect(legacyCss).toContain('@media (prefers-reduced-motion: reduce)')
    expect(legacyCss).toContain('border-top: 1px solid hsl(var(--border));')
    expect(rendererJs).toContain("import { initializeSettingsCollapsibleSections } from './ui/collapsible-section.js'")
    expect(rendererJs).toContain('initializeSettingsCollapsibleSections()')
    expect(collapsibleSectionJs).toContain('export function initializeSettingsCollapsibleSections(root = document')
    expect(collapsibleSectionJs).toContain("root.querySelectorAll('.settings-collapsible-section')")
    expect(collapsibleSectionJs).toContain('event.preventDefault()')
    expect(collapsibleSectionJs).toContain('finishCollapsibleAnimation(body')
    expect(collapsibleSectionJs).toContain("runtime.matchMedia?.('(prefers-reduced-motion: reduce)')")
  })
})

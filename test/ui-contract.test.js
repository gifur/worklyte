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
const onboardingCameraActionsJs = fs.readFileSync(path.join(rootDir, 'src/lib/onboarding-camera-actions.js'), 'utf8')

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
    const modeTogglePosition = indexHtml.indexOf('id="toggleMode"')
    const delayButtonPosition = indexHtml.indexOf('id="delayCycleButton"')
    const updateButtonPosition = indexHtml.indexOf('id="updateAvailableBtn"')
    const settingsButtonPosition = indexHtml.indexOf('id="openSettingsHubBtn"')
    const delayCountdownPosition = indexHtml.indexOf('id="delayCountdownText"')
    const delayHoverPosition = indexHtml.indexOf('id="delayHoverText"')
    const menuButtonPosition = indexHtml.indexOf('id="mainControlsMenuBtn"')
    ;[
      cameraButtonPosition,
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
    expect(cameraButtonPosition).toBeLessThan(modeTogglePosition)
    expect(indexHtml).not.toContain('id="detectionEnvironmentIndicator"')
    expect(settingsButtonPosition).toBeLessThan(delayCountdownPosition)
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']updateAvailableBtn["'])(?=[^>]*\bclass=["']app-update-notice-button["'])(?=[^>]*\bhidden\b)[^>]*>/)
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']openSettingsHubBtn["'])(?=[^>]*\bclass=["']settings-hub-button["'])(?=[^>]*\baria-label=["']打开设置["'])(?![^>]*\bdata-tooltip=)[^>]*>/)
    expect(delayHoverPosition).toBeGreaterThan(delayButtonPosition)
    expect(delayHoverPosition).toBeGreaterThan(delayCountdownPosition)
    expect(indexHtml).toContain('delay-status-slot')
    expect(indexHtml).toContain('delay-hover-text')
    expect(indexHtml).not.toContain('当前模式：')
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']clearPrimaryFaceBtn["'])(?=[^>]*\bdisabled\b)[^>]*>/)
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']resetDrinkActionTemplatesBtn["'])(?=[^>]*\bdisabled\b)[^>]*>/)
    expect(rendererJs).toContain('function hasEnabledPrimaryLock()')
    expect(rendererJs).toContain('if (!hasEnabledPrimaryLock()) return')
    expect(rendererJs).toContain('if (getDrinkTemplateGroups().totalCount === 0) return')
    expect(modeTogglePosition).toBeLessThan(menuButtonPosition)
    expect(delayButtonPosition).toBeLessThan(menuButtonPosition)
    const panelPosition = indexHtml.indexOf('id="mainControlsPanel"')
    ;[
      'id="toggleVideo"',
      'id="toggleOverlay"',
      'id="trainDrinkActionMainBtn"',
      'id="resetDrinkActionTemplatesBtn"'
    ].forEach(idSnippet => expect(indexHtml.indexOf(idSnippet)).toBeGreaterThan(panelPosition))
    expect(indexHtml).toMatch(/<input\b(?=[^>]*\bid=["']toggleVideo["'])(?![^>]*\bchecked\b)[^>]*>/)
    expect(indexHtml).toMatch(/<video\b[^>]*\bid=["']video["'][^>]*\bautoplay\b[^>]*\bplaysinline\b[^>]*\bmuted\b/)
    expect(indexHtml).toMatch(/<div\b(?=[^>]*\bid=["']videoPane["'])(?=[^>]*\bclass=["']video-pane["'])(?=[^>]*\bhidden\b)(?=[^>]*\baria-hidden=["']true["'])[^>]*>/)
    expect(indexHtml).toMatch(/<canvas\b[^>]*\bid=["']overlay["']/)
    expect(rendererJs).toContain('function shouldHideVideoPane')
    expect(rendererJs).toContain('async function revealVideoPaneForCalibration')
    expect(rendererJs).toContain("revealVideoPaneForCalibration('primary-face-registration')")
    expect(rendererJs).toContain("revealVideoPaneForCalibration('drink-template-training')")
    expect(rendererJs).toContain('function isOnboardingSessionActive()')
    expect(rendererJs).toContain('return onboardingSessionActive')
    expect(rendererJs.indexOf("observeStartupStep('onboardingState'")).toBeLessThan(rendererJs.indexOf("observeStartupStep('detectionEnvironment'"))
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
      'guardianStatus',
      'guardianStatusIcon',
      'guardianStatusTitle',
      'guardianStatusDescription',
      'guardianStatusMeta',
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
      'onboardingCompleteBtn',
      'onboardingBackgroundGuardian'
    ]

    ids.forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    ;[
      'onboardingCameraPreview',
      'onboardingCameraPlaceholder',
      'onboardingCameraStatus'
    ].forEach(id => expect(hasId(indexHtml, id), id).toBe(true))
    expect(indexHtml).toContain('data-onboarding-step')
    expect(indexHtml).toContain('欢迎使用 Worklyte')
    expect(indexHtml).toMatch(/<img\b(?=[^>]*\bsrc=["']\.\.\/assets\/app-icons\/icon\.ico["'])(?=[^>]*\bclass=["']onboarding-logo["'])[^>]*>/)
    expect(indexHtml).toContain('选择你的提醒方式')
    expect(indexHtml).toContain('data-onboarding-environment-choice="daylight"')
    expect(indexHtml).toContain('data-onboarding-environment-choice="night"')
    expect(indexHtml).toContain('aria-label="使用摄像头模式"')
    expect(indexHtml).toContain('aria-label="使用精简模式"')
    expect(indexHtml).toContain('role="button"')
    expect(indexHtml).toContain('tabindex="0"')
    expect(indexHtml).toContain('隐私安全说明')
    expect(indexHtml).toContain('摄像头检查与摆放')
    expect(indexHtml).toContain('建议把摄像头放在正前方')
    expect(indexHtml).toContain('onboarding-image-tip')
    expect(indexHtml).toContain('onboarding-image-popover')
    expect(indexHtml).toContain('../assets/tuorial_camrea_pos.jpg')
    expect(indexHtml).not.toContain('核心功能一览')
    expect(indexHtml).not.toContain('登记当前使用用户')
    expect(indexHtml).not.toContain('录制喝水动作模板')
    expect(indexHtml).toContain('data-onboarding-kind="environment-mode"')
    expect(indexHtml).toContain('data-onboarding-kind="camera-check"')
    expect(indexHtml).toContain('开机后在后台运行')
    expect(indexHtml).toMatch(/<input\b(?=[^>]*\bid=["']onboardingBackgroundGuardian["'])(?=[^>]*\bchecked\b)[^>]*>/)
    expect(indexHtml).not.toContain('data-onboarding-kind="primary-face"')
    expect(indexHtml).not.toContain('data-onboarding-kind="drink-template"')
    expect(indexHtml.indexOf('欢迎使用 Worklyte')).toBeLessThan(indexHtml.indexOf('选择你的提醒方式'))
    expect(indexHtml.indexOf('选择你的提醒方式')).toBeLessThan(indexHtml.indexOf('隐私安全说明'))
    expect(indexHtml.indexOf('id="onboardingSkipBtn"')).toBeLessThan(indexHtml.indexOf('id="onboardingNextBtn"'))
    expect(indexHtml).toContain('切换精简模式')
    expect(indexHtml).not.toContain('暂时跳过')
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']onboardingSkipBtn["'])(?=[^>]*\bclass=["']danger["'])(?=[^>]*\bhidden\b)[^>]*>/)
    expect(rendererJs).toContain('onboardingCameraCheckFailed')
    expect(rendererJs).toContain('getOnboardingCameraActionState')
    expect(onboardingCameraActionsJs).toContain('切换摄像头')
    expect(rendererJs).toContain('handleOnboardingSecondaryAction')
    expect(rendererJs).toContain('switchOnboardingCamera')
    expect(rendererJs).toContain("setButtonVariant(onboardingSkipBtn, actionState.secondaryVariant)")
    expect(indexHtml).toMatch(/<button\b(?=[^>]*\bid=["']toggleMode["'])(?=[^>]*\bdata-tooltip=["']开启勿扰模式["'])(?=[^>]*\bdata-mode-action=["']dnd["'])[^>]*>/)
    ;['environmentDayMain', 'dnd', 'delayCycle', 'settings', 'update'].forEach(icon => {
      expect(indexHtml).toContain(`data-icon="${icon}"`)
    })
    expect(rendererJs).toContain("import { ICONS, hydrateIcons } from './ui/icons.js'")
    expect(rendererJs).toContain('hydrateIcons()')
    expect(indexHtml).toMatch(/<input\b(?=[^>]*\bid=["']toggleOverlay["'])(?![^>]*\bchecked\b)[^>]*>/)
    expect(indexHtml).not.toMatch(/<button\b[^>]*\bid=["']toggleMode["'][^>]*>\s*切换到勿扰\s*<\/button>/)
    expect(indexHtml).toContain('status-card-grid')
    expect(indexHtml).toContain('guardian-status')
    expect(indexHtml).toContain('当前状态')
    expect(indexHtml).toContain('正在后台运行')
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
    expect(rendererJs).toContain('applyOnboardingBackgroundGuardianChoice')
    expect(rendererJs).toContain('applyOnboardingBackgroundGuardianSettings(settings, true)')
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
    expect(rendererJs).toContain('没找到摄像头，暂时不能切到摄像头模式')
    expect(rendererJs).toContain('Failed to inspect cameras before daylight environment switch')
    expect(rendererJs).toContain("if (settings.detectionEnvironment === 'night') return")
    expect(rendererJs).toContain("setSettingsPanelDisabled(panelByName('blink'), night || !blinkEnabled)")
    expect(rendererJs).toContain("setSettingsPanelDisabled(panelByName('drink'), night || !drinkEnabled)")
    expect(rendererJs).toContain("setSettingsPanelDisabled(panelByName('sitting'), night || !sittingEnabled)")
    expect(rendererJs).toContain("settingsForm.querySelector('[data-daylight-only-switch=\"sittingReminder\"]')")
    expect(rendererJs).toContain('切换检测模式需要重启应用才会生效。现在重启吗？')
    expect(rendererJs).toContain('window.electronAPI?.restartApp')
    const legacyModeLabels = ['\u5929\u4eae\u6a21\u5f0f', '\u591c\u9ed1\u6a21\u5f0f']
    legacyModeLabels.forEach(label => expect(indexHtml).not.toContain(label))
    expect(indexHtml).toContain('摄像头模式')
    expect(indexHtml).toContain('精简模式')
    expect(indexHtml).toContain('data-tooltip="用摄像头识别你的状态"')
    expect(indexHtml).toContain('data-tooltip="不使用摄像头，只看键鼠活动"')
    expect(indexHtml).toContain('没有摄像头就用精简模式；有摄像头时，两种模式都可以选。')
    expect(indexHtml).toContain('基本设置')
    expect(indexHtml).toContain('data-settings-section="检测与提醒"')
    expect(indexHtml).toContain('data-settings-section="提醒频率"')
    expect(indexHtml).toContain('settings-advanced-entry')
    expect(indexHtml).toContain('检测不准时再看这里，平时不用动。')
    expect(indexHtml).toContain('data-settings-section="精简模式设置"')
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']精简模式设置["'])[^>]*>/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']眨眼检测设置["'])[^>]*>/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']喝水检测设置["'])[^>]*>/)
    expect(indexHtml).toMatch(/<details\b(?=[^>]*\bclass=["'][^"']*\bsettings-collapsible-section\b)(?=[^>]*\bdata-settings-section=["']久坐检测设置["'])[^>]*>/)
    expect(indexHtml).toContain('settings-collapsible-summary')
    expect(indexHtml).toContain('settings-collapsible-body')
    expect(indexHtml).toContain('settings-collapsible-content')
    expect(indexHtml).toContain('settings-collapsible-chevron')
    expect(indexHtml).toContain('settings-config-grid-two')
    expect(indexHtml).toMatch(/class=["']settings-reminder-frequency-groups["'][\s\S]*?data-settings-config-group=["']camera-reminders["'][\s\S]*?name=["']blinkTimeoutSec["'][\s\S]*?name=["']drinkTimeoutMin["'][\s\S]*?name=["']sitTimeoutMin["'][\s\S]*?data-settings-config-group=["']simplified-reminders["'][\s\S]*?name=["']nightInputReminderMin["'][\s\S]*?name=["']nightEyeRestReminderMin["'][\s\S]*?name=["']nightDrinkReminderMin["']/)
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
      '检测与提醒',
      '提醒频率',
      '工作时间设置',
      '窗口行为',
      '高级设置',
      '精简模式设置',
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
      '点关闭按钮时',
      '显示悬浮球',
      '主页面显示悬浮球'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '开电脑后自动打开 Worklyte',
      '启动后先待在托盘里，不打扰你',
      '决定是退出，还是先收进托盘',
      '在桌面上留一个小状态窗',
      '打开主页面时，小状态窗也继续显示'
    ].forEach(text => expect(indexHtml).toContain(text))
  })

  it('keeps stability assist controls in the preference row contract', () => {
    ;[
      '看不到眼睛时先不计时',
      '有人/无人别切太快',
      '侧脸时自动调整'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '画面里没识别到眼睛时，先暂停眨眼计时，少一些误判',
      '状态变化先等一小会儿再确认，画面抖动时更稳',
      '头稍微偏过去时，自动换一种方式判断眨眼'
    ].forEach(text => expect(indexHtml).toContain(text))
  })

  it('keeps drink detection settings in the config and preference contracts', () => {
    ;[
      '手靠近嘴的距离',
      '结合水杯判断',
      'template-status-callout'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '还没学习喝水动作时，用这个距离判断是不是在喝水。单位：像素，范围：20-200',
      '学过喝水动作后，再结合杯子、水瓶一起判断'
    ].forEach(text => expect(indexHtml).toContain(text))
  })

  it('keeps reminder, blink, face lock, and advanced settings in the config item contract', () => {
    ;[
      '护眼提醒',
      '喝水提醒',
      '久坐提醒',
      '闭眼判断值',
      '当前用户匹配严格度',
      '检测间隔'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '在摄像头模式下，太久没眨眼就提醒你一下，单位：秒',
      '距离上次喝水太久时提醒你，单位：分钟',
      '坐得太久时提醒你起来动动，单位：分钟',
      '数值越高，越容易判定为闭眼。范围 0.12-0.35',
      '数值越高，越不容易把别人认成你。范围：0.20-1.00',
      '多久检测一次。数值越小越及时，也更占性能。单位：毫秒，范围：50-1000'
    ].forEach(text => expect(indexHtml).toContain(text))
    expect(indexHtml).toContain('data-settings-option="primaryMatchThreshold"')
    expect(rendererJs).toContain('setSettingsItemDisabled(settingsForm.querySelector(\'[data-settings-option="primaryMatchThreshold"]\'), night)')
  })

  it('keeps sitting detection settings in the config item contract', () => {
    expect(indexHtml).toContain('class="settings-config-grid"')
    ;[
      '人脸占画面比例',
      '上半身比例',
      '腿部姿态比例',
      '坐姿确认',
      '坐姿退出'
    ].forEach(text => expect(indexHtml).toContain(text))
    ;[
      '用人脸在画面里的大小辅助判断坐姿，范围：0.10-0.50',
      '用上半身姿态辅助判断是不是坐着，范围：0.10-0.50',
      '用腿部关键点辅助判断是不是坐着，范围：0.05-0.50',
      '持续多久都像坐着，才确认久坐状态。单位：毫秒，范围：0-30000',
      '持续多久不像坐着，才退出久坐状态。单位：毫秒，范围：0-30000'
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
      'worktimeLineChart',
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
    expect(indexHtml).toContain('习惯反馈')
    expect(indexHtml).toContain('反馈周期')
    expect(indexHtml).toContain('刷新反馈')
    expect(indexHtml).toContain('根据久坐、加班和喝水提醒变化给出反馈')
    expect(indexHtml).toContain('stats-insights-list')
    expect(indexHtml).toContain('健康提醒趋势')
    expect(indexHtml).toContain('纵轴为提醒次数')
    expect(indexHtml).toContain('工作时长趋势')
    expect(indexHtml).toContain('纵轴为分钟')
    expect(legacyCss).toContain('.stats-controls #refreshStats')
    expect(legacyCss).toContain('.stats-controls #resetAllStats')
    expect(legacyCss).toContain('.stats-insights')
    expect(legacyCss).toContain('.stats-insight-card-warning')
    expect(legacyCss).toContain('background: #0a89ff;')
    expect(legacyCss).toContain('box-shadow: 0 8px 20px rgb(10 137 255 / 0.22);')
    expect(legacyCss).toContain('drop-shadow(0 10px 24px hsl(var(--primary) / 0.2))')
    expect(statsPageJs).toContain("'#2563eb'")
    expect(statsPageJs).not.toContain("borderColor: '#8b5cf6'")
    expect(statsPageJs).not.toContain('rgba(139,92,246')
    expect(rendererJs).toContain("document.getElementById('worktimeLineChart')")
    expect(statsPageJs).toContain("], '提醒次数')")
    expect(statsPageJs).toContain("], '分钟')")
    expect(legacyCss).toContain('background: hsl(var(--destructive));')
    expect(legacyCss).toContain('transform: translateY(-1px);')
    expect(indexHtml.indexOf('class="stats-chart"')).toBeLessThan(indexHtml.indexOf('class="stats-details"'))
    expect(indexHtml.indexOf('id="worktimeLineChart"')).toBeLessThan(indexHtml.indexOf('class="stats-details"'))
  })

  it('keeps floating window ids used by floating.js', () => {
    const ids = [
      'floatCard',
      'floatTipIcon',
      'floatTipTitle',
      'floatTipMessage',
      'floatTipMeta',
      'blinkTimeLabel',
      'blinkTime',
      'sitTime',
      'workTime',
      'drinkTime',
      'overtime',
      'floatMode'
    ]

    ids.forEach(id => expect(hasId(floatingHtml, id), id).toBe(true))
    expect(floatingHtml).toContain('float-tip')
    expect(floatingHtml).toContain('float-details')
    expect(floatingHtml).toContain('工作时长')
    expect(floatingHtml).toContain('正常')
    expect(floatingHtml).toContain('float-worktime-values')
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
    expect(legacyCss).toContain('.onboarding-image-tip')
    expect(legacyCss).toContain('.onboarding-image-popover')
    expect(legacyCss).toContain('.onboarding-image-tip:hover .onboarding-image-popover')
    expect(legacyCss).toContain('.onboarding-image-tip:focus-visible .onboarding-image-popover')
    expect(legacyCss).toContain('@media (max-height: 820px)')
    expect(rendererJs).toContain('function updateOnboardingPreviewAspect(preview)')
    expect(rendererJs).toContain('preview.videoWidth || video?.videoWidth')
    expect(rendererJs).toContain("frame.style.setProperty('--onboarding-preview-aspect'")
    expect(rendererJs).toContain("frame.style.setProperty('--onboarding-preview-width'")
    expect(rendererJs).toContain('onboardingNavigationBusy')
    expect(rendererJs).toContain('startCamera({ startDetection: false })')
    expect(rendererJs).not.toContain('return enterPrimaryFaceOnboardingStep({ goToStep })')
    expect(rendererJs).toContain("selectOnboardingDetectionEnvironment('night')")
    expect(legacyCss).toContain('.onboarding-step-status.loading')
    expect(legacyCss).toContain('@keyframes onboarding-status-spin')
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
    expect(rendererJs).toContain("label.dataset.tooltip = title || (value === 'daylight' ? '用摄像头识别你的状态' : '不使用摄像头，只看键鼠活动')")
    expect(legacyCss).toContain('.about-update-button[data-tooltip]::before')
    expect(legacyCss).toContain('.detection-switch-card[data-tooltip]::before')
  })

  it('keeps simplified mode settings as a collapsible settings panel', () => {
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

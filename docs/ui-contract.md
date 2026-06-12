# UI Contract

This document lists DOM contracts that are used by the renderer, UI adapters, floating window, and tests. Visual refactors may change layout, text, classes, and surrounding markup, but must preserve these IDs, form names, and runtime surfaces unless the corresponding JavaScript contract is updated in the same change.

## Important Principles

- Startup ordering must preserve onboarding camera ownership. It is safe to preload models and local state before the guide, but do not auto-start the main detection camera before the first-run onboarding guide has had a chance to run. The onboarding guide depends on camera access for camera validation and live preview.
- The shared `video` stream is the single camera source for both onboarding previews and normal detection. Startup optimizations must keep `startOnboardingCamera()`, `syncOnboardingPreview()`, and the later `autoStartCamera()` flow compatible with an already-open stream.
- During first-run onboarding, the main-page `videoPane` preview shell is hidden even when the selected detection environment is camera mode (`daylight`). Onboarding preview nodes remain active and continue to use the shared `video` stream.
- The onboarding `environment-mode` step records the user's intended detection environment through explicit `data-onboarding-environment-choice` cards, but the setting is finalized only when the user clicks `onboardingCompleteBtn`. Completion must synchronize the main-page guardian status summary, settings form radio state, stored settings, camera cleanup, and the active detection mechanism.
- The onboarding camera-check step opens the camera for preview only, includes the camera placement hover illustration, and must not start normal detection model loading or the main detection loop. The normal camera-mode (`daylight`) detection mechanism starts after onboarding completion or regular app startup.

## Main Window Runtime Surfaces

These nodes are part of runtime behavior, not only visual layout:

- `video`: camera stream source used by detection logic. Keep `autoplay`, `playsinline`, and `muted`.
- `overlay`: canvas used for detection overlays and coordinate-dependent rendering.
- `cameraSelect`: camera device selector.
- `btnStart`: manual camera toggle trigger. This is an icon-only control; accessible label, tooltip text, classes, and disabled state may change with camera availability and running state.
- `guardianStatusIcon`: main-page run-state icon; it mirrors the guardian status summary and carries the camera/simplified/paused visual state.
- `mainControlsMenuBtn`: expands and collapses the main page camera extension panel.
- `mainControlsPanel`: contains secondary main page camera/display controls.
- `toggleVideo`: toggles video visibility.
- `toggleOverlay`: toggles overlay drawing.
- `videoPane`: main-page camera preview shell; simplified mode (`night`) may hide this shell while keeping the `video` and `overlay` nodes available.

## Onboarding Guide

The onboarding step order includes `欢迎使用 Worklyte`, then `选择你的提醒方式` (`data-onboarding-kind="environment-mode"`), then `隐私安全说明`, then `摄像头检查与摆放` (`data-onboarding-kind="camera-check"`), then completion. On the environment step, clicking or keyboard-activating `data-onboarding-environment-choice="daylight"` chooses camera mode and continues into privacy and camera preview setup, while `data-onboarding-environment-choice="night"` chooses simplified mode and goes to completion. On the camera-check step, `onboardingSkipBtn` chooses simplified mode (`night`) and goes to completion. The final completion button applies the chosen mode.

## Navigation And Pages

Page and navigation IDs are used by `src/ui/navigation.js` and `src/renderer.js`:

- `navSettings`
- `navDiagnostics`
- `navStats`
- `navAbout`
- `mainPage`
- `secondaryPage`
- `settingsPage`
- `diagnosticsPage`
- `statsPage`
- `aboutPage`
- `openSettingsHubBtn`
- `backToMainBtn`
- `secondaryTitle`

`navMain` is intentionally not part of the contract. The main page is no longer a peer navigation item; it is the top-level home view. Settings, diagnostics, statistics, and about are shown inside `secondaryPage`.

Secondary content pages use the shared `motion-page-enter` class on navigation changes. Keep the `#secondaryPage > .page.motion-page-enter` animation scoped to the settings/diagnostics/statistics/about panels and respect `prefers-reduced-motion`.

## Mode Controls

Used for detection/DND mode display and postponing detection:

- `modeStatus`
- `toggleMode`
- `delayCycleButton`
- `delayCycleLabel`
- `delayCountdownText`

## Status And Diagnostics

Used by `src/ui/main-view.js`, `src/lib/diagnostics-ui.js`, and runtime status updates:

`startupObservationCard` is intentionally appended after `diagnosticsDetails` inside `diagnosticsPage`; keep the startup observation DOM in the diagnostics panel, not on the main page. It uses the shared `details.settings-collapsible-section` pattern and must remain collapsed by default at startup.

- `statusPresence`
- `statusFocus`
- `statusBlink`
- `statusDrink`
- `statusSit`
- `statusInputActivity`
- `statusActivity`
- `statusWorkTime`
- `startupObservationCard`
- `startupObservationBody`
- `startupObservationDetails`
- `startupObservationTimeline`
- `diagPresence`
- `diagFocus`
- `diagBlink`
- `diagDrink`
- `diagSit`
- `diagInputActivity`
- `diagnosticsDetails`
- `statusMessage`

## Settings Form

The form ID must remain:

- `settingsForm`

The settings page currently presents sections in this order:

- `检测环境`
- `检测与提醒`
- `提醒频率`
- `工作时间设置`
- `窗口行为`
- `高级设置`
- `精简模式设置`
- `眨眼检测设置`
- `喝水检测设置`
- `久坐检测设置`
- `通用检测设置`
- `高级辅助：检测稳定性`
- `高级选项`

`工作时间设置`, `高级设置`, `精简模式设置`, `眨眼检测设置`, `喝水检测设置`, `久坐检测设置`, and `高级辅助：检测稳定性` are collapsible settings panels implemented with `details.settings-collapsible-section`; keep the `summary`, `settings-collapsible-body`, `settings-collapsible-content`, filled hover/open states, animated open/close behavior, and underlying field names stable. Reuse `src/ui/collapsible-section.js` for future settings sections that adopt the same pattern. `高级设置` is the weak secondary entry for calibration/debug controls and should stay collapsed by default. Configuration fields inside `提醒频率`, `精简模式设置`, `眨眼检测设置`, `喝水检测设置`, `久坐检测设置`, and `工作时间设置` use `settings-config-grid settings-config-grid-two` for a two-column layout on desktop. `提醒频率` keeps one settings box but groups camera-mode timings in `data-settings-config-group="camera-reminders"` and simplified-mode timings in `data-settings-config-group="simplified-reminders"` with a divider. `blinkTimeoutSec`, `drinkTimeoutMin`, `sitTimeoutMin`, `nightInputReminderMin`, `nightEyeRestReminderMin`, and `nightDrinkReminderMin` live in `提醒频率` so ordinary reminder timing stays in the basic settings tier.

The `检测环境` and `窗口行为` sections use segmented radio controls for `detectionEnvironment` and `closeAction`. The `高级辅助：检测稳定性` and `窗口行为` sections use preference rows for boolean settings. Preference rows are also used by the main-page extension menu toggles. Keep their light gray hover/focus-within feedback and keep the underlying checkbox `name` values and radio `value` values stable even if the visual shell changes.

User-facing settings descriptions and statistics insights should stay conversational: prefer short, direct Chinese that explains what the user can do or expect, and keep technical terms such as thresholds in advanced labels only when they are unavoidable.

The following form control `name` values are the settings contract used by `src/ui/settings-page.js`:

- `blinkTimeoutSec`
- `detectionEnvironment`
- `nightInputReminderMin`
- `nightPollIntervalMs`
- `nightIdleInactiveSec`
- `nightIdleAwaySec`
- `nightEyeRestReminderMin`
- `nightDrinkReminderMin`
- `sitTimeoutMin`
- `sitFaceHeightRatioThreshold`
- `sitTorsoRatioThreshold`
- `sitKneeHipRatioThreshold`
- `sitConfirmMs`
- `sitReleaseMs`
- `drinkTimeoutMin`
- `detectionIntervalMs`
- `earThreshold`
- `drinkDistanceThresholdPx`
- `enableObjectDrinkAssist`
- `eyeBasedBlinkDetection`
- `presenceStateStabilization`
- `enable3dEarWeighting`
- `showFloatingBall`
- `showFloatingBallOnMain`
- `autoStartOnBoot`
- `startMinimized`
- `closeAction`
- `workTimeMorningStart`
- `workTimeMorningEnd`
- `workTimeAfternoonStart`
- `workTimeAfternoonEnd`
- `primaryMatchThreshold`

`closeAction` radio values must keep these values:

- `ask`
- `quit`
- `minimize`

`detectionEnvironment` radio values must keep these values:

- `daylight`
- `night`

Settings-related IDs:

- `autoStartStatus`
- `restoreDefaults`
- `drinkTemplateStatus`
- `registerPrimaryFaceBtn`
- `clearPrimaryFaceBtn`
- `primaryFaceStatus`
- `trainDrinkActionMainBtn`
- `resetDrinkActionTemplatesBtn`

## Statistics Page

Used by `src/ui/stats-page.js`:

- `dateRange`
- `periodSelect`
- `refreshStats`
- `resetAllStats`
- `statsInsightsSummary`
- `statsInsightsList`
- `blinkRemindersCount`
- `sitRemindersCount`
- `drinkRemindersCount`
- `inputRemindersCount`
- `totalWorkTime`
- `totalOvertime`
- `detailsDescription`
- `detailsGrid`
- `statsLineChart` (health reminder counts)
- `worktimeLineChart` (work and overtime minutes)

`periodSelect` option values must keep these values:

- `day`
- `week`
- `month`
- `quarter`
- `year`

## About And Dialog

About page IDs:

- `aboutVersion`
- `aboutAuthor`
- `donationQRCode`

Confirm dialog IDs:

- `confirmModal`
- `confirmTitle`
- `confirmMessage`
- `confirmCheckboxLabel`
- `confirmCheckbox`
- `confirmCheckboxText`
- `confirmActions`

## Floating Window

Used by `src/floating.js`:

- `floatCard`
- `floatTipIcon`
- `floatTipTitle`
- `floatTipMessage`
- `floatTipMeta`
- `blinkTime`
- `sitTime`
- `workTime`
- `drinkTime`
- `overtime`
- `floatMode`

The floating card defaults to a single health tip and keeps detailed timers in the expandable `float-details` surface. `workTime` and `overtime` are both work-duration counters and should remain grouped in the same "工作时长" row. The drag behavior depends on `-webkit-app-region` styles. Visual refactors may change styling, but keep one draggable surface and keep interactive content `no-drag` where needed.

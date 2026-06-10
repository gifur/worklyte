function numberOrDefault(value, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function getThresholds(payload = {}) {
  return {
    blinkTimeoutSec: numberOrDefault(payload.thresholds?.blinkTimeoutSec, 30),
    sitTimeoutMin: numberOrDefault(payload.thresholds?.sitTimeoutMin, 30),
    drinkTimeoutMin: numberOrDefault(payload.thresholds?.drinkTimeoutMin, 10)
  }
}

function isReminderOn(payload, key) {
  return payload.reminders?.[key] !== false
}

function formatReminderCountdown(ms) {
  const value = Number(ms)
  if (!Number.isFinite(value) || value <= 0) return '现在'
  const minutes = Math.ceil(value / 60000)
  return `${minutes} 分钟后`
}

export function buildFloatingHealthTip(payload = {}) {
  const thresholds = getThresholds(payload)
  const blinkSeconds = numberOrDefault(payload.blinkSeconds, 0)
  const sittingMinutes = numberOrDefault(payload.sittingMinutes, 0)
  const drinkMinutes = numberOrDefault(payload.drinkMinutes, 0)
  const overtime = numberOrDefault(payload.overtime, 0)
  const runState = payload.runState || {}
  const simplifiedMode = runState.kind === 'simplified-active' || payload.nightEnvironment

  if (runState.kind === 'camera-needed') {
    return {
      kind: 'camera-needed',
      tone: runState.tone || 'warning',
      title: runState.label || '需要开启摄像头',
      message: runState.description || '摄像头没有运行，打开摄像头后才能继续做精准提醒。',
      meta: payload.modeLabel || '摄像头模式'
    }
  }

  if (runState.kind === 'paused') {
    return {
      kind: 'paused',
      tone: runState.tone || 'neutral',
      title: runState.label || '已暂停提醒',
      message: runState.description || '当前处于暂停状态，健康提醒和状态判断先不打扰你。',
      meta: payload.modeLabel || '已暂停'
    }
  }

  if (runState.kind === 'away') {
    return {
      kind: 'away',
      tone: runState.tone || 'neutral',
      title: runState.label || '休息中',
      message: runState.description || '现在像是离开了，回来后会继续看办公节奏。',
      meta: '未在电脑前'
    }
  }

  if (payload.personalTimersPaused) {
    return {
      kind: 'paused',
      tone: 'neutral',
      title: payload.present ? '先放轻一点' : '现在像是离开了',
      message: payload.present ? '当前处于暂停状态，健康计时先不催你。' : '休息就好，回来后再继续提醒。',
      meta: payload.modeLabel || '已暂停'
    }
  }

  if (overtime >= 60) {
    return {
      kind: 'overtime',
      tone: 'warning',
      title: '今天辛苦了',
      message: '辛苦了，加班有点久了，能少加就少加，早点休息更重要。',
      meta: `${Math.round(overtime)} 分钟加班`
    }
  }

  if (isReminderOn(payload, 'sit') && sittingMinutes >= thresholds.sitTimeoutMin) {
    return {
      kind: 'sit',
      tone: 'warning',
      title: '起来走走',
      message: '坐得有点久了，忙完这一小段就活动一下。',
      meta: `${Math.round(sittingMinutes)} 分钟久坐`
    }
  }

  if (simplifiedMode && isReminderOn(payload, 'blink')) {
    const nextEyeRestMs = numberOrDefault(payload.nightNextReminders?.eyeRestReminderMs, Number.NaN)
    if (Number.isFinite(nextEyeRestMs) && nextEyeRestMs <= 60000) {
      return {
        kind: 'blink',
        tone: 'info',
        title: '休息眼睛',
        message: '精简模式不检测眨眼，只按固定间隔提醒你放松眼睛。',
        meta: `护眼提醒 ${formatReminderCountdown(nextEyeRestMs)}`
      }
    }
  }

  if (!simplifiedMode && isReminderOn(payload, 'blink') && blinkSeconds >= thresholds.blinkTimeoutSec) {
    return {
      kind: 'blink',
      tone: 'warning',
      title: '眨眨眼',
      message: '眼睛可能有点累，眨眨眼，顺便看看远处。',
      meta: `${Math.round(blinkSeconds)} 秒没眨眼`
    }
  }

  if (isReminderOn(payload, 'drink') && drinkMinutes >= thresholds.drinkTimeoutMin) {
    return {
      kind: 'drink',
      tone: 'info',
      title: '喝两口水',
      message: '忙起来容易忘，看到水杯就顺手喝两口。',
      meta: `${Math.round(drinkMinutes)} 分钟没喝水`
    }
  }

  if (!payload.present) {
    return {
      kind: 'away',
      tone: 'neutral',
      title: '休息中',
      message: '现在没看到你，休息就好，回来后继续陪你看节奏。',
      meta: '未在电脑前'
    }
  }

  return {
    kind: runState.kind || 'steady',
    tone: runState.tone || 'positive',
    title: runState.label || '状态还不错',
    message: runState.description || '现在节奏挺稳的，继续这样慢慢来。',
    meta: payload.modeLabel || '检测中'
  }
}

export default buildFloatingHealthTip

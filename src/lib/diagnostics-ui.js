export function getErrorMessage(error) {
  if (!error) return '未知错误'
  return error.message || String(error)
}

function setDiagnosticText(el, messages, level = '') {
  if (!el) return
  const list = messages.filter(Boolean)
  el.textContent = list.join('\n')
  el.classList.remove('warning', 'error')
  if (level) el.classList.add(level)
}

export function createDiagnosticsUI({ diagnosticEls = {}, statusEls = {} } = {}) {
  const diagnostics = {
    camera: { status: 'unknown', message: '摄像头尚未启动' },
    faceMesh: { status: 'unknown', message: '人脸模型尚未加载' },
    pose: { status: 'unknown', message: '姿态模型尚未加载' },
    object: { status: 'unknown', message: '杯具识别模型尚未加载' },
    holistic: { status: 'unknown', message: '个性化喝水模型尚未加载' }
  }

  function getUnavailableReasons(keys) {
    return keys
      .map(key => diagnostics[key])
      .filter(item => item?.status === 'unavailable')
      .map(item => item.message)
  }

  function update() {
    const faceReasons = getUnavailableReasons(['camera', 'faceMesh'])
    const poseReasons = getUnavailableReasons(['camera', 'pose'])
    const drinkErrors = getUnavailableReasons(['camera', 'faceMesh'])
    const drinkWarnings = getUnavailableReasons(['pose', 'object', 'holistic'])

    if (faceReasons.length > 0) {
      if (statusEls.presence) statusEls.presence.textContent = '不可用'
      if (statusEls.blink) statusEls.blink.textContent = '不可用'
    }
    if (poseReasons.length > 0) {
      if (statusEls.focus) statusEls.focus.textContent = '不可用'
      if (statusEls.sit) statusEls.sit.textContent = '不可用'
    }
    if (drinkErrors.length > 0 && statusEls.drink) {
      statusEls.drink.textContent = '不可用'
    }

    setDiagnosticText(diagnosticEls.presence, faceReasons.map(reason => `不可用：${reason}`), faceReasons.length ? 'error' : '')
    setDiagnosticText(diagnosticEls.blink, faceReasons.map(reason => `不可用：${reason}`), faceReasons.length ? 'error' : '')
    setDiagnosticText(diagnosticEls.focus, poseReasons.map(reason => `不可用：${reason}`), poseReasons.length ? 'error' : '')
    setDiagnosticText(diagnosticEls.sit, poseReasons.map(reason => `不可用：${reason}`), poseReasons.length ? 'error' : '')

    if (drinkErrors.length > 0) {
      setDiagnosticText(diagnosticEls.drink, drinkErrors.map(reason => `不可用：${reason}`), 'error')
    } else {
      setDiagnosticText(diagnosticEls.drink, drinkWarnings.map(reason => `降级：${reason}`), drinkWarnings.length ? 'warning' : '')
    }
  }

  function setStatus(key, status, message = '') {
    if (!diagnostics[key]) return
    diagnostics[key] = { status, message }
    update()
  }

  function getStatus(key) {
    return diagnostics[key]
  }

  function getSnapshot() {
    return Object.entries(diagnostics).reduce((snapshot, [key, value]) => {
      snapshot[key] = { ...value }
      return snapshot
    }, {})
  }

  return {
    setStatus,
    getStatus,
    getUnavailableReasons,
    getSnapshot,
    update
  }
}

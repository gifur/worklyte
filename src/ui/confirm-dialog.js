export const DIALOG_CANCEL_RESPONSE = -1

export function createConfirmDialog({
  modal,
  titleEl,
  messageEl,
  checkboxLabelEl,
  checkboxEl,
  checkboxTextEl,
  actionsEl,
  win = window
} = {}) {
  let resolveDialog = null
  let initialized = false

  function close(result) {
    if (!modal) return
    modal.classList.add('hidden')
    modal.setAttribute('aria-hidden', 'true')
    if (resolveDialog) {
      resolveDialog(result)
      resolveDialog = null
    }
  }

  function show({
    title = '请确认',
    message = '',
    buttons = [],
    showCheckbox = false,
    checkboxLabel = '',
    checkboxChecked = false
  } = {}) {
    if (!modal || !messageEl || !titleEl || !actionsEl) {
      return Promise.resolve({ response: DIALOG_CANCEL_RESPONSE, checkboxChecked: false })
    }

    titleEl.textContent = title
    messageEl.textContent = message
    actionsEl.innerHTML = ''
    modal.classList.remove('hidden')
    modal.setAttribute('aria-hidden', 'false')

    if (showCheckbox) {
      checkboxLabelEl?.classList.remove('hidden')
      if (checkboxTextEl) checkboxTextEl.textContent = checkboxLabel || '记住我的选择'
      if (checkboxEl) checkboxEl.checked = checkboxChecked
    } else {
      checkboxLabelEl?.classList.add('hidden')
      if (checkboxEl) checkboxEl.checked = false
    }

    return new Promise(resolve => {
      resolveDialog = resolve
      buttons.forEach((button, index) => {
        const btn = win.document.createElement('button')
        btn.type = 'button'
        btn.className = button.class || 'secondary'
        btn.textContent = button.label
        btn.addEventListener('click', () => {
          close({ response: index, checkboxChecked: !!checkboxEl?.checked })
        })
        actionsEl.appendChild(btn)
      })
    })
  }

  function openConfirm(message) {
    return show({
      title: '请确认',
      message,
      buttons: [
        { label: '取消', class: 'secondary' },
        { label: '确认', class: 'danger' }
      ],
      showCheckbox: false
    }).then(result => result.response === 1)
  }

  function openClose() {
    return show({
      title: '关闭 Worklyte',
      message: '选择关闭行为',
      buttons: [
        { label: '关闭程序', class: 'danger' },
        { label: '最小化到托盘', class: 'primary' },
        { label: '取消', class: 'secondary' }
      ],
      showCheckbox: true,
      checkboxLabel: '记住我的选择，下次不再询问',
      checkboxChecked: false
    })
  }

  function initialize() {
    if (!modal || initialized) return
    initialized = true
    modal.querySelector('.confirm-backdrop')?.addEventListener('click', () => {
      close({ response: DIALOG_CANCEL_RESPONSE, checkboxChecked: false })
    })
    win.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !modal.classList.contains('hidden')) {
        close({ response: DIALOG_CANCEL_RESPONSE, checkboxChecked: false })
      }
    })
  }

  return {
    show,
    close,
    openConfirm,
    openClose,
    initialize
  }
}

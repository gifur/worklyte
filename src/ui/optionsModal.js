export function showOptionsModal (title, options = []) {
  return new Promise(resolve => {
    const modal = document.getElementById('optionsModal')
    const modalTitle = document.getElementById('modalTitle')
    const modalOptions = document.getElementById('modalOptions')
    const btnOk = document.getElementById('modalOk')
    const btnCancel = document.getElementById('modalCancel')

    modalTitle.textContent = title
    modalOptions.innerHTML = ''

    // 创建单选列表
    options.forEach((opt, idx) => {
      const id = `opt-${idx}`
      const wrapper = document.createElement('div')
      wrapper.className = 'modal-option'
      const input = document.createElement('input')
      input.type = 'radio'
      input.name = 'modalOption'
      input.id = id
      input.value = opt.value ?? opt.label
      if (idx === 0) input.checked = true
      const label = document.createElement('label')
      label.htmlFor = id
      label.textContent = opt.label
      wrapper.appendChild(input)
      wrapper.appendChild(label)
      modalOptions.appendChild(wrapper)
    })

    function close (res) {
      modal.setAttribute('aria-hidden', 'true')
      btnOk.removeEventListener('click', onOk)
      btnCancel.removeEventListener('click', onCancel)
      resolve(res)
    }

    function onOk () {
      const checked = document.querySelector('input[name="modalOption"]:checked')
      close(checked ? checked.value : null)
    }
    function onCancel () {
      close(null)
    }

    btnOk.addEventListener('click', onOk)
    btnCancel.addEventListener('click', onCancel)
    modal.setAttribute('aria-hidden', 'false')
  })
}

// import i18next from 'i18next'

const resources = {
  'zh-CN': {
    translation: {
      'app.title': 'Worklyte',
      'app.started': '程序已启动',
      'reminder.blink': '请记得眨眼',
      'reminder.drink': '请记得喝水',
      'reminder.sit': '坐得有点久了，请起身活动下',
      'reminder.sit.repeat': '还坐着呀，请起身活动下',
      'reminder.sit.resetAction': '重置到下一次'
    }
  },
  'en': {
    translation: {
      'app.title': 'Worklyte',
      'app.started': 'Worklyte has started',
      'reminder.blink': 'Remember to blink',
      'reminder.drink': 'Remember to drink water',
      'reminder.sit': 'You have been sitting for a while. Please stand up and move.',
      'reminder.sit.repeat': 'Still sitting? Please stand up and move.',
      'reminder.sit.resetAction': 'Reset timer'
    }
  }
}

export default async function initI18n (lng = 'zh-CN') {
  await window.i18next.init({
    lng,
    resources,
    fallbackLng: 'zh-CN',
    interpolation: {
      escapeValue: false
    }
  })
  return window.i18next
}

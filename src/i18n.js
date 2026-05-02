// import i18next from 'i18next'

const resources = {
  'zh-CN': {
    translation: {
      'app.title': 'Worklyte',
      'reminder.blink': '请记得眨眼',
      'reminder.drink': '请记得喝水',
      'reminder.sit': '请起来活动一下'
    }
  },
  'en': {
    translation: {
      'app.title': 'Worklyte',
      'reminder.blink': 'Remember to blink',
      'reminder.drink': 'Remember to drink water',
      'reminder.sit': 'Please take a break and move'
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

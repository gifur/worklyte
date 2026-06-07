export const RUNTIME_STORE_KEYS = Object.freeze([
  'worklyte.dailyWorkTime',
  'worklyte.dailyOvertime',
  'worklyte.lastDate',
  'worklyte.lastAbsent',
  'worklyte.presence',
  'worklyte.primaryFace',
  'worklyte.drinkActionTemplates',
  'worklyte.onboardingGuideCompleted',
  'worklyte.updateAutoCheckState'
])

const RUNTIME_STORE_KEY_SET = new Set(RUNTIME_STORE_KEYS)
const RUNTIME_STORE_KEY_PATTERNS = Object.freeze([
  /^worklyte\.stats\.\d{4}-\d{2}-\d{2}$/
])

export function isAllowedRuntimeStoreKey(key) {
  return typeof key === 'string' && (
    RUNTIME_STORE_KEY_SET.has(key) ||
    RUNTIME_STORE_KEY_PATTERNS.some(pattern => pattern.test(key))
  )
}

export function getAllowedRuntimeStoreKeys(storeData = {}) {
  return Object.keys(storeData || {}).filter(isAllowedRuntimeStoreKey)
}

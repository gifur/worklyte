export function shouldUseObjectDetectorForDrink({
  currentMode,
  isPresent,
  enableDrinkReminder = true,
  drinkTimeoutMin,
  defaultDrinkTimeoutMin,
  hasPositiveDrinkTemplates,
  enableObjectDrinkAssist
}) {
  if (currentMode !== 'detect') return false
  if (enableDrinkReminder === false) return false
  if (!isPresent) return false

  const effectiveDrinkTimeoutMin = Number(drinkTimeoutMin ?? defaultDrinkTimeoutMin)
  if (!(effectiveDrinkTimeoutMin > 0)) return false

  if (!hasPositiveDrinkTemplates) return true

  return enableObjectDrinkAssist === true
}

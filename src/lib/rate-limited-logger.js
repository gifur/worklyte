export function createRateLimitedLogger(baseLogger, {
  now = () => Date.now()
} = {}) {
  const lastLoggedAt = new Map()
  const suppressedCounts = new Map()

  function write(level, key, intervalMs, ...args) {
    const current = now()
    const last = lastLoggedAt.get(key)
    const shouldLog = last === undefined || current - last >= intervalMs

    if (!shouldLog) {
      suppressedCounts.set(key, (suppressedCounts.get(key) || 0) + 1)
      return false
    }

    const suppressed = suppressedCounts.get(key) || 0
    lastLoggedAt.set(key, current)
    suppressedCounts.set(key, 0)

    const method = baseLogger?.[level] || baseLogger?.log || console?.[level] || console?.log
    if (!method) return false

    const output = suppressed > 0
      ? [...args, `(suppressed ${suppressed} similar logs)`]
      : args
    method.apply(baseLogger, output)
    return true
  }

  return {
    debug: (key, intervalMs, ...args) => write('debug', key, intervalMs, ...args),
    info: (key, intervalMs, ...args) => write('info', key, intervalMs, ...args),
    warn: (key, intervalMs, ...args) => write('warn', key, intervalMs, ...args),
    error: (key, intervalMs, ...args) => write('error', key, intervalMs, ...args),
    reset: (key) => {
      if (key === undefined) {
        lastLoggedAt.clear()
        suppressedCounts.clear()
        return
      }
      lastLoggedAt.delete(key)
      suppressedCounts.delete(key)
    }
  }
}

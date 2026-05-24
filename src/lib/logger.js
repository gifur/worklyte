// Lightweight cross-environment logger.
// Uses `window.logger` when available (Electron preload), otherwise falls back to console.
const baseLogger = (typeof window !== 'undefined' && window.logger) ? window.logger : console

export const HOT_PATH_LOGGING = false

function write(level, args) {
  const fn = baseLogger?.[level] || baseLogger?.log || console?.[level] || console?.log
  if (!fn) return
  try {
    fn.apply(baseLogger, args)
  } catch (_) {
    // Logging must never break detection or UI code.
  }
}

const logger = {
  debug: (...args) => write('debug', args),
  info: (...args) => write('info', args),
  warn: (...args) => write('warn', args),
  error: (...args) => write('error', args),
  log: (...args) => write('info', args)
}

export function logHotPath(level, ...args) {
  if (!HOT_PATH_LOGGING) return
  const method = logger[level] || logger.debug
  method(...args)
}

export default logger

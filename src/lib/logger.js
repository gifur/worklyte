// Lightweight cross-environment logger.
// Uses `window.logger` when available (Electron preload), otherwise falls back to console.
const _logger = (typeof window !== 'undefined' && window.logger) ? window.logger : console
export default _logger

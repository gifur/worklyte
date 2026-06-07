function icon(paths, className = '') {
  const classAttr = className ? ` class="${className}"` : ''
  return `<svg${classAttr} viewBox="0 0 24 24" focusable="false" aria-hidden="true">${paths}</svg>`
}

export const ICONS = Object.freeze({
  camera: icon('<path d="M15 10l4.55-2.28A1 1 0 0 1 21 8.62v6.76a1 1 0 0 1-1.45.9L15 14" /><rect x="3" y="7" width="12" height="10" rx="2" />'),
  refresh: icon('<path d="M21 12a9 9 0 0 0-15-6.7L3 8" /><path d="M3 3v5h5" /><path d="M3 12a9 9 0 0 0 15 6.7L21 16" /><path d="M16 16h5v5" />'),
  environmentDay: icon('<circle cx="12" cy="12" r="3.5" /><path d="M12 2.5v2" /><path d="M12 19.5v2" /><path d="M4.6 4.6l1.4 1.4" /><path d="M18 18l1.4 1.4" /><path d="M2.5 12h2" /><path d="M19.5 12h2" /><path d="M4.6 19.4 6 18" /><path d="M18 6l1.4-1.4" />', 'environment-indicator-icon'),
  environmentNight: icon('<path d="M20.5 14.2A7.5 7.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2z" />', 'environment-indicator-icon'),
  dnd: icon('<path d="M12 21s-7-4.4-9.2-8.7A5.2 5.2 0 0 1 11.8 7" /><path d="M12 21s7-4.4 9.2-8.7A5.2 5.2 0 0 0 13 6.8" /><path d="M3 3l18 18" />', 'mode-toggle-icon'),
  detect: icon('<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" />', 'mode-toggle-icon'),
  delay: icon('<circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />', 'mode-toggle-icon'),
  delayCycle: icon('<path d="M21 12a9 9 0 0 0-15-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" />', 'delay-cycle-icon'),
  settings: icon('<circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 0 1 4.2 17l.1-.1A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.6-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1A2 2 0 0 1 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 0 1 19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1z" />'),
  chevronDown: icon('<path d="m6 9 6 6 6-6" />'),
  update: icon('<circle cx="12" cy="12" r="9" /><path d="M12 16V8" /><path d="m8 12 4-4 4 4" />'),
  arrowLeft: icon('<path d="M19 12H5" /><path d="m12 19-7-7 7-7" />'),
  alertCircle: icon('<circle cx="12" cy="12" r="9" /><path d="M12 7v6" /><path d="M12 17h.01" />'),
  infoCircle: icon('<circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" />')
})

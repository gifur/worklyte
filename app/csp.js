export function registerCspForSession(session, {
  modelServerPort
}) {
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    `connect-src 'self' http://127.0.0.1:${modelServerPort}`,
    "font-src 'self'",
    "frame-src 'self' about:",
    "child-src 'self' about:"
  ].join('; ')

  session.webRequest.onHeadersReceived({ urls: ['*://*/*'] }, (details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [cspDirectives]
      }
    })
  })
}

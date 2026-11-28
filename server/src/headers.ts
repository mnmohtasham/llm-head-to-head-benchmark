/**
 * Sent with every response. The page runs only its own scripts and styles, talks only to this
 * server, can never be framed by another site, and names no page in the Referer it sends on.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'content-security-policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "media-src 'self'",
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

/** Where a previewed page may load scripts from: the module CDNs the coding tasks name. */
const PREVIEW_CDNS = [
  'https://cdn.jsdelivr.net',
  'https://unpkg.com',
  'https://esm.sh',
  'https://cdnjs.cloudflare.com',
  'https://ga.jspm.io',
  'https://cdn.skypack.dev',
].join(' ');

/**
 * The headers for a page a model wrote. The code in it is not ours, so it runs as a stranger: the
 * `sandbox` directive gives it an origin of its own even when the page is opened in a tab, so it
 * holds no cookie and cannot read this app; it may run its inline scripts and load modules from the
 * CDNs above, and may talk to nothing else, this server included. Only this app may frame it.
 */
export const PREVIEW_HEADERS: Readonly<Record<string, string>> = {
  ...SECURITY_HEADERS,
  'content-security-policy': [
    'sandbox allow-scripts allow-pointer-lock',
    "default-src 'none'",
    `script-src 'unsafe-inline' blob: ${PREVIEW_CDNS}`,
    "style-src 'unsafe-inline'",
    'img-src data: blob:',
    'media-src data: blob:',
    'font-src data:',
    `connect-src data: blob: ${PREVIEW_CDNS}`,
    'worker-src blob:',
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
  ].join('; '),
  'x-frame-options': 'SAMEORIGIN',
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
};

/** The headers for a live stream, which writes its own head and so skips the onSend hook. */
export const STREAM_HEADERS: Readonly<Record<string, string>> = {
  ...SECURITY_HEADERS,
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  connection: 'keep-alive',
  'x-accel-buffering': 'no',
};

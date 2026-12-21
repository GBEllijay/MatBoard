/**
 * Browser security headers for the public site and the alpha host.
 *
 * Cloudflare Pages applies public/_headers only to static asset responses.
 * HTML, the alpha sign-in page, and API answers go through Pages Functions,
 * so the host-gate middleware copies the same values onto those responses.
 *
 * X-Frame-Options is SAMEORIGIN: /preview/bracket-skins embeds same-origin
 * sample pages in iframes. DENY would blank those frames.
 *
 * The CSP is Report-Only so a missed host cannot break checkout, OAuth,
 * Turnstile, the service worker, or PDF rendering. Microphone is left alone
 * (no Permissions-Policy).
 */

export const BROWSER_SECURITY_CSP_REPORT_ONLY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com https://accounts.google.com https://login.microsoftonline.com",
  "script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com https://challenges.cloudflare.com https://js.stripe.com",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com https://*.googleapis.com https://*.googleusercontent.com https://photos.google.com https://login.microsoftonline.com https://*.microsoftonline.com https://login.microsoft.com https://graph.microsoft.com https://*.sharepoint.com https://*.1drv.com https://challenges.cloudflare.com https://api.stripe.com https://checkout.stripe.com https://billing.stripe.com",
  "worker-src 'self' blob:",
  "frame-src 'self' blob: https://accounts.google.com https://docs.google.com https://challenges.cloudflare.com https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com https://billing.stripe.com https://login.microsoftonline.com https://*.microsoftonline.com",
  "child-src 'self' blob:",
  "manifest-src 'self'",
].join('; ');

export const BROWSER_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-frame-options': 'SAMEORIGIN',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy-report-only': BROWSER_SECURITY_CSP_REPORT_ONLY,
};

/** Copy the browser security headers onto a Function response without dropping existing ones. */
export function withBrowserSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(BROWSER_SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * The "Page not found" page. Served with a real 404 status for addresses the
 * app does not have (see isKnownAppRoute) and for pages the public host keeps
 * on the other site while the host gate is on.
 *
 * One self-contained HTML document: it does not load the app, so it is the same
 * on every host and works even when a script fails. Dark navy, like the rest of
 * Advantage. Safe-area padding keeps it clear of the iPhone clock and notch.
 */

export const NOT_FOUND_HEADER = 'x-advantage-not-found';

export const NOT_FOUND_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Page not found - Advantage</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#08172e">
<link rel="icon" href="/favicon.png">
<style>
html,body{margin:0;min-height:100%;background:#08172e;color:#f7f8fb}
body{min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:safe center;text-align:center;box-sizing:border-box;padding:calc(1.75rem + env(safe-area-inset-top,0px)) calc(1.25rem + env(safe-area-inset-right,0px)) calc(1.75rem + env(safe-area-inset-bottom,0px)) calc(1.25rem + env(safe-area-inset-left,0px));background:radial-gradient(120% 70% at 50% -8%,rgba(36,78,140,.55) 0%,rgba(8,23,46,0) 58%),#08172e;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
img{display:block;width:5.5rem;height:5.5rem;border-radius:50%}
.code{margin:1.25rem 0 0;font-size:.8rem;font-weight:700;letter-spacing:.18em;color:#ffd84a}
h1{margin:.5rem 0 0;font-size:clamp(1.9rem,8vw,2.5rem);font-weight:700;letter-spacing:-.01em;line-height:1.1;color:#fff}
p.msg{max-width:22rem;margin:.9rem 0 0;font-size:1.0625rem;line-height:1.4;color:rgba(247,248,251,.88);text-wrap:balance}
a.home{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:min(100%,22.5rem);min-height:3.5rem;margin-top:1.75rem;padding:.85rem 1.25rem;border-radius:16px;background:#fff;color:#0b1b33;font-size:1.125rem;font-weight:700;text-decoration:none;touch-action:manipulation}
a.home:active{transform:scale(.985)}
a.home:focus-visible{outline:3px solid #ffcc00;outline-offset:3px}
</style>
</head>
<body>
<img src="/card-logo.png" alt="Advantage" width="176" height="176">
<p class="code">ERROR 404</p>
<h1>Page not found</h1>
<p class="msg">We couldn't find that page. The link may be mistyped or out of date.</p>
<a class="home" href="/">Back to Advantage</a>
</body>
</html>
`;

export function notFoundPageResponse(): Response {
  return new Response(NOT_FOUND_HTML, {
    status: 404,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      [NOT_FOUND_HEADER]: '1',
    },
  });
}

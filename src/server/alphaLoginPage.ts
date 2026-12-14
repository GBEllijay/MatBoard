/**
 * Bare sign-in page for the alpha host. Served by the edge gate when there is
 * no valid adv_alpha cookie. No product names, no app shell, no teaser.
 */

const TITLE = 'Sign in';

export const ALPHA_SIGNIN_UNAVAILABLE = "That sign-in can't open this site.";
export const ALPHA_CODE_UNAVAILABLE = "That code can't open this site.";

function escapeHref(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

/** Same-origin path only, so a next= query cannot bounce testers off-site. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return '/';
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) return '/';
  try {
    const parsed = new URL(trimmed, 'https://alpha.advantagebjjtimer.com');
    if (parsed.origin !== 'https://alpha.advantagebjjtimer.com') return '/';
    return `${parsed.pathname}${parsed.search}${parsed.hash}` || '/';
  } catch {
    return '/';
  }
}

export function alphaLoginPageHtml(input: { next?: string; message?: string } = {}): string {
  const next = safeNextPath(input.next);
  const message = input.message?.trim() ?? '';
  const invitePresent = /[?&]invite=/.test(next) || /^\/i\/[^/?#]+/.test(next);
  const messageHtml = message
    ? `<p class="msg" role="alert">${message.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</p>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${TITLE}</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; font: 16px/1.45 system-ui, sans-serif; background: #111; color: #eee; }
    main { max-width: 22rem; margin: 12vh auto; padding: 0 1.25rem; }
    h1 { font-size: 1.25rem; font-weight: 650; margin: 0 0 1rem; }
    label { display: block; margin: 0.75rem 0 0.25rem; font-size: 0.9rem; }
    input { width: 100%; box-sizing: border-box; padding: 0.55rem 0.65rem; border: 1px solid #555; border-radius: 6px; background: #1b1b1b; color: inherit; }
    button { margin-top: 1rem; width: 100%; padding: 0.65rem 0.75rem; border: 0; border-radius: 6px; background: #eee; color: #111; font-weight: 650; cursor: pointer; }
    button.secondary { background: transparent; color: #eee; border: 1px solid #777; margin-top: 0.6rem; }
    .msg { color: #f3c6c6; }
    .hint { margin-top: 1.5rem; color: #bbb; font-size: 0.85rem; }
    .hint a { color: #ddd; }
    details { margin-top: 1.25rem; }
    summary { cursor: pointer; font-size: 0.9rem; color: #ddd; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
  </style>
</head>
<body>
  <main>
    <h1>${TITLE}</h1>
    ${messageHtml}
    <form id="signin" autocomplete="on">
      <input type="hidden" name="next" value="${escapeHref(next)}">
      <label for="email">Email</label>
      <input id="email" name="email" type="email" autocomplete="username" required>
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required>
      <button type="submit">Sign in</button>
    </form>
    <form id="codeform">
      <label for="code">Access code</label>
      <input id="code" name="code" type="text" autocomplete="one-time-code" spellcheck="false">
      <button type="submit" class="secondary">Use access code</button>
    </form>
    <details id="inviteBox"${invitePresent ? ' open' : ''}>
      <summary>I have an invite</summary>
      <form id="inviteform" autocomplete="on">
        <label for="invite-email">Email the invite was sent to</label>
        <input id="invite-email" name="email" type="email" autocomplete="username" required>
        <label for="invite-code">Invite code</label>
        <input id="invite-code" name="code" type="text" spellcheck="false" autocapitalize="off" required>
        <label for="invite-password">Choose a password</label>
        <input id="invite-password" name="password" type="password" autocomplete="new-password" minlength="8" required>
        <button type="submit" class="secondary">Accept invite and sign in</button>
      </form>
    </details>
    <p class="hint">First time after buying, or forgot your password? Open <a href="https://advantagebjjtimer.com/restore">advantagebjjtimer.com/restore</a>, get an email code, then use <strong>Set password</strong> there. Then sign in here.</p>
    <p class="hint">If you already used this site at another address, export a backup there first, then import it here after you sign in. Data on the other address does not move by itself.</p>
  </main>
  <script>
    const next = ${JSON.stringify(next)};
    function deviceId() {
      const key = 'advantage.device.id';
      try {
        const existing = localStorage.getItem(key);
        if (existing) return existing;
        const id = crypto.randomUUID();
        localStorage.setItem(key, id);
        return id;
      } catch {
        return crypto.randomUUID();
      }
    }
    function storePass(data) {
      try {
        const token = data && data.pass && data.pass.token || data && data.token;
        if (token) localStorage.setItem('advantage.entitlement.token', token);
        if (data && data.deviceId) localStorage.setItem('advantage.device.id', data.deviceId);
      } catch (err) {}
    }
    function show(msg) {
      var el = document.querySelector('.msg');
      if (!el) {
        el = document.createElement('p');
        el.className = 'msg';
        el.setAttribute('role', 'alert');
        document.querySelector('h1').after(el);
      }
      el.textContent = msg;
    }
    async function post(url, body) {
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(function () { return {}; });
      return { response: response, data: data };
    }
    document.getElementById('signin').addEventListener('submit', async function (event) {
      event.preventDefault();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const result = await post('/api/login/signin', { email: email, password: password, deviceId: deviceId() });
      if (!result.response.ok) {
        show((result.data && result.data.error) || "That email and password don't match.");
        return;
      }
      if (result.data && result.data.alphaSession === false) {
        show(${JSON.stringify(ALPHA_SIGNIN_UNAVAILABLE)});
        return;
      }
      storePass(result.data);
      if (!result.data || result.data.alphaSession !== true) {
        show(${JSON.stringify(ALPHA_SIGNIN_UNAVAILABLE)});
        return;
      }
      afterSignIn();
    });
    (function prefillInvite() {
      try {
        var parsed = new URL(next, location.origin);
        var q = parsed.searchParams;
        var short = /^\\/i\\/([^/?#]+)/.exec(parsed.pathname);
        if (short) document.getElementById('invite-code').value = decodeURIComponent(short[1]);
        if (q.get('invite')) document.getElementById('invite-code').value = q.get('invite');
        if (q.get('email')) document.getElementById('invite-email').value = q.get('email');
      } catch (err) {}
    })();
    function afterSignIn() {
      var target = next;
      try {
        var u = new URL(next, location.origin);
        if ((u.pathname === '/account' && u.searchParams.has('invite')) || /^\\/i\\//.test(u.pathname)) target = '/products';
      } catch (err) {}
      location.assign(target);
    }
    document.getElementById('inviteform').addEventListener('submit', async function (event) {
      event.preventDefault();
      const email = document.getElementById('invite-email').value.trim();
      const code = document.getElementById('invite-code').value.trim();
      const password = document.getElementById('invite-password').value;
      if (!email || !code || !password) { show('Enter the email, the invite code, and a password.'); return; }
      const result = await post('/api/login/invite', { email: email, code: code, password: password, deviceId: deviceId() });
      if (!result.response.ok) {
        if (result.response.status === 409) {
          show('This invite was already used. Sign in above with your email and password.');
        } else {
          show((result.data && result.data.error) || "That email and invite code don't match an open invite.");
        }
        return;
      }
      storePass(result.data);
      if (!result.data || result.data.alphaSession !== true) {
        show(${JSON.stringify(ALPHA_SIGNIN_UNAVAILABLE)});
        return;
      }
      afterSignIn();
    });
    document.getElementById('codeform').addEventListener('submit', async function (event) {
      event.preventDefault();
      const code = document.getElementById('code').value.trim();
      const email = document.getElementById('email').value.trim();
      if (!code) { show('Enter an access code.'); return; }
      const body = { code: code, deviceId: deviceId() };
      if (email) body.email = email;
      const result = await post('/api/codes/redeem', body);
      if (!result.response.ok || !result.data || result.data.ok === false) {
        show((result.data && result.data.error) || 'That code did not work.');
        return;
      }
      storePass(result.data);
      if (result.data.alphaSession !== true) {
        show(${JSON.stringify(ALPHA_CODE_UNAVAILABLE)});
        return;
      }
      afterSignIn();
    });
  </script>
</body>
</html>
`;
}

export function alphaLoginPageResponse(input: { next?: string; message?: string; extraHeaders?: HeadersInit } = {}): Response {
  const headers = new Headers(input.extraHeaders);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-store');
  headers.set('x-robots-tag', 'noindex, nofollow');
  return new Response(alphaLoginPageHtml(input), { status: 200, headers });
}

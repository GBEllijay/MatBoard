# Alpha tester site (`alpha.advantagebjjtimer.com`)

`https://alpha.advantagebjjtimer.com` is the tester host. Student Edition, Instructor Edition, Pro, and the Media / Pro gallery are meant to be used there.

The alpha host is blocked at the Cloudflare Pages edge. A request that reaches the middleware without a valid signed `adv_alpha` cookie gets a bare sign-in form, not the app. Sign in with email and password, an access code, or an invite / restore link. A Scoreboard (White) purchase alone does not open this host.

`https://advantagebjjtimer.com` (and `www`) is not filtered unless `PUBLIC_HOST_GATE` is turned on. Leave that variable unset. Every page and API the live site serves today keeps working, and the home page, `/buy`, `/faq`, `/terms`, `/privacy`, and the footer render the same copy as `main`, including the Alpha test login link and without the old “This app is still in Alpha Testing.” line. `/faq`, `/terms`, and `/privacy` do not get an `X-Robots-Tag` on the public host.

Set `PUBLIC_HOST_GATE` to `on` and the public host also switches to the shorter FAQ, Terms, and Privacy, and hides the Alpha test login link. The edge sets an `adv_public_gate` cookie so the pages can tell. Unset the variable and that cookie is cleared.

Set `PUBLIC_HOST_GATE` to `on` later if the public host should serve only the scoreboard / App Store allowlist. Edition routes then return 404, and `/c/*`, `/join/student`, and `/account` redirect to the same path on the alpha host. `off`, `false`, `0`, and a blank value are the same as unset.

## Before PUBLIC_HOST_GATE is turned on

What the public host keeps with the gate on: the home page, `/buy` (one-time and monthly Stripe Checkout, returning to `/buy`), `/restore`, `/faq`, `/terms`, `/privacy`, `/half-off`, `/white*`, `/match*`, `/training*`, `/app-store/*`, and these calls: `/api/checkout`, `/api/checkout-confirm`, `/api/stripe/webhook` (always open), `/api/billing/portal` (Manage or cancel), `/api/restore/*`, `/api/devices/revoke-others`, `/api/profile-backup`, `/api/codes/redeem` (Advantage unlock codes only; a code for anything else is refused on the public host), `/api/login/*`, `/api/config`, `/api/entitlement`, `/api/token/refresh`.

The page list lives in `src/lib/publicHostPaths.ts`. The edge uses it for direct loads and the app uses it for in-app taps, so an edition page cannot open on the public host either way. Run `npx vite build && npm run test:public-gate` to check it in a real browser.

On the alpha host, a signed-out device can load only the sign-in form and `/q/<token>` (the instructor sign-in QR page). The sign-in form also accepts an invite (email, invite code, new password), and it is pre-filled when the visitor arrived from an invite link (`/account?invite=` or `/i/<code>`). A first password or a forgotten one is set at `advantagebjjtimer.com/restore` (that page stays on the public host), then the person signs in on alpha.

Console entries that matter for alpha: the Cloudflare Turnstile widget used by `/restore` must list `alpha.advantagebjjtimer.com` if restore will ever be used there. Google Drive and OneDrive sign-in only work on origins registered with Google and Microsoft; they are not needed while data lives in Advantage Cloud.

## `matboard.pages.dev` (owner TODO)

The bare production address `https://matboard.pages.dev` is not gated. It serves the full app, the same way `advantagebjjtimer.com` does today. `?advantage-host=` is ignored there. `PUBLIC_HOST_GATE` does not apply to it.

Do not fold that hostname into the public allowlist or the alpha wall until you choose. Tradeoff:

- Leave it open, and the full app stays reachable at `matboard.pages.dev` even after `PUBLIC_HOST_GATE` is on. That address is then a way around the alpha login wall.
- Treat it like the public host once the allowlist is on, and edition routes 404 there too. Anyone who still opens the app at `matboard.pages.dev` loses those pages.
- Treat it like alpha, and the bare Pages address shows the login wall. Bookmarks and any client still pointed at `matboard.pages.dev` stop opening the app until someone signs in. The OneDrive setup notes say not to add that origin as a redirect URI.

This change does not decide that. It also does not change DNS, the Pages project, or the Google / Microsoft consoles.

## Moving data from advantagebjjtimer.com

Browsers keep `localStorage` and IndexedDB per origin. After you start using the alpha host, the data that was on `advantagebjjtimer.com` will not appear automatically.

1. On the old address, while still signed in, export a backup from the Student, Instructor, or Pro backup menu (the same JSON export/import you already use).
2. Sign in on `https://alpha.advantagebjjtimer.com`.
3. Import that backup file. Import replaces the data already on this device after a confirmation.

Cloud-backed accounts can also sign in on the new host and sync from the server. Local-only journals, rosters, and media still need the backup file.

This move does not affect the iPhone app. Its data stays on the device.

## Search engines

The alpha host sends `X-Robots-Tag: noindex, nofollow` on every response the middleware handles, serves a `robots.txt` that disallows everything, and returns 404 for `/sitemap.xml`. The public sitemap is unchanged. Public `/faq`, `/terms`, and `/privacy` are not given that header.

## Pages routing

`public/_routes.json` includes `/*` and excludes the static files that actually ship (hashed `/assets/*`, sounds, fonts, storefront and homepage art, White hub stills under `/white/*.jpg` and `/white/*.webp`, branding, binder images, ancestry preview art, sample CSV, root icons, and `manifest.webmanifest`). HTML, `/paid/*`, `robots.txt`, and `sitemap.xml` are not excluded, so the alpha gate still sees them. Cloudflare counts include and exclude rules together, and this file stays under the 100-rule limit.

A wildcard matches every path segment, so the exclude list names root images one by one instead of `/*.png` and `/*.webp`. Those two patterns would also skip `/paid/*.png` and `/paid/*.webp`, and `/paid/*` must keep going through its Function.

Static files in the exclude list do not run the middleware. Each of those directories has its own `404.html`, so a missing file such as `/sounds/nope.mp3` is a plain Not found page and not the app. `/white` is the exception: the hub stills are excluded, but `/white/brackets` and `/white/bracket-roster` are app routes, and a `404.html` in that folder replaces those pages. A path with no file extension, such as `/assets/x`, is not excluded, so the alpha gate answers it. `/workbox-*.js` is not excluded for the same reason: the gate serves a real file and returns 404 when the file is missing. Neither response is the app shell. Real images, fonts, sounds, and hashed `/assets/*` files still load.

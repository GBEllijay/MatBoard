# Alpha tester site (`alpha.advantagebjjtimer.com`)

`https://alpha.advantagebjjtimer.com` is the tester host. Student Edition, Instructor Edition, Pro, and the Media / Pro gallery are meant to be used there.

The alpha host is blocked at the Cloudflare Pages edge. A request that reaches the middleware without a valid signed `adv_alpha` cookie gets a bare sign-in form, not the app. Sign in with email and password, an access code, or an invite / restore link. A Scoreboard (White) purchase alone does not open this host.

`https://advantagebjjtimer.com` (and `www`) is not filtered unless `PUBLIC_HOST_GATE` is turned on. Leave that variable unset. Every page and API the live site serves today keeps working: no new 404s, and no redirects to alpha. `/faq`, `/terms`, and `/privacy` do not get an `X-Robots-Tag` on the public host.

Set `PUBLIC_HOST_GATE` to `on` later if the public host should serve only the scoreboard / App Store allowlist. Edition routes then return 404, and `/c/*`, `/join/student`, and `/account` redirect to the same path on the alpha host. `off`, `false`, `0`, and a blank value are the same as unset.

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

`public/_routes.json` includes `/*` and excludes the static files that actually ship (hashed `/assets/*`, sounds, fonts, storefront and homepage art, branding, binder images, ancestry preview art, sample CSV, root icons, and `manifest.webmanifest`). HTML, `/paid/*`, `robots.txt`, and `sitemap.xml` are not excluded, so the alpha gate still sees them. Cloudflare counts include and exclude rules together, and this file stays under the 100-rule limit.

A wildcard matches every path segment, so the exclude list names root images one by one instead of `/*.png` and `/*.webp`. Those two patterns would also skip `/paid/*.png` and `/paid/*.webp`, and `/paid/*` must keep going through its Function.

Static files in the exclude list do not run the middleware. On the alpha host they are reachable without the login cookie. The app shell and APIs are not.

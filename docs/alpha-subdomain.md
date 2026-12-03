# Alpha tester site (`alpha.advantagebjjtimer.com`)

Student Edition, Instructor Edition, Pro, the Media / Pro gallery, and related pages live on `https://alpha.advantagebjjtimer.com`. The public site `https://advantagebjjtimer.com` is the App Store / scoreboard face only.

The alpha host is blocked at the Cloudflare Pages edge. Without a valid signed `adv_alpha` cookie, every request (HTML, JS, CSS, APIs) gets a bare sign-in form, not the app. Sign in with your email and password, or an access code. A Scoreboard (White) purchase alone does not open this host.

## Moving data from advantagebjjtimer.com

Browsers keep `localStorage` and IndexedDB per origin. After you start using the alpha host, the data that was on `advantagebjjtimer.com` will not appear automatically.

1. On the old address, while still signed in, export a backup from the Student, Instructor, or Pro backup menu (the same JSON export/import you already use).
2. Sign in on `https://alpha.advantagebjjtimer.com`.
3. Import that backup file. Import replaces the data already on this device after a confirmation.

Cloud-backed accounts can also sign in on the new host and sync from the server. Local-only journals, rosters, and media still need the backup file.

This move does not affect the iPhone app. Its data stays on the device.

## Search engines

The alpha host sends `X-Robots-Tag: noindex, nofollow` on every response, serves a `robots.txt` that disallows everything, and is not listed in the public sitemap.

## Pages routing

`public/_routes.json` includes `/*` so the edge middleware in `functions/_middleware.ts` sees every request, including HTML, `robots.txt`, `sitemap.xml`, and assets. A narrower include list (`/api/*`, `/paid/*`, `/c/*`) would leave page routes as static files, and the gate would not run. Paid chunks under `/paid/*` still go through their existing Function after the host gate.

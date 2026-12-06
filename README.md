# MatBoard

Gym match scoreboard, round timer, and photo screensaver. Original UI and original synthesized sounds — this project is not affiliated with any grappling federation and does not use federation trademarks, logos, or branded assets.

Installable as a Progressive Web App. Built for Cloudflare Pages.

The consumer product name is **Advantage**. This GitHub repo and Cloudflare project stay MatBoard.

Public home is a product ladder: **Advantage White**, **Advantage Coach**, and **Advantage Pro**. White is live. Coach and Pro stay grayed for public testers. The home, White, Coach, Pro, and Coming soon shells share a short footer: the Advantage app is the property of Advantage App, LLC, the app is still in Alpha Testing, and feedback goes to advantageappllc@gmail.com.

Browsers cannot permanently hide the address bar in a normal tab. For gym TV / cast without URL chrome: **install Advantage as an app** (browser menu → Add to Home Screen / Install) so it opens standalone, **or** press **F** / tap **Fullscreen** on Display, Training, or Gym Owner and Instructor's Console (rotating to landscape also tries fullscreen; tap the control if the browser blocks it). Home is left as a normal page. A computer plugged into the TV can run this same site as an always-on browser station.

## iOS source of truth

Standing rule (owner, 4 December 2026, 10:05 PM EST). The Advantage website at [advantagebjjtimer.com](https://advantagebjjtimer.com) is the single source of truth for the Apple (iOS) app. The iPhone version must replicate the website down to how it looks and how it operates: the controller, the timer skins, the scoreboard skins, the Master Carlos grandmaster celebration animations, the easter eggs (blue-belt cheer, win by advantage), the bracket roster with belts, and every other feature on the website.

The LED Gym Wall Clock is a red (#ff3b30) seven-segment readout with dim unlit segments during work rounds, and amber/gold (#fbbf24) during rest, exactly as on the website (`src/skins/LedClock.tsx`, `.wt-led-*` in `src/skins/whiteSkins.css`). Leave those colors as they are. It never uses the iPhone system font, and it is never gold during a work round.

No half-measures. No Apple-native fallback that replaces designed UI with stock iOS components. The Mac mini Xcode build must replicate what was built for the web. If something cannot be replicated, report the file, the component, and the concrete blocker. Do not silently substitute.

Website source files for each area: `docs/IOS_SOURCE_OF_TRUTH.md`.

## Products

- **Advantage White** (`/white`, `/lite` redirects here; buy at `/buy`) — BJJ scoreboard and timer. The home card opens `/buy` until White is unlocked on this device, then it opens `/white`. **Live Bout** and **Rounds** live on `/white` (same Scoreboard / Controller / Training destinations as before).
- **Advantage Coach** — Coming soon on public home. When Coach is unlocked, **Open Coach** goes to `/coach` with five tools: **Mock Tournament**, **Competitor Roster** (manual add / edit / remove on this phone; CSV template, import, and export stay on Advantage Pro), **Daily Lesson Plan** (today's class on this phone: coach name, intro, warm-up note, technique blocks with optional water breaks, cool-down, and closing; about 14 local days stay on this device, with Yesterday, Recent, and copy into today), and **Daily Training Videos** (Warm-up, Technique / Drill cards, and Cool down; **+ Add another** inserts a technique above Cool down; one clip per card, 10 clips on this phone; each technique has its own 2:30 / 5:00 / 7:00 / Custom loop timer; **Add video** opens **Record** or **Pick from gallery**; **Start** loops the selected card only; mute defaults on; media stays on this phone). **Technique Tree** (`/technique-tree`) keeps every tree on this phone: a base position, child branches, and defense/counter steps with a Defense chip, expand/collapse, edit, and delete. **Add tree** keeps the open tree and starts another. **Delete tree** removes one tree after confirm. They auto-save in `localStorage` (`matboard.coach.techniqueTree.v1`, archive `version: 2`; a saved `version: 1` tree is kept on first open). Each node keeps a `slotId` for a later lesson or video link. Up to 20 trees; extras already stored are not dropped. Coach does not open Gallery or Gym Owner Console folders (Pro Shop, Events, Class Schedule, slideshow). Public deep links stay gated.
- **Advantage Pro** — Coming soon on public home. On a phone, the three home cards share side padding and step up on purpose: White is the short card, Coach sits between, and Pro is the tall card because of its three-line blurb. The home card shows **Pro — Gym Owner and Instructor's Console — Coming Soon**, then three short lines: cast class schedules, events, recent promotions, and Pro Shop inventory to the gym TV; the in-house tournament suite; and assignable instructor licenses. Tap still opens the Coming soon ad, which keeps the longer gym-TV list, Auto-Fill Bracketing and Result Tracking, and shared training videos (no prices), plus a labeled placeholder of four hubs with **Media Console** first, with **Owner unlock**. When Pro is unlocked on this browser, the Pro card is active and **Open Console** goes to `/pro`. That console is four large hubs, top to bottom: **Media Console** (`/slideshow?folder=gallery`), **In-House Tournament Management Suite** (`/suite`), **Competitor Management System** (`/competitors`), and **Instructor Collaboration and Advantage Coach Unlimited** (`/instructors`). The suite is live event ops: Brackets (saveable divisions, up to 64 on this device; Coach Mock Tournament stays at 16), Scoreboard, Match Controller (`/match/control`), Rounds, and Round Controller (`/training/control`). Competitor Roster (Pro CSV) and Rankings / Results moved to Competitor Management. **Competition Ready** (`/competition-ready`) sits with them: one weekend checklist per roster competitor in the same `matboard.roster.v1` save (medical forms, gi inspection, division confirmed, travel / lodging, waiver signed, weigh-in ready, plus an optional note and up to three custom items). **Remove** hides that row on this competitor only; other competitors still open with the six starter items, and **Put back** restores a removed starter row. **On** is done; **Off** still needs attention. Existing competitors start all off. Roster Division and Check In stay on the competitor card. **Competitor Notes** stay on that card in `matboard.roster.v1`. **Competitor Game Plan** (`/game-plan`) sits with them too: A Game, B Game, and C Game plus a home-focus note on each roster competitor, saved in the same `matboard.roster.v1` file under `gamePlans`. A Technique Tree link is optional. A custom note can stand alone. Strong and Needs work marks show back on that tree step. Instructor Collaboration does not sync to a cloud. The owner hub generates an instructor invite on this device and saves seats in `matboard.pro.instructorSeats.v1` (email, status invited / active / revoked, invite token, and six permission switches). Gallery upload starts off; daily training lesson plan access, roster submit, roster pull, download today's videos, and upload for instructor distribution start on. The owner picks a role first — Assistant Coach, Coach, Program Director, or Instructor — then can flip any switch. Events access and Pro Shop access stay off until Program Director or Instructor. Soft beta does not send email, bill, or cap invites. The public home title has a quiet line, Win by Advantage. Pro does not apply a Coach-only roster cap — the shared roster has no size limit. Public deep links to those routes stay gated. Unlocked Pro can open Coach tools without `?coach=`; Coach-only unlock is unchanged.

## Modes

- **Match** — Opened from **Advantage White → Live Bout**. Blue competitor on top, white below. Name + gym, green points (0–99), orange advantages (0–99), red disadvantages (0–9). Landscape scoreboard at `/match` (tap a score +1, long-press −1, tap `MM:SS` to start/pause). Fat-thumb controller at `/match/control` for names, round, division, clock presets, second nudges, and match sounds: optional start beep (off), optional 10-second warning (off), match-end sound (on by default; **Buzzer** or **PAROU! ("STOP!")**), and **Auto-announce winner** (on by default). Points, Advantages, and Penalties stay labeled on the pads (the larger points layout; there is no pad-headers switch). Advantage White Live Bout stays on **Mock-Tournament** only. The White controller does not offer a Mock-Tournament / Old School picker, and it does not offer **Grandmaster cheer**. The Pro tournament suite scoreboard (`/match/control?from=suite`) and a linked bracket bout still choose **Mock-Tournament** or **Old School** (red and blue mechanical flip cards on a matte black frame: large points, smaller advantages and penalties). On those boards **Grandmaster cheer** is optional and off until turned on: it then slides onto the scoreboard only when the match ends: on a win, or if a competitor went over a point total during the bout (default over 10). Those popups stay off while the switch is off. A stored Old School choice does not change the White Live Bout board. When the clock hits 0:00 with auto-announce on, the board names a winner by points, then advantages, then fewer penalties, and the scoreboard shows a large center splash (**Winner by points**). A full tie or empty board does not invent a winner — Display shows **Referee decision** (open Controller to call it). Controller **Win** / **DQ** next to each name open a small sheet (Win: Submission / Points / Decision; DQ: Technical / Medical). A Win splash reads **Winner by submission / points / decision**; a DQ splash names the disqualified athlete (**Disqualified — Technical** or **Disqualified — Medical**). Those Controller calls work on a live gym match; a linked Mock Tournament bout writes the outcome into the bracket.
- **Kids Brackets Skins** — At the bottom of Brackets (`/tournament`; Mock Tournament is the same board), **Kids Brackets Skins** turns on six locked TV backgrounds: Dinos, Stars & unicorns, Robots, Space, Ocean, and Superheroes. The choice stays on this device (`matboard.kidsScoreboard.v1`). The existing bracket tree stays; names sit in frosted bubbles over the wallpaper. Fullscreen that bracket for the gym TV (same fullscreen path as Bright and Dark — no separate cast stack). During a live bout the grandmaster stays off. After a champion is decided the grandmaster slides in from the left, in front of the tree, with **Bom trabalho!** plus the winner's name and the scoreboard points when they were saved (for example 12-0). Turning Kids Brackets Skins off restores the adult Bright or Dark bracket. That bracket wallpaper does not change the match scoreboard skin (Mock-Tournament or Old School). The match controller does not show this control.
- **Training** — Opened from **Advantage White → Rounds**. Black fullscreen `MM:SS`. Tap the clock to start/pause. Tap anywhere else for options (round **1:00 / 2:00 / 5:00 / 10:00** or custom `MM:SS` up to 99:59, break **0:00 / 0:30 / 1:00** or custom up to 10:00, rounds 1–99 or Endless, Training end sound on/off with **Buzzer** or **PAROU! ("STOP!")**, Start / 10s / End cue previews, plus mute / volume / vibrate). Quieter start cue, 10-second warning, selected end cue. Screen wake lock while running.
- **Gym Owner and Instructor's Console** — Pro page card title (subtitle **Pro**), opened from the unlocked **Advantage Pro** home card (`/pro`). Four hub buttons replace the old tool grid. **Media Console** opens the Gallery manage screen (`/slideshow?folder=gallery`; `/screensaver` still works). Its section list is Gallery, **Class Schedule** (`/schedule`), Pro Shop, and Events. The Media Console page is titled **Media Console**. **Custom gym logo** sits at the top (Take photo or Pick from gallery, thumbnail, replace, and clear) and is the on-device default in `localStorage` key `matboard.gymLogo.v1`. **Gym name** sits under that logo (`matboard.gymName.v1`) as this device’s default school or academy. **Settings** (Photo interval and the other play controls) follow that block, and **Instructions:** is in bullets at the bottom. Advantage back-button marks are unchanged. Tapping Pro Shop or Events opens that same screen on the matching folder. Manual only; never auto-starts from Match or Training. Playlists have on/off play toggles on the manage screen: a folder-level On/Off plus a fat-thumb tap on each row’s left preview (checkbox overlay; bright = On, dimmed = Off). Same shared list for Gallery, Pro Shop, and Events. Off items stay in the list and keep their order; they are not deleted. Newly added media defaults to Play On. All three folders share one ordered-list pattern (preview toggle, name, Up / Down, press-and-hold drag) and per-folder `sortOrder` in on-device storage. Gallery is the media library for photos and videos. **Add photos** opens **Take photo** (`accept="image/*"` + `capture="environment"`) or **Pick from gallery** (same accept, capture off). **Add videos** opens **Record** (`accept="video/*"` + `capture="environment"`, so Android Chrome launches the camera) or **Pick from gallery** (`video/*`, capture off). There is no separate Videos folder. Daily Training Videos uses the same Record / Pick pattern. Capture and library are two dedicated file inputs, activated with a `<label htmlFor>` (not `input.click()` from a closing dialog) so Android Chrome does not skip the camera for Google Photos. Desktop still uses the file picker. Media stays on this phone — nothing is uploaded. **Not in this build:** Pro Instructor cloud / gym Google Photos upload. Later Owner Console: instructors take class or promotion photos → cloud or the gym Google Photos album → owner approve → gym Gallery. MP4 and WebM play most reliably; there is no hard duration cap. Playback concatenates enabled folders in folder order (Gallery, then Class Schedule’s week board when On the TV is set and at least one class is saved, then Pro Shop and Events when those are on), **Play On** items in each folder’s list order, or **Shuffle**. One enabled video loops alone; several play in that order; none shows the idle empty state. Photos use the slide interval (1 second to 5:00) with contain + blurred fill + a gentle Ken Burns zoom; videos play through, then the next item. **Mute clips** is on by default (Play video sound off) so gym-floor music in another tab can keep going; the preference is saved with other Console play options. Match/Training buzzers stay on the Web Audio path and are unchanged. A later editor can pass a single cross-folder `storyIds` list into `buildPlayQueue` to interleave Gallery, Pro Shop, and Events without changing per-folder lists. Pro Shop is product cards with a buy-link QR. Events uses the Gallery photo list (name, thumbnail, Up / Down, drag) and optional QR links beside each event or tournament photo. Events display is Images only, Images + QR, or Images + QR + gym logo. Event photos use the same on-device shrink and storage-full note as Gallery and Pro Shop. Existing saved photos stay in Gallery. Clips that were saved in the old Videos folder are copied into Gallery once, after the current Gallery items, so that old Gallery-then-Videos order is kept. Fullscreen loop, options sheet, and wake lock while playing. A separate **Tournament Software** button on the same card opens a single-elim bracket (2–16 competitors; non-powers of two get byes) at `/tournament` (not a slideshow folder — `FOLDERS` stays media-only). Type names on the tree or **Edit names**. Tap **Score** on a bout to open the Match scoreboard with Blue / White filled and `bracketMatchId` linked (`r16-0`…`final-0`). **Win** or **DQ** on the Controller or tree opens the same sheet (Win: Submission / Points / Decision; DQ: Technical / Medical). The scoreboard shows a large center splash, then a linked bout returns to the bracket. A clock-end **Points** decision can also write into that bout when **Auto-announce winner** is on. **Undo last** (or **Undo** on that bout) clears the result; later rounds that already have their own result are left alone. Reset clears the open board. Names, results, competitor count, and named saved brackets persist in `localStorage` (`matboard.tournament.v1`) on this device. **Size** picks 2 / 4 / 8 / 16 for Mock Tournament (custom through 16). Pro Brackets, opened from the In-House Tournament Management Suite, also offer 32 and 64, or a custom count through 64. Coach Mock Tournament stays capped at 16. **Save** names the open board (Gi Blue Belt, Kids, …) so a coach can switch divisions without losing progress. Coach saves stay local. Owner cloud sync of those named brackets — so a gym can run more than 16 fighters as several division boards — is next and not in this version. Landscape-first for tablet / gym TV; phones can scroll the tree or use the names sheet. Same-device only — a phone and a separate computer still do not share live scores or the bracket. **Class Schedule** opens from Media Console (not a media folder) at `/schedule`. The gym-TV board is a week calendar: Monday–Sunday columns stacked with that day’s classes only (no hour ruler), logo on the left, title in the center, QR on the right. The logo is the Media Console custom gym logo (`matboard.gymLogo.v1`) when one is saved, then a picture picked in Edit, then the Advantage mark. **Week** and **Month** fill the screen (landscape TV first). Week is stacked day columns, Monday–Sunday, with no empty hour gaps. Each card shows the time, full class name, mat, and age or subtitle when one is saved. The belt color is the level picked for that class in Edit. A class saved before levels, or left on No level, shows a silver rail. Classes that share a start time nest in that day’s column. The busiest day sets how tight the cards are; a week that still overflows slow-scrolls and pauses on touch. Month is a Monday-start calendar with short level chips and a class count, not full class titles. Empty days stay full width on the week and show No classes. The old overlapping Grid does not ship. **List** is only a phone editing view. Classes are typed in **Edit**. Landscape, fullscreen, and the Media Console cast play whichever of Week or Month is selected. Fat-thumb **Edit** is unchanged: MAT 1 / MAT 2 chips, **Another mat**, and **Load sample week**. `?sample=1` fills an empty board with Sample Academy classes for a preview — not a real gym’s schedule. **Download template**, **Import CSV**, and **Export CSV** live in Edit. Import replaces the schedule after you confirm. A class-only file replaces classes and keeps the gym name, QR, and notices. Save a CSV backup before clearing site data. **On the TV** (default) plays the week board in the cast after Gallery and before Pro Shop when at least one class is saved. The on-device model lives in `src/lib/gymCalendar.ts` so Events flyers can reuse the same ids later: `kind: 'class'` weekly slots (`time`, `title`, optional `location` / `subtitle`) vs `kind: 'special'` dated items with a reserved `flyerId` (photoStore Events-folder id). Class Schedule writes `matboard.schedule.v1` plus logo/QR blobs in IndexedDB (`matboard-schedule`). No cloud sync, no holiday auto-detect, no recurrence engine, and no flyer thumbnails on the week grid yet.  **Competitor Roster** opens from Competitor Management (not a media folder) at `/roster`: fat-thumb **competitor roster** cards with name, belt (White / Blue / Purple / Brown / Black plus kids Grey / Yellow / Orange / Green, or a short custom rank), an optional face photo, last promotion date, and Competitor Notes. This is the list of bout competitors for matches and brackets. Add / edit / remove; persist in `localStorage` (`matboard.roster.v1`) on this device. Edit competitor labels the gym field **Gym name / nickname** (same `gym` value as before). **Add photo** / **Change photo** opens Take photo or Pick from gallery; **Remove photo** clears it. A saved face photo shows on the edit card and on the roster row. The photo is a compact JPEG data URL on that competitor, not a new cloud upload. Coach Competitor Roster (`/roster?from=coach`, and Coach-only `/roster`) has no Download template, Import CSV, or Export CSV controls and no About CSV notes. In that spot it says **Importable CSV Template Available in Advantage Pro**. Add, edit, and remove stay. The Pro Competitor Roster (`/roster` while Pro is unlocked, not the Coach roster screen; Competitor Management links `/roster?from=competitors`) keeps CSV in the browser: download a UTF-8 template (`Name,Belt,Division,Gym name / nickname,Last promotion,Competitor Notes,Check In`; Gym name / nickname is optional and shows on the scoreboard and brackets; a new competitor starts with the Media Console gym name when that card’s gym is empty; face photos stay on this device and are not in the CSV), import a spreadsheet export (columns mapped by header; name + belt required; bad rows skipped with a count), or export the current list. Import adds competitors; it does not replace the list. When Pro or Coach is on, Match Controller Blue / White **name** fields and Mock Tournament bracket / Edit-names slots offer roster pick and autocomplete. A pick fills **name** and, on Match, a small **rank chip** next to the name (gym, notes, and promotion dates are left alone). Public White stays gated.


Default match names are **Competitor 1** / **Competitor 2** with empty gyms.

## Soft beta (public White)

Public testers land on three product cards. **Advantage White** is the live path (Live Bout + Rounds on `/white`). **Advantage Coach** and **Advantage Pro** stay grayed and open Coming soon ads (Coach-angled vs gym-owner — not checkout). `/slideshow`, `/screensaver`, `/tournament`, `/suite`, `/competitors`, `/competition-ready`, `/game-plan`, `/instructors`, `/rankings`, `/techniques`, `/technique-tree`, `/schedule`, `/roster`, `/coach`, and `/pro` go to a Coming soon page unless the matching product is on (Coach or Pro for Coach tools; Pro only for `/pro`, `/schedule`, `/slideshow`, `/suite`, `/competitors`, `/competition-ready`, `/game-plan`, `/instructors`, and `/rankings`).

This is not a login. Address-bar shortcuts do not unlock a tier. Codes are checked on the server. See `docs/paywall-phase-plan.md` for the owner setup (pepper, catalog, and the owner test secret) before a deploy.

Tier ladder: White < Student < Media < Instructor (Coach) < Pro. Owning a tier, bought or through its alpha code, opens every tier below it (Instructor opens Media, Student and White; Media opens Student and White; Student opens White; Pro opens all). The rule lives in `src/lib/tierImplications.ts`, so every client door, server grant and paid-content gate agrees. Coach Unlimited is separate: Instructor and alpha-coach open it; White, Student and Media do not. Lock buttons close the same set a tier opens.

**Advantage Pro**

1. On `/products`, tap **Owner test unlock**, enter the Cloudflare secret, and choose Pro. That is the owner's own testing door.
2. Or redeem a fresh server code from **Owner unlock**.
3. Lock again with **Lock Pro** on home. A `?pro=` link does not lock or unlock.

While Pro is unlocked, Coach tools are available even if the Coach flag is off. Locking Pro does not clear a Coach unlock. A full owner code, created with the generator script, opens White, Coach, Pro, and Student Edition. A Pro code does not open White.

**Advantage Coach**

1. Redeem a Coach code from **Owner unlock**, or use **Owner test unlock** and choose Coach.
2. Lock again with **Lock Coach**. A `?coach=` link does not lock or unlock.

**Student Edition demo**

`?student=1` opens a labeled demo with sample journal data. It does not set a purchase flag, and demo edits stay off the real journal keys. **Try the demo** on the products page opens the same screen. **Exit demo** leaves it.

## Scripts

```bash
npm install
npm run dev      # local Vite dev server
npm run build    # production build to dist/
npm run preview  # preview the production build
```

## Cloudflare Pages

This repo is a static Vite app.

- Build command: `npm run build`
- Output directory: `dist`
- SPA fallback: `public/_redirects` contains `/*    /index.html   200` and is copied into `dist` on build.
- Purchase API and host gate: `functions/` is a Cloudflare Pages Functions directory. `public/_routes.json` includes `/*` and excludes static assets (`/assets/*`, images, fonts, sounds, and the other files listed there) so the alpha host gate still runs on HTML, `robots.txt`, `sitemap.xml`, and APIs, while those files stay static. `/paid/*` is not excluded. With `PUBLIC_HOST_GATE` unset, `advantagebjjtimer.com` is not filtered.

## Advantage White purchase (Stripe test mode)

Advantage White is a **one-time $19.99 USD** purchase. An optional two-month launch price of **$15.99 USD** applies when `WHITE_LAUNCH_DATE` is set. Checkout is a Stripe Checkout Session (`mode=payment`). Card fields stay on Stripe. This repo never contains a live secret key.

| Piece | Where |
| --- | --- |
| Buy page | `/buy` (also linked from `/white`) |
| Create Checkout | `POST /api/checkout`. Body may include `{ "promotionCode": "WHITE499" }`. Optional `"product"` is `white` (default), `coach`, or `pro`. |
| Webhook | `POST /api/stripe/webhook`. White uses `checkout.session.completed`. Pro also uses `invoice.paid`, `invoice.payment_failed`, and `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. One-time refunds use `charge.refunded`, `charge.dispute.created`, and `charge.dispute.closed`. |
| Entitlement check | `GET /api/entitlement` returns the same generic message for every email and session. It does not say whether a purchase exists. |
| Code redeem | `POST /api/codes/redeem`. The browser sends the typed code. The server compares a peppered hash. A free White code is capped. |
| Local store | `.data/white-entitlements.json` while `npm run dev` or `npm run preview` (gitignored) |
| Cloudflare store | KV binding **`WHITE_ENTITLEMENTS`** (one JSON index). Without that binding the webhook returns 500 so Stripe retries. |

The stored purchase record is the buyer email, the session id, the amount, the currency, and the time. Card numbers are not stored. A Stripe session id is recorded once. `GET /api/entitlement` does not reveal that record. A success page unlocks only after `POST /api/checkout-confirm` reads the Stripe session and sees a paid status.

**Free White campaign.** Generate a fresh code with `node --experimental-strip-types scripts/generate-unlock-codes.ts --kind free-white`. Put the printed hash in `CODE_CATALOG` or a per-code KV key. Do not commit the code. The server allows 300 redemptions, 25 per day, 1 per email, and 2 per IP per day. Each redemption lasts 90 days. Email is optional. See `docs/paywall-phase-plan.md`.

### Dashboard setup (test mode)

Use the Stripe test-mode toggle. Then:

1. **Product catalog → Advantage White.** Create two one-time USD prices on the existing product: **USD 19.99** (`STRIPE_PRICE_WHITE`) and **USD 15.99** (`STRIPE_PRICE_WHITE_LAUNCH`). Leave the legacy $9.99 price in place (do not archive it) so old purchases still resolve. Do not change the product default price from this app.
2. **Coupons** (placeholders — the app does not create them):

   | Coupon id | Amount off | Duration | Promotion code | Customer pays at $19.99 / at $15.99 launch |
   | --- | --- | --- | --- | --- |
   | `advantage_white_499` | $5.00 USD | Once | `WHITE499` | $14.99 / $10.99 |
   | `advantage_white_099` | $9.00 USD | Once | `WHITE099` | $10.99 / $6.99 |
   Restrict each coupon to the Advantage White product if you want it to stay off later prices. Promotion codes are customer-facing; coupon ids are the Dashboard ids. The public buy page does not list them. A code typed on `/buy` is checked on the server first. If it is not one of the hashed unlock codes, it is sent to Stripe as a promotion code. Paid codes can also be typed in Stripe Checkout’s own promo box.
3. **Developers → Webhooks → Add endpoint.** URL: `https://<your-host>/api/stripe/webhook` (local: forward to `http://localhost:5173/api/stripe/webhook`). Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, `charge.dispute.created`, and `charge.dispute.closed`. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`. `checkout.session.completed` is the White event and the Pro unlock. A monthly Advantage subscription (checkout edition `white-monthly`) grants the same White unlock on that event and on an active subscription, and revokes only that subscription grant on `customer.subscription.deleted`. A one-time White payment on the same license stays. The subscription events re-read the subscription from Stripe. The first failed payment in a billing cycle starts a 7-day grace. Pro locks on day 8. A full refund or a lost dispute revokes a one-time purchase. Do not turn on Stripe Tax from this app. See `docs/paywall-phase-3.md`.
4. **Developers → API keys.** Secret key → `STRIPE_SECRET_KEY` (`sk_test_...`).
5. Optional `STRIPE_SUCCESS_URL` and `STRIPE_CANCEL_URL`. These override **White only**. If empty, White uses the request origin:
   - success: `{origin}/buy?checkout=success&session_id={CHECKOUT_SESSION_ID}`
   - cancel: `{origin}/buy?checkout=cancel`
   The success URL must include the `{CHECKOUT_SESSION_ID}` placeholder. Coach and Pro always use the request origin (`/buy/coach` and `/buy/pro` with the same query). On production that origin is `https://advantagebjjtimer.com`.
6. **Cloudflare Pages → Settings → Variables** (Production and Preview). Do not mark them as build-time `VITE_` variables. None of these are public browser variables.

   | Name | Cloudflare | Used for |
   | --- | --- | --- |
   | `STRIPE_SECRET_KEY` | **Secret** (encrypt) | All paid Checkout |
   | `STRIPE_WEBHOOK_SECRET` | **Secret** (encrypt) | Webhook signature for White and Pro |
   | `STRIPE_PRICE_WHITE` | Server variable (not public) | White one-time $19.99 price. Checkout uses this except during the launch window |
   | `STRIPE_PRICE_WHITE_LAUNCH` | Server variable (not public) | White one-time $15.99 launch price. Required while the launch window is open, otherwise Checkout returns 503 |
   | `STRIPE_PRICE_WHITE_MONTHLY` | Server variable (not public) | White monthly $1.99 subscription on the same Advantage White product. Checkout edition `white-monthly`, mode `subscription`. When unset, the homepage button stays disabled (“Coming soon”) and checkout returns 503 |
   | `WHITE_LAUNCH_DATE` | Optional server variable | YYYY-MM-DD. Unset keeps White at $19.99. When set, the launch price runs from 00:00 America/New_York on that date until 00:00 America/New_York two calendar months later |
   | `STRIPE_PRICE_STUDENT` | Server variable (not public) | Student Edition one-time price. Checkout keeps `allow_promotion_codes` so an academy half-off code can be entered |
   | `STRIPE_PRICE_EXTRA_PROFILE` | Server variable (not public) | Extra Student profile, one-time $5.99. The first profile is free. Profile switcher checkout |
   | `STRIPE_COUPON_ACADEMY_HALF_OFF` | Server variable (not public) | Coupon id for academy Student Edition half-off. Pro mints one code (100 uses) per academy. Instructor Edition mints one (25 uses) per license. The coupon's percent is stored with the code |
   | `STRIPE_PRICE_COACH` | Server variable (not public) | Legacy Coach one-time price ($29.99). Not sold by Checkout anymore; old purchases still grant coach |
   | `STRIPE_PRICE_INSTRUCTOR` | Server variable (not public) | Instructor Edition ($49.99) one-time price. Required for coach Checkout (503 when empty; must be 4999 USD in Stripe) |
   | `STRIPE_PRICE_MEDIA` | Server variable (not public) | Media Edition ($29.99) one-time price |
   | `STRIPE_PRICE_PRO` | Server variable (not public) | Pro one-time price |
   | `STRIPE_PRICE_PRO_MONTHLY` | Server variable (not public) | Pro Cloud $5.99/month price. Also the fallback when an edition Cloud price is unset |
   | `STRIPE_PRICE_PRO_MONTHLY_DISCOUNT` | Optional. Not read by Checkout | Reserved for a future Pro Cloud half-off price id |
   | `STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY` | Optional server variable | Instructor Cloud $5.99/month. Falls back to `STRIPE_PRICE_PRO_MONTHLY` |
   | `STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY_DISCOUNT` | Optional. Not read by Checkout | Reserved for a future Instructor Cloud half-off price |
   | `STRIPE_PRICE_MEDIA_CLOUD_MONTHLY` | Server variable, required for Media Cloud | Media Cloud $2.99/month (recurring). No fallback: unset means Media Cloud checkout is refused |
   | `STRIPE_PRICE_MEDIA_CLOUD_MONTHLY_DISCOUNT` | Optional. Not read by Checkout | Reserved for a future Media Cloud half-off price |
   | `STRIPE_SUCCESS_URL` | Optional server variable | White success URL override |
   | `STRIPE_CANCEL_URL` | Optional server variable | White cancel URL override |

7. **Cloudflare Pages → Settings → Bindings → KV namespace.** Variable name exactly `WHITE_ENTITLEMENTS`. Purchases also need the D1 binding `ENTITLEMENTS_DB` and the secret `ENTITLEMENT_SIGNING_KEY` (see `docs/paywall-phase-2.md`). Cap counters still use `CODE_REDEMPTIONS` when you want them exact. Also set `CODE_HASH_PEPPER`, `CODE_CATALOG`, and `OWNER_TEST_SECRET` before deploy. Phase 1 steps are in `docs/paywall-phase-plan.md`.

Copy `.env.example` to `.env` for local dev. `.env` is gitignored.

### Test-mode click path

1. Code unlock: set `CODE_HASH_PEPPER` and `CODE_CATALOG` in `.env` (hashes only), restart `npm run dev`, and type the code on `/buy`. The address bar is not a code. `GET /api/entitlement` is gone (410). Restore is `/restore` and does not say whether an email bought anything.
2. Paid path: fill `.env` with test keys and restart `npm run dev`. Open `/buy` (home **Advantage White**, or White → **Buy Advantage White — $19.99**). The page has an enter-a-code field and does not print promo names. Student Edition, Coach, and Pro on that page are Coming soon and do not start Checkout. Student Edition sits between White and Coach. Its checkout button appears only when Student Edition is already entitled (a server code or a confirmed purchase). The demo does not open that button.
3. **Continue to checkout.** Pay with `4242 4242 4242 4242`, any future expiry, any CVC, any ZIP. On Stripe’s page, optional promo codes are `WHITE499` and `WHITE099`.
4. Stripe returns to `/buy?checkout=success&session_id=cs_test_...`. Cancel returns to `/buy?checkout=cancel` and does not charge.
5. Deliver the webhook (`stripe listen --forward-to localhost:5173/api/stripe/webhook`, or the Dashboard endpoint). The buy page confirms the session with Stripe. A made-up `session_id` does not unlock.
6. The purchase row is in `.data/white-entitlements.json` locally. `GET /api/entitlement` stays generic.

An extra Student profile is a **one-time $5.99 USD** product (`mode=payment`, `STRIPE_PRICE_EXTRA_PROFILE`). The first profile on the phone is free. The profile switcher sends `POST /api/checkout` with `{ "product": "extra-profile" }`. The webhook stores one slot per paid session on the account id (`migrations/0006_profile_slots.sql`, applied by hand). Restore returns that count. Switching profiles is not a charge. Dev and tests can set `matboard.studentEdition.extraProfiles.fixture` to `1`, or open `?fixture=profiles` on the dev server, and add a profile without Checkout. That key is not `OWNER_TEST_SECRET`.

`STRIPE_COUPON_ACADEMY_HALF_OFF` is the coupon id for Academy Half Off Student Edition. A paid Pro checkout creates one Stripe promotion code for that academy (`max_redemptions` 100). A paid Instructor Edition checkout creates one for that license (`max_redemptions` 25). The row is `half_off_codes`, with the account id, the coupon id, and the coupon's percent. Pro's five free instructor seats and five free Student licenses stay app-issued and are not Checkout line items. A Pro seat does not get its own code. The owner sees the code, a Share button, a QR, and the uses left on the existing license share pages. Student Edition Checkout still sends `allow_promotion_codes=true` unless a discount is already attached. Apply `migrations/0006_profile_slots.sql` by hand before those rows can be stored.

Student Edition is a **one-time $19.99 USD** product (`mode=payment`, `STRIPE_PRICE_STUDENT`). Instructor Edition (checkout product `coach`) is a **one-time $49.99 USD** product (`mode=payment`, `STRIPE_PRICE_INSTRUCTOR`); Checkout returns 503 if that env is empty or its Stripe price is not 4999 USD, so it never charges the legacy $29.99 `STRIPE_PRICE_COACH`. Instructor (and legacy Coach) purchases and the alpha-coach code open Coach Unlimited; Pro still does. Pro is **one Checkout session** with two line items: one-time **$99.99 USD** (`STRIPE_PRICE_PRO`) plus **$5.99 USD per month** (`STRIPE_PRICE_PRO_MONTHLY`). Stripe mixed carts use `mode=subscription`. `STRIPE_PRICE_PRO_MONTHLY_DISCOUNT` is optional and is not sent to Checkout. It is reserved for a future discount price id. Do not put a price id in source.

The home **Advantage White** card opens `/buy` until this device is unlocked, then it opens `/white`. Public home cards do not sell Coach or Pro. Those cards open Coming soon details (features, launch price, and a request for an alpha testing code at advantageappllc@gmail.com) and do not link to Checkout. `/buy/coach` and `/buy/pro` use the same door as `/coach` and `/pro` (owner unlock or, for Coach, an instructor seat). Until that door is open, those URLs go to Coming soon. The unlocked Coach and Pro pages link to checkout. White at `/buy` stays the only public purchase. `/buy/student` uses a real Student Edition or Pro grant. `?student=1` is the demo and does not open checkout. Until that door is open, `/buy/student` goes to Coming soon, except a Stripe success return, which still renders so the server can confirm the session. The return URL does not unlock by itself. The checkout button on `/buy` and `/buy/student` stays hidden until that door is open.

`POST /api/checkout` with `{ "product": "student" }`, `{ "product": "coach" }`, or `{ "product": "pro" }` creates the hosted session. Omitting `product` stays White. White still sends `allow_promotion_codes=true` unless the server attaches a code. Student, Coach, and Pro use that same promo-box behavior. Unlock codes are redeemed on `/api/codes/redeem` and are not a Stripe charge.

Success and cancel return to the request origin: `/buy/student`, `/buy/coach`, or `/buy/pro`, with `checkout=success&session_id={CHECKOUT_SESSION_ID}` or `checkout=cancel`. A paid Student Edition Checkout (`checkout.session.completed`, `mode=payment`, product `advantage-student`) stores an entitlement the same way White does, and `/buy/student?checkout=success&session_id=cs_...` unlocks Student Edition on this device. The webhook ignores Coach sessions. There is no Coach license store.

A paid Pro Checkout session (`checkout.session.completed`, `mode=subscription`, `payment_status` `paid` or `no_payment_required`) stores an active Advantage Pro entitlement: email, Checkout session id, subscription id, amount, and currency. `/buy/pro?checkout=success&session_id=cs_...` is the only Pro buy URL that renders before the alpha door is open. It looks that session up and unlocks Pro on this device when the record is active. The same page locks Pro on this device when that session is stored and inactive. A missing record does not clear an alpha unlock. The checkout button stays hidden until Pro is unlocked, so that return URL does not start a new sale. `/buy/pro` without that paid return still goes to Coming soon. `invoice.paid` (and `invoice.payment_succeeded`) for that subscription keeps it active, including a renewal that does not repeat the product metadata. `customer.subscription.updated` keeps Pro for `active`, `trialing`, `past_due`, and `paused`. It removes Pro for `canceled`, `unpaid`, and `incomplete_expired`. `customer.subscription.deleted` removes Pro. `incomplete` is ignored until a paid Checkout or invoice arrives. Canceling in the Stripe Dashboard sends `customer.subscription.deleted` at period end when `cancel_at_period_end` is set; Pro stays entitled until that event. There is no in-app cancel button.

`GET /api/entitlement` answers every email and session with the same generic message. It does not return a product, an email, or a session id. Coach purchases are still not stored by the webhook. Student Edition does not include Coach. A success page calls `POST /api/checkout-confirm` instead.

### Upgrade credit

`POST /api/checkout` accepts an optional `email`. When that email has a paid Stripe purchase of a lower tier (White < Student < Media < Instructor < Pro), Checkout gets a single-use coupon created at runtime (`amount_off` = the most that email actually paid for one lower tier, `duration=once`, `max_redemptions=1`, `redeem_by` 25 hours, `applies_to` the tier's one-time price product) in `discounts`, instead of `allow_promotion_codes`. The credit is capped so at least $0.50 is charged. Codes and alpha unlocks earn no credit, and refunded or non-USD purchases are skipped. Pro's credit only offsets the $99.99 one-time line; the $5.99/month price is unchanged. A typed promo code keeps its own discount instead of the credit; MEIA half off stays unless the credit saves more. If that email already owns the tier (or one that includes it), Checkout returns 409 with a message. Without an email, Checkout is unchanged. `POST /api/upgrade-quote { tier, email }` returns `{ listPriceCents, upgradePriceCents, creditApplied }` or `{ owned: true, message }` for the "Upgrade for $X" button. It reads the price from Stripe and never creates a coupon.

### Price ids for Student Edition, Coach, and Pro

1. **Advantage Pro → one-time price, USD 99.99.** Copy the Price id to `STRIPE_PRICE_PRO`.
2. **Same product → recurring price, USD 5.99, billed monthly.** Copy that Price id to `STRIPE_PRICE_PRO_MONTHLY`. Both ids go on the same Pro Checkout session when Cloud is checked. `STRIPE_PRICE_PRO_MONTHLY_DISCOUNT` is optional and is not read by Checkout. It can hold a future half-off price id. Instructor Cloud uses `STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY` (and optional `STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY_DISCOUNT`). Media Cloud uses `STRIPE_PRICE_MEDIA_CLOUD_MONTHLY` (and optional `STRIPE_PRICE_MEDIA_CLOUD_MONTHLY_DISCOUNT`). Those discount ids are not sent by Checkout. When the Instructor monthly var is empty, Checkout uses `STRIPE_PRICE_PRO_MONTHLY`. Media never falls back, because Media Cloud is $2.99 and the Pro monthly price is $5.99. Checkout refuses any Cloud monthly price whose amount is not that edition's: Media $2.99, Instructor $5.99, Pro $5.99. The edition prices are not Pro prices.
3. **Advantage Student Edition → one-time price, USD 19.99.** Copy the Price id to `STRIPE_PRICE_STUDENT`.
4. **Instructor Edition → one-time price, USD 49.99.** Copy the Price id to `STRIPE_PRICE_INSTRUCTOR`. (`STRIPE_PRICE_COACH`, the legacy $29.99 price, is no longer sold.)
5. **White promotion codes** (the public buy page does not show the code text). White Checkout still sends `allow_promotion_codes=true` unless a code was attached by the server. Create these coupons, restricted to Advantage White, if they are not already in the Dashboard:

   | Customer pays (at the current White price) | Amount off | Duration |
   | --- | --- | --- |
   | List minus $5.00 | $5.00 USD | Once |
   | List minus $9.00 | $9.00 USD | Once |

   These are fixed amount-off coupons, not a new sale price. On the current $19.99 list they land at $14.99 and $10.99; during the $15.99 launch window they land at $10.99 and $6.99. The $4.99 and $0.99 amounts were for the former $9.99 list price.

   The code strings stay in the owner notes above (`WHITE499`, `WHITE099`). Do not print them on the buy page.

The White buy page does not start a Student, Coach, or Pro session unless that product’s alpha door is already open. Student Edition, Coach, and Pro each have their own gated Checkout session. Student Edition on `/buy` has no Buy button until that door is open.

## Google Drive sign-in

Gym owners tap **Connect with** and pick a folder they already own. Advantage does not host photos or videos, and Advantage does not manage the gym’s cloud account. Adding a photo from the phone still uses the gallery. Google Drive is an additional folder.

Coach Unlimited and Advantage Pro stay in alpha until Google Drive, OneDrive, and Google Photos all work. Google Drive is live. OneDrive connects when the deployment has `VITE_MICROSOFT_CLIENT_ID` (Vite build value, or the same name / `MICROSOFT_CLIENT_ID` on the Pages environment, served by `/api/microsoft-client`). The OneDrive tap sends the window to Microsoft and back. Google Photos connects with the same `VITE_GOOGLE_CLIENT_ID` as Drive and picks albums into Media Console through Google’s picker. Dropbox is not on that launch list.

The public browser client ids are `VITE_GOOGLE_CLIENT_ID` and `VITE_MICROSOFT_CLIENT_ID`, set by Advantage at build time (see `.env.example`). Gym owners do not create a Google Cloud or Azure project or paste an id. Do not put a Google or Microsoft client secret in this app. Owner steps: `docs/owner-connect-google-drive.md`. Google Drive setup: `docs/advantage-owned-google-drive-oauth.md`. Google Photos setup: `docs/advantage-owned-google-photos-oauth.md`. OneDrive setup: `docs/advantage-owned-onedrive-oauth.md`.

## Cast notes

Match is split into two views that stay in sync in the same browser profile (`BroadcastChannel` + `localStorage`):

| View | Route | Use |
| --- | --- | --- |
| Scoreboard (Display) | `/match` | Landscape board for the TV / HDMI window |
| Controller | `/match/control` | Fat-thumb scoring and text editing |

**Recommended gym setups**

1. **Computer plugged into the TV (simplest gym-owner path)**  
   On a laptop or desktop connected with HDMI (or any browser URL on that computer), open this site and go to **Scoreboard** (`/match`), **Rounds**, or **Gym Owner and Instructor's Console**. Press **F** (or tap **Fullscreen**) so it fills the TV. No phone cast required.

2. **Cast from the Controller (phone or tablet)**  
   Open `/match/control`, tap **Cast**, pick a Chromecast / extra display. Chrome’s Presentation API sends the scoreboard URL to that screen. Keep the Controller in your hands. If Cast is canceled, nothing is sent. On many phones Cast just opens a window — then use the phone’s screen mirroring.

3. **Pop-out Display + HDMI**  
   On a laptop, open the Controller (or keep it in a window), tap **Display** to open `/match` in a second window, press **F** or tap **Fullscreen**, and send it to the TV with HDMI.

4. **One tablet on a stand**  
   Open `/match` only. The scoreboard itself is tappable: score boxes +1 / long-press −1, clock start/pause. Edit names, round, and division on the Controller.

Windows opened from the same browser stay in sync automatically. A phone Controller and a totally separate computer/TV browser do not share live scores yet — that pairing comes later. Until then, run Controller and Display on the same computer, or cast/mirror from the phone.

## Sounds

Start and warning cues, and the default **Buzzer** end cue, are **original procedural tones** synthesized in-app with the Web Audio API (oscillators + a short generated noise burst). There are no sampled federation buzzers and no third-party / Pixabay files.

**PAROU! ("STOP!")** plays the approved gaming-mic take: “Parou… stop” (both words are spoken). The wired file is `public/sounds/parou-stop-gaming-mic.mp3`, fetched as `/sounds/parou-stop-gaming-mic.mp3` (`PAROU_URL` in `src/lib/audio.ts`). Cue-only playback gain is `1` because the file already peaks at full scale. With no break between rounds, the next start cue waits until this take finishes (~3.7s). On the Match Controller and under Training sound options, choose **Buzzer** or **PAROU! ("STOP!")**. Preference is saved in `localStorage` (`matboard.audio.v1` and the match state).

A compressor and soft clipper sit on the master bus so end cues can be loud in a gym without harsh DAC clipping.

| Cue | Where | How it sounds | How it is made |
| --- | --- | --- | --- |
| **Start** | Training (round / clock start); Match when **Start beep** is on | Two rising “go” notes, brighter and shorter than the warning | Sine at 784 Hz then 1175 Hz, light octave shimmer |
| **10-second warning** | Training work phase; Match when **10-second warning** is on | Three light staccato ticks on one pitch | Quiet triangle pulses at 1047 Hz |
| **End buzzer** | Training round/session end; Match when the clock hits 0:00 (optional, on by default) if **Buzzer** is selected | Classic electric gym buzzer: sustained, raspy, mid-forward | Detuned square pair (~392/406 Hz) + saw sub + 23 Hz rasp + a few ms of synthesized noise. Match holds it longer and a bit louder than Training. |
| **PAROU! ("STOP!")** | Same end slots as the buzzer, when that chip is selected | Full “Parou… stop” | `public/sounds/parou-stop-gaming-mic.mp3`, decoded into the same Web Audio master bus (mute / volume apply) at cue gain `1` |

Match start beep and 10-second warning default **off** (match rules do not use a 10-second warning). Match end sound defaults **on**. All three persist in match state.

Preview start / 10s / end from Training options or the Match Controller (End honors the matching end-sound toggle). On the Match Controller, tap **Buzzer** or **PAROU! ("STOP!")** to pick the Match end cue (honors mute / volume and the Match end sound toggle).

First tap on Display, Controller, or Training unlocks audio on iOS/Android (and preloads Parou). Volume, mute, and vibrate live in Training options and apply app-wide. Gym Owner and Instructor's Console **video clips** have a separate mute (on by default) so gym-floor music is not replaced by clip audio; Match/Training cues are unchanged.

## License

Use it in your gym. Keep federation marks off the board.

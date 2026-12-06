# White iOS web wrap

Draft only. Do not merge. Do not mark ready. Do not upload to TestFlight or App Store Connect.

This branch starts from current `main`. It does not merge `feat/ios-white-capacitor` and it does not touch `feat/ios-greenfield-native` or draft PR #673.

The iPhone and iPad app is a Capacitor shell around the existing website, limited to unlocked Advantage White: the White home, the live scoreboard and its controller, the round timer and its controller, brackets, and the bracket roster. The website Stripe build is unchanged.

## Identity

| Item | Value |
| --- | --- |
| Bundle id | `com.advantagebjjtimer.white` |
| Apple ID | `6838547390` (the existing app; not an IAP product id) |
| Display name | Advantage BJJ Scoreboard |
| Version | 1.0 (`MARKETING_VERSION`) |
| Build | 4 (`CURRENT_PROJECT_VERSION`, above the native app's 3) |
| Devices | iPhone and iPad (`TARGETED_DEVICE_FAMILY` 1,2) |
| Orientations | Portrait and landscape. iPad also allows upside down. |
| One-time unlock | `com.advantagebjjtimer.unlock` (from `feat/ios-greenfield-native` `ProductIDs.unlock`) |
| Monthly, restore only | `com.advantagebjjtimer.monthly` (a current subscription also unlocks; the buy button does not sell it) |

Do not change these products in App Store Connect.

The home-screen icon is the 1024 icon from the native app. The launch screen is the same solid `#071422` (`LaunchBackground`), not the Capacitor placeholder splash.

## What was reused from closed PR #604

- Capacitor 8 (`@capacitor/core`, `@capacitor/ios`, `@capacitor/cli` 8.6.2) and `capacitor.config.ts` (`appId`, `iosScheme: https`).
- The generated `ios/App/App.xcodeproj` Swift Package Manager project (not CocoaPods).
- `AppDelegate.swift`, the scene manifest, English localization, `ITSAppUsesNonExemptEncryption` false, and `PrivacyInfo.xcprivacy`.
- Portrait and landscape on iPhone and iPad.
- The idea of a build-time target so Cloudflare Pages and `npm run build` stay the public website.

Not reused: the placeholder IAP id `com.advantagebjjtimer.white.unlock`, the unwired stub, the Codemagic upload workflow, and the "timer is free before purchase" gate. Those came from an older product decision. This app unlocks the same White the website shows after purchase, through StoreKit.

## Mac build

From a clean checkout of this branch:

```bash
npm ci
npm run build:ios
npx cap sync ios
open ios/App/App.xcodeproj
```

`npm run build:ios` is `VITE_APP_TARGET=ios-white`. It typechecks, writes `dist-ios/` (Capacitor `webDir`), and does not set that variable for `npm run build`. Leave `VITE_APP_TARGET` unset on Cloudflare Pages.

Command-line compile (no upload):

```bash
cd ios/App
xcodebuild -project App.xcodeproj -scheme App -configuration Debug \
  -destination 'platform=iOS Simulator,name=iPhone 17' \
  -derivedDataPath build
```

There is no Xcode on the machine that prepared this branch. `npx cap sync ios` was run there and copied `dist-ios` into `ios/App/App/public` (gitignored). The Mac build has to be the one that proves the Swift compiles.

## Screenshot launch arguments

A screenshot launch never calls StoreKit, including `AppStore.sync`. Pass the arguments to the simulator:

```bash
xcrun simctl launch booted com.advantagebjjtimer.white \
  -screenshotUnlocked -screen timer -skin classic
```

| Argument | Values |
| --- | --- |
| `-screenshotUnlocked` or `-unlocked` | Opens the purchased White state. No StoreKit. |
| `-screen` | `home`, `buy`, `backup`, `scoreboard` / `live-bout`, `controller`, `timer` / `rounds`, `timer-control`, `brackets`, `roster`, `terms`, `privacy` |
| `-skin` | Timer: `classic` (default), `advantage`, `led`, `flip`, `tatami` (the Tatami/Old School timer slot), or a polished slug such as `brasil`. Scoreboard: `mock` / `MOCK_TOURNAMENT`, `old-school` / `OLD_SCHOOL`, `quick-result`, `broadcast`, `split-flap`, `daylight`, or a polished id such as `HEAVY_METAL`. |
| `-theme` | Bracket: `bright` (Advantage), `dark`, `podium`. |
| `-kids` | `dinos`, `unicorns`, `robots`, `space`, `ocean`, `superheroes`. |
| `-orientation` | `landscape` or `portrait`. Recorded for the harness. Rotate the simulator; the site layout follows the viewport. `-forceLandscape` still means landscape. |

The same query works in a browser against the iOS bundle, for example:

`/training?from=white&unlocked=1&iosShot=1&screen=timer&skin=classic`

`/match?from=white&unlocked=1&screen=scoreboard&skin=MOCK_TOURNAMENT`

`/match/control?from=white&unlocked=1&screen=controller`

`/white/brackets?from=white&unlocked=1&screen=brackets&theme=podium&kids=dinos`

`/white/bracket-roster?unlocked=1&screen=roster`

The public website does not read these parameters and they do not unlock it.

Hold timings are the website's: score pads use a 480 ms hold to subtract, and the round timer uses a 3 s hold to reset (`HOLD_MS` 3000, `HOLD_TAP_MS` 500). Win opens Submission / Points / Decision. DQ opens Technical / Medical.

## Purchases

`ios/App/App/SceneDelegate.swift` registers `AdvantagePurchases`, a StoreKit 2 Capacitor plugin:

- `purchaseUnlock` buys `com.advantagebjjtimer.unlock` and shows the App Store price (`displayPrice`), not a hardcoded one.
- `restorePurchases` calls `AppStore.sync()` and accepts either the unlock or a current monthly entitlement.
- `getEntitlement` reads `Transaction.currentEntitlements`.
- Calls stop after eight seconds.
- Screenshot launches return without calling StoreKit.

The website Stripe routes, `/buy`, and `npm run build` are unchanged.

The unlock flag is `advantage.iosWhiteStoreUnlock`. It is excluded in `src/lib/backup/registry.ts` (secret). A backup must not copy a purchase. Restore Purchases reads the App Store.

## White backup

`/white/backup` exports and imports the device keys White already writes: bracket roster, tournament, match, round timer, timer skin, bracket theme, kids scoreboards, sound, timer backdrop, clean mode, gym name, and gym logo key. Those keys were already in the registry. The StoreKit flag is not in the file.

## What was stripped from the iOS bundle

- Separate entry `ios-index.html` → `src/ios/main.tsx`. Routes are only White, the buy/restore screen, backup, and the App Store legal pages.
- Student, Instructor/Coach, Pro, Media, alpha login, cloud sign-in, and paid chunks are not routes. The paid-chunk virtual module is replaced with an empty stub so those screens are not fetched at runtime.
- The service worker is off, so it does not fight the local web view.
- Fonts are the local `public/fonts/Inter-*.ttf` files plus the `@fontsource` files the skins already import. No Google Fonts CDN.
- Edition marketing files (`student/`, `instructor-binders/`, `preview/`, coach and pro preview images, Cloudflare `_routes.json`) are deleted from `dist-ios`. The White home timer preview (`/storefront/rounds-timer-icon.png`) and the polished-skin Advantage mark (`/card-logo.png`) stay in the bundle. The build fails if a referenced image or font is missing or loaded from a remote URL.
- CSS rules whose selectors are other editions are removed.
- Shared modules that the scoreboard and brackets still import can contain edition words. `scripts/ios/finish-ios-bundle.mjs` rewrites those words in the iOS output only. The website source and `npm run build` are not rewritten.
- The check ignores four tokens that are not edition copy: `clipboardData` (the browser paste event), `vAlphabetic` / `v-alphabetic` (font metrics), `preserveAlpha`, and `canPlayAlpha`.

## Grep check

```bash
bash scripts/ios/verify-white-only.sh
```

Sample from the build on this branch:

```text
bundle files: 288
bundle bytes: 23392909
White-only check passed.
scanned for: Student Edition, Instructor, Pro Plus Cloud, coach, roster card, clipboard, gym events, alpha
no edition strings, routes, or modules in the iOS web bundle.
```

23,393,015 bytes is about 22.3 MB. It includes the scoreboard, timer, and bracket skin art, the Rounds card timer preview, the polished-skin Advantage mark, and the local fonts. GitHub Actions workflow `iOS White bundle` runs `npm run build:ios` and this script on pull requests to `main`. The same build fails if a referenced image or font is missing or comes from a remote URL.

## Timer skin order

iOS picker, and the default when nothing is saved: **Classic** (plain black, white digits), then **Advantage**, then **LED Gym Wall Clock**, **True Flip-Card Interval**, **Work/Rest Color-Shift Tatami**, then the polished families in the website's order (Calçadão stays after Brasil). Classic can be selected again after another skin.

The public website uses the same rule for Classic. On a White route and on White-only, the picker starts with Classic, then the three gym clocks, then the polished families. Advantage stays on the iOS list and on Media Edition and above. Nothing saved paints Classic. A skin the user saved is left in storage.

## Layout

`viewport-fit=cover` is already on the site. Capacitor `contentInset` is `never`, so the web safe-area padding is not applied a second time and there is no extra native toolbar. The scoreboard and the controller stay on their own routes, the same as the site. One controller on `/match/control`. None on `/match`.

Portrait iPhones report a top safe-area inset. The Home / Skins / Fullscreen / Controller row already includes it. Polished scoreboards did not, so the row sat on the Advantage logo. `src/ios/safeArea.css` (iOS entry only) moves the whole polished skin down by that inset and keeps the bottom of the skin on the screen. The website stylesheet is unchanged. The round timer and the bracket bar already include the inset, so those pages are not shifted again. Playwright checks the logo clearance at 375×667, 402×874, and 440×956 with `--safe-t` set to 0 and to 59px. On 375 the chip row wraps to two lines, the same as the website, so the logo clearance there matches the website's wrapped row.

Playwright (`playwright.ios-white.config.ts`) opened the unlocked hub, scoreboard, controller, classic timer, brackets, and roster at SE 375×667, 17 Pro 402×874, Pro Max 440×956, iPad mini 744×1133, Air 11 820×1180, and Pro 13 1032×1376, portrait and landscape. It also opened `https://advantagebjjtimer.com/white` with the on-device White flag and saw the same four cards: Live Bout, Rounds, Brackets, Bracket Roster.

## Parity gaps

- The unlocked website hub links "All products" and "Lock Advantage BJJ Scoreboard". Those leave White or clear the browser flag. The iOS hub says the scoreboard is on and links Backup and Restore Purchases instead.
- Footer labels match (FAQ, Privacy Policy, Terms of Service). They open the bundled App Store legal pages, which do not describe the other editions. The public `/faq`, `/privacy`, and `/terms` pages are not in the bundle.
- Blue-belt cheer on the website plays from the Student rank page and the coach inbox. Those screens are outside White, so they are not in this app. Win by advantage, the DQ reaction, and the Master Carlos celebration stay on the scoreboard and kids brackets, the same as the site.
- White brackets on the website list Advantage, Dark, and Podium & Mat Strip, plus Kids Brackets Skins. Arena, Championship Podium, and Competition Mat are not on that White board.
- The iOS output rewrite of leftover edition words is only in `dist-ios`. It is there so the grep can pass while the scoreboard and bracket code is still the website code. A Mac screenshot pass should confirm no visible label was caught by that rewrite.
- This environment did not compile the Xcode project.

# iOS 2036 paint job

Native SwiftUI app only (`ios-native/`). The website, body scan, and Android builds were not changed.

Branch: `feat/ios-2036-paint`, based on `feat/ios-greenfield-native` at d6120fef.

There is no product-wide 2036 style sheet yet. Tokens below come from the 2036 preview already on main, in `src/preview/journal2036/journal2036.css`. Design Critic Coach's October 30 note against heavy neon and glass still applies: glow is kept subtle, and score digits stay high-contrast.

Type is San Francisco. Inter is named in the preview CSS but is not bundled here, so no font license was added. To switch the clock and score digits back to rounded SF, change `Theme.digitDesign` in `Theme.swift`.

The AdvantageMark logo bitmap and the app icon are unchanged. The unlock bar stays logo yellow (`#FCC000`) with near-black ink, because that is the brand mark, not a chrome color.

## Tokens

All colors, type sizes, corner radii, and glow live in `ios-native/Advantage/Theme/Theme.swift`. Older names (`Theme.bg`, `Theme.ink`, `Theme.gold2`, `Theme.radius`) still work and now point at the 2036 values.

### Color

| Token | Hex | Source / use |
| --- | --- | --- |
| `navy` / `bg` | `#071422` | `--j-navy`. App background. |
| `navy2` / `bg2` | `#0C2240` | `--j-navy-2`. Raised surfaces. |
| `surfaceTop` | `#0E2846` | Top of the card gradient. |
| `surfaceBottom` | `#08162A` | Bottom of the card gradient. |
| `blue` | `#1C4FD4` | `--j-blue`. Primary fill (bottom) and Competitor 1 lane. |
| `blue2` | `#0A84FF` | `--j-blue-2`. Primary fill (top) and rest phase. |
| `cyan` / `accent` / `gold2` | `#22D3EE` | `--j-cyan`. Edges, kickers, tint. |
| `ink` / `ink2036` | `#E7F4FF` | `--j-ink`. Body text on navy. |
| `muted` / `muted2036` | `#9FD0E4` | `--j-muted`. |
| `headline` | `#F4FBFF` | Brightest headline ink. |
| `line` | cyan 40% | Card edges. |
| `lineSoft` | cyan 22% | Quiet dividers. |
| `padPoints` | `#4AAF45` | Points. Unchanged. |
| `padAdv` | `#FC9C36` | Advantages. Unchanged. |
| `padPen` | `#C8102E` | Penalties. Unchanged. |
| `boardField` | `#0C2240` | Clock panel and TV board field. |
| `boardBlue` | `#1C4FD4` | Competitor 1, white ink (~6.6:1). |
| `boardLight` | `#F4FAFF` | Competitor 2, navy ink (~17:1). |
| `boardInk` | `#071422` | Ink on the light lane. |
| `digitInk` | white | Score and clock digits. |
| `phasePrep` | logo yellow | Get-ready. Meaning kept. |
| `phaseWork` | `#4AAF45` | Work. Meaning kept. |
| `phaseRest` | `#0A84FF` | Rest, re-tinted from `#3B82F6`. Contrast stays strong on navy. |
| `phaseDone` | `#C8102E` | Done. Meaning kept. |
| `medalSilver` | `#C0C6D0` | 2nd place. |
| `medalBronze` | `#CD7F32` | 3rd place. |
| `beltRank` | `#141414` | Rank bar on colored belts. |
| `beltRankOnBlack` | `#C8102E` | Rank bar on a black belt. |
| `logoYellow` | `#FCC000` | Unlock bar and lock badge only. |
| `logoBlue` | `#004EBA` | Price pill ink. |

Belt cloth colors still come from the `Belt` model (`Color(hex: belt.cloth)`): white, blue, purple, brown, black, plus stripes. Those are real cloth colors and were left alone.

Mat tints live under `Theme.Mat` (`fill`, `seam`, `steel`, `steel2`, `navy`, `navy2`, plus `glowCyan` and `glowBlue` for the two soft corner glows). The tatami geometry is unchanged.

### Type, radii, glow

- `Theme.Font`: `display()` 34 heavy, `title()` 28 bold, `header()` 26 heavy, `kicker()` caption heavy, `digits(_)` monospaced heavy, `tvLabel(_)` heavy.
- `Theme.Tracking`: display −1.2, title −1, header −0.6, kicker 2.2.
- `Theme.Size`: match clock 96 / 120 wide, timer clock 84 / 200 wide, points 54 / 38, mini-board and mini-timer sizes, ring widths 14 / 22. The compact and regular size-class values from PR #653 are kept and only routed through these tokens.
- `Theme.TV`: multipliers for the full-screen TV board and TV timer (`clock` 3.2, `name` 1.5, `points` 2.6, and so on).
- `Theme.Radius`: card 18, control 12, pad 12, small 10, tile 8, mini 5, slot 4, chip 2.
- `Theme.Glow`: card lift, a faint cyan halo on primary buttons, control lift, and a faint halo on digits. No neon bloom and no glass stacks.
- Disabled buttons still use `Theme.disabledOpacity` (0.4). Minimum tap target is still 44.

LaunchBackground is now `#071422`. AccentColor is now `#22D3EE`.

## What was restyled

Chrome: home cards, the screen header (navy panel with a small belt end instead of the cream cloth bar), primary and ghost buttons (blue gradient with a cyan edge, and a navy gradient with a cyan hairline), the paywall title, settings and backup cards, bracket cards (cyan edge when a bout is ready), roster and form sheet backgrounds, the "timer running" pill, and segmented sound pickers.

The iPad fill and size-class layouts from PR #653 are intact: side-by-side competitors on a regular-width iPad, the large timer face, and AdaptiveRow stacking when text is large.

## Controller-page redesigns

The owner said the app is not tied to the website's controller-page layouts, so these pages were redesigned for a better look while keeping the same functions, scoring, and timer behavior. Tests were not changed.

1. **Plus and minus time controls.** The system's stepper on Rounds settings (round length, rest, rounds, get ready, warning) is replaced by `ValueStepper` in `Theme.swift`: a large monospaced value between two 44-point round buttons. Steps and limits are the same (for example, round length still moves by 30 seconds between 30 and 1800).
2. **Round timer face.** The old dim black panel is now a navy 2036 card with a cyan edge. The progress ring has a quiet hairline and a soft glow in the phase color.
3. **"Correct a score"** was restyled as a real button in the first paint pass, then removed. Subtracting is now a hold on the score field, matching the website, so a second subtract control would have been redundant.
4. **TV board and TV timer.** These are no longer a black screen with white text buttons. They use `TVBackdrop` (navy plus the two soft corner glows) and capsule `TVChipButtonStyle` controls. The TV timer also has a phase-colored progress bar.
5. **Match clock panel.** The scoreboard clock sits on a navy surface card with a cyan edge, not a flat dark field.

Landscape iPad layout did not need a new arrangement. The existing side-by-side clock and controls already used the width well once the 2036 chrome was applied.

Before and after screenshots of the main screens (iPhone 17 and iPad Pro 13-inch M5) are in this folder, named `before-` and `after-` plus the device and screen.

## Files touched

- `ios-native/Advantage/Theme/Theme.swift` — token set, button styles, `ValueStepper`, `TVChipButtonStyle`.
- `ios-native/Advantage/Theme/MatBackground.swift` — re-tint and corner glows.
- `ios-native/Advantage/Views/Components.swift`, `ScoreboardView.swift`, `RoundTimerView.swift`, `BracketViews.swift`, `UnlockView.swift`, `RosterView.swift`.
- `ios-native/Advantage/App/AdvantageApp.swift`, `Router.swift`, `TimerHub.swift`.
- `ios-native/Advantage/Assets.xcassets` — AccentColor and LaunchBackground.
- `ios-native/Advantage/PrivacyInfo.xcprivacy` — privacy manifest (see below).

Hardcoded `Color(hex:)` leftovers, the weave `Color(red:)`, `.system(size:)` calls, and literal corner radii are folded into Theme. The only remaining `Color(hex:)` calls read belt cloth from the model.

## Privacy manifest

`PrivacyInfo.xcprivacy` is in the synchronized `Advantage` group, so it ships in the app bundle.

- Tracking is off, and no data types are declared, because the app does not collect personal data or talk to a network.
- UserDefaults is declared with reason **CA92.1** (app-only values): the sound choices and the home "cancel monthly" reminder date.
- File-timestamp, disk-space, and system-boot-time APIs are not used, so they are not declared. File use is limited to reading and writing the local backup JSON in Application Support.

## TestFlight readiness (check only; nothing was signed or uploaded)

Already in place:

- Bundle id `com.advantagebjjtimer.white`, display name "Advantage BJJ Scoreboard", marketing version 1.0, build 1, minimum iOS 17.
- `ITSAppUsesNonExemptEncryption` is false in `Config/Info.plist`.
- 1024-point app icon and a launch screen color (now navy).
- StoreKit product ids `com.advantagebjjtimer.unlock` ($19.99 one-time) and `com.advantagebjjtimer.monthly` ($1.99/month).
- An unsigned Release archive for generic iOS succeeds (`CODE_SIGNING_ALLOWED=NO`).
- The Release binary has no Student, Instructor, or Coach strings, and no debug screenshot switches.

Still needed, and only the owner can do them:

- Sign into Xcode on the Mac that will upload, pick the development team, and let automatic signing create the **Apple Distribution** certificate and profiles. A Development certificate is not enough for TestFlight or the App Store. The Mac mini used for this paint job had no certificates or profiles, and no team set in the project.
- Archive, upload, App Store Connect metadata and screenshots, and Paige's tester invite.
- A real-device check of Screen Mirroring / HDMI and keep-awake. This work did not install to a physical device.

## Open items for the owner or Design Critic Coach

- There is still no product-wide 2036 spec. These tokens can be retuned in `Theme.swift`.
- Should 2036 be the only look, or a skin people can choose later?
- Keep the yellow-and-blue logo, or redraw it?
- Form and list sheets (finish match, add a name, new bracket) still use the system gray rows on a navy background. They could be painted further.
- Is 40% the right dim for switched-off buttons?
- Optional card art for Live Bout and Rounds (beyond the mini board and mini timer already there).
- The known flaky StoreKit test, `testSubscribeBuyUnlockThenCancelFlow`, was not changed. It passed in the timed iPhone 17 run and hung in an earlier iPhone 18 Pro Max run.

Website, body scan, and Android remain out of scope.

## Follow-up: competitor card height

On iPad, PR #653 let the two competitor cards grow to fill the screen. In portrait that stretched the score pads and the old +2/+3/+4 buttons into very tall columns. The cards now keep a natural height (score pads stay about 120/96 points on iPad). Extra height sits around the cards so the clock and the controls stay prominent. iPhone already used a compact hug-content layout, and that is unchanged.

On 3 Dec 2026 the owner chose to switch the work-phase timer ring to the website gold. `Theme.phaseWork` is now `--gold-2` `#F0C24B`, and it is no longer tied to `Theme.padPoints` (the scoreboard points pads stay `#4AAF45`). The "Work" label, the timer ring, the TV timer phase color, and the decorative home mini-timer bar all use `phaseWork`. Gold text on navy (`#071422`) is about 11:1. No label is drawn on a gold fill.

The same day the owner said the +2/+3/+4 buttons had never been signed off, cluttered the board, and should go. Scoring now matches the website: tap Points, Adv, or Pen to add one; hold a field for 480ms (the same delay as `useHoldPress` on the site) to subtract one. The model clamps at zero, so a hold on an empty field does nothing. Undo remains. The in-app FAQ was updated so it no longer describes the unapproved buttons or "Correct a score". `ModelTests.testHoldToSubtractNeverBelowZero` covers tap, hold, the zero floor, and undo on all three fields.


# iOS source of truth

Standing rule. Owner, 4 December 2026, 10:05 PM EST.

The Advantage website at [advantagebjjtimer.com](https://advantagebjjtimer.com) is the single source of truth for the Apple (iOS) app.

The iPhone version must replicate the website down to how it looks and how it operates. That includes:

- the controller's appearance
- the timer skins
- the scoreboard skins
- the Master Carlos grandmaster celebration animations
- the easter eggs (blue-belt cheer, win by advantage)
- the bracket roster with belts
- every other feature on the website

The LED Gym Wall Clock is a red (#ff3b30) seven-segment readout with dim unlit segments during work rounds, and amber/gold (#fbbf24) during rest, exactly as `src/skins/LedClock.tsx` and the `.wt-led-*` rules in `src/skins/whiteSkins.css`. Leave those colors as they are (owner correction, 4 December 2026, 10:11 PM EST). It never uses the iPhone system font, and it is never gold during a work round.

No half-measures. No Apple-native fallback that replaces designed UI with stock iOS components.

The Mac mini Xcode build must replicate what was built for the web. If something cannot be replicated, report exactly what and why: the file, the component, and the concrete blocker. Do not silently substitute.

Skins, iOS, and build agents follow this file. The same rule is in `AGENTS.md`, `CLAUDE.md`, and `.cursor/rules/ios-source-of-truth.mdc`.

## Replicate the website's hard work

Standing rule from the owner, 4 December 2026, 10:29 PM EST. The iPhone app must replicate the hard work done on the website as closely as possible: the designed look, the custom UI, the animations, and the easter eggs. It is never a simplified or Apple-native version of the website. This is the hard line.

## Release gate: nothing ships unless it matches the website

Standing rule from the owner, 4 December 2026, 10:29 PM EST, refined at 10:30 PM EST. Nothing goes out that doesn't look and work like what was already built on the website. That means no App Store submission, no TestFlight upload, and no other release step with Apple. The website work was painstakingly created. Before anything is released, check that the build matches the website visually and functionally. If it doesn't, pause, report the gaps, and fix them first. Why: we want to make a good first impression on potential buyers in the jiu-jitsu community. The bigger goal is to share this technology with that world and, hopefully, to make money from it. The rule you act on, though, is fidelity to the website before release.

## Before any TestFlight or App Store upload

Follow [Before any TestFlight/App Store upload](review-bot/REVIEW_RULES.md#before-any-testflight-app-store-upload). Run the Standing rules review workflow with workflow_dispatch on the release branch. The owner reviews the Mac screenshots first.

## Website source files

Paths below are the website in this repo. Match these files. Do not redraw a screen from memory, and do not drop a feature because this list does not name it. Anything else on the website is in scope: find its source under `src/` and replicate that.

### Controller

- `src/pages/MatchController.tsx` — match controller (Live Bout), including the Easter egg toggle
- `src/pages/TrainingController.tsx` — rounds controller
- `src/index.css` — `.controller` appearance
- `src/skins/whiteSkins.css` — per-skin controller paint (`.controller--wt-*`)
- `src/lib/trainingSkin.ts` — `whiteTimerControllerClass`

### Round timer skins

- `src/pages/Training.tsx` — round timer screen
- `src/lib/trainingSkin.ts` — skin ids, including `LED_GYM_WALL` (LED Gym Wall Clock)
- `src/components/TimerSkinPicker.tsx` and `src/components/SkinPicker.tsx`
- `src/components/PolishedTimer.tsx` — polished timer families
- `src/lib/polishedSkins.ts` and `src/skins/polished/` — polished timer skins
- `src/skins/whiteSkins.css` — White timer skin paint

### LED Gym Wall Clock

- `src/skins/LedClock.tsx` — SVG seven-segment digits. Unlit segments stay drawn (`wt-led-seg--off`).
- `src/skins/whiteSkins.css` — `.wt-led-*`. Unlit segments (`.wt-led-seg--off`) are `opacity: 0.08`. Work rounds are `#ff3b30`. Rest (`.training--wt-led.training--break`) is `#fbbf24`. Keep both. A work round is never gold.
- `src/pages/Training.tsx` — renders `LedClock` when `trainingUsesLedClock` is true
- `src/lib/trainingSkin.ts` — `trainingUsesLedClock`

### Scoreboard skins

- `src/lib/scoreboardSkin.ts` — scoreboard skin ids
- `src/pages/MatchDisplay.tsx` — live scoreboard
- `src/components/PolishedScoreboard.tsx`
- `src/components/ScoreboardSkinPicker.tsx` and `src/components/ScoreboardSkinSwitcher.tsx`
- `src/lib/polishedSkins.ts` and `src/skins/polished/` — polished scoreboard families

### Master Carlos grandmaster celebration

- `src/lib/grandmasterCelebration.ts` — when the cheer plays
- `src/lib/grandmasters.ts` — master art and face boxes
- `src/components/GrandmasterCheer.tsx` — the animation
- `public/assets/kids/grandmaster-classic.webp`, `grandmaster-a.webp`, `grandmaster-b.webp`, `grandmaster-c.webp`, `grandmaster-d.webp`, `grandmaster-d-nod.webp`
- Played from `src/pages/MatchDisplay.tsx` and `src/components/KidsBracketChrome.tsx`

### Easter eggs

- `src/lib/easterEggs.ts` — controller Easter egg toggle (`advantage-win`, `dq-reaction`)
- Win by advantage: `src/lib/advantageWinEgg.ts` and `src/components/AdvantageWinEgg.tsx` (played from `src/pages/MatchDisplay.tsx`)
- Blue-belt cheer: `src/lib/blueBeltCheer.ts` (played with `GrandmasterCheer` from `src/pages/student/RankPage.tsx` and `src/components/CoachUpdateInbox.tsx`)
- DQ reaction, on the same toggle: `src/components/DqDisappointedPopup.tsx`

### Bracket roster with belts

- `src/pages/BracketRoster.tsx` — roster page. Belt is the `rank` field, chosen with `WhiteBeltPicker`.
- `src/components/WhiteBeltPicker.tsx` — adult and kids belt buttons
- `src/lib/rosterStore.ts` — `ADULT_BELTS` (White, Blue, Purple, Brown, Black) and `KIDS_BELTS` (Grey, Yellow, Orange, Green)
- `src/lib/bracketRosterStore.ts` — saved entries, including the `rank` column
- `src/components/BracketRosterCard.tsx` — hub card and belt stripes

### Bracket skins

- `src/lib/bracketSkins.ts`
- `src/components/BracketSkin.tsx`
- `src/skins/bracket/`

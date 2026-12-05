# Standing rules review

Instructions for a human reviewer or an AI reviewer. The website at [advantagebjjtimer.com](https://advantagebjjtimer.com) is the source of truth for the iPhone app. These checks flag questions. They do not block a merge.

The GitHub workflow `Standing rules review` (`.github/workflows/standing-rules-review.yml`) posts one sticky comment on a pull request. The comment is a set of notes plus the checklist at the bottom of this file. The check stays green. It is not a required check. A note means "look at this line." It does not mean the pull request has to stop.

If this file and `docs/IOS_SOURCE_OF_TRUTH.md` disagree about a path or a color, follow `docs/IOS_SOURCE_OF_TRUTH.md`.

## Replicate the website

Standing rule from the owner, 4 December 2026, 10:29 PM EST. The iPhone app replicates the hard work already done on the website: the designed look, the custom UI, the animations, and the easter eggs. This is the hard line. The app is a close copy of the website, including the controller, the timer skins, the scoreboard skins, the Master Carlos grandmaster celebration, the easter eggs (blue-belt cheer, win by advantage), and the bracket roster with belts.

When a screen cannot be replicated, report the file, the component, and the concrete blocker. Do not substitute a stock control and leave it unmentioned.

Look for these Apple-native fallbacks. The website's designed UI stays in place:

- Stock SwiftUI `Form`, `List`, `Toggle`, `Stepper`, and `Picker` where the website drew a custom control.
- Stock chrome from `.sheet`, `.alert`, `.confirmationDialog`, and a default `NavigationStack`.
- System fonts (`.system(size:)`, `Font.system`, `.font(.body)` and the other system text styles) where the website uses a designed face. The LED Gym Wall Clock never uses the iPhone system font.
- SF Symbols (`Image(systemName:)` or `systemImage:`) where the website uses designed art.

The bot's notes on `ios-native/**/*.swift` are heuristics. Each note has a file and line and points at the mapped website file when it can guess one. Confirm the guess in the source map below.

## Release gate

Standing rule from the owner, 4 December 2026, 10:29 PM EST, refined at 10:30 PM EST. Nothing goes out that does not look and work like what was already built on the website. That means no App Store submission, no TestFlight upload, and no other release step with Apple. The website work was painstakingly created. Before anything is released, check that the build matches the website visually and functionally. If it does not, pause, report the gaps, and fix them first.

<!-- standing-rules-release-reason:start -->
Nothing ships (no App Store submission, no TestFlight upload, no other Apple release step) unless it looks and works like what was already built on advantagebjjtimer.com. The website work was painstakingly created.

Why: we want to make a good first impression on potential buyers in the jiu-jitsu community. The bigger goal is to share this technology with that world and, hopefully, to make money from it. The rule to act on is fidelity to the website. In-app purchase, paywall, and unlock are checked only by whether they work and look like the website's purchase and unlock flow.
<!-- standing-rules-release-reason:end -->

The bot repeats that paragraph on every review comment. When the diff touches release or purchase plumbing, it also posts the upload checklist. Plumbing means a change to `CURRENT_PROJECT_VERSION` or `MARKETING_VERSION`, an `ExportOptions` plist, anything under `fastlane/`, an `altool` or `xcrun notarytool` upload script, or `StoreKit` / `ProductIDs`.

<a id="before-any-testflight-app-store-upload"></a>
## Before any TestFlight/App Store upload

The owner reviews the Mac screenshots first.

Then run this workflow on the release branch: in the Actions tab, choose **Standing rules review**, then **Run workflow** (`workflow_dispatch`). Leave the base ref as `main` unless the release branch should be compared with a different ref. Read the sticky comment on the open pull request for that branch. If the branch has no open pull request, the run still finishes green and writes the same notes into the job summary.

Tick the list below before anyone uploads a build or submits to Apple.

<!-- standing-rules-release-checklist:start -->
- [ ] The build looks like what was already built on advantagebjjtimer.com
- [ ] The build works like what was already built on advantagebjjtimer.com
- [ ] In-app purchase, paywall, and unlock work and look like the website's purchase and unlock flow
- [ ] The owner has reviewed the Mac screenshots
- [ ] No App Store submission, TestFlight upload, or other Apple release step until the build matches the website and the owner has reviewed the screenshots
<!-- standing-rules-release-checklist:end -->

`workflow_dispatch` is available once this workflow file is on the default branch. Until then, the `pull_request` run on an open pull request posts the same comment.

## Website source map

Full rule and the colors: `docs/IOS_SOURCE_OF_TRUTH.md`. Match these files. Do not redraw a screen from memory. Anything else on the website is still in scope: find it under `src/` and replicate that too.

When one of these files changes, the iPhone app has to be updated to match. The bot lists `ios-native` files that mention the website path, when any exist.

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

Work rounds are red `#ff3b30`. Rest is amber `#fbbf24`. Unlit segments stay drawn and dim (`opacity: 0.08` on `.wt-led-seg--off`). A work round is never gold. The clock never uses the iPhone system font.

- `src/skins/LedClock.tsx` — SVG seven-segment digits
- `src/skins/whiteSkins.css` — `.wt-led-*`
- `src/pages/Training.tsx` — renders `LedClock` when `trainingUsesLedClock` is true
- `src/lib/trainingSkin.ts` — `trainingUsesLedClock`

### Scoreboard skins

- `src/lib/scoreboardSkin.ts`
- `src/pages/MatchDisplay.tsx` — live scoreboard
- `src/components/PolishedScoreboard.tsx`
- `src/components/ScoreboardSkinPicker.tsx` and `src/components/ScoreboardSkinSwitcher.tsx`
- `src/lib/polishedSkins.ts` and `src/skins/polished/`

### Master Carlos grandmaster celebration

- `src/lib/grandmasterCelebration.ts`
- `src/lib/grandmasters.ts`
- `src/components/GrandmasterCheer.tsx`
- `public/assets/kids/grandmaster-classic.webp`, `grandmaster-a.webp`, `grandmaster-b.webp`, `grandmaster-c.webp`, `grandmaster-d.webp`, `grandmaster-d-nod.webp`
- Played from `src/pages/MatchDisplay.tsx` and `src/components/KidsBracketChrome.tsx`

### Easter eggs

- `src/lib/easterEggs.ts` — controller toggle (`advantage-win`, `dq-reaction`)
- `src/lib/advantageWinEgg.ts` and `src/components/AdvantageWinEgg.tsx` (from `src/pages/MatchDisplay.tsx`)
- `src/lib/blueBeltCheer.ts` (from `src/pages/student/RankPage.tsx` and `src/components/CoachUpdateInbox.tsx`)
- `src/components/DqDisappointedPopup.tsx`

### Bracket roster with belts

- `src/pages/BracketRoster.tsx` — belt is the `rank` field, chosen with `WhiteBeltPicker`
- `src/components/WhiteBeltPicker.tsx`
- `src/lib/rosterStore.ts` — `ADULT_BELTS` and `KIDS_BELTS`
- `src/lib/bracketRosterStore.ts`
- `src/components/BracketRosterCard.tsx`

### Bracket skins

- `src/lib/bracketSkins.ts`
- `src/components/BracketSkin.tsx`
- `src/skins/bracket/`

## Rules in AGENTS.md

`AGENTS.md` carries the same iOS source-of-truth rule, the same hard line on replicating the website, and the same release gate. `CLAUDE.md` and `.cursor/rules/ios-source-of-truth.mdc` repeat them. Reviewers follow those files along with this one.

`AGENTS.md` does not restate the backup rule. The owner rule for saved data lives in `src/lib/backup/registry.ts` and `docs/export-packets.md`: every new piece of saved data goes into the matching edition's backup. A new `matboard.*` or `advantage.*` localStorage key is added to the registry once, under Advantage Pro (`academy`), Instructor Edition (`instructor`), Student Edition (`student`), or `excluded` with a reason (secret, session, connection, cache, ui, ephemeral, media, legacy, dev). Academy and instructor keys are copied as-is. A student key rides in the packet the registry names. `src/lib/backup/registryGuard.test.ts` fails when a key string in `src` has no registry line.

The bot notes a new quoted `matboard.*` or `advantage.*` key, or a new `ios-native` storage call (`@AppStorage`, `UserDefaults.standard.set`, `SwiftData`, `@Model`), when the diff does not touch a backup export/import file. That note is a heuristic. Ignore it when the key is a fixture, a rename of a key that is already registered, or not user data.

## What the comment is saying

- **Stock control, system font, SF Symbol.** A new SwiftUI line in `ios-native`. Compare that line with the website file the note names.
- **Website source.** A mapped website file changed. Update the iPhone screen to match. The note lists `ios-native` files that mention the website path, or says none are mapped yet.
- **Release plumbing.** The upload checklist above is repeated under the notes.
- **LED color.** A color on an LED line moved off `#ff3b30` or `#fbbf24`.
- **Saved data.** A new storage key or on-device store landed without a backup export/import change.

The bot caps the comment at forty notes. Further notes stay in the job log.

## Checklist

A human ticks these. The bot copies the block into its comment and leaves every box unchecked.

<!-- standing-rules-checklist:start -->
- [ ] Designed look matches the website, including custom UI, animations, and easter eggs (blue-belt cheer, win by advantage, Master Carlos celebration)
- [ ] Stock SwiftUI Form, List, Toggle, Stepper, Picker, .sheet, .alert, .confirmationDialog, and default NavigationStack chrome do not replace designed UI
- [ ] System fonts (`.system(size:)`, `Font.system`, `.font(.body)` and the other system text styles) are not used where the website uses a designed face
- [ ] SF Symbols do not stand in for designed art
- [ ] Changed screens were compared with the website files mapped in `docs/IOS_SOURCE_OF_TRUTH.md`
- [ ] LED Gym Wall Clock work rounds stay `#ff3b30`, rest stays `#fbbf24`, and unlit segments stay dim
- [ ] Anything that cannot be replicated is reported with the file, the component, and the concrete blocker
- [ ] New saved user data is in that edition's backup export and import, or the key is excluded in `src/lib/backup/registry.ts` with a reason
- [ ] The build looks like what was already built on advantagebjjtimer.com
- [ ] The build works like what was already built on advantagebjjtimer.com
- [ ] In-app purchase, paywall, and unlock work and look like the website's purchase and unlock flow
- [ ] The owner has reviewed the Mac screenshots before any TestFlight or App Store upload
- [ ] No App Store submission, TestFlight upload, or other Apple release step until the build matches the website and the owner has reviewed the screenshots
<!-- standing-rules-checklist:end -->

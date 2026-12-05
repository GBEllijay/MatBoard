# Agent instructions

## iOS source of truth

Standing rule from the owner, 4 December 2026, 10:05 PM EST. Website source map: `docs/IOS_SOURCE_OF_TRUTH.md`.

The Advantage website at https://advantagebjjtimer.com is the single source of truth for the Apple (iOS) app. The iPhone version must replicate the website down to how it looks and how it operates: the controller's appearance, the timer skins, the scoreboard skins, the Master Carlos grandmaster celebration animations, the easter eggs (blue-belt cheer, win by advantage), the bracket roster with belts, and every other feature on the website.

The LED Gym Wall Clock is a red (#ff3b30) seven-segment readout with dim unlit segments during work rounds, and amber/gold (#fbbf24) during rest, exactly as on the website (`src/skins/LedClock.tsx`, `.wt-led-*` in `src/skins/whiteSkins.css`). Leave those colors as they are. It never uses the iPhone system font, and it is never gold during a work round.

No half-measures. No Apple-native fallback that replaces designed UI with stock iOS components.

The Mac mini Xcode build must replicate what was built for the web. If something cannot be replicated, report the file, the component, and the concrete blocker. Do not silently substitute. Use the website files listed in `docs/IOS_SOURCE_OF_TRUTH.md` as the reference for each area.

### Replicate the website's hard work

Standing rule from the owner, 4 December 2026, 10:29 PM EST. The iPhone app must replicate the hard work done on the website as closely as possible: the designed look, the custom UI, the animations, and the easter eggs. It is never a simplified or Apple-native version of the website. This is the hard line.

### Release gate: nothing ships unless it matches the website

Standing rule from the owner, 4 December 2026, 10:29 PM EST, refined at 10:30 PM EST. Nothing goes out that doesn't look and work like what was already built on the website. That means no App Store submission, no TestFlight upload, and no other release step with Apple. The website work was painstakingly created. Before anything is released, check that the build matches the website visually and functionally. If it doesn't, pause, report the gaps, and fix them first. Why: we want to make a good first impression on potential buyers in the jiu-jitsu community. The bigger goal is to share this technology with that world and, hopefully, to make money from it. The rule you act on, though, is fidelity to the website before release.

# Agent instructions

## iOS source of truth

Standing rule from the owner, 4 December 2026, 10:05 PM EST. Website source map: `docs/IOS_SOURCE_OF_TRUTH.md`.

The Advantage website at https://advantagebjjtimer.com is the single source of truth for the Apple (iOS) app. The iPhone version must replicate the website down to how it looks and how it operates: the controller's appearance, the timer skins, the scoreboard skins, the Master Carlos grandmaster celebration animations, the easter eggs (blue-belt cheer, win by advantage), the bracket roster with belts, and every other feature on the website.

The LED Gym Wall Clock is a red (#ff3b30) seven-segment readout with dim unlit segments during work rounds, and amber/gold (#fbbf24) during rest, exactly as on the website (`src/skins/LedClock.tsx`, `.wt-led-*` in `src/skins/whiteSkins.css`). Leave those colors as they are. It never uses the iPhone system font, and it is never gold during a work round.

No half-measures. No Apple-native fallback that replaces designed UI with stock iOS components.

The Mac mini Xcode build must replicate what was built for the web. If something cannot be replicated, report the file, the component, and the concrete blocker. Do not silently substitute. Use the website files listed in `docs/IOS_SOURCE_OF_TRUTH.md` as the reference for each area.

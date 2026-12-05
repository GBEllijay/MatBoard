# iOS 1.0.1 home screen polish — mockups for approval

Pictures only. No Swift app code was changed. Build numbers were not bumped. This is a proposal for a later 1.0.1 polish of the native app that is in App Review as 1.0 (2). Do not merge until the owner picks a direction.

The pictures are iPhone 6.3-inch screenshots, 1206×2622 pixels (402×874 points at 3x). They were rendered from `mockups.html` in this folder. The logo is the app asset `AdvantageMark`. The raised-fist mark is `public/advantage-penalty-icon.png`.

The app draws type in San Francisco. These pictures use Inter at the same sizes, weights, and letter-spacing, because San Francisco is not on the machine that rendered them. Colors, card radius, and the mat tiles follow `Theme.swift` and `MatBackground.swift`.

No gym names, no people, and no Gracie Barra branding. The prices are the ones already in the app: $19.99 one-time and $1.99 a month.

## What the TestFlight home is doing

`HomeView` shows the 112-point logo, then `BeltHeader` ("Advantage BJJ Scoreboard" plus the blurb), then four `ModeCard`s. While the app is locked, each card shows a yellow lock and opens Unlock. A full-width yellow "Unlock Advantage" bar does exist in `HomeView`, under the four cards. On a 6.3-inch phone that bar is below the first screen, and it does not show a price. The first screen is what these home pictures show.

## Why the strips look clipped

Both marks are belt pieces. They are drawn as square rectangles, and the card's rounded corner then cuts them off.

The card corner is 18 points (`Theme.Radius.card`). Both views finish with `.clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))`.

### (a) Black and white block on the title card

`BeltHeader` in `ios-native/Advantage/Views/Components.swift` builds one row:

1. The title, which takes the remaining width.
2. A black rectangle, 40 points wide (`Theme.beltRank`, `#141414`).
3. A white rectangle, 12 points wide (`Belt.white.cloth`, `#F4F1EA`).

Those two rectangles are the full height of the title bar (at least 76 points). They sit on the right edge with no inset. The white tip is 12 points wide and the corner radius is 18 points, so the curve cuts through the white tip and nicks the black bar. What is left is a black block and a cream sliver stuck to the right edge, with the outer corner sheared off.

A 3-point cyan bar on the left of that same title is separate. It is the 2036 accent, not the belt. Pictures B and C keep it.

### (b) Light strip down the left of each feature card

`ModeCard` puts `BeltRail` on the left of the card, then clips the whole card to the same 18-point corner.

`BeltRail` is only 7 points wide. Top to bottom it is:

1. White belt cloth for whatever height is left.
2. A black rank bar, 22 points tall, at the bottom.
3. A white tip, 8 points tall, under that.

The rank bar and the tip are the parts that would read as a belt end. They sit at the very bottom, inside the 18-point corner. The rail is only 7 points wide, so that corner cuts most of the tip away. The long white cloth run is what remains: a thin light strip down the left edge. A short black bit can still show just above the corner. It does not read as a belt.

The website rail does not do this. In `src/index.css`, `.belt-rail` is a mask over the card, and the rank bar is placed above `--belt-corner` (1.15rem, about 18 pixels). The rounded corner cuts cloth, not the belt end. The Swift port stacked the tip at the bottom and then clipped the card, so the corner eats the belt end.

`ModeCard` does not use the 3-point blue edge from `CardModifier`. Removing the rail leaves the navy card and its cyan hairline. Nothing else on the card changes.

## The top control on Unlock

Every pushed screen, including Unlock, gets `homeLogoToolbar()` from `Router.swift`. That puts `HomeLogoButton` in the center of the navigation bar: the Advantage mark at 34×34 points, inside a 44-point hit target. It goes Home.

`UnlockView` also draws the same mark at 96×96 points at the top of the page. Opening Unlock shows both. The bar one is the home control, and it is the small one. The system back chevron is a separate control on the left.

The designed back art is the penalty man: the same clock badge with the arm raised. It lives at `public/advantage-penalty-icon.png`. The website uses it in `src/components/BackButton.tsx` (`PENALTY_BACK_SRC`), at 44 pixels, with the word "Back" under it, inside a larger hit target.

## The pictures

| File | What it shows |
| --- | --- |
| `A-home-current.png` | The locked home as it is now, including the clipped belt pieces and the yellow locks. |
| `B-home-cleaned.png` | The same home with the title's black-and-white block and the cards' light strips removed. Logo, title, blurb, cards, locks, colors, and type are unchanged. |
| `C-home-tagline-unlock.png` | B, plus "Win by Advantage." under the logo, and a yellow Unlock Advantage pill with $19.99 and $1.99/month. The pill matches the website buy button: logo yellow, near-black label, white price chips in logo blue. |
| `D1-unlock-bigger-logo.png` | The locked Unlock screen. The center home mark grows from 34 points to 80. The chevron stays. The 96-point mark in the page stays, so two marks are still on screen. The top one is large enough to tap. |
| `D2-unlock-penalty-back.png` | The same Unlock screen. The chevron and the tiny center mark are replaced by the penalty man (56 points) with a "Back" label. The page keeps the pointing-man logo, so Back and the page mark are different poses. |

A, B, and C are the top of the home scroll, which is what you see when the app opens. The yellow bar that already lives under the four cards is below this screen. C does not delete that bar. If C is approved, the code change should decide whether the pill replaces that bar so there are not two unlock buttons.

D1 and D2 are the locked Unlock screen (the one a TestFlight tester reaches from a locked card): the feature list, "Unlock for good" at $19.99, and Monthly at $1.99.

## For the owner

1. Is B the right cleanup: drop the belt pieces, keep everything else?
2. Is C the right home: the tagline and the yellow pill on the first screen? Should that pill replace the full-width yellow bar under the cards?
3. For pushed screens, D1 (bigger logo) or D2 (penalty-man back)?
4. If D1, should the 96-point mark inside the Unlock page stay, or should there be only the one larger mark?

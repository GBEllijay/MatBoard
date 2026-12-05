# PR #673 @ 30786573 vs unlocked website: strict gaps (website is the source of truth)

Setup: web = https://c648b564.matboard.pages.dev (preview of main 3e5a1a66, same bundle as production; each web shot has a "Preview build: White unlocked for testing" badge that the app must NOT copy). 402x874@3x. Phone = iPhone 17 Pro simulator, iOS 27.2, Debug, -screenshotUnlocked, fresh install (app data erased), status bar 9:41. Sample data (8 competitors) is seeded for brackets/roster. Composites: /workspace/reports/parity-673/side-r2/NN-*-side.png (web left, phone right).

## Build / tests
- Build: succeeded, no compile errors, no local patch.
- Tests: 63 run. First full run: 62 pass, 1 fail: SubscriberSwitchTests.swift:123 testSubscribeBuyUnlockThenCancelFlow "expected monthly, got locked" (StoreKit simulator flake right after uninstalling the app). Re-running SubscriberSwitchTests alone: all pass (including that test, 0.24 s). No hangs.
- Environment note: after the unit-test run the simulator showed a system "Sign in to Apple Account" popup over the app until I rebooted the simulator. Not an app bug, but run the tests before the screenshots, or reboot the simulator after.

## New things that are now right
Flip digits draw (03:29 shows). Timer order is Classic, Advantage, LED Gym Wall, True Flip, Tatami, Old School, Kids Arcade... Classic is the default. Top nav (Scoreboard / Round timer / Brackets) is on Home. Break is 0:30. Training options has steppers, Counted/Endless and Endless. Mock-Tournament is a three-band board with large tiles and no belt chip row. DQ walk-off and Grandmaster D trigger.

## BLOCKERS

B1. Poster scoreboard skins are still not the website boards (10 Heavy Metal, 11 Kids Sticker, 12 Woodblock, 13 Brasil, 14 Arcade Fighter).
 Web: each is a full-bleed poster. Heavy Metal has flames, a chrome frame, tall white-glow digit tiles in three columns (POINTS / ADVANTAGES / PENALTIES), a clock plate in the flames, BLUE/WHITE name plates. Kids Sticker has a polka-dot blue sky, thick-outlined cards, and tall green/orange/red pills with ovals. Woodblock has the Hokusai wave art, a framed board with a clock plate and red PAUSED stamp. Brasil has green/yellow/blue Brazil bands, a diamond clock, white/blue/red tall tiles. Arcade Fighter has a neon city backdrop, 1P/2P frames, a center figure, and PTS/ADV/PEN rows.
 Phone: all five use the same generic layout: an "Advantage" header with a round badge (HM/BR/VS) and "Round 1 OPEN", a very large POINTS tile with small ADV/PEN tiles beside it, then a bordered clock bar. There is no poster art, flames, wave art, frame, or per-skin tile shape. Only the accent color changes. Brasil's POINTS tile is blank white with no digit. Heavy Metal digits are not the chrome glow. Arcade Fighter has none of the neon scene or figure.
 Fix: render each skin's poster frame and per-skin layout from the website CSS and art (src/skins/polished/*), full-bleed, three equal tall columns per competitor.

B2. Old School (06) and Split-Flap Pro (08) are still far from the website.
 Web: huge flip-card digits fill each competitor band (about 40% of screen height each). The points card is two tall cards with a hinge line, ADV and PEN cards are smaller and sit beside it, on a black frame, with the clock in the middle (OPEN and PAUSED below it).
 Phone: small dark cards (about a third of the web height), with tiny digits, no blue/red color blocks (Old School is a muddy dark red/blue), a header strip with a dot, a plain white 05:00 with no OPEN/PAUSED. Split-Flap Pro has grey cards where the web has blue and cream cards with navy digits.

B3. Kids wallpapers (15 Live Bout, 27 Bracket).
 Web: kids wallpapers are only on the bracket (/white/brackets?from=white, Skins picker, "Kids brackets skins" section). They paint the whole page, with rows as white rounded cards and a gold FINALS panel.
 Phone: as a Live Bout skin, names and clock sit on the wallpaper, the competitor bands are gone, only orange ADV tiles show, and the Competitor 1 and 2 names are missing, so the board is unreadable. As a bracket skin (27) the wallpaper shows but the rows are clipped dark bars at the right edge with only names, and no win/DQ buttons, SCORE buttons, or FINALS panel.
 Fix: kids wallpapers should be a bracket option only (Live Bout has no kids wallpaper on the website), and the bracket rows must stay readable.

B4. Brackets (25, 26).
 Web /white/brackets (White unlocked): page background is the blue mat. The title pill "Tournament" is at the top. It is a full-width vertical list: "ROUND OF 16" rows with the white rounded name pills ("1. TBD", "16. TBD") and WIN / DQ circles, a SCORE chip between pairs, then QUARTERFINALS. The bottom bar is Skins / TV Clean / Current match / 16 / Save / Edit names, with "Round of 16 · 16 competitors | Division or class" above it.
 Phone: dark brown/gold page background (the Arena look). A "Saturday Mock Tournament" header with "Adult Gi, Mixed belts" and a hint. Only "Quarterfinals" (8 competitors, sample data), with named pairs, green Win and red DQ rectangles, and a full-width yellow Score button per pair. The bottom bar has TV Clean / Current match / 8 / Save / Edit names. There is no Skins button in the bar (the skin control is not visible on this screen).
 Gaps: wrong background and theme, wrong row style (pills vs. cards), WIN/DQ shape, SCORE chip vs full-width yellow button, no ROUND OF 16 section, no Skins button in the bottom bar.
 Default theme: on the website, the White bracket offers Themes = Advantage, Dark, Podium & Mat Strip, plus Kids brackets skins (Dinos, Stars & unicorns, Robots, Space, Ocean, Superheroes), then Off and Grandmaster cheer. A saved comp-arena is ignored on White, and the page paints Advantage blue. The phone's skin control (26) matches those themes and kids tiles well, but the phone defaults to a dark gold Arena look instead of Advantage blue. The default must be Advantage.

## Live Bout (website /match and /match/control)
- 03 Mock-Tournament:
  - Fonts: web names and digits are Inter ExtraBold/Black. Phone uses the system font in regular weight for names, digits and POINTS/ADV/PEN labels, so it looks thin and wide. Text on the tiles is not bold or letter-spaced.
  - The web shows "OPEN" in italic above the clock. Phone has none.
  - Clock: web "05:00" is about 3x taller and bold. Phone's is smaller and regular.
  - The PAUSED stamp is a right-aligned red rounded box with letter spacing and a shadow. On the phone it is centered and plain.
  - Band proportions: web is Competitor 1 about 40%, clock zone about 20%, Competitor 2 about 40%. Phone's bands are about 33% each with a cramped clock zone.
  - Web tiles are rounded squares (about 1:1.2). Phone tiles are tall pills.
  - Phone has two extra layers of top chrome (a Back + logo row, then Home / Skins thumbnail / TV / Finish). The web has one row: Home / Skins / Fullscreen / Controller.
- 04 Web /match/control is a controller page (Round time, -1m -1s +1s +1m, Start / Reset clock / Reset scores, Round, Division, Weight, Match sounds, checkboxes). The phone does not have this panel on the Live Bout screen. Any equivalent controls must follow it, or the phone Live Bout should show the /match board only.
- 05 Quick Result: Win/DQ pills are right but placed above the points tile on the web, and below it on the phone. Same font and size gaps as 03.
- 07 Clean Mat Broadcast: Web has a glowing blue-outlined 05:00 plate with PAUSED below it in a dark clock band, and cream lower band. Phone has a huge bare 05:00 with no plate/OPEN/PAUSED, and both bands are navy (web's Competitor 2 is cream). Tiles are small PTS/ADV/PEN in the phone, big POINTS/ADV/PEN on the web.
- 09 High-Contrast Daylight: Web's top band is blue with a white clock plate and red PAUSED in the middle. Competitor 2 is a cream card. Phone's clock sits on top in a white box and both bands are inverted (dark navy and white). Tiles are dark green, orange and crimson in both, but the phone's are 1/3 size.
- 02 Scoreboard skin picker: Web is a popover grid over the board titled "ADVANTAGE SKINS", 3 columns, with 04:05 style thumbnails, and the current skin highlighted with a blue ring. Phone is a bottom sheet with a "Done" button, 3 columns, thumbnails smaller and with the title under it. Order matches for the first 6.

## Round timer
- 16 Classic / 17 Advantage: The unlocked White site has neither (it paints LED in both). They are deliberate departures requested by the owner. Decide whether the site changes too. Phone Classic: white regular-weight digits on black, tiny "WORK · ROUND 1 / 5" caption. The digits are regular weight, not Inter ExtraBold. Advantage: the mat backdrop is right, but the digits are again regular weight and the plate is a plain dark box. The requested website font (Inter ExtraBold, tabular) is not applied.
- 18 Skin picker: -openTimerSkins only opens the picker when -openOptions is also passed, since the picker lives in the options sheet. Phone order: Classic, Advantage, LED Gym Wall Clock, True Flip-Card Interval, Work/Rest Color-Shift Tatami, Old School, Kids Arcade, Kids Sticker, Stage ... The Classic, Advantage and Old School tiles are blank black (no thumbnails). Website order (White): LED, True Flip, Tatami, Kids Arcade, Kids Sticker, Stage, Heavy Metal, Brasil, Calçadão, with thumbnails for all.
- 19 LED work: Close. The web digit block is wider (nearly full width, with a rounded dark housing and a red glow floor line at the bottom of the screen). The phone's is narrower. The phase pill ("WORK · ROUND 1 / 5") is a bordered rounded pill on the web, and a smaller one on the phone. The web has a red progress bar along the bottom edge (matches the phone's, which is thinner).
- 20 LED rest: Same as 19. Web calls it "BREAK · ROUND 1 / 5", phone "REST · ROUND 1 / 5". The web unlit segment ghosting is stronger.
- 21 Flip-Card: Web has a blue pill "WORK · ROUND 1 / 5" (filled blue), cards in a dark housing with the hinge rings, digits white, large. Phone's pill is outlined and not filled, the cards are about 60% the web's size, there is no housing, and the colon is plain.
- 22 Tatami: Web has a filled blue "WORK · ROUND 1 / 5" pill and white bold digits in a dark rounded plate. The phone has an outlined gold pill (should be blue in work), regular-weight digits, and no bottom progress bar color (web has a blue bar).
- 23 Woodblock: Closest match. The web has the plate with a red marker and "次・REST 00:30". The phone is missing the whole plate, the marker, and the rest line, and shows only the wave art with no digits at all (the 03:30 is missing in this shot).
- 24 Training options: Web is a page of inline cards: ROUNDS header, Round time / Start, Round length 5:00 with -/+ and Reset clock, Break 0:30, Rounds Counted/Endless. Phone is a "Training options" sheet with Start/Skip/Reset, TV timer, then Round length 05:00 (zero-padded vs the web's 5:00), Break 00:30 (vs 0:30), and Rounds with Counted/Endless. Counted/Endless works. Zero-padded labels should be 5:00 and 0:30. The sheet is a modal; the web is a page.

## Other
- 01 Home: Phone is much closer. Remaining: no yellow "Buy Advantage $19.99" pill and no "One-time purchase. Yours to keep." (app is purchased, so confirm with the owner). No "Coming soon to the App Store" line. No "Sign in" link on the top nav. Hero title is larger and the two cards are shorter. The phone shows plain boxes where the web has the scoreboard/timer preview image cards.
- 28 Bracket Roster: Phone has the header, Upload/Download/Sample CSV, Load sample list / Fill bracket (yellow vs white pill on the web), Add a competitor form, list. Missing: the big logo at the top, the "ADVANTAGE BJJ SCOREBOARD" eyebrow, the spreadsheet picture (bracket-roster.csv table with Name/Gym/Weight/Division/Age/Rank columns), and the web's green CSV card. Phone buttons are dark navy and the Fill bracket is yellow, where the web's are translucent green and a white pill. The order of the sections differs (web: sample, Load/Fill, then the form).
- 29 DQ walk-off and 30 Grandmaster D: Both trigger and appear in the Competitor 2 band, but the board under them is still the generic Mock-Tournament one. No web capture is possible without a live DQ/win on the preview.

## Not captured
The web Live Bout kids wallpaper (no such option on /match). The DQ and Grandmaster reactions on the web (need live play). A 16-person phone bracket (the sample data seeds 8, and I did not change the count). Web comparison images use the preview host because production has no White unlock.

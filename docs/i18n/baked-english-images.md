# Baked English in preview pictures

Owner decision, Justin, 7 December 2026, 8:19 AM: leave every baked-English raster as it is. Do not regenerate screenshots, skin thumbnails, filmstrips, or homepage stills. The tables below are the list of those pictures. The pixels stay English.

The App Store and Google Play badges are the exception. They use the official badge artwork, not a redraw and not the earlier two-line text badges.

| Language | App Store file | Google Play file |
| --- | --- | --- |
| English (fallback) | `public/badges/app-store-en.svg` | `public/badges/google-play-en.png` |
| pt-BR | `public/badges/app-store-pt-BR.svg` | `public/badges/google-play-pt-BR.png` |
| es-419 and es-ES | `public/badges/app-store-es.svg` | `public/badges/google-play-es.png` |
| ja | `public/badges/app-store-ja.svg` | `public/badges/google-play-ja.png` |

Apple’s files are the black “Download on the App Store” badges from Apple’s badge service. es-419 and es-ES share Apple’s Spanish badge. Google’s files are the official `*_badge_web_generic.png` badges. The artwork is not recolored, cropped, or restyled. Both badges are shown at a 40px visible height, with clear space of one quarter of that height around the Apple badge. The stores are not live yet, so the badge is not a store link. “Coming soon” sits outside the artwork.

Pictures on the White hub and the public homepage that show English words. Raster rows are the pixels. Live rows are drawn in the page and already use catalog keys, so they follow the language.

A `.webp` next to a `.jpg` is the same picture.

## Live (already keyed)

| Where | Kind | English it shows in English | Keys |
| --- | --- | --- | --- |
| White hub scoreboard card, `LiveBoutCard` in `src/components/LiveBoutCard.tsx` | live | Blue, White, Pts, Adv, Pen, 5:00 | `scoreboard:blue`, `scoreboard:whiteSide`, `scoreboard:pts`, `scoreboard:adv`, `scoreboard:pen` |
| White hub round-timer card, the line drawn on top of the thumbnail | live | REST 0:30 · 5 ROUNDS | `timer:restRounds` (`REST {{rest}} · {{rounds}} ROUNDS`) |

The thumbnail under that rest line is the raster `public/storefront/rounds-timer-icon.png` below. The line is separate from the picture.

## White hub rasters

| File | Kind | English in the picture |
| --- | --- | --- |
| `public/white/brackets-advantage.jpg` | raster | CHAMPIONSHIP MATCH, FINALS, CHAMPION, Winner, SCORE, WIN, DQ, TBD, and the seed numbers |
| `public/white/bracket-roster.jpg` | raster | bracket-roster.csv, Upload, Download, Sample CSV, Name, Gym, Weight, Division, Age, Rank, Competitor name, Name for the bracket, Optional, Belt rank, White, Blue, Purple, Brown, Black, Grey, Yellow, Orange, Green, Checked in, Check In, Adult, plus the sample names and gyms |
| `public/storefront/rounds-timer-icon.png` | raster | WORK · ROUND 1 / 5, ROUND TIME, 05:00 |
| `src/skins/polished/thumbs/woodblock-timer.jpg` | raster | WORK · ROUND 1 / 5, REST 01:00, 04:40 |
| `src/skins/polished/thumbs/calcadao-timer.jpg` | raster | WORK · ROUND 1 / 5, NEXT · REST 01:00, 04:40 |
| `src/skins/polished/thumbs/brasil-timer.jpg` | raster | WORK · ROUND 1 / 5, 04:40. The motto on the ball is Portuguese (ORDEM E PROGRESSO), not an English UI word |

## Public homepage rasters

| File | Kind | English in the picture |
| --- | --- | --- |
| `public/storefront/scoreboard.png` | raster | Competitor 1, Competitor 2, POINTS, ADVANTAGES, PENALTIES, OPEN, PAUSED, 05:00 |
| `public/storefront/round-timer.png` | raster | WORK · ROUND 1 / 5, 05:00 |
| `public/storefront/round-timer-live.png` | raster | WORK · ROUND 2 / 5, 03:12 |
| `public/storefront/brackets-live.png` | raster | Tournament, CHAMPIONSHIP MATCH, FINALS, CHAMPION, Winner, WIN, DQ, SCORE, UNDO, Seeded · Quarterfinals · 8 competitors, Fall Open · Adult Blue, plus the sample names |
| `public/storefront/journal-live.png` | raster | Journal, Date, Class, October 30, 2026, Fundamentals, week 7, Technique drilled, Training partners, Drills, Rolls, Pick, Add another technique, Drill notes, What you drilled and what to remember, plus the sample drill lines |
| `public/homepage/woodblock-scoreboard.jpg` | raster | On the TV in the drawing: POINTS, ADVANTAGES, PENALTIES, and the names Atlas and Romeo |
| `public/homepage/woodblock-timer.jpg` | raster | On the TV in the drawing: WORK · ROUND 1 / 5, 05:00 |
| `public/homepage/woodblock-brackets.jpg` | raster | On the TV in the drawing: Tournament, FINALS, Winner, CHAMPIONSHIP MATCH, Seeded · Quarterfinals · 8 competitors, and the sample names |
| `public/homepage/woodblock-coach-wave-timer.jpg` | raster | The clock is only 04:07. No English UI words |
| `public/homepage/bracket-roster.jpg` | raster | Same spreadsheet still as `public/white/bracket-roster.jpg` |

## Public skin filmstrip

These are `public/homepage/skins/*.webp`. They are rasters. The ones opened for this list show **WORK · ROUND 2 / 5** and **03:42**, plus the extra words in the last column. The other files in that folder are the same 960×442 filmstrip.

| File | Kind | Extra English besides WORK · ROUND 2 / 5 and 03:42 |
| --- | --- | --- |
| `public/homepage/skins/classic.webp` | raster | ROUND TIME |
| `public/homepage/skins/led-gym-wall.webp` | raster | none |
| `public/homepage/skins/brasil.webp` | raster | ORDEM E PROGRESSO (Portuguese motto) |
| `public/homepage/skins/reggae.webp` | raster | ROUND 2, NEXT · REST 00:30 |
| `public/homepage/skins/psychedelic.webp` | raster | ROUND 2, NEXT · REST 00:30 |
| `public/homepage/skins/visionary.webp` | raster | ROUND 2, NEXT · REST 00:30 |
| `public/homepage/skins/arcade-fighter.webp` | raster | COMBATE! (kept as the cue), NEXT · REST 00:30 |
| `public/homepage/skins/advantage.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/true-flip.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/tatami.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/kids-arcade.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/kids-sticker.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/stage.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/heavy-metal.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/calcadao.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/woodblock.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/creature-anime.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/idol-hunters.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/shinobi-anime.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/dungeon-quest.webp` | raster | same filmstrip; not opened for this pass |
| `public/homepage/skins/mech-battle.webp` | raster | same filmstrip; not opened for this pass |

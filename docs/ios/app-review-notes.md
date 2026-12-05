# App Review notes

Draft for the App Review Notes field. Advantage BJJ Scoreboard, bundle `com.advantagebjjtimer.white`. The app is the White edition of advantagebjjtimer.com, stored on the device. It does not load the website.

Unlock the app first. On the buy screen, tap the unlock button. Sandbox StoreKit 2 sells the non-consumable `com.advantagebjjtimer.unlock`. Restore Purchases is on that screen and on the home screen. The older monthly product `com.advantagebjjtimer.monthly` is restore-only. A current period unlocks the app. After unlock, Open goes to the home screen: scoreboard, round timer, brackets, and bracket roster.

## Offline

Airplane mode after the first launch still opens the timer, scoreboard, and brackets. The screens are in the app bundle. Nothing is fetched from advantagebjjtimer.com.

## Round-end alerts

Open Rounds. In the timer options, Round-end alerts is off until you opt in. Start a round. The card says “Get a round-end alert if you leave the app?” Turn on asks for notification permission. Not now does not ask. Leave the app while the round is running. At the end, iOS shows one local notification, “Round ended” or “Rest ended”. It uses the default notification sound. Come back and the pending alert is cleared. There is no remote push.

The round length wheel starts at 5:00 and can be set to 1:00. The 10-second warning and the end are easier to hear on a one-minute round.

## Haptics

The Vibrate switch in the timer options is on by default. With it on, the phone taps at the same moments as the website vibration: round start, the 10-second warning during work, the end of a work round, and the start cue when rest ends. Hold the clock for 3 seconds. That reset pulse also taps. The score buttons do not vibrate. The silent switch does not have to be off.

## Keep awake

Start a round and leave the phone alone. The screen stays on through the work period and the rest period. Pause, or hold the clock for 3 seconds to reset, and the screen can sleep again. Leave the timer and it can sleep. This is separate from the browser wake lock, which stays as it is on the website.

## Bells and music

The silent switch can be on. Start a round. Combate plays. At the end of the round, the selected end cue plays (buzzer, bell, or Parou). Start a music app first. The music keeps playing under the cue. The app does not duck the music and does not play the bell after the phone locks. The local notification above is the signal if you leave during a round. The app does not use a background audio mode.

## Share sheet

Add a name on Bracket Roster and tap Download. The system share sheet opens with `bracket-roster.csv`, the same columns as the website file: name, gym, weight, division, age, rank. Sample CSV stays a file link. Home, Backup, Export backup opens the share sheet with `advantage-white-backup-` and the date, a JSON file of the scoreboard, timer, brackets, and roster on this device. The bracket screen has no results export.

## iPhone and iPad

The layout uses the safe-area insets. On iPhone, the back mark, the round line, and the bracket bar sit below the notch and above the home indicator. On iPad, check portrait and landscape, including Split View. Polished scoreboards move down by the top inset so the toolbar does not cover the logo.

## Siri, Shortcuts, Spotlight, and the Action button

The shortcuts are available after install. The app name in the phrase is the Home Screen name, Advantage BJJ Scoreboard.

- “Start a round in Advantage BJJ Scoreboard”
- “Start the round in Advantage BJJ Scoreboard”
- “Pause Advantage BJJ Scoreboard”
- “Pause the round in Advantage BJJ Scoreboard”
- “Resume Advantage BJJ Scoreboard”
- “Resume the round in Advantage BJJ Scoreboard”
- “Reset the round in Advantage BJJ Scoreboard”
- “Reset Advantage BJJ Scoreboard”

Each one opens the app. Start and Resume start the clock only when it is paused, and open Rounds if you were somewhere else. Pause pauses only when the clock is running. Reset sets the clock back to the full length of the period on screen and pauses, the same action as holding the clock for 3 seconds. They also appear in Shortcuts and Spotlight. The Action button can be set to one of them in Settings. Siri does not read the score or the time left, and it does not announce the end of the round.

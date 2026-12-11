# App Review notes

Draft for the App Review Notes field. Advantage BJJ Scoreboard, bundle `com.advantagebjjtimer.white`. The app is the White edition of advantagebjjtimer.com, stored on the device. It does not load the website.

The app is a free download. On first launch the user gets 3 free preview sessions of the Live Bout scoreboard and Rounds timer. A session counts the first time that clock is started during a visit to that screen. The count is stored on the device and in the Keychain. Brackets, Bracket Roster, and Backup open the purchase screen. When the 3 sessions are used, the next visit opens the purchase screen. A running clock is not interrupted.

On the home screen, tap Unlock to open the purchase screen without using a session. Sandbox StoreKit 2 sells both products: Advantage Monthly, `com.advantagebjjtimer.monthly`, US $1.99 per month, which auto-renews unless cancelled at least 24 hours before the end of the period, and the one-time Unlock, `com.advantagebjjtimer.unlock`, US $19.99. Payment is charged to the Apple ID. Manage subscriptions links to Apple’s subscription page. Restore Purchases covers both. An Apple ID that already owns the Unlock does not see the monthly offer. After purchase, Open goes to the home screen: scoreboard, round timer, brackets, and bracket roster.

## Offline

Airplane mode after the first launch still opens the timer and the scoreboard. After a purchase, brackets open too. The screens are in the app bundle. Nothing is fetched from advantagebjjtimer.com.

## Easter eggs

The match controller has one Easter egg switch. It is off by default, and the line under the switch does not describe what it does. When it is on, two reactions can play on the scoreboard. Advantage-win is confetti and a thumbs-up when points are tied and advantages decide the match. DQ is a walk-off when a competitor is disqualified. Both stay off until that switch is turned on.

## Round-end alerts

Open Rounds. In the timer options, Round-end alerts is off until you opt in. Start a round. The card says “Get a round-end alert if you leave the app?” Turn on asks for notification permission. Not now does not ask. Leave the app while the round is running. At the end, iOS shows one local notification, “Round ended” or “Rest ended”. It uses the default notification sound. Come back and the pending alert is cleared. There is no remote push.

The round length wheel starts at 5:00 and can be set to 1:00. The 10-second warning and the end are easier to hear on a one-minute round.

## Haptics

The Vibrate switch in the timer options is on by default. With it on, the phone taps at the same moments as the website vibration: round start, the 10-second warning during work, the end of a work round, and the start cue when rest ends. Hold the clock for 3 seconds. That reset pulse also taps. The score buttons do not vibrate. The silent switch does not have to be off.

## Keep awake

Start a round and leave the phone alone. The screen stays on through the work period and the rest period. Pause, or hold the clock for 3 seconds to reset, and the screen can sleep again. Leave the timer and it can sleep. The Live Bout scoreboard stays on while that bout clock is running, and can sleep when the bout is paused or reset. This is separate from the website Screen Wake Lock, which stays as it is.

## Bells and music

The silent switch can be on. Start a round. Combate plays. At the end of the round, the selected end cue plays (buzzer, bell, or Parou). Start a music app first. The music keeps playing under the cue. The app does not duck the music and does not play the bell after the phone locks. The local notification above is the signal if you leave during a round. The app does not use a background audio mode.

## Share sheet

Bracket Roster, Brackets, and Backup need a sandbox purchase first. Make a purchase from the Unlock link on the home screen. Add a name on Bracket Roster and tap Share/Export. Save file opens the system share sheet; choose Save to Files. The file is named `Advantage-Bracket-Roster-` plus the date, ending in `.csv`. The first line is a title, then the columns name, gym, weight, division, age, rank. Send to someone opens the same share sheet. Sample CSV opens the share sheet with `bracket-roster-sample.csv`. The roster file button says Import. Home, Backup, Export backup opens the share sheet with `advantage-backup-` and the date, a JSON file of the scoreboard, timer, brackets, and roster on this device. Import still accepts an older file named `advantage-white-backup-` when the contents are an Advantage backup. The bracket screen has no results export.

## iPhone and iPad

The layout uses the safe-area insets. On iPhone, the back mark, the round line, and the bracket bar sit below the notch and above the home indicator. On iPad, check portrait and landscape, including Split View. Polished scoreboards move down by the top inset so the toolbar does not cover the logo.

## Siri, Shortcuts, Spotlight, and the Action button

The shortcuts work during the free preview and after a purchase. Start and Resume count a session the same way a tap on the clock does. When the three sessions are used and the app is not purchased, the shortcut opens the purchase screen. A running clock is not interrupted.

The shortcuts register after the app is launched once after install or an update.

Each phrase below uses Advantage. The same words work with Advantage Timer, Advantage Scoreboard, or the Home Screen name Advantage BJJ Scoreboard.

- “Start Advantage”
- “Start a round in Advantage”
- “Start a round on Advantage”
- “Start the timer in Advantage”
- “Start the timer on Advantage”
- “Start the round in Advantage”
- “Start the round on Advantage”
- “Start round with Advantage”
- “Pause Advantage”
- “Pause a round in Advantage”
- “Pause a round on Advantage”
- “Pause the timer in Advantage”
- “Pause the timer on Advantage”
- “Pause the round in Advantage”
- “Pause the round on Advantage”
- “Pause round with Advantage”
- “Resume Advantage”
- “Resume a round in Advantage”
- “Resume a round on Advantage”
- “Resume the timer in Advantage”
- “Resume the timer on Advantage”
- “Resume the round in Advantage”
- “Resume the round on Advantage”
- “Resume round with Advantage”
- “Reset Advantage”
- “Reset a round in Advantage”
- “Reset a round on Advantage”
- “Reset the timer in Advantage”
- “Reset the timer on Advantage”
- “Reset the round in Advantage”
- “Reset the round on Advantage”
- “Reset round with Advantage”
- “Stop Advantage”
- “Stop the round on Advantage”
- “Stop the round in Advantage”
- “Stop the timer on Advantage”
- “Stop the timer in Advantage”
- “Stop a round on Advantage”
- “Stop the round with Advantage”
- “Next round in Advantage”
- “Next round on Advantage”
- “Skip the rest in Advantage”
- “Skip the rest on Advantage”
- “Skip rest on Advantage”
- “Next round with Advantage”

Each one opens the app. Siri says “Round started.”, “Round paused.”, “Round resumed.”, “Round reset.”, or “Next round.” Stop pauses a running round and Siri says “Round paused.” Next round skips rest and starts the next work round. During a work round it leaves the clock as it is. During rest, Skip rest on the round timer and on the controller does the same thing. It is hidden during a work round and when the session is over. Start and Resume start the clock only when it is paused, and open Rounds if you were somewhere else. Pause pauses only when the clock is running. Reset sets the clock back to the full length of the period on screen and pauses, the same action as holding the clock for 3 seconds. If the app is still opening, the command waits and runs when the timer is ready. They also appear in Shortcuts and Spotlight. The Action button can be set to one of them in Settings. Siri does not read the score or the time left, and it does not announce the end of the round.

## Scoreboard Siri

These are separate from the round-timer phrases above. Each one opens the match scoreboard. The name can be Advantage, Advantage Timer, Advantage Scoreboard, or Advantage BJJ Scoreboard. The same phrase with “in” works wherever “on” is written. Siri may also hear Blew for Blue, to or too for two, and for or fore for four.

- “Blue two on Advantage”
- “Blue three on Advantage”
- “Blue four on Advantage”
- “White two on Advantage”
- “White three on Advantage”
- “White four on Advantage”
- “Blue advantage on Advantage”
- “White advantage on Advantage”
- “Blue ad on Advantage”
- “White ad on Advantage”
- “Blue penalty on Advantage”
- “White penalty on Advantage”
- “Scratch that on Advantage”
- “Undo on Advantage”
- “Start the scoreboard clock on Advantage”
- “Pause the scoreboard clock on Advantage”
- “Stop the scoreboard clock on Advantage”
- “Resume the scoreboard clock on Advantage”
- “Reset the scoreboard clock on Advantage”
- “Start the match on Advantage”
- “Pause the match on Advantage”
- “Reset the match on Advantage”
- “Reset the score on Advantage”
- “Blue DQ medical on Advantage”
- “Blue DQ technical on Advantage”
- “White DQ medical on Advantage”
- “White DQ technical on Advantage”
- “Blue win by submission on Advantage”
- “Blue win by points on Advantage”
- “Blue win by decision on Advantage”
- “White win by submission on Advantage”
- “White win by points on Advantage”
- “White win by decision on Advantage”
- “Add one second on Advantage”
- “Add five seconds on Advantage”
- “Add ten seconds on Advantage”
- “Remove one second on Advantage”
- “Remove five seconds on Advantage”
- “Remove ten seconds on Advantage”
- “Penalty white on Advantage”
- “Penalty on white on Advantage”
- “White penalties on Advantage”
- “Blue penalties on Advantage”
- “Penalty blue on Advantage”
- “Penalty on blue on Advantage”
- “White DQ on Advantage”
- “Blue DQ on Advantage”
- “White D Q on Advantage”
- “Blue D Q on Advantage”
- “White disqualified on Advantage”
- “Blue disqualified on Advantage”
- “Disqualify white on Advantage”
- “Disqualify blue on Advantage”
- “Disqualified white on Advantage”
- “Disqualified blue on Advantage”
- “White disqualified medical on Advantage”
- “White disqualified technical on Advantage”
- “Disqualify white medical on Advantage”
- “Disqualify white technical on Advantage”
- “Blue disqualified medical on Advantage”
- “Blue disqualified technical on Advantage”
- “Disqualify blue medical on Advantage”
- “Disqualify blue technical on Advantage”
- “White D Q medical on Advantage”
- “White D Q technical on Advantage”
- “Blue D Q medical on Advantage”
- “Blue D Q technical on Advantage”
- “White wins on Advantage”
- “Blue wins on Advantage”
- “White win on Advantage”
- “Blue win on Advantage”
- “White wins by submission on Advantage”
- “Blue wins by submission on Advantage”
- “White submission on Advantage”
- “Blue submission on Advantage”
- “White sub on Advantage”
- “Blue sub on Advantage”
- “White wins by sub on Advantage”
- “Blue wins by sub on Advantage”
- “White wins by points on Advantage”
- “Blue wins by points on Advantage”
- “White wins by decision on Advantage”
- “Blue wins by decision on Advantage”
- “White wins by referee decision on Advantage”
- “Blue wins by referee decision on Advantage”

The same phrase with “in” works wherever “on” is written. A bare DQ, such as “White DQ” or “Disqualify white”, is a technical disqualification. Say medical when that is the reason. “White wins”, with no method, is a referee decision. “White submission” and “White wins by submission” are a submission. Points and decision are named the same way. A penalty phrase adds one penalty for that color. With Auto penalty calculations and DQ on, the IBJJF ladder applies. With it off, the penalty is only counted.

A points call shows a large BLUE +3 (or the color and number said). Siri stays silent when a phrase binds. Siri says “Missed.” when a phrase does not bind, and the score does not change. Scratch that undoes the last Siri points, advantage, or penalty. It does not undo a tap. Reset the match clears the score and the match clock. Reset the score clears the score and leaves the clock. There is no “Reset round on Advantage” phrase, because that collides with the round timer’s “Reset the round on Advantage.” “Start the timer on Advantage” stays on the round timer. The scoreboard clock uses “Start the scoreboard clock,” “Pause the scoreboard clock,” “Stop the scoreboard clock” (pause), “Resume the scoreboard clock,” and “Reset the scoreboard clock.” Reset the scoreboard clock sets the clock back to the set match time and leaves the score. Reset the match still clears the score and the clock. Reset the score still clears the score and leaves the clock. Add and remove change the match clock by one, five, or ten seconds and the board shows TIMER +10s or TIMER -10s. The same phrase with “in” works wherever “on” is written.

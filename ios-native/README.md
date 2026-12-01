# Advantage BJJ Scoreboard — native iPhone app (Greenfield)

Standalone SwiftUI app: Live Bout scoreboard, Rounds timer, Mock Tournament brackets, Bracket Roster.
No Student, Instructor, or Pro screens, routes, or links. No network calls, no analytics, no sign-in.

- Bundle id: `com.advantagebjjtimer.white` (internal only; never shown in the UI)
- Display name: Advantage BJJ Scoreboard
- iOS 17+, iPhone, Swift 5 mode, Xcode 27.2
- Purchases (StoreKit 2): `com.advantagebjjtimer.unlock` ($19.99 non-consumable) or
  `com.advantagebjjtimer.monthly` ($1.99/month, group "Advantage Monthly Access"). Either unlocks.
- `Advantage.storekit` is the local StoreKit test file; the shared scheme uses it when run from Xcode.
- `Config/Info.plist` sets `ITSAppUsesNonExemptEncryption = NO`.
- All data in one JSON file in Application Support; Backup screen exports/imports all of it.

## Layout

```
ios-native/
  Advantage.xcodeproj        (synchronized folders: every file in Advantage/ is in the target)
  Advantage/                 App, Models, Store, Theme, Views, Assets.xcassets
  AdvantageTests/            XCTest unit tests for scoring, brackets, timer, backup
  Config/Info.plist
  Advantage.storekit
```

## Build and test (simulator only, no signing)

```
xcodebuild -project ios-native/Advantage.xcodeproj -scheme Advantage \
  -destination 'platform=iOS Simulator,id=<UDID of "Advantage 6.9" (iPhone 17 Pro Max, iOS 27.2)>' \
  -derivedDataPath /tmp/adv-dd CODE_SIGNING_ALLOWED=NO build test
```

## Screenshot launch arguments (Debug builds only)

- `-screenshotUnlocked` shows tools as unlocked without a purchase.
- `-sampleData` replaces data with fictional sample names and a bracket.
- `-openScreen scoreboard|timer|brackets|roster|unlock|help|backup` opens a screen.

```
xcrun simctl launch <udid> com.advantagebjjtimer.white -screenshotUnlocked -sampleData -openScreen brackets
xcrun simctl io <udid> screenshot brackets.png
```

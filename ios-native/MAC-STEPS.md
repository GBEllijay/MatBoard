# Mac steps (one plain command per line; no cd, no &&)

Repo: /Users/appleadvantagebjjtimer.com/MatBoard (on feat/ios-white-capacitor — do not touch that branch)
Worktree: /Users/appleadvantagebjjtimer.com/MatBoard-ios-greenfield

1. Copy the bundle from the box (CopyFromBox) to /Users/appleadvantagebjjtimer.com/ios-greenfield.bundle
2. git -C /Users/appleadvantagebjjtimer.com/MatBoard bundle verify /Users/appleadvantagebjjtimer.com/ios-greenfield.bundle
3. git -C /Users/appleadvantagebjjtimer.com/MatBoard fetch /Users/appleadvantagebjjtimer.com/ios-greenfield.bundle feat/ios-greenfield-native:feat/ios-greenfield-native
4. git -C /Users/appleadvantagebjjtimer.com/MatBoard worktree add /Users/appleadvantagebjjtimer.com/MatBoard-ios-greenfield feat/ios-greenfield-native
5. xcrun simctl list devicetypes            (find the 6.9-inch Pro Max type, e.g. "iPhone 18 Pro Max")
6. xcrun simctl list runtimes               (iOS 27.2 runtime id)
7. xcrun simctl create "Advantage 6.9" "<Pro Max device type name>" <runtime id>     -> prints UDID
8. xcodebuild -project /Users/appleadvantagebjjtimer.com/MatBoard-ios-greenfield/ios-native/Advantage.xcodeproj -scheme Advantage -destination "platform=iOS Simulator,id=<UDID>" -derivedDataPath /Users/appleadvantagebjjtimer.com/adv-dd CODE_SIGNING_ALLOWED=NO build test
9. xcrun simctl boot <UDID>
10. xcrun simctl install <UDID> /Users/appleadvantagebjjtimer.com/adv-dd/Build/Products/Debug-iphonesimulator/Advantage.app
11. xcrun simctl status_bar <UDID> override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
12. For each screen (unlock, home, scoreboard, timer, brackets, roster, help):
    xcrun simctl terminate <UDID> com.advantagebjjtimer.white
    xcrun simctl launch <UDID> com.advantagebjjtimer.white -sampleData -openScreen <screen>            (unlock: no -screenshotUnlocked, so prices + buttons show)
    xcrun simctl launch <UDID> com.advantagebjjtimer.white -screenshotUnlocked -sampleData -openScreen <screen>   (tool screens)
    xcrun simctl io <UDID> screenshot /Users/appleadvantagebjjtimer.com/ios-greenfield-screens/<n>-<screen>.png
    (home: omit -openScreen)
13. Copy the PNGs back to the box (CopyToBox) into /workspace/ios-greenfield-screens/ and check each is 1320x2868.

Note: the screenshots folder must exist; `simctl io ... screenshot` will not create it (mkdir needs approval) —
alternatively write the PNGs straight into /Users/appleadvantagebjjtimer.com/.
Note: launch arguments -screenshotUnlocked / -sampleData / -openScreen work in Debug builds only.

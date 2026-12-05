import XCTest
@testable import Advantage

/// Guards for the rough-spot cleanup: warning cue rules, match clock at zero, App Store-only links,
/// the "everything is in the backup" rule, and "nothing from other editions in this app".
final class RoughSpotTests: XCTestCase {

    // MARK: Warning cue

    private func snap(_ phase: TimerPhase, _ remaining: Int) -> TimerSnapshot {
        TimerSnapshot(phase: phase, remaining: remaining, phaseLength: 300)
    }

    func testWarningSoundsOnlyInARoundAtTheSetTime() {
        var c = TimerConfig()
        c.roundSeconds = 300
        c.warningSeconds = 10
        XCTAssertTrue(RoundSchedule.shouldWarn(config: c, snapshot: snap(.work(round: 1), 10)))
        XCTAssertFalse(RoundSchedule.shouldWarn(config: c, snapshot: snap(.work(round: 1), 11)))
        XCTAssertFalse(RoundSchedule.shouldWarn(config: c, snapshot: snap(.rest(afterRound: 1), 10)))
        XCTAssertFalse(RoundSchedule.shouldWarn(config: c, snapshot: snap(.prep, 10)))
        c.warningSeconds = 0
        XCTAssertFalse(RoundSchedule.shouldWarn(config: c, snapshot: snap(.work(round: 1), 0)))
    }

    func testWarningAsLongAsTheRoundIsTreatedAsOff() {
        // A 30 s round with a 30 s warning used to ring the warning on top of the round-start sound.
        var c = TimerConfig()
        c.roundSeconds = 30
        c.warningSeconds = 30
        XCTAssertFalse(RoundSchedule.shouldWarn(config: c, snapshot: snap(.work(round: 1), 30)))
        c.warningSeconds = 120
        XCTAssertFalse(RoundSchedule.shouldWarn(config: c, snapshot: snap(.work(round: 1), 120)))
        c.warningSeconds = 20
        XCTAssertTrue(RoundSchedule.shouldWarn(config: c, snapshot: snap(.work(round: 1), 20)))
    }

    // MARK: Match clock

    @MainActor
    func testMatchClockAtZeroCannotStart() {
        // The scoreboard switches the Start button off when time is up; the model agrees.
        let clock = MatchClock(length: 0)
        XCTAssertTrue(clock.isOver)
        clock.start()
        XCTAssertFalse(clock.running)
    }

    // MARK: Links in the App Store build

    func testTermsAndPrivacyOpenTheAppStoreOnlyPages() {
        XCTAssertEqual(ProductIDs.termsURL.absoluteString, "https://advantagebjjtimer.com/app-store/terms")
        XCTAssertEqual(ProductIDs.privacyURL.absoluteString, "https://advantagebjjtimer.com/app-store/privacy")
    }

    // MARK: Backup holds every setting

    func testBackupFileCarriesEverySetting() throws {
        // If you add a user-data feature, add it to AppSnapshot, to this list, and to AppData.apply.
        var snap = AppSnapshot(roster: [Competitor(name: "Ana")], endCue: "bell", startCue: "beep", keepScreenAwake: false)
        snap.matchSeconds = 420
        snap.timer = TimerConfig(roundSeconds: 240, restSeconds: 45, rounds: 3, prepSeconds: 5, warningSeconds: 20)
        let data = try snap.encoded()
        let json = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        let expected: Set<String> = [
            "format", "version", "roster", "tournaments", "timer", "matchSeconds",
            "endCue", "startCue", "keepScreenAwake",
            "scoreboardSkin", "timerSkin", "bracketSkin", "extraLoud",
            "cueMuted", "cueVolume", "cueVibrate", "timerBackdrop", "timerLogo",
            "easterEggs", "grandmasterCheer",
        ]
        XCTAssertEqual(Set(json.keys), expected, "The backup keys changed. Make sure the new data is restored on import too.")
        let timer = try XCTUnwrap(json["timer"] as? [String: Any])
        XCTAssertEqual(Set(timer.keys), ["roundSeconds", "restSeconds", "rounds", "prepSeconds", "warningSeconds"])
        let back = try AppSnapshot.decode(data)
        XCTAssertEqual(back.timer, snap.timer)
        XCTAssertEqual(back.matchSeconds, 420)
        XCTAssertEqual(back.roster.first?.name, "Ana")
        XCTAssertEqual(back.endCue, "bell")
        XCTAssertEqual(back.startCue, "beep")
        XCTAssertEqual(back.keepScreenAwake, false)
    }

    func testOldBackupsWithoutTheAwakeSettingStillImport() throws {
        let old = #"{"format":"advantage-bjj-scoreboard-backup","version":1,"roster":[],"tournaments":[],"timer":{"roundSeconds":60,"restSeconds":10,"rounds":2,"prepSeconds":5,"warningSeconds":0},"matchSeconds":300}"#
        XCTAssertNil(try AppSnapshot.decode(Data(old.utf8)).keepScreenAwake)
    }

    // MARK: Nothing from other editions

    func testNoOtherEditionNamesInTheAppSources() throws {
        let sources = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Advantage")
        let files = try XCTUnwrap(FileManager.default.enumerator(at: sources, includingPropertiesForKeys: nil))
        let banned = ["student", "instructor", "gracie", "ellijay", "pro edition"]
        var checked = 0
        for case let url as URL in files where url.pathExtension == "swift" {
            checked += 1
            let text = try String(contentsOf: url, encoding: .utf8).lowercased()
            for word in banned {
                XCTAssertFalse(text.contains(word), "\(url.lastPathComponent) mentions \"\(word)\". Nothing from other editions may appear in this app.")
            }
        }
        XCTAssertGreaterThan(checked, 10)
    }
}

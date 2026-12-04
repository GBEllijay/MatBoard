import AVFoundation
import XCTest
@testable import Advantage

final class ModelTests: XCTestCase {
    func testScoringAndUndo() {
        var s = ScoreState()
        s.apply(.two, to: .a)
        s.apply(.four, to: .b)
        s.apply(.advantage, to: .a)
        XCTAssertEqual(s.leader?.winner, .b)
        s.undo()
        s.undo()
        XCTAssertEqual(s.leader, MatchResult(winner: .a, method: .points))
        s.apply(.penalty, to: .a, delta: -1)
        XCTAssertEqual(s.a.penalties, 0)
    }

    func testHoldToSubtractNeverBelowZero() {
        var s = ScoreState()
        s.bump(.points, on: .a, by: 1)
        s.bump(.points, on: .a, by: 1)
        XCTAssertEqual(s.a.points, 2)
        s.bump(.points, on: .a, by: -1)
        XCTAssertEqual(s.a.points, 1, "Hold subtracts one point")
        s.bump(.points, on: .a, by: -1)
        XCTAssertEqual(s.a.points, 0)
        s.bump(.points, on: .a, by: -1)
        XCTAssertEqual(s.a.points, 0, "Hold never takes a field below zero")
        XCTAssertTrue(s.canUndo)

        s.bump(.advantages, on: .b, by: 1)
        XCTAssertEqual(s.b.advantages, 1)
        s.bump(.advantages, on: .b, by: -1)
        s.bump(.advantages, on: .b, by: -1)
        XCTAssertEqual(s.b.advantages, 0)

        s.bump(.penalties, on: .a, by: 1)
        s.bump(.penalties, on: .a, by: 1)
        XCTAssertEqual(s.a.penalties, 2)
        s.bump(.penalties, on: .a, by: -1)
        XCTAssertEqual(s.a.penalties, 1)
        s.bump(.penalties, on: .a, by: -1)
        s.bump(.penalties, on: .a, by: -1)
        XCTAssertEqual(s.a.penalties, 0)

        s.undo()
        XCTAssertEqual(s.a.penalties, 1, "Undo restores the last successful hold")
    }


    func testTieBreaks() {
        var s = ScoreState()
        s.apply(.advantage, to: .b)
        XCTAssertEqual(s.leader, MatchResult(winner: .b, method: .advantage))
        s.apply(.advantage, to: .a)
        s.apply(.penalty, to: .b)
        XCTAssertEqual(s.leader, MatchResult(winner: .a, method: .penalties))
    }

    func testSeedOrder() {
        XCTAssertEqual(BracketBuilder.seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6])
    }

    func testBracketWithByesFinishes() {
        let entrants = SampleData.roster.prefix(5).map(Entrant.init)
        var t = BracketBuilder.build(name: "T", division: "D", entrants: Array(entrants))
        XCTAssertEqual(t.roundCount, 3)
        for _ in 0..<t.roundCount {
            for b in t.bouts where b.isReady {
                t = BracketBuilder.record(t, boutID: b.id, winner: b.a!, method: .points, score: nil)
            }
        }
        XCTAssertEqual(t.champion?.name, entrants[0].name)
        XCTAssertEqual(t.podium.third.count, 2)
    }

    func testChangingResultClearsLaterBouts() {
        let entrants = SampleData.roster.prefix(4).map(Entrant.init)
        var t = BracketBuilder.build(name: "T", division: "D", entrants: Array(entrants))
        for _ in 0..<2 {
            for b in t.bouts where b.isReady {
                t = BracketBuilder.record(t, boutID: b.id, winner: b.a!, method: .points, score: nil)
            }
        }
        XCTAssertTrue(t.isFinished)
        let semi = t.bouts(inRound: 0)[0]
        t = BracketBuilder.record(t, boutID: semi.id, winner: semi.b!, method: .submission, score: nil)
        XCTAssertFalse(t.isFinished)
        XCTAssertEqual(t.final?.a, semi.b)
    }

    func testBackupRoundTripAndRejectsOtherFiles() throws {
        let t = BracketBuilder.build(name: "T", division: "D", entrants: SampleData.roster.map(Entrant.init))
        let snap = AppSnapshot(roster: SampleData.roster, tournaments: [t], timer: TimerConfig(roundSeconds: 360), matchSeconds: 420)
        let back = try AppSnapshot.decode(try snap.encoded())
        XCTAssertEqual(back.roster, snap.roster)
        XCTAssertEqual(back.tournaments.first?.bouts, t.bouts)
        XCTAssertEqual(back.tournaments.first?.entrants, t.entrants)
        XCTAssertEqual(back.timer, snap.timer)
        XCTAssertEqual(back.matchSeconds, 420)
        XCTAssertThrowsError(try AppSnapshot.decode(Data("{\"format\":\"other\",\"version\":1,\"roster\":[],\"tournaments\":[],\"timer\":{\"roundSeconds\":1,\"restSeconds\":1,\"rounds\":1,\"prepSeconds\":0,\"warningSeconds\":0},\"matchSeconds\":1}".utf8)))
    }

    func testCueFilesShipAndLoad() throws {
        for sound in CueSound.allCases {
            let url = try XCTUnwrap(Cues.url(for: sound), "\(sound.rawValue) is not in the app bundle")
            let player = try AVAudioPlayer(contentsOf: url)
            XCTAssertGreaterThan(player.duration, 0.3, sound.rawValue)
        }
    }

    func testCueChoicesMapToFilesAndDefaultLikeWebsite() {
        UserDefaults.standard.removeObject(forKey: CuePrefs.endKey)
        UserDefaults.standard.removeObject(forKey: CuePrefs.startKey)
        XCTAssertEqual(CuePrefs.endCue, .buzzer)
        XCTAssertEqual(CuePrefs.startCue, .combate)
        XCTAssertEqual(Cues.sound(forEnd: .buzzer, match: false), .endBuzzerRound)
        XCTAssertEqual(Cues.sound(forEnd: .buzzer, match: true), .endBuzzerMatch)
        XCTAssertEqual(Cues.sound(forEnd: .bell, match: false), .endBellRound)
        XCTAssertEqual(Cues.sound(forEnd: .bell, match: true), .endBellMatch)
        XCTAssertEqual(Cues.sound(forEnd: .parou, match: true), .parou)
        XCTAssertEqual(Cues.sound(forStart: .beep), .startBeep)
        XCTAssertEqual(Cues.sound(forStart: .combate), .combate)
        CuePrefs.endCue = .bell
        XCTAssertEqual(CuePrefs.endCue, .bell)
        UserDefaults.standard.set("nonsense", forKey: CuePrefs.endKey)
        XCTAssertEqual(CuePrefs.endCue, .buzzer)
        UserDefaults.standard.removeObject(forKey: CuePrefs.endKey)
    }

    func testSoundChoicesTravelInBackupAndOldBackupsStillImport() throws {
        let snap = AppSnapshot(endCue: "parou", startCue: "beep")
        let back = try AppSnapshot.decode(try snap.encoded())
        XCTAssertEqual(back.endCue, "parou")
        XCTAssertEqual(back.startCue, "beep")
        let old = #"{"format":"advantage-bjj-scoreboard-backup","version":1,"roster":[],"tournaments":[],"timer":{"roundSeconds":60,"restSeconds":10,"rounds":2,"prepSeconds":5,"warningSeconds":0},"matchSeconds":300}"#
        let s = try AppSnapshot.decode(Data(old.utf8))
        XCTAssertNil(s.endCue)
        XCTAssertNil(s.startCue)
    }

    func testSkipLandsExactlyOnPhaseBoundary() {
        let c = TimerConfig(roundSeconds: 60, restSeconds: 10, rounds: 2, prepSeconds: 5, warningSeconds: 0)
        // prep ends at 5, round 1 at 65, rest at 75, round 2 (and total) at 135
        XCTAssertEqual(RoundSchedule.nextBoundary(config: c, elapsed: 0), 5)
        XCTAssertEqual(RoundSchedule.nextBoundary(config: c, elapsed: 30.3), 65)
        XCTAssertEqual(RoundSchedule.nextBoundary(config: c, elapsed: 65), 75)
        XCTAssertEqual(RoundSchedule.nextBoundary(config: c, elapsed: 66.4), 75)
        XCTAssertEqual(RoundSchedule.nextBoundary(config: c, elapsed: 75), 135)
        XCTAssertNil(RoundSchedule.nextBoundary(config: c, elapsed: 135))
        // Skipping from mid-rest must give round 2 its full length (the old code started it ~0.6s used).
        let b = RoundSchedule.nextBoundary(config: c, elapsed: 66.4)!
        let s = RoundSchedule.snapshot(config: c, elapsed: b)
        XCTAssertEqual(s.phase, .work(round: 2))
        XCTAssertEqual(s.remaining, 60)
        // Old behaviour for comparison: elapsed + rounded-up remaining overshoots.
        let old = 66.4 + Double(RoundSchedule.snapshot(config: c, elapsed: 66.4).remaining)
        XCTAssertGreaterThan(old, b)
        // No rest configured: round 1 boundary rolls straight into round 2.
        let nr = TimerConfig(roundSeconds: 60, restSeconds: 0, rounds: 2, prepSeconds: 0, warningSeconds: 0)
        XCTAssertEqual(RoundSchedule.nextBoundary(config: nr, elapsed: 59.5), 60)
        XCTAssertEqual(RoundSchedule.nextBoundary(config: nr, elapsed: 60), 120)
    }

    func testRoundSchedule() {
        let c = TimerConfig(roundSeconds: 60, restSeconds: 10, rounds: 2, prepSeconds: 5, warningSeconds: 0)
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 0).phase, .prep)
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 5).phase, .work(round: 1))
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 66).phase, .rest(afterRound: 1))
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 75).phase, .work(round: 2))
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 135).phase, .done)
        XCTAssertEqual(RoundSchedule.totalSeconds(c), 135)
    }

    func testWarningDefaultIsTenSecondsAndSavedChoiceIsKept() throws {
        XCTAssertEqual(TimerConfig().warningSeconds, 10)
        // A backup that already stored 30 keeps 30; only the default for new configs changes.
        let saved = #"{"format":"advantage-bjj-scoreboard-backup","version":1,"roster":[],"tournaments":[],"timer":{"roundSeconds":60,"restSeconds":10,"rounds":2,"prepSeconds":5,"warningSeconds":30},"matchSeconds":300}"#
        let decoded = try AppSnapshot.decode(Data(saved.utf8))
        XCTAssertEqual(decoded.timer.warningSeconds, 30)
        XCTAssertEqual(AppSnapshot().timer.warningSeconds, 10)
    }

    func testProductIDs() {
        XCTAssertEqual(ProductIDs.unlock, "com.advantagebjjtimer.unlock")
        XCTAssertEqual(ProductIDs.monthly, "com.advantagebjjtimer.monthly")
    }
}

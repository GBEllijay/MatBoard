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

    func testRoundSchedule() {
        let c = TimerConfig(roundSeconds: 60, restSeconds: 10, rounds: 2, prepSeconds: 5, warningSeconds: 0)
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 0).phase, .prep)
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 5).phase, .work(round: 1))
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 66).phase, .rest(afterRound: 1))
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 75).phase, .work(round: 2))
        XCTAssertEqual(RoundSchedule.snapshot(config: c, elapsed: 135).phase, .done)
        XCTAssertEqual(RoundSchedule.totalSeconds(c), 135)
    }

    func testProductIDs() {
        XCTAssertEqual(ProductIDs.unlock, "com.advantagebjjtimer.unlock")
        XCTAssertEqual(ProductIDs.monthly, "com.advantagebjjtimer.monthly")
    }
}

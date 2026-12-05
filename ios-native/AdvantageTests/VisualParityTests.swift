import UIKit
import XCTest
@testable import Advantage

final class VisualParityTests: XCTestCase {
    func testEveryScoreboardSkinHasItsOwnFamily() {
        let ids = SkinCatalog.scoreboardPickerIDs
        let families = ids.map { BoardCatalog.family($0).rawValue }
        XCTAssertEqual(Set(families).count, ids.count)
        XCTAssertEqual(families.count, 21)
        for id in BoardCatalog.kidsIDs {
            XCTAssertFalse(ids.contains(id), "\(id) is a bracket wallpaper, not a Live Bout skin")
            XCTAssertTrue(SkinCatalog.bracketPickerIDs.contains(id))
            XCTAssertEqual(BoardCatalog.frame(id), .kidsWallpaper)
            XCTAssertEqual(BoardCatalog.wallpaper(id), id)
        }
        XCTAssertEqual(BoardCatalog.family("QUICK_RESULT"), .quickResult)
        XCTAssertEqual(BoardCatalog.frame("QUICK_RESULT"), .mock)
        XCTAssertNotEqual(BoardCatalog.frame("OLD_SCHOOL"), BoardCatalog.frame("MOCK_TOURNAMENT"))
        XCTAssertNotEqual(BoardCatalog.frame("CLEAN_MAT_BROADCAST"), BoardCatalog.frame("SPLIT_FLAP_PRO"))
        XCTAssertNotEqual(BoardCatalog.frame("heavy-metal"), BoardCatalog.frame("kids-sticker"))
        XCTAssertEqual(BoardCatalog.frame("creature-anime"), .poster)
        XCTAssertEqual(BoardCatalog.frame("arcade-fighter"), .arcadeFighter)
        XCTAssertNotEqual(BoardCatalog.wordFace("heavy-metal"), BoardCatalog.numberFace("heavy-metal"))
        XCTAssertEqual(BoardCatalog.numberFace("heavy-metal"), "Anton-Regular")
        XCTAssertEqual(BoardCatalog.wordFace("heavy-metal"), "PirataOne-Regular")
    }

    func testInterFaceIsLoadable() {
        // UIFont(name:) uses the PostScript name registered from the bundled file.
        let extra = UIFont(name: BoardCatalog.SiteFace.interExtraBold, size: 20)
        let black = UIFont(name: BoardCatalog.SiteFace.interBlack, size: 20)
        XCTAssertNotNil(extra, "Inter ExtraBold missing. Families: \(UIFont.familyNames)")
        XCTAssertNotNil(black, "Inter Black missing. Families: \(UIFont.familyNames)")
        XCTAssertTrue(UIFont.familyNames.contains("Inter"), "Families: \(UIFont.familyNames)")
    }

    func testWebsiteClockPadding() {
        // formatMmSs pads minutes. formatMss does not. The big clock uses the first.
        XCTAssertEqual(BoardCatalog.formatMmSs(300), "05:00")
        XCTAssertEqual(BoardCatalog.formatMmSs(5), "00:05")
        XCTAssertEqual(BoardCatalog.formatMss(300), "5:00")
        XCTAssertEqual(BoardCatalog.formatMss(5), "0:05")
        XCTAssertEqual(BoardCatalog.formatMmSs(0), "00:00")
    }

    func testKidsSettingsTravelInTheBackup() throws {
        var snap = AppSnapshot()
        snap.kidsSkin = "ocean"
        snap.kidsMascot = false
        snap.kidsEnabled = true
        snap.scoreboardSkin = "kids-ocean"
        let back = try AppSnapshot.decode(try snap.encoded())
        XCTAssertEqual(back.kidsSkin, "ocean")
        XCTAssertEqual(back.kidsMascot, false)
        XCTAssertEqual(back.kidsEnabled, true)
        let old = #"{"format":"advantage-bjj-scoreboard-backup","version":1,"roster":[],"tournaments":[],"timer":{"roundSeconds":60,"restSeconds":10,"rounds":2,"prepSeconds":5,"warningSeconds":0},"matchSeconds":300}"#
        let legacy = try AppSnapshot.decode(Data(old.utf8))
        XCTAssertNil(legacy.kidsSkin)
        XCTAssertNil(legacy.kidsMascot)
        XCTAssertNil(legacy.kidsEnabled)
    }

    func testDqReactionPlaysOnlyWhenTheEggIsOn() {
        XCTAssertTrue(DqWalkoff.shouldPlay(easterEggs: true, method: .disqualification))
        XCTAssertFalse(DqWalkoff.shouldPlay(easterEggs: false, method: .disqualification))
        XCTAssertFalse(DqWalkoff.shouldPlay(easterEggs: true, method: .points))
        XCTAssertEqual(DqWalkoff.frameCount, 186)
        XCTAssertEqual(DqWalkoff.stillSeconds, 2.4)
    }

    func testGrandmasterDNodHolds() {
        XCTAssertFalse(GrandmasterNod.showing(elapsed: 0))
        XCTAssertFalse(GrandmasterNod.showing(elapsed: 0.35))
        XCTAssertTrue(GrandmasterNod.showing(elapsed: 0.35 + 3.4 * 0.20))
        XCTAssertFalse(GrandmasterNod.showing(elapsed: 0.35 + 3.4 * 0.35))
        XCTAssertTrue(GrandmasterNod.showing(elapsed: 0.35 + 3.4 * 0.50))
        XCTAssertFalse(GrandmasterNod.showing(elapsed: 0.35 + 3.4))
    }

    func testOldRosterRowsStillDecode() throws {
        let json = #"{"id":"11111111-1111-1111-1111-111111111111","name":"Ana","belt":"purple","team":"North"}"#
        let c = try JSONDecoder().decode(Competitor.self, from: Data(json.utf8))
        XCTAssertEqual(c.name, "Ana")
        XCTAssertEqual(c.belt, .purple)
        XCTAssertEqual(c.team, "North")
        XCTAssertEqual(c.weight, "")
        XCTAssertEqual(c.age, "")
    }

    func testSemifinalsFitAPortraitPhone() {
        let width: CGFloat = 390
        XCTAssertTrue(BracketFit.fitsWithoutScrolling(rounds: 2, width: width))
        XCTAssertTrue(BracketFit.fitsWithoutScrolling(rounds: 3, width: width))
        XCTAssertTrue(BracketFit.fitsWithoutScrolling(rounds: 4, width: width))
        let three = BracketFit.columnWidth(rounds: 3, width: width)
        XCTAssertGreaterThan(three * 3 + 20, 300)
        XCTAssertLessThanOrEqual(three * 3 + 20 + 32, width + 0.5)
    }

    func testFlipHingeAndTatamiFace() {
        XCTAssertTrue(FlipMotion.hingeIsTopLeaf)
        XCTAssertEqual(FlipMotion.startDegrees, -72)
        XCTAssertEqual(TatamiPlate.face, BoardCatalog.SiteFace.interBlack)
        XCTAssertEqual(BoardCatalog.wordFace("woodblock"), BoardCatalog.SiteFace.dmSerif)
        XCTAssertEqual(BoardCatalog.headerFace("woodblock"), BoardCatalog.SiteFace.frauncesExtraBold)
        XCTAssertEqual(BoardCatalog.numberFace("woodblock"), BoardCatalog.SiteFace.interExtraBold)
        XCTAssertEqual(BoardCatalog.wordFace("kids-arcade"), BoardCatalog.SiteFace.fredokaBold)
        XCTAssertEqual(BoardCatalog.headerFace("kids-sticker"), BoardCatalog.SiteFace.luckiest)
        XCTAssertEqual(BoardCatalog.wordFace("idol-hunters"), BoardCatalog.SiteFace.barlowExtraBold)
        XCTAssertEqual(BoardCatalog.wordFace("shinobi-anime"), BoardCatalog.SiteFace.dela)
        XCTAssertEqual(BoardCatalog.wordFace("mech-battle"), BoardCatalog.SiteFace.sairaExtraBold)
        XCTAssertEqual(SkinCatalog.timerFontName("kids-arcade"), BoardCatalog.SiteFace.fredokaBold)
    }

    func testDefaultBreakMatchesTheWebsite() {
        XCTAssertEqual(TimerConfig().restSeconds, 30)
    }

    func testEndlessRoundsNeverFinish() {
        let config = TimerConfig(roundSeconds: 60, restSeconds: 30, rounds: 2, prepSeconds: 0, warningSeconds: 0, endless: true)
        let third = RoundSchedule.snapshot(config: config, elapsed: 60 + 30 + 60 + 30 + 10)
        guard case .work(let round) = third.phase else { return XCTFail("expected work, got \(third.phase)") }
        XCTAssertEqual(round, 3)
        XCTAssertNotNil(RoundSchedule.nextBoundary(config: config, elapsed: 5000))
        let counted = RoundSchedule.snapshot(config: TimerConfig(roundSeconds: 60, restSeconds: 0, rounds: 1, prepSeconds: 0, warningSeconds: 0), elapsed: 61)
        XCTAssertEqual(counted.phase, .done)
    }

    func testOldTimerBackupLeavesEndlessOff() throws {
        let old = #"{"format":"advantage-bjj-scoreboard-backup","version":1,"roster":[],"tournaments":[],"timer":{"roundSeconds":60,"restSeconds":10,"rounds":2,"prepSeconds":5,"warningSeconds":0},"matchSeconds":300}"#
        let legacy = try AppSnapshot.decode(Data(old.utf8))
        XCTAssertEqual(legacy.timer.endless, false)
    }

    func testRosterCsvMatchesTheWebsiteColumns() {
        let rows = [
            RosterCsv.Row(name: "Ana Ribeiro", gym: "North Ridge", weight: "140", division: "Adult", age: "29", rank: "Purple"),
            RosterCsv.Row(name: "Sam \"Okafor\"", gym: "River, Bend", weight: "", division: "", age: "", rank: "White"),
        ]
        let csv = RosterCsv.format(rows)
        XCTAssertTrue(csv.hasPrefix("\u{FEFF}name,gym,weight,division,age,rank\r\n"))
        let parsed = RosterCsv.parse(csv)
        XCTAssertNil(parsed.error)
        XCTAssertEqual(parsed.rows.count, 2)
        XCTAssertEqual(parsed.rows[1].name, "Sam \"Okafor\"")
        XCTAssertEqual(parsed.rows[1].gym, "River, Bend")
        XCTAssertEqual(RosterCsv.belt(for: "Grey belt"), .grey)
        XCTAssertEqual(RosterCsv.belt(for: "Black"), .black)
        let bad = RosterCsv.parse("name,gym\nAna,North\n")
        XCTAssertEqual(bad.error, "The first row must be name,gym,weight,division,age,rank.")
    }
}

import XCTest
@testable import Advantage

/// The round timer picker must not list scoreboard skins. The website still mixes them;
/// this app keeps the two lists apart.
final class SkinCatalogTests: XCTestCase {
    private let scoreboardSkinIDs: Set<String> = [
        "MOCK_TOURNAMENT", "OLD_SCHOOL", "QUICK_RESULT",
        "CLEAN_MAT_BROADCAST", "SPLIT_FLAP_PRO", "HIGH_CONTRAST_DAYLIGHT",
    ]

    func testTimerPickerStartsWithClassicThenAdvantage() {
        let timer = SkinCatalog.timerPickerIDs
        XCTAssertEqual(SkinCatalog.defaultTimer, "classic")
        XCTAssertEqual(Array(timer.prefix(6)), [
            "classic", "themed", "LED_GYM_WALL", "TRUE_FLIP_INTERVAL", "WORK_REST_TATAMI", "OLD_SCHOOL",
        ])
        XCTAssertEqual(SkinCatalog.label("classic"), "Classic")
        XCTAssertEqual(SkinCatalog.label("themed"), "Advantage")
        XCTAssertEqual(SkinCatalog.timerSkin(nil), "classic")
        XCTAssertEqual(SkinCatalog.timerSkin("themed"), "themed")
        XCTAssertEqual(SkinCatalog.timerSkin("classic"), "classic")
        // A scoreboard id saved on the timer falls back to Classic. Old School is the exception: the website lists it as a timer skin.
        let offTheTimer = scoreboardSkinIDs.subtracting(["OLD_SCHOOL"])
        XCTAssertTrue(Set(timer).isDisjoint(with: offTheTimer))
        XCTAssertTrue(timer.contains("OLD_SCHOOL"))
        for id in scoreboardSkinIDs {
            XCTAssertTrue(SkinCatalog.scoreboardPickerIDs.contains(id))
        }
        for id in SkinCatalog.timerOnlyIDs {
            XCTAssertFalse(SkinCatalog.scoreboardPickerIDs.contains(id), "\(id) is a timer skin")
        }
        XCTAssertFalse(SkinCatalog.scoreboardPickerIDs.contains("calcadao"))
        XCTAssertTrue(timer.contains("calcadao"))
        XCTAssertEqual(SkinCatalog.timerSkin("MOCK_TOURNAMENT"), "classic")
        XCTAssertEqual(SkinCatalog.scoreboardSkin("LED_GYM_WALL"), "MOCK_TOURNAMENT")
    }

    func testLegacyPolishedNamesResolveAndStayOnBothScreens() {
        XCTAssertEqual(SkinCatalog.timerSkin("keynote"), "stage")
        XCTAssertEqual(SkinCatalog.scoreboardSkin("KEYNOTE"), "stage")
        XCTAssertEqual(SkinCatalog.scoreboardSkin("KIDS_ARCADE"), "kids-arcade")
        XCTAssertEqual(SkinCatalog.bracketSkin("bright"), "advantage")
        XCTAssertEqual(SkinCatalog.defaultBracket, "comp-arena")
        XCTAssertEqual(SkinCatalog.bracketSkin(nil), "comp-arena")
        XCTAssertEqual(SkinCatalog.label("comp-arena"), "Arena")
        XCTAssertEqual(SkinCatalog.label("comp-podium"), "Championship Podium")
        XCTAssertEqual(SkinCatalog.label("comp-mat"), "Competition Mat")
        XCTAssertEqual(SkinCatalog.label("podium"), "Podium & Mat Strip")
        XCTAssertEqual(
            Array(SkinCatalog.bracketPickerIDs.prefix(6)),
            ["advantage", "dark", "podium", "comp-arena", "comp-podium", "comp-mat"]
        )
        XCTAssertTrue(SkinCatalog.scoreboardPickerIDs.contains("heavy-metal"))
        XCTAssertTrue(SkinCatalog.timerPickerIDs.contains("heavy-metal"))
        XCTAssertTrue(SkinCatalog.bracketPickerIDs.contains("heavy-metal"))
        XCTAssertEqual(SkinCatalog.label("LED_GYM_WALL"), "LED Gym Wall Clock")
        XCTAssertEqual(SkinCatalog.stackFaces(in: SkinCatalog.timerPickerIDs, selected: "LED_GYM_WALL").last, "LED_GYM_WALL")
    }

    func testSkinsAndExtraLoudTravelInTheBackup() throws {
        var snap = AppSnapshot()
        snap.scoreboardSkin = "woodblock"
        snap.timerSkin = "LED_GYM_WALL"
        snap.bracketSkin = "brasil"
        snap.extraLoud = true
        let back = try AppSnapshot.decode(try snap.encoded())
        XCTAssertEqual(back.scoreboardSkin, "woodblock")
        XCTAssertEqual(back.timerSkin, "LED_GYM_WALL")
        XCTAssertEqual(back.bracketSkin, "brasil")
        XCTAssertEqual(back.extraLoud, true)
        XCTAssertEqual(SkinCatalog.scoreboardSkin(back.scoreboardSkin), "woodblock")
        XCTAssertEqual(SkinCatalog.timerSkin(back.timerSkin), "LED_GYM_WALL")

        let old = #"{"format":"advantage-bjj-scoreboard-backup","version":1,"roster":[],"tournaments":[],"timer":{"roundSeconds":60,"restSeconds":10,"rounds":2,"prepSeconds":5,"warningSeconds":0},"matchSeconds":300}"#
        let legacy = try AppSnapshot.decode(Data(old.utf8))
        XCTAssertNil(legacy.scoreboardSkin)
        XCTAssertNil(legacy.timerSkin)
        XCTAssertNil(legacy.bracketSkin)
        XCTAssertNil(legacy.extraLoud)
        XCTAssertEqual(SkinCatalog.scoreboardSkin(legacy.scoreboardSkin), SkinCatalog.defaultScoreboard)
        XCTAssertEqual(SkinCatalog.timerSkin(legacy.timerSkin), SkinCatalog.defaultTimer)
    }

    func testAdvantageWinNeedsTiedPointsAndMoreAdvantages() {
        let tied = SideScore(points: 2, advantages: 1, penalties: 0)
        let behind = SideScore(points: 2, advantages: 0, penalties: 0)
        let ahead = SideScore(points: 4, advantages: 0, penalties: 0)
        XCTAssertTrue(AdvantageEgg.isAdvantageWin(method: .points, winner: .a, a: tied, b: behind))
        XCTAssertTrue(AdvantageEgg.isAdvantageWin(method: .advantage, winner: .b, a: behind, b: tied))
        XCTAssertFalse(AdvantageEgg.isAdvantageWin(method: .points, winner: .a, a: ahead, b: behind))
        XCTAssertFalse(AdvantageEgg.isAdvantageWin(method: .submission, winner: .a, a: tied, b: behind))
        XCTAssertFalse(AdvantageEgg.isAdvantageWin(method: .decision, winner: .a, a: tied, b: behind))
        XCTAssertTrue(AdvantageEgg.kidsBeltToBlue(from: .green, to: .blue))
        XCTAssertFalse(AdvantageEgg.kidsBeltToBlue(from: .white, to: .blue))
    }

    func testLedAndFlipClocksFitAPortraitPhone() {
        // Width 402 is the phone that clipped: min(h*0.32, w*0.38) made ~153pt digits and a ~415pt row.
        let width: CGFloat = 402
        let height: CGFloat = 874
        let led = RoundClockFit.ledDigitHeight(width: width, height: height, landscape: false)
        let ledRow = led * (64 / 112) * 4 + led * 0.09 + RoundClockFit.ledChrome(landscape: false)
        XCTAssertLessThanOrEqual(ledRow, width + 0.5)
        XCTAssertLessThan(led, width * 0.38)
        let flip = RoundClockFit.flipCardHeight(width: width, height: height, landscape: false)
        let flipRow = flip * (0.72 * 4 + 0.3) + 88
        XCTAssertLessThanOrEqual(flipRow, width + 0.5)
        XCTAssertLessThan(flip, width * 0.36)
    }

    func testLedGymWallClockIsRedInWorkAndAmberInRest() {
        XCTAssertEqual(SkinCatalog.timerInkHex(id: "LED_GYM_WALL", resting: false), 0xFF3B30)
        XCTAssertEqual(SkinCatalog.timerInkHex(id: "LED_GYM_WALL", resting: true), 0xFBBF24)
        XCTAssertEqual(SkinCatalog.ledPrepInkHex, 0xFF3B30)
        XCTAssertEqual(SkinCatalog.ledHousingBorderHex(resting: false, finalTen: false), 0x262C38)
        XCTAssertEqual(SkinCatalog.ledHousingBorderHex(resting: true, finalTen: false), 0x4A3414)
        XCTAssertEqual(SkinCatalog.ledHousingBorderHex(resting: true, finalTen: true), 0xFF3B30)
        XCTAssertEqual(LedGlyph.lit("1"), [false, true, true, false, false, false, false])
        XCTAssertEqual(LedGlyph.lit("8")?.filter { $0 }.count, 7)
        XCTAssertEqual(LedGlyph.lit("0")?.filter { $0 }.count, 6)
        XCTAssertNil(LedGlyph.lit(":"))
    }

    func testEndCueLabelMatchesTheWebsite() {
        XCTAssertEqual(EndCue.parou.label, "PAROU! (\"STOP!\")")
        XCTAssertEqual(EndCue.buzzer.label, "Buzzer")
        XCTAssertEqual(EndCue.bell.label, "Bell")
    }
}

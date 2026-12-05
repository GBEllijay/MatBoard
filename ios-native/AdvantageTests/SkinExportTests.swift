import UIKit
import XCTest
@testable import Advantage

final class SkinExportTests: XCTestCase {
    func testPhoneSizeFollowsAspectThenWidth() {
        XCTAssertEqual(SkinExport.sizeClass(idiom: "phone", view: CGSize(width: 375, height: 667)).id, "se")
        XCTAssertEqual(SkinExport.sizeClass(idiom: "phone", view: CGSize(width: 402, height: 874)).id, "phone")
        XCTAssertEqual(SkinExport.sizeClass(idiom: "phone", view: CGSize(width: 440, height: 956)).id, "max")
        XCTAssertEqual(SkinExport.sizeClass(idiom: "phone", view: CGSize(width: 874, height: 402)).id, "phone")
        XCTAssertEqual(SkinExport.sizeClass(idiom: "phone", view: CGSize(width: 956, height: 440)).id, "max")
    }

    func testPadSizeStaysOnPad() {
        XCTAssertEqual(SkinExport.sizeClass(idiom: "pad", view: CGSize(width: 744, height: 1133)).id, "mini")
        XCTAssertEqual(SkinExport.sizeClass(idiom: "pad", view: CGSize(width: 820, height: 1180)).id, "air")
        XCTAssertEqual(SkinExport.sizeClass(idiom: "pad", view: CGSize(width: 1032, height: 1376)).id, "pro")
        XCTAssertEqual(SkinExport.sizeClass(idiom: "pad", view: CGSize(width: 1180, height: 820)).id, "air")
        XCTAssertEqual(SkinExport.sizeClass(idiom: "phone", view: CGSize(width: 1032, height: 1376)).idiom, "phone")
    }

    func testEveryLiveSkinHasACaptureForEachSize() throws {
        let sizes = ["se", "phone", "max", "mini", "air", "pro"]
        let orientations = ["portrait", "landscape"]
        var missing: [String] = []
        func check(role: String, id: String, phase: String? = nil) {
            for size in sizes {
                for orientation in orientations {
                    let name = SkinExport.assetName(role: role, id: id, size: size, orientation: orientation, phase: phase)
                    let json = Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "SkinExport")
                        ?? Bundle.main.url(forResource: name, withExtension: "json")
                    if json == nil || UIImage(named: name) == nil {
                        missing.append(name)
                    }
                }
            }
        }
        for id in SkinCatalog.scoreboardPickerIDs {
            XCTAssertFalse(BoardCatalog.isKids(id), "kids wallpapers stay off Live Bout")
            check(role: "scoreboard", id: id)
        }
        for id in SkinCatalog.timerPickerIDs {
            check(role: "timer", id: id, phase: "work")
            check(role: "timer", id: id, phase: "break")
        }
        let notOnWebsite = Set(["comp-arena", "comp-podium", "comp-mat"])
        for id in SkinCatalog.bracketPickerIDs where !notOnWebsite.contains(id) {
            check(role: "bracket", id: id)
        }
        XCTAssertTrue(missing.isEmpty, missing.prefix(12).joined(separator: ", "))
    }
}

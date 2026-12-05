import SwiftUI

/// One measured control from `scripts/ios-skin-export`. Coordinates are CSS pixels of the
/// board that was screenshotted, not the 3x PNG.
struct SkinField: Codable, Equatable {
    var role: String
    var x: Double
    var y: Double
    var w: Double
    var h: Double
    var fontFamily: String
    var fontWeight: String
    var fontSize: Double
    var color: String
    var letterSpacing: String
    var textShadow: String
    var textAlign: String
    var matchId: String?
    var side: String?
    var sample: String?
}

struct SkinViewport: Codable, Equatable {
    var w: Double
    var h: Double
    var dpr: Int
}

struct SkinTarget: Codable, Equatable {
    var w: Double
    var h: Double
}

struct SkinLayout: Codable, Equatable {
    var id: String
    var role: String
    var size: String
    var idiom: String
    var orientation: String
    var phase: String?
    var target: SkinTarget
    var viewport: SkinViewport
    var background: String
    var painted: String?
    var fields: [SkinField]
}

/// One capture size. Portrait width and height; landscape swaps them.
struct SkinSizeClass: Equatable {
    var id: String
    var idiom: String
    var width: CGFloat
    var height: CGFloat
}

/// Loads the website export. The PNG lives in the asset catalog; the JSON is bundled
/// beside it from `Advantage/SkinExport`.
enum SkinExport {
    /// iPhone SE, 17/Pro, Pro Max, then iPad mini, Air 11-inch, and Pro 13-inch.
    static let sizeClasses: [SkinSizeClass] = [
        SkinSizeClass(id: "se", idiom: "phone", width: 375, height: 667),
        SkinSizeClass(id: "phone", idiom: "phone", width: 402, height: 874),
        SkinSizeClass(id: "max", idiom: "phone", width: 440, height: 956),
        SkinSizeClass(id: "mini", idiom: "pad", width: 744, height: 1133),
        SkinSizeClass(id: "air", idiom: "pad", width: 820, height: 1180),
        SkinSizeClass(id: "pro", idiom: "pad", width: 1032, height: 1376),
    ]

    static func assetName(role: String, id: String, size: String, orientation: String, phase: String? = nil) -> String {
        var raw = "\(role)-\(id)-\(size)-\(orientation)"
        if let phase, !phase.isEmpty { raw += "-\(phase)" }
        let folded = raw.lowercased().map { ch -> Character in
            ch.isLetter || ch.isNumber ? ch : "-"
        }
        var collapsed = ""
        for ch in folded {
            if ch == "-", collapsed.last == "-" { continue }
            collapsed.append(ch)
        }
        return "export-" + collapsed.trimmingCharacters(in: CharacterSet(charactersIn: "-"))
    }

    /// Same idiom and orientation, then the nearest aspect. A near-tie uses the closer width
    /// so 402 and 440, which share an aspect, do not borrow each other's capture.
    static func sizeClass(idiom: String, view: CGSize) -> SkinSizeClass {
        let landscape = view.width > view.height
        let aspect = view.width / max(view.height, 1)
        let pool = sizeClasses.filter { $0.idiom == idiom }
        return pool.min { a, b in
            func frame(_ item: SkinSizeClass) -> CGSize {
                landscape ? CGSize(width: item.height, height: item.width) : CGSize(width: item.width, height: item.height)
            }
            let af = frame(a)
            let bf = frame(b)
            let da = abs(af.width / af.height - aspect)
            let db = abs(bf.width / bf.height - aspect)
            if abs(da - db) > 0.02 { return da < db }
            return abs(af.width - view.width) < abs(bf.width - view.width)
        } ?? sizeClasses[1]
    }

    static func layout(id: String, role: String, size: String, orientation: String, phase: String? = nil) -> SkinLayout? {
        let name = assetName(role: role, id: id, size: size, orientation: orientation, phase: phase)
        let url = Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "SkinExport")
            ?? Bundle.main.url(forResource: name, withExtension: "json")
        guard let url, let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(SkinLayout.self, from: data)
    }

    /// One field per role. The clock is measured twice on some boards; keep the larger type.
    static func fields(_ layout: SkinLayout) -> [SkinField] {
        var best: [String: SkinField] = [:]
        for field in layout.fields {
            let key = "\(field.role)|\(field.matchId ?? "")|\(field.side ?? "")"
            if let existing = best[key] {
                if field.fontSize > existing.fontSize { best[key] = field }
            } else {
                best[key] = field
            }
        }
        return best.values.sorted { $0.y == $1.y ? $0.x < $1.x : $0.y < $1.y }
    }

    static func cssColor(_ css: String) -> Color {
        let numbers = css.split { !$0.isNumber && $0 != "." }.compactMap { Double($0) }
        guard numbers.count >= 3 else { return .white }
        let alpha = numbers.count >= 4 ? numbers[3] : 1
        return Color(.sRGB, red: numbers[0] / 255, green: numbers[1] / 255, blue: numbers[2] / 255, opacity: alpha)
    }

    static func tracking(_ css: String, scale: CGFloat) -> CGFloat {
        guard css != "normal", let value = Double(css.replacingOccurrences(of: "px", with: "")) else { return 0 }
        return CGFloat(value) * scale
    }

    /// PostScript name for a computed `font-family` and numeric weight, when that file is bundled.
    static func face(family: String, weight: String) -> String? {
        let family = family.lowercased()
        let weight = Int(weight) ?? 400
        if family.contains("inter") {
            if weight >= 900 { return BoardCatalog.SiteFace.interBlack }
            if weight >= 800 { return BoardCatalog.SiteFace.interExtraBold }
            if weight >= 700 { return "Inter-Bold" }
            if weight >= 600 { return "Inter-SemiBold" }
            return "Inter-Regular"
        }
        return nil
    }
}

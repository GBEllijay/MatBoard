import Foundation

/// Which designed board a skin id paints. One case per website skin, so a shared
/// color swap cannot stand in for a skin the site draws on its own.
enum BoardFamily: String, Equatable, Sendable {
    case mockTournament, quickResult, oldSchool, cleanBroadcast, splitFlap, daylight
    case kidsArcade, kidsSticker, stage, heavyMetal, brasil, woodblock
    case reggae, psychedelic, visionary
    case creature, idol, shinobi, dungeon, mech, arcade
    case kidsDinos, kidsUnicorns, kidsRobots, kidsSpace, kidsOcean, kidsSuperheroes
}

/// How a polished family is framed. Poster skins share one frame on the website
/// (`posterSkins.ts`) and still carry their own art. The other families do not.
enum BoardFrame: String, Equatable, Sendable {
    case mock, flaps, broadcast, splitFlap, daylight
    case arcadeKids, sticker, stage, metal, brasil, woodblock
    case reggae, psychedelic, visionary
    case poster, arcadeFighter
    case kidsWallpaper
}

enum BoardCatalog {
    /// Kids wallpapers. Ids match `src/lib/kidsScoreboard.ts` with a `kids-` prefix
    /// so they do not collide with the polished Kids Arcade / Kids Sticker skins.
    static let kidsIDs = [
        "kids-dinos", "kids-unicorns", "kids-robots", "kids-space", "kids-ocean", "kids-superheroes",
    ]

    static let kidsLabels: [String: String] = [
        "kids-dinos": "Dinos",
        "kids-unicorns": "Stars & unicorns",
        "kids-robots": "Robots",
        "kids-space": "Space",
        "kids-ocean": "Ocean",
        "kids-superheroes": "Superheroes",
    ]

    static func isKids(_ id: String) -> Bool { kidsIDs.contains(id) }

    static func family(_ id: String) -> BoardFamily {
        switch id {
        case "MOCK_TOURNAMENT": return .mockTournament
        case "QUICK_RESULT": return .quickResult
        case "OLD_SCHOOL": return .oldSchool
        case "CLEAN_MAT_BROADCAST": return .cleanBroadcast
        case "SPLIT_FLAP_PRO": return .splitFlap
        case "HIGH_CONTRAST_DAYLIGHT": return .daylight
        case "kids-arcade": return .kidsArcade
        case "kids-sticker": return .kidsSticker
        case "stage": return .stage
        case "heavy-metal": return .heavyMetal
        case "brasil": return .brasil
        case "woodblock": return .woodblock
        case "reggae": return .reggae
        case "psychedelic": return .psychedelic
        case "visionary": return .visionary
        case "creature-anime": return .creature
        case "idol-hunters": return .idol
        case "shinobi-anime": return .shinobi
        case "dungeon-quest": return .dungeon
        case "mech-battle": return .mech
        case "arcade-fighter": return .arcade
        case "kids-dinos": return .kidsDinos
        case "kids-unicorns": return .kidsUnicorns
        case "kids-robots": return .kidsRobots
        case "kids-space": return .kidsSpace
        case "kids-ocean": return .kidsOcean
        case "kids-superheroes": return .kidsSuperheroes
        default: return .mockTournament
        }
    }

    static func frame(_ id: String) -> BoardFrame {
        switch family(id) {
        case .mockTournament, .quickResult: return .mock
        case .oldSchool: return .flaps
        case .cleanBroadcast: return .broadcast
        case .splitFlap: return .splitFlap
        case .daylight: return .daylight
        case .kidsArcade: return .arcadeKids
        case .kidsSticker: return .sticker
        case .stage: return .stage
        case .heavyMetal: return .metal
        case .brasil: return .brasil
        case .woodblock: return .woodblock
        case .reggae: return .reggae
        case .psychedelic: return .psychedelic
        case .visionary: return .visionary
        case .creature, .idol, .shinobi, .dungeon, .mech: return .poster
        case .arcade: return .arcadeFighter
        case .kidsDinos, .kidsUnicorns, .kidsRobots, .kidsSpace, .kidsOcean, .kidsSuperheroes:
            return .kidsWallpaper
        }
    }

    /// Asset catalog name for a kids wallpaper, or a polished skin photograph.
    static func wallpaper(_ id: String) -> String? {
        if isKids(id) { return id }
        return SkinCatalog.timerBackgroundAsset(id)
    }

    /// Website `formatMmSs` (`src/lib/format.ts`). Big clocks pad the minutes: `05:00`.
    static func formatMmSs(_ seconds: Int) -> String {
        let total = max(0, seconds)
        return String(format: "%02d:%02d", total / 60, total % 60)
    }

    /// Website `formatMss`. Wheel labels and the kids live line do not pad the minutes: `5:00`.
    static func formatMss(_ seconds: Int) -> String {
        let total = max(0, seconds)
        return String(format: "%d:%02d", total / 60, total % 60)
    }

    /// Words face. Numbers on Heavy Metal stay Anton, matching `heavy-metal.css`.
    /// PostScript names of the faces the website CSS names, after the official files are bundled.
    enum SiteFace {
        static let interBlack = "Inter-Black"
        static let interExtraBold = "Inter-ExtraBold"
        static let frauncesExtraBold = "Fraunces-ExtraBold"
        static let frauncesBold = "Fraunces-Bold"
        static let dmSerif = "DMSerifDisplay-Regular"
        static let dmSerifItalic = "DMSerifDisplay-Italic"
        static let fredokaBold = "Fredoka-Bold"
        static let luckiest = "LuckiestGuy-Regular"
        static let barlowExtraBold = "BarlowCondensed-ExtraBold"
        static let dela = "DelaGothicOne-Regular"
        static let maShan = "MaShanZheng-Regular"
        static let sairaExtraBold = "SairaSemiCondensed-ExtraBold"
    }

    static func wordFace(_ id: String) -> String? {
        switch family(id) {
        case .heavyMetal: return "PirataOne-Regular"
        case .kidsSticker: return "LilitaOne"
        case .visionary: return "Cinzel-Bold"
        case .woodblock: return SiteFace.dmSerif
        case .stage: return "Oswald-Bold"
        case .shinobi: return SiteFace.dela
        case .kidsArcade: return SiteFace.fredokaBold
        case .creature: return "Baloo2-ExtraBold"
        case .psychedelic: return "Bungee-Regular"
        case .mech: return SiteFace.sairaExtraBold
        case .reggae: return "Kanit-ExtraBold"
        case .dungeon: return "Grenze-ExtraBold"
        case .arcade: return "RussoOne-Regular"
        case .idol: return SiteFace.barlowExtraBold
        default: return SkinCatalog.timerFontName(id)
        }
    }

    static func numberFace(_ id: String) -> String? {
        switch family(id) {
        case .heavyMetal, .idol, .shinobi: return "Anton-Regular"
        case .mech: return "OxaniumExtraLight-ExtraBold"
        case .woodblock, .visionary: return SiteFace.interExtraBold
        case .kidsArcade: return SiteFace.fredokaBold
        case .kidsSticker: return "LilitaOne"
        default: return wordFace(id)
        }
    }

    /// Header and label face when it is not the name face.
    static func headerFace(_ id: String) -> String? {
        switch family(id) {
        case .woodblock: return SiteFace.frauncesExtraBold
        case .kidsSticker: return SiteFace.luckiest
        default: return wordFace(id)
        }
    }
}

/// Portrait bracket columns. A phone-width tree through the semifinals stays on screen.
enum BracketFit {
    static func columnWidth(rounds: Int, width: CGFloat, spacing: CGFloat = 10, inset: CGFloat = 32) -> CGFloat {
        let n = CGFloat(max(rounds, 1))
        let available = width - inset - spacing * max(0, n - 1)
        return available / max(n, 1)
    }

    /// Four rounds (a 16-person tree, semifinals included) fit a 390-point phone. Larger trees scroll.
    static func fitsWithoutScrolling(rounds: Int, width: CGFloat, spacing: CGFloat = 10) -> Bool {
        if rounds <= 4 { return columnWidth(rounds: rounds, width: width, spacing: spacing) >= 64 }
        return columnWidth(rounds: rounds, width: width, spacing: spacing) >= 88
    }
}

/// Bracket Roster CSV, same columns as `src/lib/bracketRosterStore.ts`.
enum RosterCsv {
    static let headers = ["name", "gym", "weight", "division", "age", "rank"]
    static let maxRows = 1000

    struct Row: Equatable {
        var name: String
        var gym: String
        var weight: String
        var division: String
        var age: String
        var rank: String
    }

    struct Result: Equatable {
        var rows: [Row]
        var skipped: Int
        var truncated: Int
        var error: String?
    }

    static func format(_ rows: [Row]) -> String {
        let lines = [headers.joined(separator: ",")] + rows.map { row in
            [row.name, row.gym, row.weight, row.division, row.age, row.rank].map(escape).joined(separator: ",")
        }
        return "\u{FEFF}" + lines.joined(separator: "\r\n") + "\r\n"
    }

    static func parse(_ raw: String) -> Result {
        let text = raw.replacingOccurrences(of: "\u{FEFF}", with: "")
            .replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if text.isEmpty { return Result(rows: [], skipped: 0, truncated: 0, error: "The file is empty.") }
        let lines = text.split(separator: "\n", omittingEmptySubsequences: false).map { String($0).trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty && $0 != "sep=," }
        if lines.isEmpty { return Result(rows: [], skipped: 0, truncated: 0, error: "The file is empty.") }
        let header = split(lines[0]).map { $0.trimmingCharacters(in: .whitespaces).lowercased() }
        guard headers.allSatisfy({ header.contains($0) }) else {
            return Result(rows: [], skipped: 0, truncated: 0, error: "The first row must be name,gym,weight,division,age,rank.")
        }
        func col(_ name: String, _ cells: [String], _ max: Int) -> String {
            let index = header.firstIndex(of: name) ?? 0
            let value = index < cells.count ? cells[index] : ""
            return String(value.trimmingCharacters(in: .whitespaces).prefix(max))
        }
        var rows: [Row] = []
        var seen = Set<String>()
        var skipped = 0
        var truncated = 0
        for line in lines.dropFirst() {
            let cells = split(line)
            let name = String(col("name", cells, 80).prefix(80))
            if name.isEmpty { skipped += 1; continue }
            let key = name.lowercased()
            if seen.contains(key) { skipped += 1; continue }
            if rows.count >= maxRows { truncated += 1; continue }
            seen.insert(key)
            rows.append(Row(
                name: name,
                gym: col("gym", cells, 80),
                weight: col("weight", cells, 24),
                division: col("division", cells, 40),
                age: col("age", cells, 8),
                rank: col("rank", cells, 24)
            ))
        }
        return Result(rows: rows, skipped: skipped, truncated: truncated, error: nil)
    }

    static func belt(for rank: String) -> Belt {
        let s = rank.lowercased()
        if s.contains("grey") || s.contains("gray") { return .grey }
        if s.contains("yellow") { return .yellow }
        if s.contains("orange") { return .orange }
        if s.contains("green") { return .green }
        if s.contains("blue") { return .blue }
        if s.contains("purple") { return .purple }
        if s.contains("brown") { return .brown }
        if s.contains("black") { return .black }
        return .white
    }

    private static func escape(_ value: String) -> String {
        if value.contains(",") || value.contains("\"") || value.contains("\n") || value.contains("\r") {
            return "\"" + value.replacingOccurrences(of: "\"", with: "\"\"") + "\""
        }
        return value
    }

    private static func split(_ line: String) -> [String] {
        var cells: [String] = []
        var current = ""
        var quoted = false
        let chars = Array(line)
        var i = 0
        while i < chars.count {
            let ch = chars[i]
            if quoted {
                if ch == "\"" {
                    if i + 1 < chars.count && chars[i + 1] == "\"" {
                        current.append("\"")
                        i += 1
                    } else {
                        quoted = false
                    }
                } else {
                    current.append(ch)
                }
            } else if ch == "\"" {
                quoted = true
            } else if ch == "," {
                cells.append(current)
                current = ""
            } else {
                current.append(ch)
            }
            i += 1
        }
        cells.append(current)
        return cells
    }
}

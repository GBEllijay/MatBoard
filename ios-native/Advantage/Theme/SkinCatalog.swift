import SwiftUI

/// Which screen a thumbnail is for. Scoreboard and timer catalogs do not share the
/// White base skins: those six boards stay on Live Bout, and the timer starts at the LED clock.
enum SkinRole: String, Sendable {
    case scoreboard, timer, bracket
}

/// How the round-timer digits are drawn. The website paints these with CSS; the app uses the same colors and a native face.
enum SkinDigits: String, Equatable, Sendable {
    case plain, led, flip, splitFlap, tatami
}

/// One skin's colors. Hex values are taken from the website CSS (index.css, whiteSkins.css, polished skins).
struct SkinPaint: Equatable {
    var id: String
    var bg: Color
    var ink: Color
    var muted: Color
    var accent: Color
    var points: Color
    var advantage: Color
    var penalty: Color
    var laneA: Color
    var laneB: Color
    var laneAInk: Color
    var laneBInk: Color
    var digit: Color
    var field: Color
    var card: Color
    var track: Color
    var work: Color
    var rest: Color
    var prep: Color
    var done: Color
    var digits: SkinDigits
    /// Cream or paper surfaces, where the page ink is dark.
    var light: Bool
}

/// The skin lists the iPhone app shows. Pure data so the tests can pin the picker split.
enum SkinCatalog {
    static let defaultScoreboard = "MOCK_TOURNAMENT"
    /// Website default is Classic (`DEFAULT_TRAINING_SKIN`). The owner wants that on the phone too.
    static let defaultTimer = "classic"
    /// White brackets paint Advantage. A stored Arena skin is not the phone default.
    static let defaultBracket = "advantage"

    /// Scoreboard-only. These are the six tiles that were wrongly listed on the round timer.
    static let scoreboardOnlyIDs = [
        "MOCK_TOURNAMENT", "OLD_SCHOOL", "QUICK_RESULT",
        "CLEAN_MAT_BROADCAST", "SPLIT_FLAP_PRO", "HIGH_CONTRAST_DAYLIGHT",
    ]

    /// Timer-only faces. Classic and Advantage are the website's first two (`timerPickerSkins`).
    /// LED, Flip-Card, and Tatami follow. Old School is also a scoreboard skin, so it is not in this list.
    static let timerOnlyIDs = ["classic", "themed", "LED_GYM_WALL", "TRUE_FLIP_INTERVAL", "WORK_REST_TATAMI"]

    /// Polished families that paint a scoreboard. Calçadão is not in this list.
    static let polishedScoreboardIDs = [
        "kids-arcade", "kids-sticker", "stage", "heavy-metal", "brasil", "woodblock",
        "reggae", "psychedelic", "visionary", "creature-anime", "idol-hunters",
        "shinobi-anime", "dungeon-quest", "mech-battle", "arcade-fighter",
    ]

    /// Polished families that paint a timer and a bracket, Calçadão right after Brasil.
    static let polishedTimerIDs = [
        "kids-arcade", "kids-sticker", "stage", "heavy-metal", "brasil", "calcadao",
        "woodblock", "reggae", "psychedelic", "visionary", "creature-anime", "idol-hunters",
        "shinobi-anime", "dungeon-quest", "mech-battle", "arcade-fighter",
    ]

    /// Kids wallpapers are bracket skins on the website, not Live Bout skins.
    static var scoreboardPickerIDs: [String] { scoreboardOnlyIDs + polishedScoreboardIDs }
    /// Owner's phone order: Classic, Advantage, LED, Flip-Card, Old School, then the timer skins already shipping.
    /// The website's non-White order is Classic, Advantage, then polished families, and it does not list the White timer skins there.
    static var timerPickerIDs: [String] {
        ["classic", "themed", "LED_GYM_WALL", "TRUE_FLIP_INTERVAL", "WORK_REST_TATAMI", "OLD_SCHOOL"] + polishedTimerIDs
    }
    /// Website order: Advantage, Dark, Podium & Mat Strip, then Arena, Championship Podium, Competition Mat.
    /// Arena is the default even though it is not the first tile (`DEFAULT_BRACKET_THEME` on the site).
    static var bracketPickerIDs: [String] {
        ["advantage", "dark", "podium", "comp-arena", "comp-podium", "comp-mat"] + BoardCatalog.kidsIDs + polishedTimerIDs
    }

    /// Saved ids from the website (and the old "Keynote" name) become the slug this app stores.
    static let aliases: [String: String] = [
        "KEYNOTE": "stage", "keynote": "stage", "STAGE": "stage",
        "KIDS_ARCADE": "kids-arcade", "KIDS_STICKER": "kids-sticker",
        "HEAVY_METAL": "heavy-metal", "BRASIL": "brasil", "WOODBLOCK": "woodblock",
        "REGGAE": "reggae", "PSYCHEDELIC": "psychedelic", "VISIONARY": "visionary",
        "CREATURE_ANIME": "creature-anime", "IDOL_HUNTERS": "idol-hunters",
        "SHINOBI_ANIME": "shinobi-anime", "DUNGEON_QUEST": "dungeon-quest",
        "MECH_BATTLE": "mech-battle", "ARCADE_FIGHTER": "arcade-fighter",
        "CALCADAO": "calcadao",
        "bright": "advantage", "themed": "advantage", "ADVANTAGE": "advantage",
    ]

    static func canonicalize(_ raw: String?) -> String? {
        guard let raw = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else { return nil }
        return aliases[raw] ?? raw
    }

    static func scoreboardSkin(_ raw: String?) -> String {
        guard let id = canonicalize(raw), scoreboardPickerIDs.contains(id) else { return defaultScoreboard }
        return id
    }

    static func timerSkin(_ raw: String?) -> String {
        // "themed" is the website's Advantage timer. The shared alias map sends that word to the bracket id.
        let trimmed = raw?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if trimmed == "classic" || trimmed == "themed" { return trimmed }
        guard let id = canonicalize(raw), timerPickerIDs.contains(id) else { return defaultTimer }
        return id
    }

    static func bracketSkin(_ raw: String?) -> String {
        guard let id = canonicalize(raw), bracketPickerIDs.contains(id) else { return defaultBracket }
        return id
    }

    static func label(_ id: String) -> String {
        BoardCatalog.kidsLabels[id] ?? labels[id] ?? id
    }

    /// Up to three thumbs, current one last so it sits on top of the fan. Same order as the website.
    static func stackFaces(in ids: [String], selected: String) -> [String] {
        guard !ids.isEmpty else { return [] }
        let index = ids.firstIndex(of: selected) ?? 0
        let count = min(3, ids.count)
        var faces: [String] = []
        if count > 1 {
            for step in stride(from: count - 1, through: 1, by: -1) {
                faces.append(ids[(index + step) % ids.count])
            }
        }
        faces.append(ids[index])
        return faces
    }

    static func assetSlug(_ id: String) -> String {
        if id.contains("-") || id == "advantage" || id == "dark" { return id }
        return id.lowercased().replacingOccurrences(of: "_", with: "-")
    }

    static func thumbAsset(_ id: String, role: SkinRole) -> String {
        let prefix: String
        switch role {
        case .scoreboard: prefix = "skin-sb-"
        case .timer: prefix = "skin-tm-"
        case .bracket: prefix = "skin-br-"
        }
        return prefix + assetSlug(id)
    }

    static func paint(_ id: String) -> SkinPaint {
        if let found = paints[id] { return found }
        var fallback = paints[defaultBracket]!
        fallback.id = id
        return fallback
    }

    /// LED work digits. `whiteSkins.css` `.training--wt-led` color.
    static let ledWorkHex: UInt32 = 0xFF3B30
    /// LED rest digits. `.training--wt-led.training--break` color.
    static let ledRestHex: UInt32 = 0xFBBF24
    /// Work header ink. `.training--wt-led .training__phase` color.
    static let ledWorkPhaseHex: UInt32 = 0xFF5B52
    /// Rest housing border. `.training--wt-led.training--break .training__clock` border-color.
    static let ledRestBorderHex: UInt32 = 0x4A3414
    /// Work housing border, and the non-break default.
    static let ledWorkBorderHex: UInt32 = 0x262C38

    /// The website timer is work or break only (`trainingStore.ts`). It has no prep class.
    /// Get Ready is not `.training--break`, so it keeps the work red.
    static var ledPrepInkHex: UInt32 { ledWorkHex }

    static func timerInkHex(id: String, resting: Bool) -> UInt32 {
        if id == "LED_GYM_WALL" { return resting ? ledRestHex : ledWorkHex }
        return resting ? 0xFBBF24 : 0xF5F1E8
    }

    /// Final 10 seconds forces the housing border back to red (`.training--final-10`).
    static func ledHousingBorderHex(resting: Bool, finalTen: Bool) -> UInt32 {
        if finalTen { return ledWorkHex }
        return resting ? ledRestBorderHex : ledWorkBorderHex
    }

    /// PostScript name of the OFL face bundled for this timer, when it has one.
    static func timerFontName(_ id: String) -> String? {
        switch id {
        case "heavy-metal": return "Anton-Regular"
        case "kids-arcade": return BoardCatalog.SiteFace.fredokaBold
        case "creature-anime": return "Baloo2-ExtraBold"
        case "kids-sticker": return "LilitaOne"
        case "visionary", "woodblock": return BoardCatalog.SiteFace.interExtraBold
        case "stage": return "Oswald-Bold"
        case "psychedelic": return "Bungee-Regular"
        case "mech-battle": return "ChakraPetch-Bold"
        case "reggae": return "Kanit-ExtraBold"
        case "dungeon-quest": return "Grenze-ExtraBold"
        case "arcade-fighter": return "RussoOne-Regular"
        case "idol-hunters": return "Unbounded-ExtraBold"
        case "shinobi-anime": return BoardCatalog.SiteFace.dela
        default: return nil
        }
    }

    static func timerBackgroundAsset(_ id: String) -> String? {
        switch id {
        case "woodblock": return "skin-bg-woodblock"
        case "visionary": return "skin-bg-visionary"
        case "reggae": return "skin-bg-reggae"
        case "psychedelic": return "skin-bg-psychedelic"
        case "creature-anime": return "skin-bg-creature"
        case "shinobi-anime": return "skin-bg-shinobi"
        case "arcade-fighter": return "skin-bg-arcade-fighter"
        case "mech-battle": return "skin-bg-mech"
        case "dungeon-quest": return "skin-bg-dungeon"
        case "idol-hunters": return "skin-bg-idol"
        default: return nil
        }
    }

    /// Poster skins use their own rest wording. Everyone else keeps the clock's phase title.
    static func phaseTitle(_ id: String, phase: TimerPhase) -> String {
        switch (id, phase) {
        case ("creature-anime", .rest): return "Rest Up!"
        case ("idol-hunters", .rest): return "Encore Break"
        case ("dungeon-quest", .rest): return "Short Rest"
        case ("mech-battle", .rest): return "Cooldown"
        case ("arcade-fighter", .work): return "COMBATE!"
        case ("arcade-fighter", .rest): return "Catch your breath"
        default: return phase.title
        }
    }

    private static let labels: [String: String] = [
        "MOCK_TOURNAMENT": "Mock-Tournament",
        "OLD_SCHOOL": "Old School",
        "QUICK_RESULT": "Quick Result",
        "CLEAN_MAT_BROADCAST": "Clean Mat Broadcast",
        "SPLIT_FLAP_PRO": "Split-Flap Pro",
        "HIGH_CONTRAST_DAYLIGHT": "High-Contrast Daylight",
        "classic": "Classic",
        "themed": "Advantage",
        "LED_GYM_WALL": "LED Gym Wall Clock",
        "TRUE_FLIP_INTERVAL": "True Flip-Card Interval",
        "WORK_REST_TATAMI": "Work/Rest Color-Shift Tatami",
        "kids-arcade": "Kids Arcade",
        "kids-sticker": "Kids Sticker",
        "stage": "Stage",
        "heavy-metal": "Heavy Metal",
        "brasil": "Brasil",
        "calcadao": "Calçadão",
        "woodblock": "Woodblock",
        "reggae": "Reggae",
        "psychedelic": "Psychedelic",
        "visionary": "Visionary",
        "creature-anime": "Creature Anime",
        "idol-hunters": "Idol Hunters",
        "shinobi-anime": "Shinobi Anime",
        "dungeon-quest": "Dungeon Quest",
        "mech-battle": "Mech Battle",
        "arcade-fighter": "Arcade Fighter",
        "advantage": "Advantage",
        "dark": "Dark",
        "podium": "Podium & Mat Strip",
        "comp-arena": "Arena",
        "comp-podium": "Championship Podium",
        "comp-mat": "Competition Mat",
    ]

    private static let paints: [String: SkinPaint] = {
        var map: [String: SkinPaint] = [:]
        func add(_ paint: SkinPaint) { map[paint.id] = paint }
        add(board("MOCK_TOURNAMENT", bg: 0x07080B, field: 0x2728B5, laneA: 0x223BCA, laneB: 0xF8F9FC, laneBInk: 0x102048,
                  points: 0x4AAF45, adv: 0xFC9C36, pen: 0xC8102E, accent: 0xF0C24B, digit: 0xFFFFFF, digits: .plain))
        add(board("QUICK_RESULT", bg: 0x07080B, field: 0x2728B5, laneA: 0x223BCA, laneB: 0xF8F9FC, laneBInk: 0x102048,
                  points: 0x4AAF45, adv: 0xFC9C36, pen: 0xC8102E, accent: 0xF0C24B, digit: 0xFFFFFF, digits: .plain))
        add(board("OLD_SCHOOL", bg: 0x0A0A0A, field: 0x111111, laneA: 0x1A0508, laneB: 0x141414, laneBInk: 0xF4F1EA,
                  points: 0xC8102E, adv: 0x8E1020, pen: 0x5C0A14, accent: 0xE10600, digit: 0xFFFFFF, digits: .splitFlap, light: false))
        add(board("CLEAN_MAT_BROADCAST", bg: 0x06101F, field: 0x0B1B36, laneA: 0x0E2A5C, laneB: 0x12315F, laneBInk: 0xF4FBFF,
                  points: 0x1F8F4E, adv: 0xE39B2B, pen: 0xC8102E, accent: 0x7EB6FF, digit: 0xFFFFFF, digits: .plain))
        add(board("SPLIT_FLAP_PRO", bg: 0x121418, field: 0x1C1F26, laneA: 0x2A2E36, laneB: 0xF4F1EA, laneBInk: 0x1A1C22,
                  points: 0x1C1C1C, adv: 0x2A2A2A, pen: 0x3A1216, accent: 0xF7F4EE, digit: 0xF7F4EE, digits: .splitFlap))
        add(board("HIGH_CONTRAST_DAYLIGHT", bg: 0xF6F1E4, field: 0xFFFCF6, laneA: 0x102048, laneB: 0xFFFCF6, laneBInk: 0x14161C,
                  points: 0x146C2E, adv: 0xC2410C, pen: 0x9F1239, accent: 0x004EBA, digit: 0x14161C, digits: .plain, light: true))
        add(board("classic", bg: 0x050505, field: 0x050505, laneA: 0x050505, laneB: 0x050505, laneBInk: 0xFFFFFF,
                  points: 0xFFFFFF, adv: 0xFFFFFF, pen: 0xFFFFFF, accent: 0xFFFFFF, digit: 0xFFFFFF, digits: .plain))
        add(board("themed", bg: 0x0F1C2C, field: 0x08101C, laneA: 0x12243A, laneB: 0x16304C, laneBInk: 0xFFFFFF,
                  points: 0xFFFFFF, adv: 0xFFFFFF, pen: 0xFFFFFF, accent: 0xFFFFFF, digit: 0xFFFFFF, digits: .tatami))
        add(board("LED_GYM_WALL", bg: 0x05070A, field: 0x050608, laneA: 0x12151C, laneB: 0x12151C, laneBInk: 0xFF3B30,
                  points: 0xFF3B30, adv: 0xFBBF24, pen: 0xFF5B52, accent: 0xFF3B30, digit: 0xFF3B30, digits: .led,
                  work: 0xFF3B30, rest: 0xFBBF24))
        add(board("TRUE_FLIP_INTERVAL", bg: 0x07080C, field: 0x10141C, laneA: 0x163A86, laneB: 0xF2EFE6, laneBInk: 0x14161C,
                  points: 0xF4F7FB, adv: 0xD7DEEA, pen: 0xC8102E, accent: 0xF0C24B, digit: 0xF7F4EE, digits: .flip,
                  work: 0x2F6FE0, rest: 0xE39B2B))
        add(board("WORK_REST_TATAMI", bg: 0x12243A, field: 0x16304C, laneA: 0x1A3A28, laneB: 0xF4E7C4, laneBInk: 0x1A1408,
                  points: 0x1F8F4E, adv: 0xE39B2B, pen: 0xC8102E, accent: 0xF0C24B, digit: 0xF6F1E4, digits: .tatami,
                  work: 0xF0C24B, rest: 0x1C4FD4))
        add(board("kids-arcade", bg: 0x1A1155, field: 0x140B3D, laneA: 0x2D6FF2, laneB: 0xF1ECFF, laneBInk: 0x2E1C8F,
                  points: 0x1FB862, adv: 0xFF7F1A, pen: 0xF0335F, accent: 0x7C5CFF, digit: 0xFFFFFF, digits: .plain,
                  work: 0x3DD6FF, rest: 0xFF5CA8))
        add(board("kids-sticker", bg: 0xFFF6FB, field: 0xFFFFFF, laneA: 0x4F8BFF, laneB: 0xFFE56A, laneBInk: 0x1B1B2F,
                  points: 0x3CB85A, adv: 0xFF8A1E, pen: 0xFF5C86, accent: 0xFF5CA8, digit: 0x1B1B2F, digits: .plain, light: true,
                  work: 0x4F8BFF, rest: 0xFF5CA8))
        add(board("stage", bg: 0x07080F, field: 0x10131C, laneA: 0x161A28, laneB: 0x1C2233, laneBInk: 0xF4F7FB,
                  points: 0x3CBB6B, adv: 0xF0A024, pen: 0xE85A4F, accent: 0x2B7BE8, digit: 0xFFFFFF, digits: .plain))
        add(board("heavy-metal", bg: 0x050506, field: 0x140806, laneA: 0x1B0A06, laneB: 0x120708, laneBInk: 0xFFF3D6,
                  points: 0xFFC53A, adv: 0x6FD6FF, pen: 0xFF3B30, accent: 0xFF6012, digit: 0xFFFFFF, digits: .plain,
                  work: 0xFF8A22, rest: 0xFF3B30))
        add(board("brasil", bg: 0x002776, field: 0x001A52, laneA: 0x009C3B, laneB: 0xFFDF00, laneBInk: 0x002776,
                  points: 0xFFFFFF, adv: 0xFFDF00, pen: 0xC8102E, accent: 0xFFDF00, digit: 0xFFFFFF, digits: .plain,
                  work: 0x009C3B, rest: 0xFFDF00))
        add(board("calcadao", bg: 0x0E0E0E, field: 0x161616, laneA: 0x1A1A1A, laneB: 0xF4F1EA, laneBInk: 0x141414,
                  points: 0x009C3B, adv: 0xFFDF00, pen: 0x2B5BD9, accent: 0xF4F1EA, digit: 0xF4F1EA, digits: .plain,
                  work: 0x009C3B, rest: 0xFFDF00))
        add(board("woodblock", bg: 0xEFE4C8, field: 0xFBF6E7, laneA: 0x1F3A5F, laneB: 0xF6EED8, laneBInk: 0x1F3A5F,
                  points: 0x3F6B4A, adv: 0xC8742E, pen: 0xB8352B, accent: 0xB8352B, digit: 0x1F3A5F, digits: .plain, light: true))
        add(board("reggae", bg: 0x120D08, field: 0x1A140E, laneA: 0x231A13, laneB: 0xF3E6C8, laneBInk: 0x1A1408,
                  points: 0x1B7A3A, adv: 0xF2B705, pen: 0xC62222, accent: 0xF2B705, digit: 0xFFF6E0, digits: .plain,
                  work: 0x1B7A3A, rest: 0xF2B705))
        add(board("psychedelic", bg: 0x0E0024, field: 0x1C0045, laneA: 0x2A0060, laneB: 0x14002B, laneBInk: 0xF6FF8A,
                  points: 0xC6FF4A, adv: 0xFF4AD8, pen: 0x7AF0FF, accent: 0xFF4AD8, digit: 0xFFFFFF, digits: .plain,
                  work: 0xC6FF4A, rest: 0xFF4AD8))
        add(board("visionary", bg: 0x060416, field: 0x0E0928, laneA: 0x120C30, laneB: 0x1A1038, laneBInk: 0xFFF1D6,
                  points: 0x2EE6A0, adv: 0xE7C474, pen: 0xC45CFF, accent: 0xFFF1D6, digit: 0xFFF1D6, digits: .plain))
        add(board("creature-anime", bg: 0x10204A, field: 0x16306A, laneA: 0x1C4A8A, laneB: 0xEAF6FF, laneBInk: 0x10204A,
                  points: 0x7CF06A, adv: 0x5FD8FF, pen: 0xFFA8A8, accent: 0xBFF3FF, digit: 0xFFFFFF, digits: .plain,
                  work: 0x7CF06A, rest: 0x5FD8FF))
        add(board("idol-hunters", bg: 0x140A2A, field: 0x241044, laneA: 0x3A1460, laneB: 0x1E0C3A, laneBInk: 0xFFE6F6,
                  points: 0x5FFFE0, adv: 0xFF8BE6, pen: 0xFF8FA6, accent: 0xFF2EC4, digit: 0xFFFFFF, digits: .plain,
                  work: 0x21E6FF, rest: 0xFF5FD2))
        add(board("shinobi-anime", bg: 0x05060E, field: 0x10121C, laneA: 0x12141F, laneB: 0x1A1020, laneBInk: 0xF7E6EF,
                  points: 0x3DF2DC, adv: 0xFF9CCB, pen: 0xFF7A85, accent: 0x2EE6D6, digit: 0xF4FBFF, digits: .plain,
                  work: 0x2EE6D6, rest: 0xFF6FA8))
        add(board("dungeon-quest", bg: 0x1A120C, field: 0x2A1C12, laneA: 0x3A2818, laneB: 0xF1E2BC, laneBInk: 0x1C1108,
                  points: 0x1E5B2C, adv: 0x1D3F8C, pen: 0x8C1A1A, accent: 0xE7C474, digit: 0xF1E2BC, digits: .plain,
                  work: 0xE7C474, rest: 0x1D3F8C))
        add(board("mech-battle", bg: 0x07090D, field: 0x10151E, laneA: 0x16304A, laneB: 0x1A140C, laneBInk: 0xE7F2FF,
                  points: 0xFFC21A, adv: 0x38E1FF, pen: 0xFF8A70, accent: 0x8FB2FF, digit: 0xF4FBFF, digits: .plain,
                  work: 0x38E1FF, rest: 0xFFC21A))
        add(board("arcade-fighter", bg: 0x07060C, field: 0x120A18, laneA: 0x1C46CC, laneB: 0xF4F1EA, laneBInk: 0x140818,
                  points: 0xFFD23F, adv: 0x35E0FF, pen: 0xFF6B78, accent: 0xFFD23F, digit: 0xFFFFFF, digits: .plain,
                  work: 0xFFD23F, rest: 0x35E0FF))
        add(board("comp-arena", bg: 0x07080C, field: 0x12141A, laneA: 0x0F8A45, laneB: 0xF6C000, laneBInk: 0xF4F1EA,
                  points: 0x0F8A45, adv: 0xF6C000, pen: 0xC8102E, accent: 0xF6C000, digit: 0xF4F1EA, digits: .plain))
        add(board("comp-podium", bg: 0x121417, field: 0x1C1F25, laneA: 0xF7F5F0, laneB: 0xC5CAD1, laneBInk: 0x14161C,
                  points: 0xD9B24A, adv: 0xC0C6CE, pen: 0xB08D57, accent: 0xD9B24A, digit: 0xF4F1EA, digits: .plain))
        add(board("comp-mat", bg: 0x07150F, field: 0x114A32, laneA: 0xFFFFFF, laneB: 0x004EBA, laneBInk: 0xFFFFFF,
                  points: 0xF6C000, adv: 0x17784A, pen: 0x14161C, accent: 0xF6C000, digit: 0xF4F1EA, digits: .plain))
        add(board("podium", bg: 0x071A14, field: 0x0F8A45, laneA: 0x0F8A45, laneB: 0x0F8A45, laneBInk: 0xFFFFFF,
                  points: 0xFFE34A, adv: 0xF6C000, pen: 0xC8102E, accent: 0xFFE34A, digit: 0xFFFFFF, digits: .plain))
        add(board("advantage", bg: 0x12243A, field: 0x16304C, laneA: 0x223BCA, laneB: 0xF8F9FC, laneBInk: 0x102048,
                  points: 0x4AAF45, adv: 0xFC9C36, pen: 0xC8102E, accent: 0xF0C24B, digit: 0xF5F1E8, digits: .plain))
        add(board("dark", bg: 0x07080B, field: 0x10131A, laneA: 0x141820, laneB: 0x1A1E28, laneBInk: 0xF5F1E8,
                  points: 0x4AAF45, adv: 0xFC9C36, pen: 0xC8102E, accent: 0xF0C24B, digit: 0xF5F1E8, digits: .plain))
        return map
    }()

    private static func board(
        _ id: String, bg: UInt32, field: UInt32, laneA: UInt32, laneB: UInt32, laneBInk: UInt32,
        points: UInt32, adv: UInt32, pen: UInt32, accent: UInt32, digit: UInt32,
        digits: SkinDigits, light: Bool = false, work: UInt32? = nil, rest: UInt32? = nil
    ) -> SkinPaint {
        let ink = light ? Color(hex: 0x14161C) : Color(hex: 0xF5F1E8)
        let laneAInk = Color.white
        return SkinPaint(
            id: id, bg: Color(hex: bg), ink: ink,
            muted: light ? Color(hex: 0x5C5348) : Color(hex: 0x9AA3B5),
            accent: Color(hex: accent),
            points: Color(hex: points), advantage: Color(hex: adv), penalty: Color(hex: pen),
            laneA: Color(hex: laneA), laneB: Color(hex: laneB),
            laneAInk: laneAInk, laneBInk: Color(hex: laneBInk),
            digit: Color(hex: digit), field: Color(hex: field),
            card: light ? Color(hex: field) : Color(hex: field).opacity(0.96),
            track: light ? Color.black.opacity(0.12) : Color.white.opacity(0.14),
            work: Color(hex: work ?? points), rest: Color(hex: rest ?? 0x1C4FD4),
            prep: Color(hex: 0xFCC000), done: Color(hex: pen),
            digits: digits, light: light
        )
    }
}

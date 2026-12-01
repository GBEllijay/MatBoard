import Foundation

/// Belt ranks for match names. "White" here is only the belt colour.
enum Belt: String, Codable, CaseIterable, Identifiable, Sendable {
    case white, grey, yellow, orange, green, blue, purple, brown, black

    var id: String { rawValue }

    var label: String {
        switch self {
        case .white: return "White belt"
        case .grey: return "Grey belt"
        case .yellow: return "Yellow belt"
        case .orange: return "Orange belt"
        case .green: return "Green belt"
        case .blue: return "Blue belt"
        case .purple: return "Purple belt"
        case .brown: return "Brown belt"
        case .black: return "Black belt"
        }
    }

    var isKids: Bool {
        switch self {
        case .grey, .yellow, .orange, .green: return true
        default: return false
        }
    }

    /// Cloth colour, hex.
    var cloth: UInt32 {
        switch self {
        case .white: return 0xF4F1EA
        case .grey: return 0x8A8D93
        case .yellow: return 0xF2C230
        case .orange: return 0xE8772E
        case .green: return 0x2F8F4E
        case .blue: return 0x2A62B2
        case .purple: return 0x6B2D91
        case .brown: return 0x6B4226
        case .black: return 0x141414
        }
    }
}

/// A saved match name on this device. Not attendance, not an account.
struct Competitor: Codable, Identifiable, Hashable, Sendable {
    var id: UUID = UUID()
    var name: String
    var belt: Belt = .white
    var team: String = ""
    var note: String = ""
}

enum SampleData {
    /// Fictional names for previews and first launch screenshots.
    static let roster: [Competitor] = [
        Competitor(name: "Ana Ribeiro", belt: .purple, team: "North Ridge BJJ"),
        Competitor(name: "Marcus Lee", belt: .blue, team: "Riverbend Grappling"),
        Competitor(name: "Priya Nair", belt: .blue, team: "North Ridge BJJ"),
        Competitor(name: "Diego Alvarez", belt: .brown, team: "Summit Jiu-Jitsu"),
        Competitor(name: "Sam Okafor", belt: .white, team: "Riverbend Grappling"),
        Competitor(name: "Hana Sato", belt: .purple, team: "Summit Jiu-Jitsu"),
        Competitor(name: "Leo Martins", belt: .white, team: "Lakeside Academy"),
        Competitor(name: "Jordan Price", belt: .blue, team: "Lakeside Academy"),
    ]
}

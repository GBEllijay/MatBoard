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
/// Columns match the website Bracket Roster: name, gym, weight, division, age, rank.
struct Competitor: Codable, Identifiable, Hashable, Sendable {
    var id: UUID = UUID()
    var name: String
    var belt: Belt = .white
    /// Gym. The website CSV column is `gym`.
    var team: String = ""
    var note: String = ""
    var weight: String = ""
    var division: String = ""
    var age: String = ""

    private enum CodingKeys: String, CodingKey {
        case id, name, belt, team, note, weight, division, age
    }

    init(id: UUID = UUID(), name: String, belt: Belt = .white, team: String = "", note: String = "", weight: String = "", division: String = "", age: String = "") {
        self.id = id
        self.name = name
        self.belt = belt
        self.team = team
        self.note = note
        self.weight = weight
        self.division = division
        self.age = age
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(UUID.self, forKey: .id) ?? UUID()
        name = try c.decode(String.self, forKey: .name)
        belt = try c.decodeIfPresent(Belt.self, forKey: .belt) ?? .white
        team = try c.decodeIfPresent(String.self, forKey: .team) ?? ""
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
        weight = try c.decodeIfPresent(String.self, forKey: .weight) ?? ""
        division = try c.decodeIfPresent(String.self, forKey: .division) ?? ""
        age = try c.decodeIfPresent(String.self, forKey: .age) ?? ""
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        try c.encode(name, forKey: .name)
        try c.encode(belt, forKey: .belt)
        try c.encode(team, forKey: .team)
        try c.encode(note, forKey: .note)
        try c.encode(weight, forKey: .weight)
        try c.encode(division, forKey: .division)
        try c.encode(age, forKey: .age)
    }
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
        Competitor(name: "Nina Costa", belt: .white, team: "North Ridge BJJ"),
        Competitor(name: "Owen Blake", belt: .blue, team: "Summit Jiu-Jitsu"),
        Competitor(name: "Rita Chen", belt: .purple, team: "Riverbend Grappling"),
        Competitor(name: "Theo Alves", belt: .brown, team: "Lakeside Academy"),
        Competitor(name: "Uma Shah", belt: .white, team: "North Ridge BJJ"),
        Competitor(name: "Victor Nguyen", belt: .blue, team: "Summit Jiu-Jitsu"),
        Competitor(name: "Willa Grant", belt: .purple, team: "Riverbend Grappling"),
        Competitor(name: "Yuki Tanaka", belt: .white, team: "Lakeside Academy"),
    ]
}

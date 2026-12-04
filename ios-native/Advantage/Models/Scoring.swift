import Foundation

enum Corner: String, Codable, CaseIterable, Sendable {
    case a, b
    var other: Corner { self == .a ? .b : .a }
}

/// One side of the board.
struct SideScore: Codable, Equatable, Sendable {
    var points: Int = 0
    var advantages: Int = 0
    var penalties: Int = 0
}

enum ScoreAction: String, Codable, CaseIterable, Sendable {
    case point, two, three, four, advantage, penalty

    var label: String {
        switch self {
        case .point: return "+1"
        case .two: return "+2"
        case .three: return "+3"
        case .four: return "+4"
        case .advantage: return "Adv"
        case .penalty: return "Pen"
        }
    }

    var hint: String {
        switch self {
        case .point: return "Point"
        case .two: return "Takedown, sweep, knee on belly"
        case .three: return "Guard pass"
        case .four: return "Mount or back"
        case .advantage: return "Advantage"
        case .penalty: return "Penalty"
        }
    }
}

enum WinMethod: String, Codable, CaseIterable, Identifiable, Sendable {
    case submission, points, advantage, penalties, decision, disqualification

    var id: String { rawValue }

    var label: String {
        switch self {
        case .submission: return "Submission"
        case .points: return "Points"
        case .advantage: return "Advantage"
        case .penalties: return "Penalties"
        case .decision: return "Referee decision"
        case .disqualification: return "Disqualification"
        }
    }
}

struct MatchResult: Codable, Equatable, Sendable {
    var winner: Corner
    var method: WinMethod
}

/// Pure scoreboard state with undo. No UI, no clock.
struct ScoreState: Codable, Equatable, Sendable {
    var a = SideScore()
    var b = SideScore()
    private(set) var history: [Entry] = []

    struct Entry: Codable, Equatable, Sendable {
        var corner: Corner
        var action: ScoreAction
        var delta: Int
    }

    subscript(corner: Corner) -> SideScore {
        get { corner == .a ? a : b }
        set { if corner == .a { a = newValue } else { b = newValue } }
    }

    mutating func apply(_ action: ScoreAction, to corner: Corner, delta: Int = 1) {
        var side = self[corner]
        let before = side
        switch action {
        case .point: side.points = max(0, side.points + delta)
        case .two: side.points = max(0, side.points + 2 * delta)
        case .three: side.points = max(0, side.points + 3 * delta)
        case .four: side.points = max(0, side.points + 4 * delta)
        case .advantage: side.advantages = max(0, side.advantages + delta)
        case .penalty: side.penalties = max(0, side.penalties + delta)
        }
        guard side != before else { return }
        self[corner] = side
        history.append(Entry(corner: corner, action: action, delta: delta))
    }

    mutating func undo() {
        guard let last = history.popLast() else { return }
        var side = self[last.corner]
        switch last.action {
        case .point: side.points = max(0, side.points - last.delta)
        case .two: side.points = max(0, side.points - 2 * last.delta)
        case .three: side.points = max(0, side.points - 3 * last.delta)
        case .four: side.points = max(0, side.points - 4 * last.delta)
        case .advantage: side.advantages = max(0, side.advantages - last.delta)
        case .penalty: side.penalties = max(0, side.penalties - last.delta)
        }
        self[last.corner] = side
    }

    var canUndo: Bool { !history.isEmpty }

    /// Website-style scoring: tap adds one, hold subtracts one. Never goes below zero.
    enum Field: String, CaseIterable, Sendable {
        case points, advantages, penalties
        var action: ScoreAction {
            switch self {
            case .points: return .point
            case .advantages: return .advantage
            case .penalties: return .penalty
            }
        }
        var label: String {
            switch self {
            case .points: return "Points"
            case .advantages: return "Adv"
            case .penalties: return "Pen"
            }
        }
    }

    mutating func bump(_ field: Field, on corner: Corner, by delta: Int) {
        apply(field.action, to: corner, delta: delta)
    }


    /// Leader on the board at time: points, then advantages, then fewer penalties.
    /// Nil means a tie, which goes to the referee.
    var leader: MatchResult? {
        if a.points != b.points { return MatchResult(winner: a.points > b.points ? .a : .b, method: .points) }
        if a.advantages != b.advantages { return MatchResult(winner: a.advantages > b.advantages ? .a : .b, method: .advantage) }
        if a.penalties != b.penalties { return MatchResult(winner: a.penalties < b.penalties ? .a : .b, method: .penalties) }
        return nil
    }

    var summary: String { "\(a.points)-\(b.points) (adv \(a.advantages)-\(b.advantages), pen \(a.penalties)-\(b.penalties))" }
}

import Foundation

/// A competitor copied into a bracket, so editing the roster never breaks a finished bracket.
struct Entrant: Codable, Identifiable, Hashable, Sendable {
    var id: UUID
    var name: String
    var belt: Belt
    var team: String

    init(_ c: Competitor) {
        id = c.id
        name = c.name
        belt = c.belt
        team = c.team
    }

    init(id: UUID = UUID(), name: String, belt: Belt, team: String) {
        self.id = id
        self.name = name
        self.belt = belt
        self.team = team
    }
}

struct Bout: Codable, Identifiable, Hashable, Sendable {
    var id: UUID = UUID()
    /// 0 is the first round.
    var round: Int
    /// Position within the round, top to bottom.
    var slot: Int
    var a: UUID?
    var b: UUID?
    var winner: UUID?
    var method: WinMethod?
    var score: String?
    /// True when one side is a bye in round one.
    var isBye: Bool = false

    var isReady: Bool { a != nil && b != nil && winner == nil }
}

struct Tournament: Codable, Identifiable, Hashable, Sendable {
    var id: UUID = UUID()
    var name: String
    var division: String
    var createdAt: Date = Date()
    var entrants: [Entrant]
    var bouts: [Bout]
    var matchSeconds: Int = 300

    var roundCount: Int { (bouts.map(\.round).max() ?? -1) + 1 }

    func entrant(_ id: UUID?) -> Entrant? {
        guard let id else { return nil }
        return entrants.first { $0.id == id }
    }

    func bouts(inRound round: Int) -> [Bout] {
        bouts.filter { $0.round == round }.sorted { $0.slot < $1.slot }
    }

    var final: Bout? { bouts.first { $0.round == roundCount - 1 } }
    var champion: Entrant? { entrant(final?.winner) }
    var isFinished: Bool { champion != nil }

    /// Runner-up and the two semifinal losers (shared third, as at most BJJ events).
    var podium: (first: Entrant?, second: Entrant?, third: [Entrant]) {
        guard let f = final, let w = f.winner else { return (nil, nil, []) }
        let second = entrant(f.a == w ? f.b : f.a)
        var third: [Entrant] = []
        if roundCount >= 2 {
            for s in bouts(inRound: roundCount - 2) {
                if let sw = s.winner, let loser = entrant(s.a == sw ? s.b : s.a) { third.append(loser) }
            }
        }
        return (entrant(w), second, third)
    }

    func roundTitle(_ round: Int) -> String {
        let fromEnd = roundCount - 1 - round
        switch fromEnd {
        case 0: return "Final"
        case 1: return "Semifinals"
        case 2: return "Quarterfinals"
        default: return "Round \(round + 1)"
        }
    }
}

enum BracketBuilder {
    /// Standard seeding order for a bracket of `size` (power of two): 1 v size, 2 v size-1, spread so top seeds meet last.
    static func seedOrder(_ size: Int) -> [Int] {
        var order = [1]
        var n = 1
        while n < size {
            n *= 2
            var next: [Int] = []
            for s in order {
                next.append(s)
                next.append(n + 1 - s)
            }
            order = next
        }
        return order
    }

    static func bracketSize(for count: Int) -> Int {
        var size = 2
        while size < count { size *= 2 }
        return size
    }

    /// Single elimination. Entrants are in seed order. Byes go to the top seeds and advance at once.
    static func build(name: String, division: String, entrants: [Entrant], matchSeconds: Int = 300) -> Tournament {
        precondition(entrants.count >= 2, "A bracket needs two or more competitors")
        let size = bracketSize(for: entrants.count)
        let order = seedOrder(size)
        var bouts: [Bout] = []
        let rounds = Int(log2(Double(size)))
        for r in 0..<rounds {
            let count = size >> (r + 1)
            for s in 0..<count { bouts.append(Bout(round: r, slot: s)) }
        }
        var t = Tournament(name: name, division: division, entrants: entrants, bouts: bouts, matchSeconds: matchSeconds)
        for s in 0..<(size / 2) {
            let seedA = order[2 * s], seedB = order[2 * s + 1]
            let a = seedA <= entrants.count ? entrants[seedA - 1].id : nil
            let b = seedB <= entrants.count ? entrants[seedB - 1].id : nil
            if let i = t.bouts.firstIndex(where: { $0.round == 0 && $0.slot == s }) {
                t.bouts[i].a = a
                t.bouts[i].b = b
                if (a == nil) != (b == nil) {
                    t.bouts[i].isBye = true
                }
            }
        }
        // Advance byes.
        for b in t.bouts(inRound: 0) where b.isBye {
            if let w = b.a ?? b.b { t = record(t, boutID: b.id, winner: w, method: nil, score: "Bye") }
        }
        return t
    }

    /// Take back one result and the seat it filled in the next round.
    static func undo(_ tournament: Tournament, boutID: UUID) -> Tournament {
        var t = tournament
        guard let i = t.bouts.firstIndex(where: { $0.id == boutID }) else { return t }
        let winner = t.bouts[i].winner
        let bout = t.bouts[i]
        t.bouts[i].winner = nil
        t.bouts[i].method = nil
        t.bouts[i].score = nil
        let nextRound = bout.round + 1
        guard let winner, nextRound < t.roundCount,
              let n = t.bouts.firstIndex(where: { $0.round == nextRound && $0.slot == bout.slot / 2 }) else { return t }
        let isTop = bout.slot % 2 == 0
        let filled = isTop ? t.bouts[n].a == winner : t.bouts[n].b == winner
        guard filled else { return t }
        if isTop { t.bouts[n].a = nil } else { t.bouts[n].b = nil }
        if t.bouts[n].winner != nil { t = clearForward(t, from: n) }
        return t
    }

    /// Record (or change) a result and push the winner forward. Clears later results that depended on the old winner.
    static func record(_ tournament: Tournament, boutID: UUID, winner: UUID, method: WinMethod?, score: String?) -> Tournament {
        var t = tournament
        guard let i = t.bouts.firstIndex(where: { $0.id == boutID }) else { return t }
        let bout = t.bouts[i]
        guard winner == bout.a || winner == bout.b else { return t }
        let previous = bout.winner
        t.bouts[i].winner = winner
        t.bouts[i].method = method
        t.bouts[i].score = score
        let nextRound = bout.round + 1
        guard nextRound < t.roundCount,
              let n = t.bouts.firstIndex(where: { $0.round == nextRound && $0.slot == bout.slot / 2 }) else { return t }
        let isTop = bout.slot % 2 == 0
        if previous != nil && previous != winner {
            t = clearForward(t, from: n)
        }
        if isTop { t.bouts[n].a = winner } else { t.bouts[n].b = winner }
        return t
    }

    private static func clearForward(_ tournament: Tournament, from index: Int) -> Tournament {
        var t = tournament
        let bout = t.bouts[index]
        let hadWinner = bout.winner
        t.bouts[index].winner = nil
        t.bouts[index].method = nil
        t.bouts[index].score = nil
        guard hadWinner != nil else { return t }
        let nextRound = bout.round + 1
        guard nextRound < t.roundCount,
              let n = t.bouts.firstIndex(where: { $0.round == nextRound && $0.slot == bout.slot / 2 }) else { return t }
        if bout.slot % 2 == 0 { t.bouts[n].a = nil } else { t.bouts[n].b = nil }
        return clearForward(t, from: n)
    }
}

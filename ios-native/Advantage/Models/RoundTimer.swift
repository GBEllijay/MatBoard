import Foundation

struct TimerConfig: Codable, Equatable, Sendable {
    var roundSeconds: Int = 300
    var restSeconds: Int = 30
    var rounds: Int = 5
    /// Get-ready countdown before round one.
    var prepSeconds: Int = 10
    /// Warning cue this many seconds before a round ends. 0 is off.
    var warningSeconds: Int = 10
    /// Website Training options "Endless". The work/rest pair repeats and never reaches Done.
    var endless: Bool = false

    private enum CodingKeys: String, CodingKey {
        case roundSeconds, restSeconds, rounds, prepSeconds, warningSeconds, endless
    }

    init(roundSeconds: Int = 300, restSeconds: Int = 30, rounds: Int = 5, prepSeconds: Int = 10, warningSeconds: Int = 10, endless: Bool = false) {
        self.roundSeconds = roundSeconds
        self.restSeconds = restSeconds
        self.rounds = rounds
        self.prepSeconds = prepSeconds
        self.warningSeconds = warningSeconds
        self.endless = endless
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        roundSeconds = try c.decodeIfPresent(Int.self, forKey: .roundSeconds) ?? 300
        restSeconds = try c.decodeIfPresent(Int.self, forKey: .restSeconds) ?? 30
        rounds = try c.decodeIfPresent(Int.self, forKey: .rounds) ?? 5
        prepSeconds = try c.decodeIfPresent(Int.self, forKey: .prepSeconds) ?? 10
        warningSeconds = try c.decodeIfPresent(Int.self, forKey: .warningSeconds) ?? 10
        endless = try c.decodeIfPresent(Bool.self, forKey: .endless) ?? false
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(roundSeconds, forKey: .roundSeconds)
        try c.encode(restSeconds, forKey: .restSeconds)
        try c.encode(rounds, forKey: .rounds)
        try c.encode(prepSeconds, forKey: .prepSeconds)
        try c.encode(warningSeconds, forKey: .warningSeconds)
        try c.encode(endless, forKey: .endless)
    }
}

enum TimerPhase: Equatable, Sendable {
    case prep
    case work(round: Int)
    case rest(afterRound: Int)
    case done

    var title: String {
        switch self {
        case .prep: return "Get ready"
        case .work(let r): return "Round \(r)"
        case .rest: return "Rest"
        case .done: return "Done"
        }
    }

    var isWork: Bool {
        if case .work = self { return true }
        return false
    }
}

struct TimerSnapshot: Equatable, Sendable {
    var phase: TimerPhase
    /// Seconds left in this phase, rounded up.
    var remaining: Int
    var phaseLength: Int
}

/// Pure schedule: where are we after `elapsed` seconds of running time.
enum RoundSchedule {
    static func snapshot(config: TimerConfig, elapsed: TimeInterval) -> TimerSnapshot {
        var t = max(0, elapsed)
        let rounds = max(1, config.rounds)
        let work = Double(max(1, config.roundSeconds))
        let rest = Double(max(0, config.restSeconds))
        let prep = Double(max(0, config.prepSeconds))
        if prep > 0 {
            if t < prep { return TimerSnapshot(phase: .prep, remaining: Int((prep - t).rounded(.up)), phaseLength: Int(prep)) }
            t -= prep
        }
        if config.endless {
            let cycle = work + rest
            let round = Int(t / cycle) + 1
            let into = t.truncatingRemainder(dividingBy: cycle)
            if into < work || rest == 0 {
                let left = rest == 0 ? work - into : work - into
                return TimerSnapshot(phase: .work(round: round), remaining: Int(left.rounded(.up)), phaseLength: Int(work))
            }
            return TimerSnapshot(phase: .rest(afterRound: round), remaining: Int((cycle - into).rounded(.up)), phaseLength: Int(rest))
        }
        for r in 1...rounds {
            if t < work { return TimerSnapshot(phase: .work(round: r), remaining: Int((work - t).rounded(.up)), phaseLength: Int(work)) }
            t -= work
            if r == rounds { break }
            if rest > 0 {
                if t < rest { return TimerSnapshot(phase: .rest(afterRound: r), remaining: Int((rest - t).rounded(.up)), phaseLength: Int(rest)) }
                t -= rest
            }
        }
        return TimerSnapshot(phase: .done, remaining: 0, phaseLength: 0)
    }

    /// Exact running time (seconds) at which the current phase ends, or nil once done.
    /// Skip must land here, not on `elapsed + remaining`: `remaining` is rounded up, so that
    /// overshoots the boundary and the next phase (rest -> round, round -> rest) starts up to
    /// 1s already used instead of at its full length.
    static func nextBoundary(config: TimerConfig, elapsed: TimeInterval) -> TimeInterval? {
        let e = max(0, elapsed)
        let rounds = max(1, config.rounds)
        let work = Double(max(1, config.roundSeconds))
        let rest = Double(max(0, config.restSeconds))
        let prep = Double(max(0, config.prepSeconds))
        var end = 0.0
        if prep > 0 {
            end += prep
            if e < end { return end }
        }
        if config.endless {
            let cycle = work + rest
            let into = (e - end).truncatingRemainder(dividingBy: cycle)
            if into < work || rest == 0 { return end + (e - end - into) + work }
            return end + (e - end - into) + cycle
        }
        for r in 1...rounds {
            end += work
            if e < end { return end }
            if r == rounds { break }
            if rest > 0 {
                end += rest
                if e < end { return end }
            }
        }
        return nil
    }

    /// True at the moment the warning cue should sound: in a round, with a warning set, when exactly
    /// that many seconds are left. A warning as long as the round (or longer) would only ever go off
    /// at the very start, on top of the round-start sound, so it is treated as off.
    static func shouldWarn(config: TimerConfig, snapshot: TimerSnapshot) -> Bool {
        guard case .work = snapshot.phase else { return false }
        guard config.warningSeconds > 0, config.warningSeconds < config.roundSeconds else { return false }
        return snapshot.remaining == config.warningSeconds
    }

    static func totalSeconds(_ config: TimerConfig) -> Int {
        let rounds = max(1, config.rounds)
        return max(0, config.prepSeconds) + rounds * max(1, config.roundSeconds) + (rounds - 1) * max(0, config.restSeconds)
    }
}

func clockString(_ seconds: Int) -> String {
    let s = max(0, seconds)
    return String(format: "%d:%02d", s / 60, s % 60)
}

import SwiftUI

/// Owns the one round clock for the whole app, so it keeps running when the timer screen is left,
/// and ticks it from a timer that does not depend on any screen being visible.
@MainActor
final class TimerHub: ObservableObject {
    let clock: RoundClock
    private var ticker: Timer?

    init(config: TimerConfig? = nil, startTicker: Bool = true) {
        clock = RoundClock(config: config ?? TimerHub.savedConfig())
        guard startTicker else { return }
        let t = Timer(timeInterval: 0.1, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
        RunLoop.main.add(t, forMode: .common)
        ticker = t
    }

    deinit { ticker?.invalidate() }

    func tick() { if clock.running { clock.tick() } }

    /// True while a round is in progress or paused, which is when other screens show the banner.
    var isActive: Bool { clock.hasStarted && clock.snapshot.phase != .done }

    static func savedConfig() -> TimerConfig {
        if let d = try? Data(contentsOf: AppData.fileURL), let s = try? AppSnapshot.decode(d) { return s.timer }
        return TimerConfig()
    }
}

/// "Timer running" banner on every other screen. Taps back to the timer. 2036 tokens only.
struct TimerPill: View {
    @ObservedObject var clock: RoundClock
    let onTap: () -> Void

    var body: some View {
        if clock.hasStarted && clock.snapshot.phase != .done {
            Button(action: onTap) {
                HStack(spacing: 8) {
                    Image(systemName: clock.running ? "timer" : "pause.circle")
                        .foregroundStyle(Theme.logoYellow)
                    Text("\(clock.running ? "Timer running" : "Timer paused") · \(clock.snapshot.phase.title) · \(clockString(clock.snapshot.remaining))")
                        .font(.subheadline.weight(.semibold).monospacedDigit())
                        .foregroundStyle(Theme.ink)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right").foregroundStyle(Theme.muted)
                }
                .padding(.horizontal, 16)
                .frame(minHeight: Theme.minTap)
                .background(Theme.ghostFill, in: Capsule())
                .overlay(Capsule().stroke(Theme.cyan.opacity(0.6), lineWidth: 1))
                .themeShadow(Theme.Glow.primary)
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 16)
            .padding(.bottom, 6)
            .accessibilityLabel("\(clock.running ? "Timer running" : "Timer paused"), \(clock.snapshot.phase.title), \(clockString(clock.snapshot.remaining)) left")
            .accessibilityHint("Opens the round timer")
        }
    }
}

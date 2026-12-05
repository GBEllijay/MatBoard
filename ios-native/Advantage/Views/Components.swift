import SwiftUI

/// Screen header. The belt tip sits inside the card so the rounded corner does not cut a black and white block.
struct BeltHeader: View {
    var title: String
    var blurb: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                Text(title)
                    .font(Theme.Font.header())
                    .tracking(Theme.Tracking.header)
                    .foregroundStyle(Theme.headline)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
                    .frame(maxWidth: .infinity, alignment: .leading)
                beltTip
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .frame(minHeight: 76)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous).stroke(Theme.line, lineWidth: 1))
            .themeShadow(Theme.Glow.card)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)

            if let blurb {
                Text(blurb)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.ink)
            }
        }
    }

    /// Rank bar and white tip, inset from the card edge so the corner radius never slices them.
    private var beltTip: some View {
        HStack(spacing: 0) {
            Rectangle().fill(Theme.beltRank).frame(width: 22)
            Rectangle().fill(Color(hex: Belt.white.cloth)).frame(width: 8)
        }
        .frame(width: 30, height: 28)
        .clipShape(RoundedRectangle(cornerRadius: 4, style: .continuous))
        .accessibilityHidden(true)
    }
}

/// Tight cotton weave lines drawn in code.
struct WeaveLines: View {
    var body: some View {
        Canvas { ctx, size in
            var y: CGFloat = 0
            while y < size.height {
                ctx.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 1)), with: .color(Theme.weave))
                y += 3
            }
        }
        .allowsHitTesting(false)
    }
}

/// A home card, same family as the site's .mode-card.
struct ModeCard<Art: View>: View {
    var title: String
    var sub: String
    var detail: String
    var locked: Bool
    var action: () -> Void
    @ViewBuilder var art: () -> Art

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 8) {
                art()
                HStack(alignment: .firstTextBaseline) {
                    Text(title)
                        .font(Theme.Font.title())
                        .tracking(Theme.Tracking.title)
                        .foregroundStyle(Theme.headline)
                    Spacer()
                    if locked {
                        Image(systemName: "lock.fill")
                            .foregroundStyle(Theme.logoYellow)
                            .accessibilityLabel("Locked")
                    }
                }
                Text(sub.uppercased())
                    .font(Theme.Font.kicker())
                    .tracking(Theme.Tracking.kicker)
                    .foregroundStyle(Theme.accent)
                Text(detail)
                    .font(.subheadline)
                    .foregroundStyle(Theme.ink.opacity(0.86))
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
            .themeShadow(Theme.Glow.card)
        }
        .buttonStyle(.plain)
        .accessibilityHint(locked ? "Opens the unlock screen" : "Opens \(title)")
    }
}

/// Decorative mini board on the Scoreboard card. Not a live score.
struct MiniBoard: View {
    var body: some View {
        HStack(spacing: 6) {
            lane(Theme.boardBlue, ink: Theme.digitInk)
            Text("5:00")
                .font(Theme.Font.digits(Theme.Size.miniBoardClock))
                .foregroundStyle(Theme.digitInk)
                .padding(.horizontal, 6)
            lane(Theme.boardLight, ink: Theme.boardInk)
        }
        .padding(8)
        .background(Theme.boardField, in: RoundedRectangle(cornerRadius: Theme.Radius.control))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.control).stroke(Theme.lineSoft, lineWidth: 1))
        .accessibilityHidden(true)
    }

    private func lane(_ color: Color, ink: Color) -> some View {
        HStack(spacing: 4) {
            pad("0", Theme.padPoints)
            pad("0", Theme.padAdv)
            pad("0", Theme.padPen)
        }
        .padding(5)
        .frame(maxWidth: .infinity)
        .background(color, in: RoundedRectangle(cornerRadius: Theme.Radius.tile))
    }

    private func pad(_ v: String, _ c: Color) -> some View {
        Text(v)
            .font(Theme.Font.digits(Theme.Size.miniBoardPad))
            .foregroundStyle(Theme.digitInk)
            .frame(maxWidth: .infinity, minHeight: 26)
            .background(c, in: RoundedRectangle(cornerRadius: Theme.Radius.mini))
    }
}

struct MiniTimer: View {
    var body: some View {
        Text("5:00")
            .font(Theme.Font.digits(Theme.Size.miniTimerClock))
            .foregroundStyle(Theme.digitInk)
            .themeShadow(Theme.Glow.digits)
            .frame(maxWidth: .infinity, minHeight: 64)
            .background(Theme.boardField, in: RoundedRectangle(cornerRadius: Theme.Radius.control))
            .overlay(alignment: .bottomLeading) {
                // Progress line, like the round timer ring (decorative).
                GeometryReader { g in
                    Capsule().fill(Theme.phaseWork)
                        .frame(width: max(0, g.size.width - 28) * 0.62, height: 3)
                        .offset(x: 14, y: g.size.height - 9)
                }
            }
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.control).stroke(Theme.lineSoft, lineWidth: 1))
            .accessibilityHidden(true)
    }
}

struct MiniBracket: View {
    var body: some View {
        HStack(spacing: 10) {
            VStack(spacing: 6) { slot(); slot(); slot(); slot() }
            VStack(spacing: 28) { slot(); slot() }
            slot(gold: true)
        }
        .frame(maxWidth: .infinity, minHeight: 64)
        .accessibilityHidden(true)
    }

    private func slot(gold: Bool = false) -> some View {
        RoundedRectangle(cornerRadius: Theme.Radius.slot)
            .fill(gold ? Theme.logoYellow : Theme.slot)
            .frame(height: 10)
    }
}

/// Section label used on long screens.
struct SectionLabel: View {
    var text: String
    var body: some View {
        Text(text.uppercased())
            .font(.caption.weight(.heavy))
            .tracking(Theme.Tracking.kicker * 0.7)
            .foregroundStyle(Theme.accent)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// A small belt chip next to a name.
struct BeltChip: View {
    var belt: Belt
    var body: some View {
        HStack(spacing: 0) {
            Rectangle().fill(Color(hex: belt.cloth)).frame(width: 16)
            Rectangle().fill(belt == .black ? Theme.beltRankOnBlack : Theme.beltRank).frame(width: 6)
        }
        .frame(height: 10)
        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.chip))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.chip).stroke(Color.white.opacity(0.25), lineWidth: 0.5))
        .accessibilityLabel(belt.label)
    }
}

/// Mat background behind a screen's single scroll area.
struct MatScreen<Content: View>: View {
    @ViewBuilder var content: () -> Content
    var body: some View {
        ZStack {
            MatBackground()
            content()
        }
    }
}

/// A row of controls that sits side by side when it fits and stacks when it does not
/// (large Dynamic Type, narrow phones), so labels are never cut mid-word.
struct AdaptiveRow<Content: View>: View {
    var spacing: CGFloat = 10
    @ViewBuilder var content: () -> Content

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: spacing) { content() }
            VStack(spacing: spacing) { content() }
        }
    }
}

/// Terms of Use and Privacy Policy. These open the App Store-only pages.
struct LegalLinks: View {
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 18) { links }
            VStack(spacing: 0) { links }
        }
        .font(.footnote.weight(.semibold))
        .foregroundStyle(Theme.ink)
    }

    @ViewBuilder private var links: some View {
        Link("Terms of Use", destination: ProductIDs.termsURL).frame(minHeight: Theme.minTap)
        Link("Privacy Policy", destination: ProductIDs.privacyURL).frame(minHeight: Theme.minTap)
    }
}

/// Fills a large iPad screen, and still scrolls when the content is taller than the screen (large text).
struct FillScroll<Content: View>: View {
    @ViewBuilder var content: (CGSize) -> Content

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                content(geo.size)
                    .frame(maxWidth: .infinity)
                    .frame(minHeight: geo.size.height)
            }
            .scrollIndicators(.visible)
        }
    }
}


/// Website-style score pad: a short tap adds one, a hold of 480ms subtracts one.
/// A hold does not also count as a tap. Matches `useHoldPress` on the website (480ms).
struct HoldToAdjustModifier: ViewModifier {
    var onTap: () -> Void
    var onHold: () -> Void
    @State private var holdTask: Task<Void, Never>?
    @State private var held = false
    @State private var started = false

    func body(content: Content) -> some View {
        content
            .highPriorityGesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { _ in
                        guard !started else { return }
                        started = true
                        held = false
                        holdTask?.cancel()
                        holdTask = Task { @MainActor in
                            try? await Task.sleep(nanoseconds: 480_000_000)
                            guard !Task.isCancelled else { return }
                            held = true
                            onHold()
                        }
                    }
                    .onEnded { _ in
                        holdTask?.cancel()
                        holdTask = nil
                        if started && !held { onTap() }
                        started = false
                        held = false
                    }
            )
    }
}

extension View {
    func holdToAdjust(onTap: @escaping () -> Void, onHold: @escaping () -> Void) -> some View {
        modifier(HoldToAdjustModifier(onTap: onTap, onHold: onHold))
    }

    /// Website `useTimedHold`: a press of 500ms or less is the tap, a 3 second hold
    /// completes, and letting go between those does nothing. The ring is `HoldRing`.
    func timedHold(onTap: @escaping () -> Void, onHold: @escaping () -> Void) -> some View {
        modifier(TimedHoldModifier(onTap: onTap, onHold: onHold))
    }
}

/// Three-second press. Matches `HOLD_MS` (3000) and `HOLD_TAP_MS` (500) in `src/lib/holdDuration.ts`.
struct TimedHoldModifier: ViewModifier {
    var onTap: () -> Void
    var onHold: () -> Void
    @State private var progress: Double = 0
    @State private var started: Date?
    @State private var finished = false
    @State private var pump: Task<Void, Never>?

    func body(content: Content) -> some View {
        content
            .overlay {
                if progress > 0 {
                    Circle()
                        .trim(from: 0, to: progress)
                        .stroke(Color.white, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                        .frame(width: 88, height: 88)
                        .allowsHitTesting(false)
                        .accessibilityLabel("Hold progress")
                }
            }
            .highPriorityGesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { _ in
                        guard started == nil else { return }
                        let began = Date()
                        started = began
                        finished = false
                        progress = 0
                        pump?.cancel()
                        pump = Task { @MainActor in
                            while !Task.isCancelled {
                                try? await Task.sleep(nanoseconds: 50_000_000)
                                guard let started else { return }
                                let elapsed = Date().timeIntervalSince(started)
                                progress = min(1, elapsed / 3)
                                if elapsed >= 3, !finished {
                                    finished = true
                                    onHold()
                                    return
                                }
                            }
                        }
                    }
                    .onEnded { _ in
                        pump?.cancel()
                        pump = nil
                        let elapsed = started.map { Date().timeIntervalSince($0) } ?? 0
                        let didFinish = finished
                        started = nil
                        finished = false
                        progress = 0
                        if !didFinish, elapsed <= 0.5 { onTap() }
                    }
            )
    }
}

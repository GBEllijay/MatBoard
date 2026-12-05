import SwiftUI
import Combine

/// Master Carlos, from the website portraits in public/assets/kids.
/// The bubble and the figure are the site's cheer, not a system alert.
/// A square check drawn in code, matching the website options, not a system switch.
struct WebsiteCheck: View {
    var title: String
    @Binding var on: Bool

    var body: some View {
        Button { on.toggle() } label: {
            HStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 4, style: .continuous)
                        .stroke(Theme.gold2, lineWidth: 2)
                        .frame(width: 22, height: 22)
                    if on {
                        Path { path in
                            path.move(to: CGPoint(x: 4, y: 11))
                            path.addLine(to: CGPoint(x: 9, y: 16))
                            path.addLine(to: CGPoint(x: 18, y: 5))
                        }
                        .stroke(Theme.logoBlue, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                        .frame(width: 22, height: 22)
                    }
                }
                Text(title)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                Spacer()
            }
            .frame(minHeight: Theme.minTap)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Volume track drawn to the website's gold label and blue fill, not a system slider.
struct VolumeTrack: View {
    var title: String
    @Binding var value: Double

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.subheadline.weight(.heavy)).foregroundStyle(Theme.gold2)
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.white.opacity(0.18))
                    Capsule().fill(Theme.logoBlue).frame(width: max(18, geo.size.width * value))
                    Circle()
                        .fill(Color.white)
                        .frame(width: 22, height: 22)
                        .offset(x: max(0, geo.size.width * value - 11))
                }
                .gesture(DragGesture(minimumDistance: 0).onChanged { drag in
                    value = min(1, max(0, drag.location.x / max(geo.size.width, 1)))
                })
            }
            .frame(height: 28)
        }
        .accessibilityElement()
        .accessibilityLabel(title)
        .accessibilityValue("\(Int(value * 100)) percent")
    }
}

struct GrandmasterCheerView: View {
    var lines: [String]
    var master: String
    var onDismiss: () -> Void
    @State private var burst = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            Color.black.opacity(0.01)
                .ignoresSafeArea()
                .onTapGesture(perform: onDismiss)
            confetti
            HStack(alignment: .bottom, spacing: 8) {
                bubble
                GrandmasterPortrait(master: master)
                    .frame(width: 150, height: 220)
            }
            .padding(.trailing, 8)
            .padding(.bottom, 12)
            .transition(.move(edge: .trailing).combined(with: .opacity))
        }
        .onAppear {
            if !reduceMotion { withAnimation(.easeOut(duration: 0.7)) { burst = true } }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.8) { onDismiss() }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(lines.joined(separator: ". "))
        .accessibilityAddTraits(.isButton)
        .accessibilityHint("Tap to dismiss")
    }

    private var bubble: some View {
        VStack(alignment: .leading, spacing: 2) {
            ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
                Text(line)
                    .font(index == 0 ? .title3.weight(.heavy) : .headline.weight(.semibold))
                    .foregroundStyle(Color(hex: 0x1A1408))
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(Color(hex: 0xFFF6D8), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Color(hex: 0x1A1408), lineWidth: 2))
    }

    private var confetti: some View {
        ZStack {
            ForEach(0..<18, id: \.self) { i in
                RoundedRectangle(cornerRadius: 2)
                    .fill(Color(hex: Self.palette[i % Self.palette.count]))
                    .frame(width: 8, height: 12)
                    .rotationEffect(.degrees(burst ? Double(i * 37) : 0))
                    .offset(x: burst ? CGFloat(-40 - (i % 6) * 28) : 20, y: burst ? CGFloat(-30 - (i % 5) * 36) : 40)
                    .opacity(burst ? 0.15 : 1)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        .padding(.trailing, 80)
        .padding(.bottom, 160)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private static let palette: [UInt32] = [0xFF4D6D, 0xFFD166, 0x4CC9F0, 0x80ED99, 0xF72585, 0xFF9F1C, 0xC77DFF, 0xFEE440]
}

/// Grandmaster D's nod. Holds, no long cross-fade, matching `kids-grandmaster-nod` in `src/index.css`.
enum GrandmasterNod {
    static let delay: TimeInterval = 0.35
    static let duration: TimeInterval = 3.4

    static func showing(elapsed: TimeInterval) -> Bool {
        let t = elapsed - delay
        guard t >= 0 else { return false }
        let pct = t / duration * 100
        if pct >= 100 { return false }
        return (pct >= 13.1 && pct <= 28) || (pct >= 41.1 && pct <= 56) || (pct >= 69.1 && pct <= 84)
    }
}

struct GrandmasterPortrait: View {
    var master: String
    @State private var started = Date()
    @State private var nod = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Image(master)
                .resizable()
                .scaledToFit()
            if master == "GrandmasterD", !reduceMotion {
                Image("GrandmasterDNod")
                    .resizable()
                    .scaledToFit()
                    .opacity(nod ? 1 : 0)
            }
        }
        .accessibilityHidden(true)
        .onAppear { started = Date() }
        .onReceive(Timer.publish(every: 1.0 / 24.0, on: .main, in: .common).autoconnect()) { date in
            guard master == "GrandmasterD", !reduceMotion else { return }
            nod = GrandmasterNod.showing(elapsed: date.timeIntervalSince(started))
        }
    }
}

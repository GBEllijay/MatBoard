import SwiftUI

/// Advantage 2036 token set (iPhone and iPad app only).
///
/// Source of truth: the 2036 preview tokens in src/preview/journal2036/journal2036.css
/// (--j-navy, --j-blue, --j-blue-2, --j-cyan, --j-ink, --j-muted). Every color, type size,
/// corner radius and glow in the app comes from here, so the owner and the design reviewer
/// can retune the whole look in one file. See docs/ios-2036-paint.md.
enum Theme {
    // MARK: 2036 palette

    /// --j-navy. App background.
    static let navy = Color(hex: 0x071422)
    /// --j-navy-2. Raised surfaces.
    static let navy2 = Color(hex: 0x0C2240)
    /// Card gradient, top and bottom (j2036-card: rgba(14,40,70) to rgba(8,22,42)).
    static let surfaceTop = Color(hex: 0x0E2846)
    static let surfaceBottom = Color(hex: 0x08162A)
    /// --j-blue. Primary action fill (bottom of the gradient).
    static let blue = Color(hex: 0x1C4FD4)
    /// --j-blue-2. Primary action fill (top of the gradient), rest phase.
    static let blue2 = Color(hex: 0x0A84FF)
    /// --j-cyan. Edges, kickers, focus.
    static let cyan = Color(hex: 0x22D3EE)
    /// --j-ink. Body text on navy.
    static let ink2036 = Color(hex: 0xE7F4FF)
    /// --j-muted.
    static let muted2036 = Color(hex: 0x9FD0E4)
    /// Brightest headline ink (#f4fbff in the preview).
    static let headline = Color(hex: 0xF4FBFF)

    // MARK: Semantic colors (older names kept so every screen reads from one place)

    static let bg = navy
    static let bg2 = navy2
    static let ink = ink2036
    static let muted = muted2036
    /// Accent for kicker lines and subtitles (was gold on the old skin).
    static let accent = cyan
    static let gold2 = cyan
    /// Brand colors from the AdvantageMark logo. Kept for the logo-yellow unlock bar and lock badges.
    static let logoYellow = Color(hex: 0xFCC000)
    static let logoBlue = Color(hex: 0x004EBA)
    static let ctaInk = Color(hex: 0x071422)
    static let darkInk = Color(hex: 0x14161C)
    /// Hairlines: cyan at 40% for card edges (j2036-card border), 22% for quiet dividers.
    static let line = cyan.opacity(0.40)
    static let lineSoft = cyan.opacity(0.22)
    /// Ring track behind the round timer progress.
    static let track = Color.white.opacity(0.10)
    /// Cotton weave lines (old belt-cloth header).
    static let weave = Color(hex: 0x30281E, opacity: 0.18)
    /// Placeholder slots in the mini bracket art.
    static let slot = Color.white.opacity(0.22)

    // MARK: Scoreboard (high contrast on purpose; digits are always white or deep navy)

    static let padPoints = Color(hex: 0x4AAF45)
    static let padAdv = Color(hex: 0xFC9C36)
    static let padPen = Color(hex: 0xC8102E)
    /// Board panel behind the clock and on the TV board.
    static let boardField = Color(hex: 0x0C2240)
    /// Competitor 1 lane (white ink, about 6.6:1).
    static let boardBlue = Color(hex: 0x1C4FD4)
    /// Competitor 2 lane (deep navy ink, about 17:1).
    static let boardLight = Color(hex: 0xF4FAFF)
    static let boardInk = Color(hex: 0x071422)
    static let digitInk = Color.white

    // MARK: Round timer phase colors

    static let phasePrep = logoYellow
    /// Work phase: website --gold-2 (#f0c24b). Kept separate from padPoints (score green).
    /// Gold text on navy is about 11:1. No label is drawn on a gold fill.
    static let phaseWork = Color(hex: 0xF0C24B)
    static let phaseRest = blue2
    static let phaseDone = padPen

    // MARK: Podium and belts (real cloth colors stay as they are)

    static let medalSilver = Color(hex: 0xC0C6D0)
    static let medalBronze = Color(hex: 0xCD7F32)
    /// Black rank bar on colored belts, red bar on a black belt.
    static let beltRank = Color(hex: 0x141414)
    static let beltRankOnBlack = Color(hex: 0xC8102E)

    // MARK: Mat background (tatami geometry kept, re-tinted to 2036 navy)

    enum Mat {
        static let fill = Color(hex: 0x09182B)
        static let seam = Color(hex: 0x071526)
        static let steel = Color(hex: 0x0D2341)
        static let steel2 = Color(hex: 0x0C213D)
        static let navy = Color(hex: 0x0A1B32)
        static let navy2 = Color(hex: 0x0B1E37)
        /// Corner glows from the 2036 preview background.
        static let glowCyan = Color(hex: 0x22D3EE, opacity: 0.16)
        static let glowBlue = Color(hex: 0x1C4FD4, opacity: 0.42)
    }

    // MARK: Radii

    enum Radius {
        /// Cards and large panels (j2036-card 18px).
        static let card: CGFloat = 18
        /// Buttons and fields (j2036-btn 12px).
        static let control: CGFloat = 12
        /// Score boxes.
        static let pad: CGFloat = 12
        /// Score buttons.
        static let small: CGFloat = 10
        static let tile: CGFloat = 8
        static let mini: CGFloat = 5
        static let slot: CGFloat = 4
        static let chip: CGFloat = 2
    }
    /// Older name for the card radius.
    static let radius: CGFloat = Radius.card

    // MARK: Type scale (SF Pro; Inter is not bundled, so no font license is added)

    enum Font {
        static func display() -> SwiftUI.Font { .system(size: 34, weight: .heavy) }
        static func title() -> SwiftUI.Font { .system(size: 28, weight: .bold) }
        static func header() -> SwiftUI.Font { .system(size: 26, weight: .heavy) }
        static func kicker() -> SwiftUI.Font { .caption.weight(.heavy) }
        /// All clock and score digits. Change `digitDesign` to .rounded for the old look.
        static func digits(_ size: CGFloat) -> SwiftUI.Font {
            .system(size: size, weight: .heavy, design: Theme.digitDesign).monospacedDigit()
        }
        static func tvLabel(_ size: CGFloat) -> SwiftUI.Font { .system(size: size, weight: .heavy) }
    }
    static let digitDesign: SwiftUI.Font.Design = .default
    /// Letter spacing (j2036 h1 is -0.045em, cards -0.02em).
    enum Tracking {
        static let display: CGFloat = -1.2
        static let title: CGFloat = -1
        static let header: CGFloat = -0.6
        static let kicker: CGFloat = 2.2
    }

    /// Fixed digit sizes. Two values are compact / regular (iPad full screen) size classes.
    enum Size {
        static let matchClock: CGFloat = 96
        static let matchClockWide: CGFloat = 120
        static let timerClock: CGFloat = 84
        static let timerClockWide: CGFloat = 200
        static let points: CGFloat = 54
        static let pointsSmall: CGFloat = 38
        static let miniBoardClock: CGFloat = 22
        static let miniBoardPad: CGFloat = 15
        static let miniTimerClock: CGFloat = 40
        static let stepperValue: CGFloat = 22
        static let ringWidth: CGFloat = 14
        static let ringWidthWide: CGFloat = 22
    }

    /// TV boards scale from one unit (screen width / 20). Each value is a multiple of it.
    enum TV {
        static let clock: CGFloat = 3.2
        static let name: CGFloat = 1.5
        static let points: CGFloat = 2.6
        static let pointsWidth: CGFloat = 4
        static let small: CGFloat = 1.6
        static let smallWidth: CGFloat = 2.4
        static let timerPhase: CGFloat = 1.8
        static let timerClock: CGFloat = 7
    }

    // MARK: Glow and shadow (subtle only: no neon, no glass stacks)

    struct Shadow { let color: Color; let radius: CGFloat; let y: CGFloat }
    enum Glow {
        /// Card lift (j2036-card 0 16px 36px rgba(0,0,0,.28)).
        static let card = Shadow(color: .black.opacity(0.32), radius: 18, y: 14)
        /// Primary button halo (0 0 16px rgba(34,211,238,.28)).
        static let primary = Shadow(color: Theme.cyan.opacity(0.28), radius: 8, y: 0)
        /// Ghost button lift.
        static let control = Shadow(color: .black.opacity(0.25), radius: 9, y: 6)
        /// Digits on dark: a faint halo, never a neon bloom.
        static let digits = Shadow(color: Theme.cyan.opacity(0.22), radius: 6, y: 0)
    }

    /// Apple's minimum tap target.
    static let minTap: CGFloat = 44
    /// How faded a button looks while it is switched off, so it never looks tappable when it is not.
    static let disabledOpacity: Double = 0.4

    static var surface: LinearGradient {
        LinearGradient(colors: [surfaceTop.opacity(0.96), surfaceBottom.opacity(0.96)], startPoint: .top, endPoint: .bottom)
    }
    static var primaryFill: LinearGradient {
        LinearGradient(colors: [blue2, blue], startPoint: .top, endPoint: .bottom)
    }
    static var ghostFill: LinearGradient {
        LinearGradient(colors: [Color(hex: 0x103058, opacity: 0.98), Color(hex: 0x08182E, opacity: 0.98)], startPoint: .top, endPoint: .bottom)
    }
}

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        let r = Double((hex >> 16) & 0xFF) / 255
        let g = Double((hex >> 8) & 0xFF) / 255
        let b = Double(hex & 0xFF) / 255
        self.init(.sRGB, red: r, green: g, blue: b, opacity: opacity)
    }
}

extension View {
    func themeShadow(_ s: Theme.Shadow) -> some View { shadow(color: s.color, radius: s.radius, y: s.y) }
}

/// 2036 primary action: blue gradient, white ink, cyan edge and a faint cyan halo.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
        return configuration.label
            .font(.headline.weight(.bold))
            .lineLimit(2)
            .minimumScaleFactor(0.5)
            .multilineTextAlignment(.center)
            .foregroundStyle(Color.white)
            .frame(maxWidth: .infinity, minHeight: 50)
            .padding(.horizontal, 16)
            .background(Theme.primaryFill, in: shape)
            .overlay(shape.stroke(Theme.cyan.opacity(0.9), lineWidth: 1))
            .themeShadow(isEnabled ? Theme.Glow.primary : Theme.Shadow(color: .clear, radius: 0, y: 0))
            .opacity(configuration.isPressed ? 0.82 : (isEnabled ? 1 : Theme.disabledOpacity))
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
    }
}

/// 2036 secondary action: deep navy gradient, cyan hairline.
struct GhostButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
        return configuration.label
            .font(.headline.weight(.semibold))
            .lineLimit(2)
            .minimumScaleFactor(0.5)
            .multilineTextAlignment(.center)
            .foregroundStyle(Theme.ink)
            .frame(maxWidth: .infinity, minHeight: 50)
            .padding(.horizontal, 16)
            .background(Theme.ghostFill, in: shape)
            .overlay(shape.stroke(Theme.cyan.opacity(0.55), lineWidth: 1))
            .themeShadow(Theme.Glow.control)
            .opacity(configuration.isPressed ? 0.7 : (isEnabled ? 1 : Theme.disabledOpacity))
    }
}

/// The yellow unlock bar. Logo yellow with near-black ink (about 11:1 contrast). Brand color, kept.
struct YellowBarButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.title3.weight(.heavy))
            .lineLimit(2)
            .minimumScaleFactor(0.5)
            .multilineTextAlignment(.center)
            .foregroundStyle(Theme.darkInk)
            .frame(maxWidth: .infinity, minHeight: 60)
            .padding(.horizontal, 16)
            .background(Theme.logoYellow, in: RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
            .themeShadow(Theme.Glow.card)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .opacity(isEnabled ? 1 : Theme.disabledOpacity)
    }
}

/// White pill with the price in logo blue, same as the website's buy button.
struct PricePill: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.title3.weight(.heavy).monospacedDigit())
            .foregroundStyle(Theme.logoBlue)
            .padding(.horizontal, 14)
            .padding(.vertical, 6)
            .background(Color.white, in: Capsule())
    }
}

/// 2036 card: navy gradient, cyan hairline, a 3pt blue edge on the left, soft lift.
struct CardModifier: ViewModifier {
    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous)
        return content
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: shape)
            .overlay(alignment: .leading) {
                Rectangle().fill(Theme.blue).frame(width: 3).padding(.vertical, 14)
            }
            .clipShape(shape)
            .overlay(shape.stroke(Theme.line, lineWidth: 1))
            .themeShadow(Theme.Glow.card)
    }
}

extension View {
    func advCard() -> some View { modifier(CardModifier()) }
}

/// Plus / minus control for times and counts. Replaces the system stepper on the timer
/// settings: a big readable value with two round 44pt buttons.
struct ValueStepper: View {
    let label: String
    let value: String
    let canDecrease: Bool
    let canIncrease: Bool
    let decrease: () -> Void
    let increase: () -> Void
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        HStack(spacing: 12) {
            Text(label)
                .font(.body.weight(.semibold))
                .foregroundStyle(Theme.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 10) {
                round("minus", enabled: canDecrease, action: decrease)
                    .accessibilityLabel("Decrease \(label)")
                Text(value)
                    .font(Theme.Font.digits(Theme.Size.stepperValue))
                    .foregroundStyle(Theme.headline)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .frame(minWidth: 72)
                round("plus", enabled: canIncrease, action: increase)
                    .accessibilityLabel("Increase \(label)")
            }
        }
        .frame(minHeight: Theme.minTap + 4)
        .accessibilityElement(children: .contain)
        .accessibilityValue(value)
    }

    private func round(_ symbol: String, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.headline.weight(.bold))
                .foregroundStyle(Theme.ink)
                .frame(width: Theme.minTap, height: Theme.minTap)
                .background(Theme.ghostFill, in: Circle())
                .overlay(Circle().stroke(Theme.cyan.opacity(0.55), lineWidth: 1))
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .opacity(enabled && isEnabled ? 1 : Theme.disabledOpacity)
    }
}

/// Small 2036 capsule button for full-screen TV boards (replaces white text on black).
struct TVChipButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline.weight(.semibold))
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 18)
            .frame(minWidth: Theme.minTap, minHeight: Theme.minTap)
            .background(Theme.ghostFill, in: Capsule())
            .overlay(Capsule().stroke(Theme.cyan.opacity(0.45), lineWidth: 1))
            .opacity(configuration.isPressed ? 0.7 : 0.9)
    }
}

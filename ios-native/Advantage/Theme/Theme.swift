import SwiftUI

/// One shared token set. Values come from the website's :root in src/index.css.
enum Theme {
    static let bg = Color(hex: 0x07080B)
    static let bg2 = Color(hex: 0x10131A)
    static let ink = Color(hex: 0xF5F1E8)
    static let muted = Color(hex: 0x9AA3B5)
    static let gold2 = Color(hex: 0xF0C24B)
    static let logoYellow = Color(hex: 0xFCC000)
    static let logoBlue = Color(hex: 0x004EBA)
    static let ctaInk = Color(hex: 0x0E1726)
    static let darkInk = Color(hex: 0x14161C)
    static let line = Color.white.opacity(0.12)

    // Scoreboard (Mock-Tournament skin).
    static let padPoints = Color(hex: 0x4AAF45)
    static let padAdv = Color(hex: 0xFC9C36)
    static let padPen = Color(hex: 0xC8102E)
    static let boardField = Color(hex: 0x2728B5)
    static let boardBlue = Color(hex: 0x223BCA)
    static let boardLight = Color(hex: 0xF8F9FC)
    static let boardInk = Color(hex: 0x102048)

    static let radius: CGFloat = 22
    /// Apple's minimum tap target.
    static let minTap: CGFloat = 44
    /// How faded a button looks while it is switched off, so it never looks tappable when it is not.
    static let disabledOpacity: Double = 0.4
}

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        let r = Double((hex >> 16) & 0xFF) / 255
        let g = Double((hex >> 8) & 0xFF) / 255
        let b = Double(hex & 0xFF) / 255
        self.init(.sRGB, red: r, green: g, blue: b, opacity: opacity)
    }
}

/// The site's primary CTA: white fill, dark ink.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline.weight(.bold))
            .lineLimit(2)
            .minimumScaleFactor(0.5)
            .multilineTextAlignment(.center)
            .foregroundStyle(Theme.ctaInk)
            .frame(maxWidth: .infinity, minHeight: 50)
            .padding(.horizontal, 16)
            .background(Color.white, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .shadow(color: .white.opacity(0.18), radius: 12, y: 6)
            .opacity(configuration.isPressed ? 0.82 : (isEnabled ? 1 : Theme.disabledOpacity))
    }
}

/// The site's ghost button: faint fill, cream ink, thin line.
struct GhostButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline.weight(.semibold))
            .lineLimit(2)
            .minimumScaleFactor(0.5)
            .multilineTextAlignment(.center)
            .foregroundStyle(Theme.ink)
            .frame(maxWidth: .infinity, minHeight: 50)
            .padding(.horizontal, 16)
            .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line, lineWidth: 1))
            .opacity(configuration.isPressed ? 0.7 : (isEnabled ? 1 : Theme.disabledOpacity))
    }
}

/// The yellow unlock bar. Logo yellow with near-black ink (about 11:1 contrast).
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
            .background(Theme.logoYellow, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .shadow(color: .black.opacity(0.4), radius: 14, y: 8)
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

/// Dark card, same family as the site's .mode-card.
struct CardModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.bg2, in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.radius, style: .continuous).stroke(Color.white.opacity(0.14), lineWidth: 1))
            .shadow(color: .black.opacity(0.46), radius: 21, y: 18)
    }
}

extension View {
    func advCard() -> some View { modifier(CardModifier()) }
}

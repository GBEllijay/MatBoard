import SwiftUI

/// Full-width belt header, like the site's .belt-header: cloth, a black rank bar, and a short tip.
struct BeltHeader: View {
    var title: String
    var blurb: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 0) {
                Text(title)
                    .font(.system(size: 26, weight: .heavy))
                    .tracking(-0.6)
                    .foregroundStyle(Theme.darkInk)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
                    .padding(.horizontal, 16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Rectangle().fill(Color(hex: 0x141414)).frame(width: 46)
                Rectangle().fill(Color(hex: 0xF4F1EA)).frame(width: 16)
            }
            .frame(minHeight: 76)
            .background(
                ZStack {
                    Color(hex: 0xF4F1EA)
                    WeaveLines().opacity(0.5)
                }
            )
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            .shadow(color: .black.opacity(0.4), radius: 10, y: 6)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)

            if let blurb {
                Text(blurb)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.ink)
            }
        }
    }
}

/// Tight cotton weave lines drawn in code.
struct WeaveLines: View {
    var body: some View {
        Canvas { ctx, size in
            var y: CGFloat = 0
            while y < size.height {
                ctx.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 1)), with: .color(Color(red: 48 / 255, green: 40 / 255, blue: 30 / 255).opacity(0.18)))
                y += 3
            }
        }
        .allowsHitTesting(false)
    }
}

/// Thin left belt rail on a card.
struct BeltRail: View {
    var belt: Belt = .white

    var body: some View {
        VStack(spacing: 0) {
            Rectangle().fill(Color(hex: belt.cloth))
            Rectangle().fill(belt == .black ? Color(hex: 0xC8102E) : Color(hex: 0x141414)).frame(height: 22)
            Rectangle().fill(Color(hex: belt.cloth)).frame(height: 8)
        }
        .frame(width: 7)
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
            HStack(spacing: 0) {
                BeltRail()
                VStack(alignment: .leading, spacing: 8) {
                    art()
                    HStack(alignment: .firstTextBaseline) {
                        Text(title)
                            .font(.system(size: 28, weight: .bold))
                            .tracking(-1)
                            .foregroundStyle(Theme.ink)
                        Spacer()
                        if locked {
                            Image(systemName: "lock.fill")
                                .foregroundStyle(Theme.logoYellow)
                                .accessibilityLabel("Locked")
                        }
                    }
                    Text(sub)
                        .font(.body.weight(.bold))
                        .foregroundStyle(Theme.gold2)
                    Text(detail)
                        .font(.subheadline)
                        .foregroundStyle(Theme.ink.opacity(0.86))
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .background(Theme.bg2)
            .clipShape(RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.radius, style: .continuous).stroke(Color.white.opacity(0.14), lineWidth: 1))
            .shadow(color: .black.opacity(0.46), radius: 21, y: 18)
        }
        .buttonStyle(.plain)
        .accessibilityHint(locked ? "Opens the unlock screen" : "Opens \(title)")
    }
}

/// Decorative mini board on the Scoreboard card. Not a live score.
struct MiniBoard: View {
    var body: some View {
        HStack(spacing: 6) {
            lane(Theme.boardBlue, ink: .white)
            Text("5:00")
                .font(.system(size: 22, weight: .heavy, design: .rounded).monospacedDigit())
                .foregroundStyle(.white)
                .padding(.horizontal, 6)
            lane(Theme.boardLight, ink: Theme.boardInk)
        }
        .padding(8)
        .background(Theme.boardField, in: RoundedRectangle(cornerRadius: 12))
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
        .background(color, in: RoundedRectangle(cornerRadius: 8))
    }

    private func pad(_ v: String, _ c: Color) -> some View {
        Text(v)
            .font(.system(size: 15, weight: .heavy).monospacedDigit())
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, minHeight: 26)
            .background(c, in: RoundedRectangle(cornerRadius: 5))
    }
}

struct MiniTimer: View {
    var body: some View {
        Text("5:00")
            .font(.system(size: 40, weight: .heavy, design: .rounded).monospacedDigit())
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, minHeight: 64)
            .background(Color.black.opacity(0.55), in: RoundedRectangle(cornerRadius: 12))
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
        RoundedRectangle(cornerRadius: 4)
            .fill(gold ? Theme.logoYellow : Color.white.opacity(0.22))
            .frame(height: 10)
    }
}

/// Section label used on long screens.
struct SectionLabel: View {
    var text: String
    var body: some View {
        Text(text.uppercased())
            .font(.caption.weight(.heavy))
            .tracking(1.2)
            .foregroundStyle(Theme.muted)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// A small belt chip next to a name.
struct BeltChip: View {
    var belt: Belt
    var body: some View {
        HStack(spacing: 0) {
            Rectangle().fill(Color(hex: belt.cloth)).frame(width: 16)
            Rectangle().fill(belt == .black ? Color(hex: 0xC8102E) : Color(hex: 0x141414)).frame(width: 6)
        }
        .frame(height: 10)
        .clipShape(RoundedRectangle(cornerRadius: 2))
        .overlay(RoundedRectangle(cornerRadius: 2).stroke(Color.white.opacity(0.25), lineWidth: 0.5))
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


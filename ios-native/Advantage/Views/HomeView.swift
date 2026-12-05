import SwiftUI

struct HomeView: View {
    @EnvironmentObject var store: Store
    @EnvironmentObject var router: Router
    @State private var onScreen = false
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    private var wide: Bool { horizontalSizeClass == .regular && verticalSizeClass == .regular }

    @ViewBuilder private var cards: some View {
        ModeCard(
            title: "Scoreboard",
            sub: "Scoreboard on the gym TV",
            detail: "Scored from a phone on the mat.",
            locked: !store.isUnlocked,
            action: { go(.scoreboard(nil)) }
        ) { woodblock("woodblock-scoreboard") }

        ModeCard(
            title: "Round timer",
            sub: "Between rounds",
            detail: "Work, rest, next round.",
            locked: !store.isUnlocked,
            action: { go(.timer) }
        ) { woodblock("woodblock-timer") }

        ModeCard(
            title: "Mock tournament",
            sub: "Brackets",
            detail: "From the roster to the champion.",
            locked: !store.isUnlocked,
            action: { go(.brackets) }
        ) { woodblock("woodblock-brackets") }
    }

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 18) {
                    heroCard

                    HStack(spacing: 8) {
                        navLink("Scoreboard") { go(.scoreboard(nil)) }
                        navLink("Round timer") { go(.timer) }
                        navLink("Brackets") { go(.brackets) }
                    }

                    if wide {
                        LazyVGrid(columns: [GridItem(.flexible(), spacing: 18, alignment: .top), GridItem(.flexible(), alignment: .top)], spacing: 18) {
                            cards
                        }
                    } else {
                        cards
                    }

                    if store.homeBannerVisible, let reminder = store.cancelReminder {
                        CancelMonthlyBanner(
                            reminder: reminder,
                            monthlyPrice: store.monthlyProduct?.displayPrice ?? "$1.99",
                            onCancel: { store.showManageSubscriptions = true },
                            onDismiss: { store.dismissHomeBanner() }
                        )
                    }

                    footer
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
                .frame(maxWidth: wide ? 1200 : 720)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.visible)
        }
        .toolbar(.hidden, for: .navigationBar)
        .onAppear {
            onScreen = true
            store.showHomeBannerIfDue()
        }
        .onDisappear { onScreen = false }
        // Entitlements can arrive just after launch. Only count it as shown if Home is on screen.
        .onChange(of: store.cancelReminder) { _, _ in
            if onScreen { store.showHomeBannerIfDue() }
        }
    }

    private var heroCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Image("AdvantageMark")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 72, height: 72)
                    .accessibilityHidden(true)
                Text("Advantage")
                    .font(.system(size: 34, weight: .heavy))
                    .foregroundStyle(.white)
                    .minimumScaleFactor(0.7)
                    .lineLimit(1)
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("Advantage")
            Text("Win by\nAdvantage.")
                .font(.system(size: 48, weight: .heavy))
                .foregroundStyle(.white)
                .lineSpacing(-2)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityLabel("Win by Advantage.")
            Text("Your Scoreboard, Round Timer and Mock Tournament Software. Cast to your TV from your phone or PC.")
                .font(.body.weight(.medium))
                .foregroundStyle(Color.white.opacity(0.86))
                .fixedSize(horizontal: false, vertical: true)
            Text("Points, advantages and penalties big enough to read across the gym, on the TV or a second screen.")
                .font(.subheadline)
                .foregroundStyle(Color.white.opacity(0.66))
                .fixedSize(horizontal: false, vertical: true)
            if !store.isUnlocked {
                buyPill
                Text("One-time purchase. Yours to keep.")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.white.opacity(0.86))
                    .frame(maxWidth: .infinity)
            }
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.black.opacity(0.64), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func navLink(_ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.subheadline.weight(.heavy))
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 40)
        }
        .buttonStyle(.plain)
    }

    private func woodblock(_ name: String) -> some View {
        Image(name)
            .resizable()
            .scaledToFill()
            .frame(maxWidth: .infinity)
            .frame(height: 168)
            .clipped()
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            .accessibilityHidden(true)
    }

    /// Yellow Buy pill with a white price chip, matching the website hero.
    private var buyPill: some View {
        Button { router.open(.unlock) } label: {
            HStack(spacing: 12) {
                Text("Buy Advantage")
                    .font(.headline.weight(.bold))
                Spacer(minLength: 8)
                Text(store.unlockProduct?.displayPrice ?? "$19.99")
                    .font(.headline.weight(.heavy))
                    .foregroundStyle(Theme.logoBlue)
                    .padding(.horizontal, 12)
                    .frame(minHeight: 40)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
            .foregroundStyle(Theme.ctaInk)
            .padding(.leading, 18)
            .padding(.trailing, 6)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(Theme.buyGold, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .themeShadow(Theme.Glow.primary)
        }
        .buttonStyle(.plain)
        .padding(.top, 4)
        .accessibilityLabel("Buy Advantage")
    }

    private func go(_ route: Route) {
        router.open(store.isUnlocked ? route : .unlock)
    }

    private var footer: some View {
        VStack(spacing: 12) {
            AdaptiveRow(spacing: 12) {
                Button("Instructions & FAQ") { router.open(.help) }
                    .buttonStyle(GhostButtonStyle())
                Button("Backup") { router.open(.backup) }
                    .buttonStyle(GhostButtonStyle())
            }
            LegalLinks()
            Text("© 2026 Advantage App, LLC")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
        }
        .padding(.top, 8)
    }
}

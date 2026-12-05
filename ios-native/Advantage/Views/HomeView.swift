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
            title: "Live Bout",
            sub: "Match Timer & Scoreboard",
            detail: "Run a tournament-style match: points, advantages, penalties, and the match clock. Mirror it to the gym TV.",
            locked: !store.isUnlocked,
            action: { go(.scoreboard(nil)) }
        ) { gymShot("GymTVScoreboard") }

        ModeCard(
            title: "Rounds",
            sub: "Training Timer",
            detail: "Set round length, rest time, and how many rounds. Loud cues and big numbers for the whole room.",
            locked: !store.isUnlocked,
            action: { go(.timer) }
        ) { gymShot("GymTVTimer") }

        ModeCard(
            title: "Mock Tournament",
            sub: "Brackets",
            detail: "Build a single-elimination bracket from your match names, run each bout on the scoreboard, and crown a podium.",
            locked: !store.isUnlocked,
            action: { go(.brackets) }
        ) { gymShot("GymTVBrackets") }

        ModeCard(
            title: "Bracket Roster",
            sub: "Names and belts",
            detail: "Save competitor names, belts, and teams on this device, then pick them on the scoreboard and in brackets.",
            locked: !store.isUnlocked,
            action: { go(.roster) },
            art: { EmptyView() }
        )

    }

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 18) {
                    Image("AdvantageMark")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 112, height: 112)
                        .padding(.top, 8)
                        .accessibilityLabel("Advantage")

                    BeltHeader(
                        title: "Win by Advantage.",
                        blurb: "Your Scoreboard, Round Timer and Mock Tournament Software. Cast to your TV from your phone."
                    )

                    // Like the website hero: the Buy pill sits right under the headline, above the mode cards.
                    if !store.isUnlocked {
                        buyPill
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

    private func gymShot(_ name: String) -> some View {
        Image(name)
            .resizable()
            .scaledToFit()
            .frame(maxWidth: .infinity)
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous).stroke(Theme.line, lineWidth: 1))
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

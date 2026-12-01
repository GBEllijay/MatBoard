import SwiftUI

struct HomeView: View {
    @EnvironmentObject var store: Store
    @EnvironmentObject var router: Router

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
                        title: "Advantage BJJ Scoreboard",
                        blurb: "Round Timer and Mock Tournament Software. Live matches, rounds, and brackets for the gym TV."
                    )

                    ModeCard(
                        title: "Live Bout",
                        sub: "Match Timer & Scoreboard",
                        detail: "Run a tournament-style match: points, advantages, penalties, and the match clock. Mirror it to the gym TV.",
                        locked: !store.isUnlocked,
                        action: { go(.scoreboard(nil)) }
                    ) { MiniBoard() }

                    ModeCard(
                        title: "Rounds",
                        sub: "Training Timer",
                        detail: "Set round length, rest time, and how many rounds. Loud cues and big numbers for the whole room.",
                        locked: !store.isUnlocked,
                        action: { go(.timer) }
                    ) { MiniTimer() }

                    ModeCard(
                        title: "Mock Tournament",
                        sub: "Brackets",
                        detail: "Build a single-elimination bracket from your match names, run each bout on the scoreboard, and crown a podium.",
                        locked: !store.isUnlocked,
                        action: { go(.brackets) }
                    ) { MiniBracket() }

                    ModeCard(
                        title: "Bracket Roster",
                        sub: "Names and belts",
                        detail: "Save competitor names, belts, and teams on this device, then pick them on the scoreboard and in brackets.",
                        locked: !store.isUnlocked,
                        action: { go(.roster) },
                        art: { EmptyView() }
                    )

                    if !store.isUnlocked {
                        Button { router.open(.unlock) } label: {
                            Text("Unlock Advantage")
                        }
                        .buttonStyle(YellowBarButtonStyle())
                        .padding(.top, 4)
                    }

                    footer
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.visible)
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func go(_ route: Route) {
        router.open(store.isUnlocked ? route : .unlock)
    }

    private var footer: some View {
        VStack(spacing: 12) {
            HStack(spacing: 12) {
                Button("Instructions & FAQ") { router.open(.help) }
                    .buttonStyle(GhostButtonStyle())
                Button("Backup") { router.open(.backup) }
                    .buttonStyle(GhostButtonStyle())
            }
            HStack(spacing: 18) {
                Link("Terms of Use", destination: ProductIDs.termsURL)
                Link("Privacy Policy", destination: ProductIDs.privacyURL)
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Theme.ink)
            .frame(minHeight: Theme.minTap)
            Text("© 2026 Advantage App, LLC")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
        }
        .padding(.top, 8)
    }
}

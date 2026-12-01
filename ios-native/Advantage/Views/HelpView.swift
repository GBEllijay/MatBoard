import SwiftUI

/// Instructions and FAQ. Covers only the scoreboard, timer, brackets, and roster in this app.
struct HelpView: View {
    @EnvironmentObject var router: Router

    private let items: [(String, String)] = [
        ("How do I score a match?", "Open Live Bout. Tap +2 for a takedown, sweep, or knee on belly, +3 for a guard pass, and +4 for mount or back control. Adv and Pen add an advantage or a penalty. Turn on Correct a score to take points away, or tap Undo."),
        ("How is the winner decided?", "When you tap Finish match, the app suggests the leader: most points, then most advantages, then fewest penalties. You can always choose submission, referee decision, or disqualification instead."),
        ("How do I show the board on the gym TV?", "Tap TV board on the scoreboard, or TV timer on Rounds. Then use Screen Mirroring to an Apple TV or AirPlay TV, or plug in a Lightning or USB-C to HDMI adapter."),
        ("How does the round timer work?", "Set round length, rest, number of rounds, a get-ready countdown, and a warning before each round ends. Start runs every round and rest in order. The screen stays on while the timer runs."),
        ("How do I run a mock tournament?", "Add names in Bracket Roster, then open Mock Tournament and tap New bracket. Tap the names in seed order. Top seeds get any byes. Tap a bout to run it on the scoreboard; the winner moves forward when you save the result."),
        ("Can I change a result?", "Yes. Tap the bout again and pick the other winner. Later bouts that depended on it are cleared so they can be run again."),
        ("Where are my names and brackets kept?", "Only on this iPhone. Nothing is sent to us or anyone else. Use Backup to save a copy to Files and import it on another device."),
        ("I already paid. How do I get it back?", "Open Unlock and tap Restore Purchases, signed in with the same Apple Account you bought with."),
        ("How do I use an offer code?", "Open Unlock and tap Redeem an offer code."),
        ("What is the difference between the two prices?", "The one-time unlock is yours for good. The monthly option renews each month until you cancel in Settings. Months paid on the subscription do not count toward the one-time unlock."),
    ]

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 12) {
                    ForEach(items, id: \.0) { item in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(item.0).font(.headline).foregroundStyle(Theme.ink)
                            Text(item.1).font(.body).foregroundStyle(Theme.ink.opacity(0.88)).fixedSize(horizontal: false, vertical: true)
                        }
                        .advCard()
                    }
                    HStack(spacing: 12) {
                        Button("Unlock & restore") { router.open(.unlock) }.buttonStyle(GhostButtonStyle())
                        Button("Backup") { router.open(.backup) }.buttonStyle(GhostButtonStyle())
                    }
                    HStack(spacing: 18) {
                        Link("Terms of Use", destination: ProductIDs.termsURL)
                        Link("Privacy Policy", destination: ProductIDs.privacyURL)
                    }
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                    .frame(minHeight: Theme.minTap)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.visible)
        }
        .navigationTitle("Instructions & FAQ")
    }
}

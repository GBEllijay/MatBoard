import SwiftUI
import StoreKit

/// In-app unlock. The background is the website's mat, drawn in code. The yellow bar is the one-time unlock.
struct UnlockView: View {
    @EnvironmentObject var store: Store
    @EnvironmentObject var router: Router
    @State private var showRedeem = false
    @State private var bannerDismissed = false

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 18) {
                    Image("AdvantageMark")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 96, height: 96)
                        .padding(.top, 12)
                        .accessibilityHidden(true)

                    VStack(spacing: 6) {
                        Text("Unlock Advantage")
                            .font(.system(size: 34, weight: .heavy))
                            .tracking(-1)
                            .foregroundStyle(Theme.ink)
                        Text("BJJ Scoreboard, Round Timer, and Mock Tournament Software")
                            .font(.headline)
                            .foregroundStyle(Theme.gold2)
                            .multilineTextAlignment(.center)
                    }

                    if store.isUnlocked {
                        unlockedCard
                        if SubscriberSwitch.purchaseOptions(for: store.access).showSwitchCard {
                            switchCard
                        }
                        if let reminder = store.cancelReminder, !bannerDismissed {
                            CancelMonthlyBanner(
                                reminder: reminder,
                                monthlyPrice: monthlyPrice,
                                onCancel: { store.showManageSubscriptions = true },
                                onDismiss: { bannerDismissed = true }
                            )
                        }
                    } else {
                        features
                        buyButtons
                    }

                    secondary
                    legal
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.visible)
        }
        .navigationTitle("Unlock")
        .offerCodeRedemption(isPresented: $showRedeem) { _ in
            Task { await store.refreshEntitlements() }
        }
        .alert(
            "Advantage",
            isPresented: Binding(get: { store.message != nil }, set: { if !$0 { store.message = nil } }),
            actions: { Button("OK", role: .cancel) {} },
            message: { Text(store.message ?? "") }
        )
    }

    private var features: some View {
        VStack(alignment: .leading, spacing: 10) {
            feature("sportscourt", "Live Bout scoreboard with points, advantages, penalties, and the match clock")
            feature("timer", "Rounds timer with rest, round count, and loud cues")
            feature("trophy", "Mock tournament brackets that run on the scoreboard")
            feature("person.3", "Bracket Roster of names, belts, and teams")
            feature("lock.shield", "Everything stays on this device. No account, no sign-in.")
        }
        .advCard()
    }

    private func feature(_ icon: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon)
                .font(.title3)
                .foregroundStyle(Theme.logoYellow)
                .frame(width: 28)
            Text(text)
                .font(.body)
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var unlockPrice: String { store.unlockProduct?.displayPrice ?? "$19.99" }
    private var monthlyPrice: String { store.monthlyProduct?.displayPrice ?? "$1.99" }

    private var buyButtons: some View {
        VStack(spacing: 12) {
            Button {
                Task { await buy(store.unlockProduct) }
            } label: {
                HStack {
                    if store.purchasingID == ProductIDs.unlock { ProgressView().tint(Theme.darkInk) }
                    Text("Unlock for good")
                    PricePill(text: unlockPrice)
                }
            }
            .buttonStyle(YellowBarButtonStyle())
            .disabled(store.purchasingID != nil)
            .accessibilityHint("One-time purchase")

            Text("One-time purchase. Yours on this Apple Account for good.")
                .font(.footnote)
                .foregroundStyle(Theme.ink.opacity(0.85))

            Button {
                Task { await buy(store.monthlyProduct) }
            } label: {
                HStack {
                    if store.purchasingID == ProductIDs.monthly { ProgressView() }
                    Text("Monthly  \(monthlyPrice) / month")
                }
            }
            .buttonStyle(GhostButtonStyle())
            .disabled(store.purchasingID != nil)

            Text("Advantage Monthly Access renews automatically each month at \(monthlyPrice) until you cancel. Payment is charged to your Apple Account. Cancel any time in Settings at least 24 hours before the renewal date. Months paid on the subscription do not count toward the one-time unlock.")
                .font(.caption)
                .foregroundStyle(Theme.ink.opacity(0.8))
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    /// Monthly subscribers: buy the one-time unlock. Apple cannot swap the plans, so they cancel the monthly one afterward.
    private var switchCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Ready to own it forever?")
                .font(.title3.weight(.heavy))
                .foregroundStyle(Theme.ink)
            Button {
                Task { await buy(store.unlockProduct) }
            } label: {
                HStack {
                    if store.purchasingID == ProductIDs.unlock { ProgressView().tint(Theme.darkInk) }
                    Text("Pay")
                    PricePill(text: unlockPrice)
                }
            }
            .buttonStyle(YellowBarButtonStyle())
            .disabled(store.purchasingID != nil)
            .accessibilityLabel("Ready to own it forever? Pay \(unlockPrice)")
            .accessibilityHint("One-time purchase")
            Text("One-time purchase. You'll cancel the monthly plan in one tap afterward and keep access either way. Months already paid don't count toward it.")
                .font(.footnote)
                .foregroundStyle(Theme.ink.opacity(0.85))
                .fixedSize(horizontal: false, vertical: true)
        }
        .advCard()
    }

    private var unlockedCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(statusText, systemImage: "checkmark.seal.fill")
                .font(.headline)
                .foregroundStyle(Theme.padPoints)
            Button("Go to Home") { router.goHome() }
                .buttonStyle(PrimaryButtonStyle())
            if case .monthly = store.access {
                Link("Manage subscription", destination: ProductIDs.manageSubscriptions)
                    .font(.subheadline.weight(.semibold))
                    .frame(minHeight: Theme.minTap)
            }
        }
        .advCard()
    }

    private var statusText: String {
        switch store.access {
        case .lifetime: return "Unlocked for good"
        case .monthly(let renews):
            if let renews { return "Monthly access, renews \(renews.formatted(date: .abbreviated, time: .omitted))" }
            return "Monthly access is on"
        case .locked: return "Unlocked"
        }
    }

    private var secondary: some View {
        VStack(spacing: 12) {
            Button("Redeem an offer code") { showRedeem = true }
                .buttonStyle(GhostButtonStyle())
            Button("Restore Purchases") { Task { await store.restore() } }
                .buttonStyle(GhostButtonStyle())
        }
    }

    private var legal: some View {
        HStack(spacing: 18) {
            Link("Terms of Use", destination: ProductIDs.termsURL)
            Link("Privacy Policy", destination: ProductIDs.privacyURL)
        }
        .font(.footnote.weight(.semibold))
        .foregroundStyle(Theme.ink)
        .frame(minHeight: Theme.minTap)
    }

    private func buy(_ product: Product?) async {
        if let product {
            await store.purchase(product)
        } else {
            await store.loadProducts()
            if store.products.isEmpty {
                store.message = "The App Store is not reachable right now. Try again in a moment."
            }
        }
    }
}

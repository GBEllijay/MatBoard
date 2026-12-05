import Combine
import Foundation
import StoreKit

/// StoreKit 2. Either product unlocks the app. Subscription months give no credit toward the one-time unlock.
/// Purchases go through Apple only. The app never talks to our servers.
@MainActor
final class Store: ObservableObject {
    enum Access: Equatable {
        case locked
        case lifetime
        case monthly(renews: Date?)
    }

    @Published private(set) var products: [String: Product] = [:]
    @Published private(set) var access: Access = .locked
    @Published private(set) var isLoading = false
    @Published var message: String?
    @Published var purchasingID: String?
    /// Set while a lifetime owner's monthly plan is still set to renew. Cleared when it is off, expired, or revoked.
    @Published private(set) var cancelReminder: CancelReminder?
    /// Presents Apple's manage-subscriptions sheet (RootView owns the one `.manageSubscriptionsSheet`).
    @Published var showManageSubscriptions = false
    /// The Home banner. Shown at most once per launch and no more than once a day.
    @Published private(set) var homeBannerVisible = false

    private var updates: Task<Void, Never>?
    private var statusUpdates: Task<Void, Never>?
    private var homeBannerHandledThisLaunch = false
    static let homeReminderKey = "switch.homeReminderLastShown"

    var isUnlocked: Bool {
        if Self.screenshotUnlocked { return true }
        return access != .locked
    }

    var unlockProduct: Product? { products[ProductIDs.unlock] }
    var monthlyProduct: Product? { products[ProductIDs.monthly] }

    /// Debug-only switch so simulator screenshots can show unlocked tools without a purchase.
    static var screenshotUnlocked: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.arguments.contains("-screenshotUnlocked")
        #else
        return false
        #endif
    }

    init() {
        // Screenshot runs must not touch StoreKit. AppStore.sync and the entitlement
        // listeners ask the simulator to sign in to an Apple Account, which covers the shot.
        if Self.screenshotUnlocked { return }
        updates = Task { [weak self] in
            for await result in StoreKit.Transaction.updates {
                if case .verified(let t) = result { await t.finish() }
                await self?.refreshEntitlements()
            }
        }
        // Cancelling or turning off auto-renew sends a status update, not a transaction update.
        statusUpdates = Task { [weak self] in
            for await _ in Product.SubscriptionInfo.Status.updates {
                await self?.refreshEntitlements()
            }
        }
        Task {
            await loadProducts()
            await refreshEntitlements()
        }
    }

    func loadProducts() async {
        if Self.screenshotUnlocked { return }
        isLoading = true
        defer { isLoading = false }
        // A timeout leaves the last products in place. An empty answer is a real miss.
        guard let list = await StoreKitBudget.within(seconds: 8, {
            (try? await Product.products(for: ProductIDs.all)) ?? []
        }) else {
            if products.isEmpty {
                message = "The App Store is not reachable right now. Try again in a moment."
            }
            return
        }
        if list.isEmpty {
            message = "The App Store is not reachable right now. Try again in a moment."
            return
        }
        var map: [String: Product] = [:]
        for p in list { map[p.id] = p }
        products = map
    }

    func refreshEntitlements() async {
        if Self.screenshotUnlocked { return }
        // Timing out must not wipe a purchase the app already knows about.
        guard let facts = await StoreKitBudget.within(seconds: 8, { () -> [EntitlementFact] in
            var found: [EntitlementFact] = []
            for await result in StoreKit.Transaction.currentEntitlements {
                guard case .verified(let t) = result else { continue }
                found.append(EntitlementFact(productID: t.productID, isRevoked: t.revocationDate != nil, expiration: t.expirationDate))
            }
            return found
        }) else { return }
        access = SubscriberSwitch.resolveAccess(facts)
        await refreshCancelReminder()
    }

    /// Looks at the monthly plan's renewal info. Only a lifetime owner can have a reminder.
    private func refreshCancelReminder() async {
        guard case .lifetime = access else {
            cancelReminder = nil
            return
        }
        guard let info = monthlyProduct?.subscription else { return }
        // If Apple cannot be reached, keep what we last knew rather than flashing the banner off.
        // The status call is what hangs a simulator that is not signed in, so it cannot wait forever.
        guard let statuses = await StoreKitBudget.within(seconds: 8, { try? await info.status }) ?? nil else { return }
        let facts: [MonthlyStatusFact] = statuses.map { status in
            let live = status.state == .subscribed || status.state == .inGracePeriod || status.state == .inBillingRetryPeriod
            var willRenew = false
            var renews: Date?
            if case .verified(let renewal) = status.renewalInfo {
                willRenew = renewal.willAutoRenew
                renews = renewal.renewalDate
            }
            if renews == nil, case .verified(let t) = status.transaction { renews = t.expirationDate }
            return MonthlyStatusFact(isLive: live, willAutoRenew: willRenew, renewsOn: renews)
        }
        cancelReminder = SubscriberSwitch.cancelReminder(hasLifetime: true, monthly: facts)
        if cancelReminder == nil { homeBannerVisible = false }
    }

    /// Home calls this when it is on screen. Shows the banner once per launch, no more than once a day.
    func showHomeBannerIfDue(now: Date = Date()) {
        guard cancelReminder != nil else { return }
        let last = UserDefaults.standard.object(forKey: Self.homeReminderKey) as? Date
        guard SubscriberSwitch.homeReminderDue(lastShown: last, shownThisLaunch: homeBannerHandledThisLaunch, now: now) else { return }
        homeBannerHandledThisLaunch = true
        UserDefaults.standard.set(now, forKey: Self.homeReminderKey)
        homeBannerVisible = true
    }

    func dismissHomeBanner() { homeBannerVisible = false }

    func purchase(_ product: Product) async {
        if Self.screenshotUnlocked { return }
        purchasingID = product.id
        defer { purchasingID = nil }
        let result = await StoreKitBudget.within(seconds: 8) { () -> Product.PurchaseResult? in
            try? await product.purchase()
        } ?? nil
        guard let result else {
            message = "The purchase did not go through."
            return
        }
        switch result {
        case .success(let verification):
            switch verification {
            case .verified(let t):
                await t.finish()
                await refreshEntitlements()
                if product.id == ProductIDs.unlock, cancelReminder != nil {
                    // The monthly plan is still renewing. Go straight to Apple's cancel sheet.
                    // The reminder card behind it carries the explanation, so no second alert.
                    // Clear the thank-you from the earlier monthly purchase so that alert does not stay up.
                    message = nil
                    showManageSubscriptions = true
                } else {
                    message = "Unlocked. Thank you!"
                }
            case .unverified:
                message = "Apple could not verify that purchase. Nothing was unlocked."
            }
        case .pending:
            message = "Your purchase is waiting for approval. It unlocks as soon as it is approved."
        case .userCancelled:
            break
        @unknown default:
            break
        }
    }

    /// Restore Purchases. Syncs with the App Store, then rechecks.
    func restore() async {
        if Self.screenshotUnlocked { return }
        let synced = await StoreKitBudget.within(seconds: 8) { () -> Bool in
            do {
                try await AppStore.sync()
                return true
            } catch {
                return false
            }
        } ?? false
        guard synced else {
            message = "Restore did not finish."
            return
        }
        await refreshEntitlements()
        message = isUnlocked ? "Purchases restored." : "No purchases were found for this Apple Account."
    }
}

/// A StoreKit call that does not come back (no Apple Account on the simulator) must not stall the app or a test.
enum StoreKitBudget {
    static func within<T: Sendable>(seconds: Double, _ work: @escaping @Sendable () async -> T) async -> T? {
        await withCheckedContinuation { (cont: CheckedContinuation<T?, Never>) in
            let gate = ResumeOnce()
            Task {
                let value = await work()
                if gate.claim() { cont.resume(returning: value) }
            }
            Task {
                try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
                if gate.claim() { cont.resume(returning: nil) }
            }
        }
    }
}

private final class ResumeOnce: @unchecked Sendable {
    private let lock = NSLock()
    private var claimed = false
    func claim() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if claimed { return false }
        claimed = true
        return true
    }
}

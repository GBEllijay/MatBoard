import Foundation

/// Pure rules for the monthly-to-lifetime switch. No StoreKit types, so the unit tests can cover them directly.
///
/// Apple does not let an app cancel a subscription. Buying the one-time unlock leaves the monthly plan renewing
/// until the person cancels it in Apple's own screen. These rules decide when to point them there.

/// One current entitlement, reduced to the facts the access rules need.
struct EntitlementFact: Equatable {
    var productID: String
    var isRevoked: Bool = false
    var expiration: Date?
}

/// One status of the monthly plan, reduced to the facts the reminder rules need.
struct MonthlyStatusFact: Equatable {
    /// Subscribed, in grace period, or in billing retry. Not expired and not revoked.
    var isLive: Bool
    var willAutoRenew: Bool
    var renewsOn: Date?
}

/// Shown while a lifetime owner's monthly plan is still set to renew.
struct CancelReminder: Equatable {
    /// Next renewal date when Apple gives one.
    var renewsOn: Date?
}

/// What the purchase screen offers for a given access state.
struct PurchaseOptions: Equatable {
    /// The one-time unlock, as a regular buy button (nothing owned yet).
    var showUnlockButton: Bool
    /// The monthly buy button. Hidden once anything is unlocked, so lifetime owners never see it.
    var showMonthlyButton: Bool
    /// "Ready to own it forever?" card for an active monthly subscriber.
    var showSwitchCard: Bool
}

enum SubscriberSwitch {
    /// Lifetime always wins over monthly. Revoked or expired entitlements do not count.
    static func resolveAccess(_ facts: [EntitlementFact], now: Date = Date()) -> Store.Access {
        var lifetime = false
        var monthly = false
        var renews: Date?
        for f in facts where !f.isRevoked {
            switch f.productID {
            case ProductIDs.unlock:
                lifetime = true
            case ProductIDs.monthly:
                if let exp = f.expiration, exp < now { continue }
                monthly = true
                renews = f.expiration
            default:
                break
            }
        }
        if lifetime { return .lifetime }
        if monthly { return .monthly(renews: renews) }
        return .locked
    }

    static func purchaseOptions(for access: Store.Access) -> PurchaseOptions {
        switch access {
        case .locked: return PurchaseOptions(showUnlockButton: true, showMonthlyButton: true, showSwitchCard: false)
        case .monthly: return PurchaseOptions(showUnlockButton: false, showMonthlyButton: false, showSwitchCard: true)
        case .lifetime: return PurchaseOptions(showUnlockButton: false, showMonthlyButton: false, showSwitchCard: false)
        }
    }

    /// A reminder exists only for someone who owns the unlock while a monthly plan is live and still set to renew.
    static func cancelReminder(hasLifetime: Bool, monthly: [MonthlyStatusFact]) -> CancelReminder? {
        guard hasLifetime else { return nil }
        guard let live = monthly.first(where: { $0.isLive && $0.willAutoRenew }) else { return nil }
        return CancelReminder(renewsOn: live.renewsOn)
    }

    /// Home shows the reminder at most once per app launch and no more than once a day.
    static let homeInterval: TimeInterval = 24 * 60 * 60

    static func homeReminderDue(lastShown: Date?, shownThisLaunch: Bool, now: Date = Date()) -> Bool {
        if shownThisLaunch { return false }
        guard let lastShown else { return true }
        // A clock set backwards should not silence the reminder forever.
        if lastShown > now { return true }
        return now.timeIntervalSince(lastShown) >= homeInterval
    }
}

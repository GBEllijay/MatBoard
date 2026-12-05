import XCTest
import StoreKit
import StoreKitTest
@testable import Advantage

final class SubscriberSwitchTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private var future: Date { now.addingTimeInterval(20 * 86_400) }
    private var past: Date { now.addingTimeInterval(-86_400) }

    override func setUp() {
        super.setUp()
        UserDefaults.standard.removeObject(forKey: Store.homeReminderKey)
    }

    override func tearDown() {
        UserDefaults.standard.removeObject(forKey: Store.homeReminderKey)
        super.tearDown()
    }

    // MARK: Access precedence

    func testLifetimeTakesPrecedenceOverMonthly() {
        let facts = [
            EntitlementFact(productID: ProductIDs.monthly, expiration: future),
            EntitlementFact(productID: ProductIDs.unlock),
        ]
        XCTAssertEqual(SubscriberSwitch.resolveAccess(facts, now: now), .lifetime)
        XCTAssertEqual(SubscriberSwitch.resolveAccess(facts.reversed(), now: now), .lifetime)
    }

    func testMonthlyAloneIsMonthlyAndKeepsRenewalDate() {
        let facts = [EntitlementFact(productID: ProductIDs.monthly, expiration: future)]
        XCTAssertEqual(SubscriberSwitch.resolveAccess(facts, now: now), .monthly(renews: future))
    }

    func testExpiredOrRevokedDoNotCount() {
        XCTAssertEqual(SubscriberSwitch.resolveAccess([EntitlementFact(productID: ProductIDs.monthly, expiration: past)], now: now), .locked)
        XCTAssertEqual(SubscriberSwitch.resolveAccess([EntitlementFact(productID: ProductIDs.unlock, isRevoked: true)], now: now), .locked)
        // A revoked unlock must not hide a live monthly plan.
        let mixed = [
            EntitlementFact(productID: ProductIDs.unlock, isRevoked: true),
            EntitlementFact(productID: ProductIDs.monthly, expiration: future),
        ]
        XCTAssertEqual(SubscriberSwitch.resolveAccess(mixed, now: now), .monthly(renews: future))
        XCTAssertEqual(SubscriberSwitch.resolveAccess([], now: now), .locked)
    }

    // MARK: What the purchase screen offers

    func testMonthlyBuyStaysHiddenOnceLifetimeIsOwned() {
        let lifetime = SubscriberSwitch.purchaseOptions(for: .lifetime)
        XCTAssertFalse(lifetime.showMonthlyButton)
        XCTAssertFalse(lifetime.showUnlockButton)
        XCTAssertFalse(lifetime.showSwitchCard)
        // Even when a monthly plan is still renewing next to the unlock.
        let both = [EntitlementFact(productID: ProductIDs.monthly, expiration: future), EntitlementFact(productID: ProductIDs.unlock)]
        XCTAssertFalse(SubscriberSwitch.purchaseOptions(for: SubscriberSwitch.resolveAccess(both, now: now)).showMonthlyButton)
    }

    func testMonthlySubscriberSeesSwitchCardNotMonthlyBuy() {
        let o = SubscriberSwitch.purchaseOptions(for: .monthly(renews: future))
        XCTAssertTrue(o.showSwitchCard)
        XCTAssertFalse(o.showMonthlyButton)
    }

    func testLockedSeesBothBuyButtonsAndResubscribeIsNotBlocked() {
        let o = SubscriberSwitch.purchaseOptions(for: .locked)
        XCTAssertTrue(o.showUnlockButton)
        XCTAssertTrue(o.showMonthlyButton)
        XCTAssertFalse(o.showSwitchCard)
    }

    // MARK: Cancel reminder

    func testReminderOnlyForLifetimeWithLiveAutoRenewingPlan() {
        let live = MonthlyStatusFact(isLive: true, willAutoRenew: true, renewsOn: future)
        XCTAssertEqual(SubscriberSwitch.cancelReminder(hasLifetime: true, monthly: [live]), CancelReminder(renewsOn: future))
        XCTAssertNil(SubscriberSwitch.cancelReminder(hasLifetime: false, monthly: [live]))
        XCTAssertNil(SubscriberSwitch.cancelReminder(hasLifetime: true, monthly: []))
        XCTAssertNil(SubscriberSwitch.cancelReminder(hasLifetime: true, monthly: [MonthlyStatusFact(isLive: true, willAutoRenew: false, renewsOn: future)]))
        XCTAssertNil(SubscriberSwitch.cancelReminder(hasLifetime: true, monthly: [MonthlyStatusFact(isLive: false, willAutoRenew: true, renewsOn: nil)]))
    }

    func testReminderWithoutRenewalDateStillShows() {
        let live = MonthlyStatusFact(isLive: true, willAutoRenew: true, renewsOn: nil)
        XCTAssertEqual(SubscriberSwitch.cancelReminder(hasLifetime: true, monthly: [live]), CancelReminder(renewsOn: nil))
    }

    func testHomeReminderRateLimit() {
        XCTAssertTrue(SubscriberSwitch.homeReminderDue(lastShown: nil, shownThisLaunch: false, now: now))
        XCTAssertFalse(SubscriberSwitch.homeReminderDue(lastShown: nil, shownThisLaunch: true, now: now))
        XCTAssertFalse(SubscriberSwitch.homeReminderDue(lastShown: now.addingTimeInterval(-3_600), shownThisLaunch: false, now: now))
        XCTAssertTrue(SubscriberSwitch.homeReminderDue(lastShown: now.addingTimeInterval(-86_400), shownThisLaunch: false, now: now))
        XCTAssertFalse(SubscriberSwitch.homeReminderDue(lastShown: now.addingTimeInterval(-86_400), shownThisLaunch: true, now: now))
        XCTAssertTrue(SubscriberSwitch.homeReminderDue(lastShown: now.addingTimeInterval(3_600), shownThisLaunch: false, now: now))
    }

    // MARK: End to end with the StoreKit config file (StoreKitTest)

    @MainActor
    func testSubscribeBuyUnlockThenCancelFlow() async throws {
        let config = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Advantage.storekit")
        let session: SKTestSession
        do { session = try SKTestSession(contentsOf: config) } catch { throw XCTSkip("StoreKit test session unavailable: \(error)") }
        session.resetToDefaultState()
        session.clearTransactions()
        session.disableDialogs = true

        let store = Store()
        // Product.products and Transaction.currentEntitlements can sit forever when the
        // simulator is not on the StoreKit test config. Store gives each call eight seconds,
        // and this wait matches that so a missing session skips instead of hanging the run.
        for _ in 0..<80 where store.products.count < 2 { try await Task.sleep(nanoseconds: 100_000_000) }
        try XCTSkipUnless(store.products.count >= 2, "StoreKit test products did not load")
        let monthly = try XCTUnwrap(store.monthlyProduct)
        let unlock = try XCTUnwrap(store.unlockProduct)

        // Subscribe monthly: switch card applies, no reminder yet.
        await store.purchase(monthly)
        guard case .monthly = store.access else { return XCTFail("expected monthly, got \(store.access)") }
        XCTAssertNil(store.cancelReminder)
        XCTAssertFalse(store.showManageSubscriptions)

        // Buy the unlock: lifetime wins, Apple's sheet is requested, reminder is up.
        await store.purchase(unlock)
        XCTAssertEqual(store.access, .lifetime)
        XCTAssertNotNil(store.cancelReminder)
        XCTAssertTrue(store.showManageSubscriptions)
        XCTAssertNil(store.message)

        // Dismissed without cancelling: the reminder persists across refreshes.
        store.showManageSubscriptions = false
        await store.refreshEntitlements()
        XCTAssertNotNil(store.cancelReminder)

        // Home banner shows once, then not again this launch.
        store.showHomeBannerIfDue(now: Date(timeIntervalSince1970: 4_000_000_000))
        XCTAssertTrue(store.homeBannerVisible)
        store.dismissHomeBanner()
        store.showHomeBannerIfDue(now: Date(timeIntervalSince1970: 4_100_000_000))
        XCTAssertFalse(store.homeBannerVisible)

        // Turn auto-renew off (what Apple's sheet does): the reminder goes away and the unlock stays.
        // SKTestSession disables auto-renew per transaction, not per product.
        let monthlyTx = try XCTUnwrap(
            session.allTransactions().first(where: { $0.productIdentifier == ProductIDs.monthly }),
            "expected a monthly test transaction after purchase"
        )
        try session.disableAutoRenewForTransaction(identifier: monthlyTx.identifier)
        await store.refreshEntitlements()
        XCTAssertNil(store.cancelReminder)
        XCTAssertEqual(store.access, .lifetime)
    }
}

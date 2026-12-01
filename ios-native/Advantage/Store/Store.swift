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

    private var updates: Task<Void, Never>?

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
        updates = Task { [weak self] in
            for await result in StoreKit.Transaction.updates {
                if case .verified(let t) = result { await t.finish() }
                await self?.refreshEntitlements()
            }
        }
        Task {
            await loadProducts()
            await refreshEntitlements()
        }
    }

    func loadProducts() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let list = try await Product.products(for: ProductIDs.all)
            var map: [String: Product] = [:]
            for p in list { map[p.id] = p }
            products = map
        } catch {
            message = "The App Store is not reachable right now. Try again in a moment."
        }
    }

    func refreshEntitlements() async {
        var lifetime = false
        var renews: Date?
        var monthly = false
        for await result in StoreKit.Transaction.currentEntitlements {
            guard case .verified(let t) = result, t.revocationDate == nil else { continue }
            switch t.productID {
            case ProductIDs.unlock:
                lifetime = true
            case ProductIDs.monthly:
                if let exp = t.expirationDate, exp < Date() { continue }
                monthly = true
                renews = t.expirationDate
            default:
                break
            }
        }
        if lifetime { access = .lifetime } else if monthly { access = .monthly(renews: renews) } else { access = .locked }
    }

    func purchase(_ product: Product) async {
        purchasingID = product.id
        defer { purchasingID = nil }
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let t):
                    await t.finish()
                    await refreshEntitlements()
                    message = "Unlocked. Thank you!"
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
        } catch {
            message = "The purchase did not go through. \(error.localizedDescription)"
        }
    }

    /// Restore Purchases. Syncs with the App Store, then rechecks.
    func restore() async {
        do {
            try await AppStore.sync()
            await refreshEntitlements()
            message = isUnlocked ? "Purchases restored." : "No purchases were found for this Apple Account."
        } catch {
            message = "Restore did not finish. \(error.localizedDescription)"
        }
    }
}

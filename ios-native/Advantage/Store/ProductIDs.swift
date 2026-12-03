import Foundation

enum ProductIDs {
    /// $19.99 one-time, non-consumable.
    static let unlock = "com.advantagebjjtimer.unlock"
    /// $1.99 a month, auto-renewable, group "Advantage Monthly Access".
    static let monthly = "com.advantagebjjtimer.monthly"
    static let all: [String] = [unlock, monthly]

    /// App Store-only pages (no other editions mentioned). The general /terms and /privacy pages
    /// describe the other editions, so the App Store build must never link to them.
    /// Still marked for attorney review on the site.
    static let termsURL = URL(string: "https://advantagebjjtimer.com/app-store/terms")!
    static let privacyURL = URL(string: "https://advantagebjjtimer.com/app-store/privacy")!
    /// Apple's standard licensed application EULA.
    static let appleEULA = URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!
    static let manageSubscriptions = URL(string: "https://apps.apple.com/account/subscriptions")!
}

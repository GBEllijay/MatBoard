import Foundation

enum ProductIDs {
    /// $19.99 one-time, non-consumable.
    static let unlock = "com.advantagebjjtimer.unlock"
    /// $1.99 a month, auto-renewable, group "Advantage Monthly Access".
    static let monthly = "com.advantagebjjtimer.monthly"
    static let all: [String] = [unlock, monthly]

    /// Placeholders until App Store-specific terms pass attorney review.
    static let termsURL = URL(string: "https://advantagebjjtimer.com/terms")!
    static let privacyURL = URL(string: "https://advantagebjjtimer.com/privacy")!
    /// Apple's standard licensed application EULA.
    static let appleEULA = URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!
    static let manageSubscriptions = URL(string: "https://apps.apple.com/account/subscriptions")!
}

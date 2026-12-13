import UIKit
import Capacitor
import StoreKit
import Security
import UserNotifications
import AVFoundation
import WebKit

/// Existing App Store products. Do not rename these.
/// Advantage Monthly is sold, and a current period unlocks the same features as the one-time Unlock.
private enum AdvantageProductIDs {
    static let unlock = "com.advantagebjjtimer.unlock"
    static let monthly = "com.advantagebjjtimer.monthly"
}

/// Preview session count. Survives reinstall. Not a purchase and not sent off the device.
private enum PreviewKeychain {
    static let service = "com.advantagebjjtimer.white"
    static let account = "previewSessionCount"

    static func read() -> Int {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data, let text = String(data: data, encoding: .utf8), let value = Int(text), value > 0 else {
            return 0
        }
        return value
    }

    static func write(_ count: Int) {
        let stored = max(0, count)
        let data = Data(String(stored).utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        let status = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecItemNotFound {
            var add = query
            add[kSecValueData as String] = data
            SecItemAdd(add as CFDictionary, nil)
        }
    }
}

/// Launch arguments for screenshots. A screenshot launch never calls StoreKit.
private enum AdvantageLaunch {
    static var arguments: [String] { ProcessInfo.processInfo.arguments }

    static var screenshot: Bool {
        #if DEBUG
        let args = arguments
        if args.contains("-screenshotUnlocked") || args.contains("-unlocked") { return true }
        if ProcessInfo.processInfo.environment["ADVANTAGE_SCREENSHOT"] == "1" { return true }
        #endif
        return false
    }

    static func value(after flag: String) -> String? {
        let args = arguments
        guard let index = args.firstIndex(of: flag) else { return nil }
        let next = args.index(after: index)
        guard next < args.endIndex else { return nil }
        let value = args[next]
        if value.hasPrefix("-") { return nil }
        return value
    }

    static func query() -> String {
        if let raw = ProcessInfo.processInfo.environment["ADVANTAGE_LAUNCH_QUERY"], !raw.isEmpty {
            return raw
        }
        var parts: [String] = []
        if screenshot {
            parts.append("iosShot=1")
            parts.append("unlocked=1")
        }
        if let screen = value(after: "-screen") { parts.append("screen=\(screen)") }
        if let skin = value(after: "-skin") {
            let encoded = skin.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? skin
            parts.append("skin=\(encoded)")
        }
        if let theme = value(after: "-theme") { parts.append("theme=\(theme)") }
        if let kids = value(after: "-kids") { parts.append("kids=\(kids)") }
        if let orientation = value(after: "-orientation") ?? (arguments.contains("-forceLandscape") ? "landscape" : nil) {
            parts.append("orientation=\(orientation)")
        }
        return parts.joined(separator: "&")
    }
}

@MainActor
private final class AdvantageStore {
    static let shared = AdvantageStore()

    private var updatesTask: Task<Void, Never>?
    private var foregroundObserver: NSObjectProtocol?
    private var pendingEntitlement: [String: Any]?
    private var purchaseInFlight = false
    var onEntitlementChange: (([String: Any]) -> Void)? {
        didSet {
            guard let pendingEntitlement, let onEntitlementChange else { return }
            onEntitlementChange(pendingEntitlement)
            self.pendingEntitlement = nil
        }
    }

    /// Started once at launch and kept for the life of the app. It hears every transaction
    /// that does not come back through purchase(): an Ask to Buy approval, a purchase that
    /// finished late, an offer code, one made on another device, refunds and revocations.
    /// It also re-checks what this Apple ID owns at launch and each time the app comes forward.
    /// There is no time limit anywhere in the purchase or restore path.
    func startTransactionUpdates() {
        guard updatesTask == nil else { return }
        updatesTask = Task { @MainActor in
            for await result in Transaction.updates {
                await self.apply(update: result)
            }
        }
        foregroundObserver = NotificationCenter.default.addObserver(
            forName: UIApplication.didBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                await self?.announceEntitlement(onlyWhenOwned: true)
            }
        }
        Task { @MainActor in
            await self.announceEntitlement(onlyWhenOwned: true)
        }
    }

    private func apply(update: VerificationResult<Transaction>) async {
        guard case .verified(let transaction) = update else { return }
        await transaction.finish()
        await announceEntitlement(onlyWhenOwned: false)
    }

    /// Tells the web layer what this Apple ID owns now. On launch and on foreground it only
    /// ever grants (a refund or revocation arrives through Transaction.updates), so a quiet
    /// moment on the network can never take an unlock away.
    private func announceEntitlement(onlyWhenOwned: Bool) async {
        if AdvantageLaunch.screenshot { return }
        let (entitled, productId) = await currentEntitlement()
        if onlyWhenOwned && !entitled { return }
        let payload: [String: Any] = [
            "entitled": entitled,
            "productId": productId,
            "displayPrice": "",
            "monthlyDisplayPrice": "",
            "skippedStoreKit": false,
        ]
        if let onEntitlementChange {
            onEntitlementChange(payload)
        } else {
            pendingEntitlement = payload
        }
    }

    func entitlement() async -> [String: Any] {
        async let found = self.currentEntitlement()
        async let prices = self.pricesOrEmpty()
        let (entitled, productId) = await found
        let pricePair = await prices
        return [
            "entitled": entitled,
            "productId": productId,
            "displayPrice": pricePair.unlock,
            "monthlyDisplayPrice": pricePair.monthly,
            "skippedStoreKit": false,
        ]
    }

    /// Prices are cosmetic. If Apple will not give them after a few tries the page keeps
    /// its built-in $19.99 and $1.99 and asks again later. Never an error.
    private func pricesOrEmpty() async -> (unlock: String, monthly: String) {
        let products = await loadProducts([AdvantageProductIDs.unlock, AdvantageProductIDs.monthly])
        let unlock = products.first { $0.id == AdvantageProductIDs.unlock }?.displayPrice ?? ""
        let monthly = products.first { $0.id == AdvantageProductIDs.monthly }?.displayPrice ?? ""
        return (unlock, monthly)
    }

    /// Product.products, tried a few times with a short pause. A failure here is not shown to anyone.
    private func loadProducts(_ ids: [String]) async -> [Product] {
        let pauses: [UInt64] = [0, 600_000_000, 1_500_000_000]
        for pause in pauses {
            if pause > 0 { try? await Task.sleep(nanoseconds: pause) }
            if let products = try? await Product.products(for: ids), !products.isEmpty {
                return products
            }
        }
        return []
    }

    private func purchaseResult(
        _ status: String,
        productId: String,
        displayPrice: String = "",
        error: String? = nil
    ) -> [String: Any] {
        var result: [String: Any] = [
            "ok": status == "success",
            "entitled": status == "success",
            "cancelled": status == "cancelled",
            "pending": status == "pending",
            "status": status,
            "productId": productId,
            "displayPrice": displayPrice,
        ]
        if let error { result["error"] = error }
        return result
    }

    /// Waits for as long as the person and Apple take. Face ID, a password, a slow sandbox
    /// and a parent's approval are all normal. Nothing here gives up on its own.
    func purchase(productId: String) async -> [String: Any] {
        if purchaseInFlight { return purchaseResult("busy", productId: productId) }
        purchaseInFlight = true
        defer { purchaseInFlight = false }
        guard let product = await loadProducts([productId]).first(where: { $0.id == productId }) else {
            return purchaseResult("failed", productId: productId, error: "The App Store did not return \(productId).")
        }
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let transaction):
                    await transaction.finish()
                    return purchaseResult("success", productId: transaction.productID, displayPrice: product.displayPrice)
                case .unverified:
                    return purchaseResult(
                        "unverified",
                        productId: productId,
                        displayPrice: product.displayPrice,
                        error: "The App Store could not verify the purchase."
                    )
                }
            case .userCancelled:
                return purchaseResult("cancelled", productId: productId, displayPrice: product.displayPrice)
            case .pending:
                // Ask to Buy. Transaction.updates unlocks it later, even after a relaunch.
                return purchaseResult("pending", productId: productId, displayPrice: product.displayPrice)
            @unknown default:
                return purchaseResult(
                    "failed",
                    productId: productId,
                    displayPrice: product.displayPrice,
                    error: "The App Store returned an unknown result."
                )
            }
        } catch StoreKitError.userCancelled {
            return purchaseResult("cancelled", productId: productId, displayPrice: product.displayPrice)
        } catch {
            return purchaseResult(
                "failed",
                productId: productId,
                displayPrice: product.displayPrice,
                error: error.localizedDescription
            )
        }
    }

    /// AppStore.sync and then what this Apple ID owns. No time limit: the web layer shows a
    /// soft "Still checking with Apple" notice and keeps waiting.
    func restore() async -> [String: Any] {
        do {
            try await AppStore.sync()
        } catch StoreKitError.userCancelled {
            return ["ok": false, "entitled": false, "cancelled": true, "skippedStoreKit": false]
        } catch {
            return [
                "ok": false,
                "entitled": false,
                "cancelled": false,
                "skippedStoreKit": false,
                "error": error.localizedDescription,
            ]
        }
        let (entitled, productId) = await currentEntitlement()
        if entitled { await announceEntitlement(onlyWhenOwned: true) }
        return [
            "ok": true,
            "entitled": entitled,
            "cancelled": false,
            "productId": productId,
            "skippedStoreKit": false,
        ]
    }

    private func currentEntitlement() async -> (Bool, String) {
        var monthly = ""
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result else { continue }
            if transaction.revocationDate != nil { continue }
            if transaction.productID == AdvantageProductIDs.unlock {
                return (true, transaction.productID)
            }
            if transaction.productID == AdvantageProductIDs.monthly {
                if let expires = transaction.expirationDate, expires < Date() { continue }
                monthly = transaction.productID
            }
        }
        return (monthly.isEmpty ? false : true, monthly)
    }
}

@objc(AdvantagePurchasesPlugin)
public class AdvantagePurchasesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AdvantagePurchasesPlugin"
    public let jsName = "AdvantagePurchases"
    public override func load() {
        super.load()
        Task { @MainActor in
            AdvantageStore.shared.onEntitlementChange = { [weak self] payload in
                self?.notifyListeners("entitlementChanged", data: payload)
            }
            AdvantageStore.shared.startTransactionUpdates()
        }
    }

    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getEntitlement", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchaseUnlock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchaseMonthly", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPreviewCount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPreviewCount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "launchQuery", returnType: CAPPluginReturnPromise),
    ]

    @objc func launchQuery(_ call: CAPPluginCall) {
        call.resolve([
            "query": AdvantageLaunch.query(),
            "screenshot": AdvantageLaunch.screenshot,
        ])
    }

    @objc func getEntitlement(_ call: CAPPluginCall) {
        if AdvantageLaunch.screenshot {
            call.resolve([
                "entitled": true,
                "productId": AdvantageProductIDs.unlock,
                "displayPrice": "",
                "monthlyDisplayPrice": "",
                "skippedStoreKit": true,
            ])
            return
        }
        Task { @MainActor in
            call.resolve(await AdvantageStore.shared.entitlement())
        }
    }

    @objc func purchaseUnlock(_ call: CAPPluginCall) {
        if AdvantageLaunch.screenshot {
            call.resolve([
                "ok": false,
                "entitled": true,
                "cancelled": false,
                "pending": false,
                "productId": AdvantageProductIDs.unlock,
                "displayPrice": "",
                "error": "Screenshot launch does not call StoreKit.",
            ])
            return
        }
        Task { @MainActor in
            call.resolve(await AdvantageStore.shared.purchase(productId: AdvantageProductIDs.unlock))
        }
    }

    @objc func purchaseMonthly(_ call: CAPPluginCall) {
        if AdvantageLaunch.screenshot {
            call.resolve([
                "ok": false,
                "entitled": true,
                "cancelled": false,
                "pending": false,
                "productId": AdvantageProductIDs.monthly,
                "displayPrice": "",
                "error": "Screenshot launch does not call StoreKit.",
            ])
            return
        }
        Task { @MainActor in
            call.resolve(await AdvantageStore.shared.purchase(productId: AdvantageProductIDs.monthly))
        }
    }

    @objc func getPreviewCount(_ call: CAPPluginCall) {
        call.resolve(["count": PreviewKeychain.read()])
    }

    @objc func setPreviewCount(_ call: CAPPluginCall) {
        let count = max(0, Int(call.getDouble("count") ?? 0))
        PreviewKeychain.write(count)
        call.resolve(["count": count])
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        if AdvantageLaunch.screenshot {
            call.resolve([
                "ok": true,
                "entitled": true,
                "skippedStoreKit": true,
            ])
            return
        }
        Task { @MainActor in
            call.resolve(await AdvantageStore.shared.restore())
        }
    }
}

/// Local round-end alert. One identifier, so a new schedule replaces the pending one.
private enum AdvantageRoundEndAlert {
    static let identifier = "advantage-round-end"
}

/// While the app is open, present nothing. The system still shows the alert after the app is in the background.
final class AdvantageRoundEndForeground: NSObject, UNUserNotificationCenterDelegate {
    static let shared = AdvantageRoundEndForeground()

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([])
    }
}

private var didLogAdvantagePlayback = false

/// Playback so the bells play with the silent switch on, at the media volume.
/// mixWithOthers keeps a music app playing. Set at launch, when the web view
/// loads, when the app becomes active, and from the web layer before the first
/// cue. The category is not switched for each bell. There is no background
/// audio mode.
func configureAdvantagePlaybackSession() {
    let session = AVAudioSession.sharedInstance()
    let mix = AVAudioSession.CategoryOptions.mixWithOthers
    do {
        if session.category != .playback || !session.categoryOptions.contains(mix) {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        }
        try session.setActive(true)
        if !didLogAdvantagePlayback {
            didLogAdvantagePlayback = true
            let mixed = session.categoryOptions.contains(mix)
            NSLog("Advantage playback session \(session.category.rawValue) mixWithOthers=\(mixed)")
        }
    } catch {
        NSLog("Advantage playback session was not set: \(error.localizedDescription)")
    }
}

/// Siri, a phone call, an alarm, or a notification can leave the page silent.
/// When that ends, or when media services reset, put the playback session back
/// and ask the page to resume. The page listens for `advantage:audio-resume`.
final class AdvantageAudioResume {
    static let shared = AdvantageAudioResume()

    weak var controller: AdvantageBridgeViewController?
    private var tokens: [NSObjectProtocol] = []

    func attach(_ controller: AdvantageBridgeViewController) {
        self.controller = controller
    }

    func start() {
        guard tokens.isEmpty else { return }
        let center = NotificationCenter.default
        tokens.append(center.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: nil,
            queue: .main
        ) { note in
            guard AdvantageAudioResume.interruptionEnded(note) else { return }
            restoreAdvantagePlaybackAfterInterruption()
        })
        tokens.append(center.addObserver(
            forName: AVAudioSession.mediaServicesWereResetNotification,
            object: nil,
            queue: .main
        ) { _ in
            restoreAdvantagePlaybackAfterInterruption()
        })
        // A music app starting or stopping changes the route without always
        // sending interruption ended. Ask the page to try the next beep.
        tokens.append(center.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: nil,
            queue: .main
        ) { _ in
            restoreAdvantagePlaybackAfterInterruption()
        })
    }

    func notifyWeb() {
        let script = "window.dispatchEvent(new Event('advantage:audio-resume'))"
        controller?.webView?.evaluateJavaScript(script, completionHandler: nil)
    }

    private static func interruptionEnded(_ note: Notification) -> Bool {
        guard let typeValue = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? NSNumber)?.uintValue,
              let type = AVAudioSession.InterruptionType(rawValue: typeValue) else {
            return false
        }
        return type == .ended
    }
}

private var lastAdvantagePlaybackRestore = Date.distantPast

func restoreAdvantagePlaybackAfterInterruption() {
    if !Thread.isMainThread {
        DispatchQueue.main.async {
            restoreAdvantagePlaybackAfterInterruption()
        }
        return
    }
    // setCategory posts a route change. Ignore the one we just caused.
    let now = Date()
    if now.timeIntervalSince(lastAdvantagePlaybackRestore) < 0.35 { return }
    lastAdvantagePlaybackRestore = now
    configureAdvantagePlaybackSession()
    try? AVAudioSession.sharedInstance().setActive(true)
    AdvantageAudioResume.shared.notifyWeb()
}

/// Reloads a dead or frozen WKWebView without touching its website data store.
/// localStorage, the unlock flag, and the purchase record stay.
/// StoreKit receipts stay in the keychain. Do not call removeData and do not
/// create a new WKWebsiteDataStore.
final class AdvantageWebViewRecovery {
    static let shared = AdvantageWebViewRecovery()
    static let healthTimeout: TimeInterval = 1.5
    private let proxy = AdvantageWebNavigationProxy()
    private weak var webView: WKWebView?
    private var pingToken = 0
    private var answeredToken = -1
    private var reloadedToken = -1
    private var lastReloadAt = Date.distantPast
    private var loadedOnce = false
    private var wasBackgrounded = false

    func noteLoaded() {
        loadedOnce = true
    }

    func noteBackground() {
        wasBackgrounded = true
    }

    func install(on webView: WKWebView) {
        if !(webView.navigationDelegate is AdvantageWebNavigationProxy) {
            if proxy.forward == nil {
                proxy.forward = webView.navigationDelegate as? WebViewDelegationHandler
            }
            webView.navigationDelegate = proxy
        }
        self.webView = webView
    }

    /// sceneWillEnterForeground and applicationDidBecomeActive both call this.
    /// The first launch is a fresh page, so the ping waits until the app has
    /// loaded once and then been in the background. That is when a frozen
    /// content process looks like a normal screen and ignores taps.
    func pingOnForeground() {
        guard loadedOnce, wasBackgrounded, let webView else { return }
        pingToken += 1
        let token = pingToken
        let timeout = Self.healthTimeout
        webView.evaluateJavaScript("1") { [weak self, weak webView] _, error in
            guard let self, let webView, token == self.pingToken else { return }
            if self.reloadedToken == token { return }
            self.answeredToken = token
            if error != nil {
                self.reload(webView, reason: "ping-error")
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self, weak webView] in
            guard let self, let webView else { return }
            guard token == self.pingToken, self.answeredToken != token, self.reloadedToken != token else { return }
            self.reload(webView, reason: "ping-timeout")
        }
    }

    func reload(_ webView: WKWebView, reason: String) {
        let now = Date()
        if now.timeIntervalSince(lastReloadAt) < 2 { return }
        guard webView.url != nil else { return }
        lastReloadAt = now
        reloadedToken = pingToken
        NSLog("Advantage web view reload (\(reason)). Same WKWebView keeps localStorage, the unlock, and the purchase record.")
        webView.reload()
    }
}

/// Capacitor's navigation delegate stays the forwarder. Process death reloads
/// this same web view. Other navigation decisions are forwarded unchanged.
final class AdvantageWebNavigationProxy: NSObject, WKNavigationDelegate {
    weak var forward: WebViewDelegationHandler?

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        AdvantageWebViewRecovery.shared.reload(webView, reason: "process-terminated")
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        forward?.webView(webView, didStartProvisionalNavigation: navigation)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        AdvantageWebViewRecovery.shared.noteLoaded()
        forward?.webView(webView, didFinish: navigation)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        forward?.webView(webView, didFail: navigation, withError: error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        forward?.webView(webView, didFailProvisionalNavigation: navigation, withError: error)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let forward else {
            decisionHandler(.allow)
            return
        }
        forward.webView(webView, decidePolicyFor: navigationAction, decisionHandler: decisionHandler)
    }

    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        // Forward Capacitor's existing decision. This does not add a microphone
        // permission or a usage string. Voice control stays stubbed on iOS.
        guard let forward else {
            decisionHandler(.deny)
            return
        }
        forward.webView(
            webView,
            requestMediaCapturePermissionFor: origin,
            initiatedByFrame: frame,
            type: type,
            decisionHandler: decisionHandler
        )
    }

    func webView(
        _ webView: WKWebView,
        requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        guard let forward else {
            decisionHandler(.deny)
            return
        }
        forward.webView(
            webView,
            requestDeviceOrientationAndMotionPermissionFor: origin,
            initiatedByFrame: frame,
            decisionHandler: decisionHandler
        )
    }

    func webView(
        _ webView: WKWebView,
        didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping @MainActor (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) {
        guard let forward else {
            completionHandler(.performDefaultHandling, nil)
            return
        }
        forward.webView(webView, didReceive: challenge, completionHandler: completionHandler)
    }
}

@objc(AdvantageRoundEndAlertsPlugin)
public class AdvantageRoundEndAlertsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AdvantageRoundEndAlertsPlugin"
    public let jsName = "AdvantageRoundEndAlerts"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "permissionStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scheduleRoundEnd", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelRoundEnd", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
    ]

    @objc func requestPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, error in
            let status = error == nil && granted ? "granted" : "denied"
            let message = error?.localizedDescription
            DispatchQueue.main.async {
                if let message {
                    call.resolve(["status": status, "error": message])
                    return
                }
                call.resolve(["status": status])
            }
        }
    }

    @objc func permissionStatus(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let status = AdvantageRoundEndAlertsPlugin.statusName(settings.authorizationStatus)
            DispatchQueue.main.async {
                call.resolve(["status": status])
            }
        }
    }

    @objc func scheduleRoundEnd(_ call: CAPPluginCall) {
        let raw = call.getDouble("secondsFromNow") ?? 0
        guard raw > 0 else {
            Self.cancelPending()
            call.resolve(["scheduled": false])
            return
        }
        // The system trigger needs at least about a second. Shorter remainders wait that long.
        let seconds = max(raw, 1)
        let content = UNMutableNotificationContent()
        content.title = call.getString("title") ?? "Round ended"
        content.body = call.getString("body") ?? "The round is over."
        content.sound = UNNotificationSound.default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
        let request = UNNotificationRequest(identifier: AdvantageRoundEndAlert.identifier, content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request) { error in
            DispatchQueue.main.async {
                if let error {
                    call.resolve(["scheduled": false, "error": error.localizedDescription])
                    return
                }
                call.resolve(["scheduled": true])
            }
        }
    }

    @objc func cancelRoundEnd(_ call: CAPPluginCall) {
        Self.cancelPending()
        call.resolve(["cancelled": true])
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        guard let url = URL(string: UIApplication.openSettingsURLString) else {
            call.resolve(["opened": false])
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url) { opened in
                call.resolve(["opened": opened])
            }
        }
    }

    private static func cancelPending() {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [AdvantageRoundEndAlert.identifier])
    }

    private static func statusName(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .notDetermined:
            return "undetermined"
        case .denied:
            return "denied"
        case .authorized, .provisional, .ephemeral:
            return "granted"
        @unknown default:
            return "denied"
        }
    }
}

class AdvantageBridgeViewController: CAPBridgeViewController {
    /// Capacitor 8 already clears the gesture requirement and allows inline
    /// playback. Keep both so a later default cannot block the bell after the
    /// first tap, or force the cue into a fullscreen player.
    override open func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let config = super.webViewConfiguration(for: instanceConfiguration)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        return config
    }

    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        if let webView {
            AdvantageWebViewRecovery.shared.install(on: webView)
        }
        AdvantageAudioResume.shared.attach(self)
        configureAdvantagePlaybackSession()
        bridge?.registerPluginInstance(AdvantagePurchasesPlugin())
        bridge?.registerPluginInstance(AdvantageRoundEndAlertsPlugin())
        bridge?.registerPluginInstance(AdvantageDevicePlugin())
        bridge?.registerPluginInstance(AdvantageRoundCommandsPlugin())
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let root = AdvantageBridgeViewController()
        AdvantageAudioResume.shared.attach(root)
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = root
        window?.makeKeyAndVisible()
        Task { @MainActor in
            AdvantageStore.shared.startTransactionUpdates()
        }
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    func sceneWillEnterForeground(_ scene: UIScene) {
        AdvantageWebViewRecovery.shared.pingOnForeground()
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        AdvantageWebViewRecovery.shared.noteBackground()
    }
}

import Capacitor
import UIKit

/// Last idle-timer request from the round timer. Re-applied when the app becomes active.
enum AdvantageIdleTimer {
    private(set) static var disabled = false

    static func apply(_ disabled: Bool) {
        self.disabled = disabled
        UIApplication.shared.isIdleTimerDisabled = disabled
    }

    static func reapply() {
        guard disabled else { return }
        UIApplication.shared.isIdleTimerDisabled = true
    }
}

/// Haptics, keep-awake, and the system share sheet. The designed buttons stay.
@objc(AdvantageDevicePlugin)
public class AdvantageDevicePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AdvantageDevicePlugin"
    public let jsName = "AdvantageDevice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "playHaptic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setIdleTimerDisabled", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "preparePlayback", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readBundledCue", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPageZoomLocked", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resetPageZoom", returnType: CAPPluginReturnPromise),
    ]

    private var savedMinimumZoomScale: CGFloat?
    private var savedMaximumZoomScale: CGFloat?

    /// One recorded cue from the web bundle. fetch() of an mp3 fails in this
    /// web view, so the page asks for the file bytes and decodes them itself.
    @objc func readBundledCue(_ call: CAPPluginCall) {
        let raw = call.getString("file") ?? ""
        let name = (raw as NSString).lastPathComponent
        let allowed = raw.range(of: #"^[A-Za-z0-9._-]+\.(mp3|wav|m4a)$"#, options: .regularExpression) != nil
        guard name == raw, allowed else {
            call.resolve(["ok": false])
            return
        }
        let base = (name as NSString).deletingPathExtension
        let ext = (name as NSString).pathExtension
        let url = Bundle.main.url(forResource: base, withExtension: ext, subdirectory: "public/sounds")
            ?? Bundle.main.resourceURL?.appendingPathComponent("public/sounds").appendingPathComponent(name)
        guard let url, let data = try? Data(contentsOf: url), !data.isEmpty else {
            call.resolve(["ok": false])
            return
        }
        call.resolve(["ok": true, "base64": data.base64EncodedString()])
    }

    /// The web layer calls this before the first cue, and again after the app
    /// returns to the foreground. Same playback category as launch.
    @objc func preparePlayback(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            configureAdvantagePlaybackSession()
            call.resolve(["ready": true])
            // The page sets navigator.audioSession after this returns. WebKit
            // can then drop mixWithOthers. Put the category back so a music app
            // keeps playing under the bell.
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                configureAdvantagePlaybackSession()
            }
        }
    }

    @objc func playHaptic(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? "medium"
        DispatchQueue.main.async {
            switch kind {
            case "light":
                let generator = UIImpactFeedbackGenerator(style: .light)
                generator.prepare()
                generator.impactOccurred()
            case "warning":
                let generator = UINotificationFeedbackGenerator()
                generator.prepare()
                generator.notificationOccurred(.warning)
            case "end":
                let generator = UINotificationFeedbackGenerator()
                generator.prepare()
                generator.notificationOccurred(.success)
            default:
                let generator = UIImpactFeedbackGenerator(style: .medium)
                generator.prepare()
                generator.impactOccurred()
            }
            call.resolve(["played": true])
        }
    }

    @objc func setIdleTimerDisabled(_ call: CAPPluginCall) {
        let disabled = call.getBool("disabled") ?? false
        DispatchQueue.main.async {
            AdvantageIdleTimer.apply(disabled)
            call.resolve(["disabled": disabled])
        }
    }

    /// Page zoom on the bracket. The diagram pinch is a CSS transform, so
    /// holding the scroll view at scale 1 does not block that gesture.
    /// Leaving the bracket restores the zoom range that was already there.
    @objc func setPageZoomLocked(_ call: CAPPluginCall) {
        let locked = call.getBool("locked") ?? false
        DispatchQueue.main.async {
            guard let scroll = self.bridge?.webView?.scrollView else {
                call.resolve(["locked": locked])
                return
            }
            if locked {
                if self.savedMinimumZoomScale == nil {
                    self.savedMinimumZoomScale = scroll.minimumZoomScale
                    self.savedMaximumZoomScale = scroll.maximumZoomScale
                }
                scroll.setZoomScale(1, animated: false)
                scroll.minimumZoomScale = 1
                scroll.maximumZoomScale = 1
                scroll.bouncesZoom = false
            } else {
                scroll.setZoomScale(1, animated: false)
                scroll.minimumZoomScale = self.savedMinimumZoomScale ?? 1
                scroll.maximumZoomScale = self.savedMaximumZoomScale ?? 1
                scroll.bouncesZoom = true
                self.savedMinimumZoomScale = nil
                self.savedMaximumZoomScale = nil
            }
            call.resolve(["locked": locked])
        }
    }

    /// One-shot page scale 1 after the camera or photo sheet closes.
    /// Min and max stay as they are, so a bracket lock is not dropped and
    /// other pages can still pinch.
    @objc func resetPageZoom(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let scroll = self.bridge?.webView?.scrollView else {
                call.resolve(["reset": false])
                return
            }
            if abs(scroll.zoomScale - 1) > 0.01 {
                scroll.setZoomScale(1, animated: false)
            }
            if abs(scroll.zoomScale - 1) > 0.01 {
                let stuck = scroll.zoomScale
                scroll.zoomScale = stuck > 1 ? stuck - 0.0001 : stuck + 0.0001
                scroll.setZoomScale(1, animated: false)
            }
            call.resolve(["reset": true])
        }
    }

    @objc func shareText(_ call: CAPPluginCall) {
        let rawName = call.getString("filename") ?? "advantage.txt"
        let trimmed = (rawName as NSString).lastPathComponent
        let filename = trimmed.isEmpty || trimmed == "." || trimmed == "/" ? "advantage.txt" : trimmed
        let text = call.getString("text") ?? ""
        guard let data = text.data(using: .utf8) else {
            call.resolve(["shared": false, "error": "The file could not be encoded."])
            return
        }
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("advantage-share", isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let url = directory.appendingPathComponent(filename)
            try data.write(to: url, options: .atomic)
            DispatchQueue.main.async {
                self.presentShare(url: url, call: call)
            }
        } catch {
            call.resolve(["shared": false, "error": error.localizedDescription])
        }
    }

    private func presentShare(url: URL, call: CAPPluginCall) {
        guard let presenter = bridge?.viewController else {
            call.resolve(["shared": false, "error": "The share sheet has no screen."])
            return
        }
        if presenter.presentedViewController != nil {
            call.resolve(["shared": false, "error": "Another sheet is already open."])
            return
        }
        let controller = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        if let popover = controller.popoverPresentationController {
            popover.sourceView = presenter.view
            let bounds = presenter.view.bounds
            popover.sourceRect = CGRect(x: bounds.midX, y: bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        presenter.present(controller, animated: true) {
            call.resolve(["shared": true])
        }
    }
}

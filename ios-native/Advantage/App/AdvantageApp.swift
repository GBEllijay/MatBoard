import SwiftUI
import UIKit

@main
struct AdvantageApp: App {
    @StateObject private var store = Store()
    @StateObject private var data = AppData()
    @StateObject private var router = Router()
    @StateObject private var hub = TimerHub()

    init() {
        // 2036 segmented pickers (sound choices): cyan-blue selection, light ink.
        let seg = UISegmentedControl.appearance()
        seg.selectedSegmentTintColor = UIColor(Theme.blue)
        seg.backgroundColor = UIColor(Theme.navy2)
        seg.setTitleTextAttributes([.foregroundColor: UIColor(Theme.ink)], for: .normal)
        seg.setTitleTextAttributes([.foregroundColor: UIColor.white], for: .selected)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(data)
                .environmentObject(router)
                .environmentObject(hub)
                .preferredColorScheme(.dark)
                .tint(Theme.cyan)
                .onAppear { Cues.preload() }
                #if DEBUG
                .onAppear {
                    // Debug-only: -openScreen bracket opens the first saved bracket's tree.
                    let args = ProcessInfo.processInfo.arguments
                    if let i = args.firstIndex(of: "-openScreen"), i + 1 < args.count,
                       args[i + 1] == "bracket", let t = data.tournaments.first {
                        router.path = [.brackets, .bracket(t.id)]
                    }
                    ScreenshotOrientation.apply()
                }
                #endif
        }
    }
}


#if DEBUG
/// Debug screenshot hook. `-orientation landscape` (and the older `-forceLandscape`)
/// rotates the window. `-orientation portrait` and `-forcePortrait` do the reverse.
/// Production builds ignore these flags. iPad still allows all four orientations.
enum ScreenshotOrientation {
    static func apply() {
        let args = ProcessInfo.processInfo.arguments
        let asked = flag("-orientation", args)
        let mask: UIInterfaceOrientationMask
        if asked == "landscape" || args.contains("-forceLandscape") {
            mask = .landscapeRight
        } else if asked == "portrait" || args.contains("-forcePortrait") {
            mask = .portrait
        } else {
            return
        }
        // Ask more than once: the window may not exist on the first turn, and
        // iPad sometimes ignores the first requestGeometryUpdate.
        let orientation: UIInterfaceOrientation = (mask == .landscapeRight) ? .landscapeRight : .portrait
        func applyOnce() {
            UIDevice.current.setValue(orientation.rawValue, forKey: "orientation")
            for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
                scene.requestGeometryUpdate(.iOS(interfaceOrientations: mask)) { _ in }
            }
        }
        applyOnce()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3, execute: applyOnce)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8, execute: applyOnce)
    }

    private static func flag(_ name: String, _ args: [String]) -> String? {
        guard let i = args.firstIndex(of: name), i + 1 < args.count else { return nil }
        return args[i + 1]
    }
}
#endif

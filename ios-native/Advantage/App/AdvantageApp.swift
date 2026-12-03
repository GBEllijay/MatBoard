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
                }
                #endif
        }
    }
}

import SwiftUI

@main
struct AdvantageApp: App {
    @StateObject private var store = Store()
    @StateObject private var data = AppData()
    @StateObject private var router = Router()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(data)
                .environmentObject(router)
                .preferredColorScheme(.dark)
                .tint(Theme.logoYellow)
        }
    }
}

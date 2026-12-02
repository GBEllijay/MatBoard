import SwiftUI

/// Every screen in the app. There are no other routes: no accounts, no editions, no web views.
enum Route: Hashable {
    case scoreboard(BoutLink?)
    case timer
    case brackets
    case bracket(UUID)
    case newBracket
    case roster
    case unlock
    case help
    case backup
}

/// A bracket bout being run on the scoreboard.
struct BoutLink: Hashable {
    var tournamentID: UUID
    var boutID: UUID
}

@MainActor
final class Router: ObservableObject {
    @Published var path: [Route] = []

    init() {
        // Debug-only deep link for simulator screenshots: -openScreen <name>.
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-openScreen"), i + 1 < args.count {
            switch args[i + 1] {
            case "scoreboard": path = [.scoreboard(nil)]
            case "timer": path = [.timer]
            case "brackets": path = [.brackets]
            case "roster": path = [.roster]
            case "unlock": path = [.unlock]
            case "help": path = [.help]
            case "backup": path = [.backup]
            default: break
            }
        }
        #endif
    }

    /// Back goes one page back (the system back button). The centre logo goes Home.
    func goHome() { path.removeAll() }
    func open(_ r: Route) { path.append(r) }
    func back() { if !path.isEmpty { path.removeLast() } }
}

struct RootView: View {
    @EnvironmentObject var router: Router
    @EnvironmentObject var store: Store
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        NavigationStack(path: $router.path) {
            HomeView()
                .navigationDestination(for: Route.self) { route in
                    destination(route)
                        .homeLogoToolbar()
                }
        }
        // Apple's own cancel screen. The app cannot cancel a subscription itself.
        .manageSubscriptionsSheet(isPresented: $store.showManageSubscriptions)
        // Back from the sheet or from Settings: recheck whether auto-renew is off.
        .onChange(of: store.showManageSubscriptions) { _, open in
            if !open { Task { await store.refreshEntitlements() } }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { Task { await store.refreshEntitlements() } }
        }
    }

    @ViewBuilder
    private func destination(_ route: Route) -> some View {
        switch route {
        case .scoreboard(let link): Gated { ScoreboardView(link: link) }
        case .timer: Gated { RoundTimerView() }
        case .brackets: Gated { BracketListView() }
        case .bracket(let id): Gated { BracketDetailView(tournamentID: id) }
        case .newBracket: Gated { NewBracketView() }
        case .roster: Gated { RosterView() }
        case .unlock: UnlockView()
        case .help: HelpView()
        case .backup: BackupView()
        }
    }
}

/// Tools open only when the app is unlocked; otherwise the unlock screen shows in place.
struct Gated<Content: View>: View {
    @EnvironmentObject var store: Store
    @ViewBuilder var content: () -> Content

    var body: some View {
        if store.isUnlocked { content() } else { UnlockView() }
    }
}

/// The centre logo, which always goes Home.
struct HomeLogoButton: View {
    @EnvironmentObject var router: Router

    var body: some View {
        Button { router.goHome() } label: {
            Image("AdvantageMark")
                .resizable()
                .scaledToFit()
                .frame(width: 34, height: 34)
                .frame(minWidth: Theme.minTap, minHeight: Theme.minTap)
        }
        .accessibilityLabel("Home")
    }
}

extension View {
    func homeLogoToolbar() -> some View {
        toolbar {
            ToolbarItem(placement: .principal) { HomeLogoButton() }
        }
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.bg.opacity(0.92), for: .navigationBar)
        .toolbarBackground(.visible, for: .navigationBar)
    }
}

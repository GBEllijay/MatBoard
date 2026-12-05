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
    /// Set when someone tries to leave a running round timer. RootView asks "Keep running or Stop timer?".
    @Published var leaveRequest: LeaveRequest?
    /// Tells the router whether the round timer is running. Set by RootView.
    var timerIsRunning: () -> Bool = { false }

    enum LeaveRequest { case back, home }

    init() {
        // Debug-only deep link for simulator screenshots: -openScreen <name>.
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        let screen = Self.launchValue("-screen", args) ?? Self.launchValue("-openScreen", args)
        if let screen {
            switch screen {
            case "home": path = []
            case "scoreboard", "livebout": path = [.scoreboard(nil)]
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

    #if DEBUG
    /// `-screen scoreboard` and the older `-openScreen scoreboard` both count. `livebout` is the scoreboard.
    private static func launchValue(_ flag: String, _ args: [String]) -> String? {
        guard let i = args.firstIndex(of: flag), i + 1 < args.count else { return nil }
        return args[i + 1]
    }
    #endif

    /// Back goes one page back (the system back button). The centre logo goes Home.
    func goHome() {
        if askBeforeLeavingTimer(.home) { return }
        path.removeAll()
    }
    func open(_ r: Route) { path.append(r) }
    func back() {
        if askBeforeLeavingTimer(.back) { return }
        if !path.isEmpty { path.removeLast() }
    }

    private func askBeforeLeavingTimer(_ how: LeaveRequest) -> Bool {
        guard path.last == .timer, timerIsRunning() else { return false }
        leaveRequest = how
        return true
    }

    /// The person chose to leave. The timer is left as it is (running, or stopped by the caller first).
    func confirmLeave() {
        guard let how = leaveRequest else { return }
        leaveRequest = nil
        switch how {
        case .home: path.removeAll()
        case .back: if !path.isEmpty { path.removeLast() }
        }
    }

    /// Jump back to the round timer from the "timer running" banner.
    func showTimer() {
        if let i = path.lastIndex(of: .timer) {
            if i + 1 < path.count { path.removeSubrange((i + 1)...) }
        } else {
            path.append(.timer)
        }
    }
}

/// Leaves Apple's subscription sheet off the tree during screenshot launches.
private struct ManageSubscriptionsWhenLive: ViewModifier {
    @Binding var presented: Bool

    @ViewBuilder
    func body(content: Content) -> some View {
        if Store.screenshotUnlocked {
            content
        } else {
            content.manageSubscriptionsSheet(isPresented: $presented)
        }
    }
}

struct RootView: View {
    @EnvironmentObject var router: Router
    @EnvironmentObject var store: Store
    @EnvironmentObject var hub: TimerHub
    @Environment(\.scenePhase) private var scenePhase
    @State private var showLeaveDialog = false

    var body: some View {
        NavigationStack(path: $router.path) {
            HomeView()
                .navigationDestination(for: Route.self) { route in
                    destination(route)
                        .homeLogoToolbar(clearBar: route == .timer)
                }
        }
        // While a round is running, every other screen shows a banner that goes back to it.
        .safeAreaInset(edge: .bottom) {
            if router.path.last != .timer {
                TimerPill(clock: hub.clock) { router.showTimer() }
            }
        }
        .onAppear { router.timerIsRunning = { hub.clock.running } }
        .onChange(of: router.leaveRequest) { _, v in showLeaveDialog = v != nil }
        .onChange(of: showLeaveDialog) { _, shown in
            // Clear after the button's own action has run.
            if !shown { DispatchQueue.main.async { router.leaveRequest = nil } }
        }
        .confirmationDialog("The round timer is running", isPresented: $showLeaveDialog, titleVisibility: .visible) {
            Button("Keep running") { router.confirmLeave() }
            Button("Stop timer", role: .destructive) {
                hub.clock.reset()
                router.confirmLeave()
            }
            Button("Stay on the timer", role: .cancel) {}
        } message: {
            Text("Keep running lets you use other screens or apps. The timer keeps counting and its sounds still play, and a banner brings you back to it.")
        }
        // Apple's own cancel screen. The app cannot cancel a subscription itself.
        // Screenshot runs never attach it: the sheet asks the simulator to sign in.
        .modifier(ManageSubscriptionsWhenLive(presented: $store.showManageSubscriptions))
        // Back from the sheet or from Settings: recheck whether auto-renew is off.
        .onChange(of: store.showManageSubscriptions) { _, open in
            if !open { Task { await store.refreshEntitlements() } }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                hub.tick()
                Task { await store.refreshEntitlements() }
            }
        }
    }

    @ViewBuilder
    private func destination(_ route: Route) -> some View {
        switch route {
        case .scoreboard(let link): Gated { ScoreboardView(link: link) }
        case .timer:
            // Back is the penalty-man mark. router.back() still asks before leaving a running timer.
            Gated { RoundTimerView() }
                .navigationBarBackButtonHidden(true)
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
    func homeLogoToolbar(clearBar: Bool = false) -> some View {
        toolbar {
            ToolbarItem(placement: .topBarLeading) { PenaltyBackButton() }
            ToolbarItem(placement: .principal) { HomeLogoButton() }
        }
        .navigationBarBackButtonHidden(true)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(clearBar ? .hidden : .visible, for: .navigationBar)
    }
}

import SwiftUI
import Observation
import LearnWithAlphonsoKit

/// A tapped server push (a friend's gift or duel, a nudge, an overtake) waiting to open its screen. The notification
/// delegate (AppDelegate) sets `pending` from the Kit's `pushTapRoute` (tested against the shared fixture); RootView shows
/// it once a learner is signed in and no first-run cover is on screen, the same gate as the friend invite and the support
/// sheet. A support reply keeps its own carrier (SupportPushTap), unchanged. The router holds the tap until then, so a
/// cold start (the tap launched the app) and a warm one (the app was in the background) behave the same, and a tap while
/// signed out waits for sign-in instead of opening anything.
@Observable
@MainActor
final class PushTapRouter {
    static let shared = PushTapRouter()

    /// The screen a tap asked for, from the tap until it is shown, closed, or the learner signs out.
    var pending: PushTapRoute? {
        didSet { pendingSince = pending == nil ? nil : Date() }
    }
    private(set) var pendingSince: Date?

    /// A tap nobody could show (another sheet was up the whole time) must not surprise the learner much later.
    static let lifetime: TimeInterval = 60

    var pendingIfFresh: PushTapRoute? {
        guard let pending, let since = pendingSince, Date().timeIntervalSince(since) < Self.lifetime else { return nil }
        return pending
    }

    /// Drops a stale tap. Called when the app comes back to the foreground.
    func expireStale() {
        if pending != nil, pendingIfFresh == nil { pending = nil }
    }
}

private struct PushTapRoutes: ViewModifier {
    let router: PushTapRouter
    let session: Session
    let notificationScheduler: NotificationScheduler
    let isReady: Bool
    @Binding var selectedTab: RootTab
    @Environment(\.scenePhase) private var scenePhase
    /// The route whose sheet is on screen. A dismissal clears `pending` only if it still holds this route, so a newer tap
    /// that arrived while the sheet was closing is never wiped.
    @State private var shown: PushTapRoute?

    func body(content: Content) -> some View {
        content
            .sheet(item: Binding<PushTapRoute?>(
                get: { isReady ? Self.sheetRoute(router.pendingIfFresh) : nil },
                set: { newValue in
                    guard newValue == nil else { return }
                    if router.pending == shown { router.pending = nil }
                    shown = nil
                }
            )) { route in
                sheetContent(route).onAppear { shown = route }
            }
            .onAppear { settleToday() }
            .onChange(of: router.pending) { _, _ in settleToday() }
            .onChange(of: isReady) { _, _ in settleToday() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { router.expireStale() }
            }
    }

    /// The routes that open as a sheet. Today, practice and learn are tab switches, help has its own sheet.
    private static func sheetRoute(_ route: PushTapRoute?) -> PushTapRoute? {
        switch route {
        case .leaderboard, .friends, .duels: return route
        case .help, .today, .practice, .learn, .rehearsal, .rehearsals, .none: return nil
        }
    }

    private func settleToday() {
        guard isReady, let route = router.pendingIfFresh else { return }
        switch route {
        case .today, .learn: selectedTab = .learn
        case .practice: selectedTab = .practice
        case .rehearsal, .rehearsals:
            // Rehearsals live on the Practice tab (PracticePlanSection): it opens the plan (or the list) itself and then
            // clears the tap, once it knows Rehearsals are on and which rehearsals are active. Until then the tap waits
            // (it expires on its own).
            selectedTab = .practice
            return
        case .help, .leaderboard, .friends, .duels: return
        }
        router.pending = nil
    }

    @ViewBuilder
    private func sheetContent(_ route: PushTapRoute) -> some View {
        switch route {
        case .leaderboard:
            LeaderboardView(session: session)
        case .friends:
            FriendsView(session: session, notificationScheduler: notificationScheduler)
        case .duels:
            // The duel list is the learner's own duels; one that no longer exists is simply not in it.
            NavigationStack {
                DuelsView(session: session)
                    .toolbar {
                        ToolbarItem(placement: .navigationBarTrailing) {
                            Button("Done") { router.pending = nil }
                        }
                    }
            }
        case .help, .today, .practice, .learn, .rehearsal, .rehearsals:
            EmptyView()
        }
    }
}

extension View {
    /// Opens the screen a tapped server push asked for while `isReady` (signed in, no cover on screen).
    func pushTapRoutes(router: PushTapRouter, session: Session, notificationScheduler: NotificationScheduler, isReady: Bool, selectedTab: Binding<RootTab>) -> some View {
        modifier(PushTapRoutes(router: router, session: session, notificationScheduler: notificationScheduler, isReady: isReady, selectedTab: selectedTab))
    }
}

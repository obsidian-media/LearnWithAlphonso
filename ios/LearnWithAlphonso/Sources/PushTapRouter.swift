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
    var pending: PushTapRoute?
}

private struct PushTapRoutes: ViewModifier {
    let router: PushTapRouter
    let session: Session
    let isReady: Bool
    @Binding var selectedTab: RootTab

    func body(content: Content) -> some View {
        content
            .sheet(item: Binding<PushTapRoute?>(
                get: { isReady ? Self.sheetRoute(router.pending) : nil },
                set: { if $0 == nil, Self.sheetRoute(router.pending) != nil { router.pending = nil } }
            )) { route in
                sheetContent(route)
            }
            .onAppear { settleToday() }
            .onChange(of: router.pending) { _, _ in settleToday() }
            .onChange(of: isReady) { _, _ in settleToday() }
            // Signing out drops a tap that was never shown: it was for the previous account.
            .onChange(of: session.userID) { old, new in
                if old != nil, new == nil { router.pending = nil }
            }
    }

    /// The routes that open as a sheet. Today is a tab switch, help has its own sheet.
    private static func sheetRoute(_ route: PushTapRoute?) -> PushTapRoute? {
        switch route {
        case .leaderboard, .friends, .duels: return route
        case .help, .today, .none: return nil
        }
    }

    private func settleToday() {
        guard isReady, router.pending == .today else { return }
        selectedTab = .learn
        router.pending = nil
    }

    @ViewBuilder
    private func sheetContent(_ route: PushTapRoute) -> some View {
        switch route {
        case .leaderboard:
            LeaderboardView(session: session)
        case .friends:
            FriendsView(session: session)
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
        case .help, .today:
            EmptyView()
        }
    }
}

extension View {
    /// Opens the screen a tapped server push asked for while `isReady` (signed in, no cover on screen).
    func pushTapRoutes(router: PushTapRouter, session: Session, isReady: Bool, selectedTab: Binding<RootTab>) -> some View {
        modifier(PushTapRoutes(router: router, session: session, isReady: isReady, selectedTab: selectedTab))
    }
}

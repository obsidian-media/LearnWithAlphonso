import SwiftUI
import UserNotifications
import LearnWithAlphonsoKit

/// The learner's notification wishes on this phone: the six switches and the study time. The phone's copy
/// (NotificationPrefsCache) is what the planner reads, so reminders work offline; a toggle writes it first, re-plans
/// at once, then tells the server (`set_my_notification_prefs`). A write that fails stays owed and is retried at the
/// next launch (NotificationPrefsSync). Shared by the Settings screen and the planner.
@MainActor
final class NotificationPrefsStore: ObservableObject {
    static let shared = NotificationPrefsStore()

    @Published private(set) var prefs: NotificationPrefs
    /// Where the operating system's permission stands; the switches are the learner's wish, this is the gate.
    @Published private(set) var authorization: UNAuthorizationStatus = .notDetermined

    /// Called after every change to the preferences (the scheduler's `replan`); set once at launch.
    var onChange: (@MainActor () -> Void)?

    private let cache = NotificationPrefsCache()

    init() {
        prefs = NotificationPrefsCache().load()
    }

    func refreshAuthorization() async {
        authorization = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
    }

    /// At launch and when Settings opens: send what is still owed, then read the server's row. Offline the phone's
    /// copy stands.
    func refresh(session: Session) async {
        prefs = cache.load()
        guard session.userID != nil, !FirstRunDevice.isBlocked else { return }
        let result = await NotificationPrefsSync.refresh(
            cache: cache,
            fetch: { [self] in try await withClient(session) { try await $0.fetchNotificationPrefs() } },
            save: { [self] owed in try await withClient(session) { try await $0.saveNotificationPrefs(owed) } })
        if result != prefs {
            prefs = result
            onChange?()
        }
    }

    /// A switch or the study time changed on this phone.
    func update(_ patch: NotificationPrefsPatch, session: Session) async {
        let local = cache.load().applying(patch)
        cache.save(local)
        prefs = local
        onChange?()
        guard session.userID != nil, !FirstRunDevice.isBlocked else { return }
        let confirmed = await NotificationPrefsSync.apply(patch, cache: cache) { [self] owed in
            try await withClient(session) { try await $0.saveNotificationPrefs(owed) }
        }
        if confirmed != prefs {
            prefs = confirmed
            onChange?()
        }
    }

    private func withClient<T>(_ session: Session, _ body: (ProgressSyncClient) async throws -> T) async throws -> T {
        guard let token = await session.freshAccessToken() else { throw ProgressSyncError.badResponse }
        let client = ProgressSyncClient(
            supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: token)
        return try await body(client)
    }
}

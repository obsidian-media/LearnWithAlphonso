import SwiftUI
import UserNotifications
import LearnWithAlphonsoKit

/// The state behind one in-context notification card (hearts, friends): its "Not now" history, and what accepting does.
/// The decision itself is the Kit's `NotificationCardPolicy` (pure, tested); this only feeds it what the phone knows.
///
/// A card is never shown from launch or from Settings. The system dialog is requested here, and only when the
/// permission is still undetermined at the moment the learner taps the accept button: iOS shows it once ever, so the
/// first card accepted spends it and later cards only turn their switch on.
@MainActor
final class NotificationCardModel: ObservableObject {
    let kind: NotificationCardKind
    @Published private(set) var history: ReminderPromptState
    @Published private(set) var busy = false

    init(kind: NotificationCardKind) {
        self.kind = kind
        self.history = NotificationCardStore(kind: kind).load()
    }

    /// What the card should do now. `isPro` is nil until the entitlement has been read; the store's authorization is
    /// nil until the first read of the system permission has returned. Either unknown hides the card.
    func decision(isPro: Bool?, store: NotificationPrefsStore, now: Date = Date()) -> NotificationCardDecision {
        NotificationCardPolicy.decide(
            kind: kind, permission: Self.permission(from: store.authorization), prefs: store.prefs, isPro: isPro,
            state: history, now: now)
    }

    private static func permission(from status: UNAuthorizationStatus?) -> ReminderPermission? {
        guard let status else { return nil }
        switch status {
        case .notDetermined: return .notDetermined
        case .denied: return .denied
        case .authorized, .provisional, .ephemeral: return .granted
        @unknown default: return .denied
        }
    }

    /// "Turn it on": sets this kind's switch (the learner's wish, kept even if the system dialog is refused) and, only
    /// when the permission is still undetermined right now, shows the system dialog. Then plans again.
    func turnOn(session: Session, scheduler: NotificationScheduler, store: NotificationPrefsStore) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        await store.refreshAuthorization()
        if store.authorization == .notDetermined {
            if await scheduler.requestAuthorization() {
                // One permission covers local and remote notifications; this registers for the session of the grant
                // (RootView's registerIfAuthorized covers later launches).
                UIApplication.shared.registerForRemoteNotifications()
            }
            await store.refreshAuthorization()
        }
        await store.update(NotificationCardPolicy.patch(for: kind), session: session)
        scheduler.replan()
    }

    func notNow(scheduler: NotificationScheduler) {
        let cards = NotificationCardStore(kind: kind)
        cards.recordNotNow()
        history = cards.load()
        scheduler.replan()
    }
}

/// The card itself. The parent decides whether to show it (`model.decision(...) != .hidden`) so a hidden card leaves no
/// empty row behind.
struct NotificationAskCard: View {
    let decision: NotificationCardDecision
    @ObservedObject var model: NotificationCardModel
    let session: Session
    let scheduler: NotificationScheduler

    @ObservedObject private var store = NotificationPrefsStore.shared
    @Environment(\.alphonsoDS) private var ds
    @Environment(\.openURL) private var openURL

    var body: some View {
        DSCard {
            Text(NotificationCardCopy.title(model.kind))
                .dsText(.headline)
                .foregroundStyle(ds.brand)
                .accessibilityAddTraits(.isHeader)
            Text(decision == .openSettings ? NotificationCardCopy.deniedBody : NotificationCardCopy.body(model.kind))
                .dsText(.footnote)
                .foregroundStyle(ds.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
            Button {
                accept()
            } label: {
                if model.busy {
                    ProgressView()
                } else {
                    Text(decision == .openSettings ? NotificationCardCopy.openSettings : NotificationCardCopy.accept(model.kind))
                }
            }
            .buttonStyle(.dsButton(.primary))
            .disabled(model.busy)
            .accessibilityIdentifier("notificationCardAccept-\(model.kind.rawValue)")
            Button(NotificationCardCopy.decline) { model.notNow(scheduler: scheduler) }
                .buttonStyle(.dsButton(.secondary))
                .disabled(model.busy)
                .accessibilityIdentifier("notificationCardNotNow-\(model.kind.rawValue)")
        }
        .accessibilityElement(children: .contain)
        .onAppear { AccessibilityNotification.Announcement(NotificationCardCopy.title(model.kind)).post() }
    }

    private func accept() {
        if decision == .openSettings {
            // Denied once: never ask again, send the learner to the system Settings.
            if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
            return
        }
        Task { await model.turnOn(session: session, scheduler: scheduler, store: store) }
    }
}

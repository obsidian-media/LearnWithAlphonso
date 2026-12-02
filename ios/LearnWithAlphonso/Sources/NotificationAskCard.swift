import SwiftUI
import UserNotifications
import LearnWithAlphonsoKit

/// The state behind one in-context notification card (hearts, friends): its "Not now" history, and what accepting does.
/// The decision itself is the Kit's `NotificationCardPolicy` (pure, tested); this only feeds it what the phone knows.
///
/// Since the first-launch screen (FirstLaunchNotificationView; owner: "we should do allow notification in a way that
/// when user start the app for the first time it should ask them not when they open a specific feature") these cards are
/// only a quiet fallback for people who tapped "Not now" there. They never show to someone who granted or allowed.
///
/// A card is never shown from launch or from Settings. The system dialog is requested here, and only when the
/// permission is still undetermined at the moment the learner taps the accept button: iOS shows it once ever, so the
/// first card accepted spends it and later cards only turn their switch on.
@MainActor
final class NotificationCardModel: ObservableObject {
    let kind: NotificationCardKind
    /// The "Not now" history of the signed-in account; nil until `attach` (a card never shows before then).
    @Published private(set) var history: ReminderPromptState?
    /// Whether the moment this card belongs to has happened (hearts: always; friends: after the first friend action).
    @Published private(set) var inContext = false
    @Published private(set) var busy = false
    private var cards: NotificationCardStore?
    /// This account's answer to the first-launch screen; read again on every decision so an answer given a moment ago counts.
    private var firstLaunch: FirstLaunchAskStore?

    init(kind: NotificationCardKind) {
        self.kind = kind
    }

    /// Binds the card to the signed-in account (its history is kept per account). Call when the screen appears.
    func attach(userID: String?) {
        guard let userID else {
            cards = nil
            firstLaunch = nil
            history = nil
            inContext = false
            return
        }
        let store = NotificationCardStore(kind: kind, userID: userID)
        cards = store
        firstLaunch = FirstLaunchAskStore(userID: userID)
        history = store.load()
        // Hearts: always. Friends: after the first friend action. Rehearsal: set by the plan screen (`setInContext`).
        inContext = kind == .hearts || (kind == .friends && store.isInContext())
    }

    /// The rehearsal card's moment, decided by the screen it lives on (the plan of a rehearsal with a date still ahead).
    /// Not kept: it is true only while that screen says so.
    func setInContext(_ value: Bool) {
        guard kind == .rehearsal else { return }
        if inContext != value { inContext = value }
    }

    /// The learner's first friend action (add, nudge or gift) makes the friends card due.
    func recordFriendAction() {
        cards?.recordInContext()
        if cards != nil { inContext = true }
    }

    /// What the card should do now. `isPro` is nil until the entitlement has been read; the store's authorization is
    /// nil until the first read of the system permission has returned. Either unknown hides the card.
    func decision(isPro: Bool?, store: NotificationPrefsStore, now: Date = Date()) -> NotificationCardDecision {
        guard let history else { return .hidden }
        return NotificationCardPolicy.decide(
            kind: kind, permission: Self.permission(from: store.authorization), prefs: store.prefs, isPro: isPro,
            state: history, now: now, inContext: inContext, firstLaunch: firstLaunch?.outcome())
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
        if let permission = Self.permission(from: store.authorization),
           NotificationCardPolicy.shouldRequestSystemDialog(permission: permission) {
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
        cards?.recordNotNow()
        if let cards { history = cards.load() }
        scheduler.replan()
    }
}

/// The card itself. The parent decides whether to show it (`model.decision(...) != .hidden`) so a hidden card leaves no
/// empty row behind.
struct NotificationAskCard: View {
    let decision: NotificationCardDecision
    /// Replaces the kind's generic sentence (the rehearsal card names the event).
    var bodyOverride: String?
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
            Text(decision == .openSettings ? NotificationCardCopy.deniedBody : (bodyOverride ?? NotificationCardCopy.body(model.kind)))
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

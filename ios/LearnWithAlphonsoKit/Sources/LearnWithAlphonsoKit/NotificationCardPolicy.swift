import Foundation

/// The in-context cards that ask a learner to turn a kind of notification on. (The lesson-complete streak card has its
/// own, older policy: `ReminderPromptPolicy`.)
public enum NotificationCardKind: String, CaseIterable, Sendable {
    case hearts, friends
    /// On a rehearsal's plan screen, once the rehearsal has an event date still ahead.
    case rehearsal
}

/// What a card should do right now.
public enum NotificationCardDecision: Equatable, Sendable {
    /// No card.
    case hidden
    /// Offer "turn it on": accepting sets the preference and, only if the system permission is still undetermined,
    /// shows the system dialog (iOS shows it once ever, so the first card accepted spends it).
    case turnOn
    /// The learner said no to the system once: never ask again, offer the system Settings instead.
    case openSettings
}

public enum NotificationCardCopy {
    public static let heartsTitle = "Hearts come back on their own"
    public static let heartsBody = "Want a note when you can play again?"
    public static let heartsAccept = "Tell me when a heart is back"

    public static let friendsTitle = "Stay in touch with friends"
    public static let friendsBody = "Want to know when a friend sends you something or cheers you on?"
    public static let friendsAccept = "Let me know when friends reach out"

    public static let rehearsalTitle = "A reminder before your event"
    public static let rehearsalBody = "Want a reminder about your event? One a day at most, until it is over. Your tutor is an AI."
    public static let rehearsalAccept = "Remind me"

    /// The rehearsal card's words with the event's short noun in them ("your interview"). The noun is one of the seven
    /// fixed kind words, never the learner's own text.
    public static func rehearsalBody(event: String?) -> String {
        guard let event, !event.isEmpty else { return rehearsalBody }
        return "Want a reminder about your \(event)? One a day at most, until it is over. Your tutor is an AI."
    }

    public static let decline = "Not now"
    public static let deniedBody = "Notifications are off for this app. You can turn them on in Settings."
    public static let openSettings = "Open Settings"

    public static func title(_ kind: NotificationCardKind) -> String {
        switch kind {
        case .hearts: return heartsTitle
        case .friends: return friendsTitle
        case .rehearsal: return rehearsalTitle
        }
    }

    public static func body(_ kind: NotificationCardKind) -> String {
        switch kind {
        case .hearts: return heartsBody
        case .friends: return friendsBody
        case .rehearsal: return rehearsalBody
        }
    }

    public static func accept(_ kind: NotificationCardKind) -> String {
        switch kind {
        case .hearts: return heartsAccept
        case .friends: return friendsAccept
        case .rehearsal: return rehearsalAccept
        }
    }
}

/// When an in-context notification card shows. Anything still unknown (nil) hides the card: a Pro learner whose
/// entitlement is loading must not be told about hearts, and a permission not yet read must not look "denied".
public enum NotificationCardPolicy {
    public static let minDaysBetweenOffers = 3
    public static let maxDismissals = 2

    /// - Parameters:
    ///   - permission: the system permission, nil until it has been read.
    ///   - prefs: the learner's switches, nil until they are known.
    ///   - isPro: nil until the entitlement has been read. Pro learners have unlimited hearts, so they never see the
    ///     hearts card.
    ///   - state: this card's own "Not now" history.
    ///   - inContext: the moment the card belongs to has happened (hearts: always, the card lives in the out-of-hearts
    ///     sheet; friends: after the learner's first friend action; rehearsal: the plan on screen has a dated event
    ///     still ahead, see `RehearsalReminderCard.isDue`).
    ///
    ///   - firstLaunch: this account's answer to the first-launch explanation screen (nil: not answered).
    ///
    /// A granted permission hides every card (the first-launch screen is the ask; the cards are the fallback for "Not
    /// now"). With the permission still undetermined the card is the way to ask for it (a default-on learner has never
    /// been asked), and with it denied the card offers the system Settings.
    public static func decide(
        kind: NotificationCardKind, permission: ReminderPermission?, prefs: NotificationPrefs?, isPro: Bool?,
        state: ReminderPromptState, now: Date, inContext: Bool = true, firstLaunch: FirstLaunchAskOutcome? = nil
    ) -> NotificationCardDecision {
        guard inContext, let permission, let prefs else { return .hidden }
        // Owner decision: the ask moved to first launch ("we should do allow notification in a way that when user
        // start the app for the first time it should ask them not when they open a specific feature"). These cards
        // are only a quiet fallback for people who said "Not now", so they never show to anyone who granted.
        if permission == .granted || firstLaunch == .allowed { return .hidden }
        let switchIsOn: Bool
        switch kind {
        case .hearts:
            guard let isPro, !isPro else { return .hidden }
            switchIsOn = prefs.hearts
        case .friends:
            switchIsOn = prefs.friends
        case .rehearsal:
            switchIsOn = prefs.rehearsal
        }
        if switchIsOn && permission == .granted { return .hidden }
        guard state.dismissals < maxDismissals else { return .hidden }
        if let last = state.lastDismissedAt, now.timeIntervalSince(last) < TimeInterval(minDaysBetweenOffers) * 86_400 {
            return .hidden
        }
        return permission == .denied ? .openSettings : .turnOn
    }

    /// Whether accepting a card should show the system dialog: only while the permission (re-read at the moment of the
    /// tap) is still undetermined. iOS shows it once ever, so any later card only sets its switch.
    public static func shouldRequestSystemDialog(permission: ReminderPermission) -> Bool {
        permission == .notDetermined
    }

    /// The preference that accepting a card turns on.
    public static func patch(for kind: NotificationCardKind) -> NotificationPrefsPatch {
        switch kind {
        case .hearts: return NotificationPrefsPatch(hearts: true)
        case .friends: return NotificationPrefsPatch(friends: true)
        case .rehearsal: return NotificationPrefsPatch(rehearsal: true)
        }
    }

    /// What the lesson-complete streak card turns on when accepted: the three kinds it offers.
    public static let streakCardPatch = NotificationPrefsPatch(streak: true, practice: true, recap: true)
}

/// Local persistence of one card's history: "Not now" and whether its moment has happened. Keyed per account, so a
/// second account on the phone never inherits the first one's "Not now".
public struct NotificationCardStore {
    private let defaults: UserDefaults
    private let kind: NotificationCardKind
    private let userID: String

    public init(kind: NotificationCardKind, userID: String, defaults: UserDefaults = .standard) {
        self.kind = kind
        self.userID = userID
        self.defaults = defaults
    }

    static func key(_ kind: NotificationCardKind, _ userID: String, _ field: String) -> String {
        "lwa.notification-card.\(userID).\(kind.rawValue).\(field)"
    }

    public func load() -> ReminderPromptState {
        let seconds = defaults.object(forKey: Self.key(kind, userID, "lastDismissedAt")) as? Double
        return ReminderPromptState(
            dismissals: defaults.integer(forKey: Self.key(kind, userID, "dismissals")),
            lastDismissedAt: seconds.map { Date(timeIntervalSince1970: $0) })
    }

    public func recordNotNow(now: Date = Date()) {
        let next = ReminderPromptPolicy.afterNotNow(load(), now: now)
        defaults.set(next.dismissals, forKey: Self.key(kind, userID, "dismissals"))
        defaults.set(next.lastDismissedAt?.timeIntervalSince1970, forKey: Self.key(kind, userID, "lastDismissedAt"))
    }

    /// Has the moment this card belongs to happened (the friends card: the first add, nudge or gift)?
    public func isInContext() -> Bool { defaults.bool(forKey: Self.key(kind, userID, "inContext")) }

    public func recordInContext() { defaults.set(true, forKey: Self.key(kind, userID, "inContext")) }
}

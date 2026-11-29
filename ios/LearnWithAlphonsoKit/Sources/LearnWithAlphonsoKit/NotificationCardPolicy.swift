import Foundation

/// The in-context cards that ask a learner to turn a kind of notification on. (The lesson-complete streak card has its
/// own, older policy: `ReminderPromptPolicy`.)
public enum NotificationCardKind: String, CaseIterable, Sendable {
    case hearts, friends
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

    public static let decline = "Not now"
    public static let deniedBody = "Notifications are off for this app. You can turn them on in Settings."
    public static let openSettings = "Open Settings"

    public static func title(_ kind: NotificationCardKind) -> String {
        switch kind {
        case .hearts: return heartsTitle
        case .friends: return friendsTitle
        }
    }

    public static func body(_ kind: NotificationCardKind) -> String {
        switch kind {
        case .hearts: return heartsBody
        case .friends: return friendsBody
        }
    }

    public static func accept(_ kind: NotificationCardKind) -> String {
        switch kind {
        case .hearts: return heartsAccept
        case .friends: return friendsAccept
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
    public static func decide(
        kind: NotificationCardKind, permission: ReminderPermission?, prefs: NotificationPrefs?, isPro: Bool?,
        state: ReminderPromptState, now: Date
    ) -> NotificationCardDecision {
        guard let permission, let prefs else { return .hidden }
        switch kind {
        case .hearts:
            guard let isPro, !isPro else { return .hidden }
            if prefs.hearts { return .hidden }
        case .friends:
            if prefs.friends { return .hidden }
        }
        guard state.dismissals < maxDismissals else { return .hidden }
        if let last = state.lastDismissedAt, now.timeIntervalSince(last) < TimeInterval(minDaysBetweenOffers) * 86_400 {
            return .hidden
        }
        return permission == .denied ? .openSettings : .turnOn
    }

    /// The preference that accepting a card turns on.
    public static func patch(for kind: NotificationCardKind) -> NotificationPrefsPatch {
        switch kind {
        case .hearts: return NotificationPrefsPatch(hearts: true)
        case .friends: return NotificationPrefsPatch(friends: true)
        }
    }

    /// What the lesson-complete streak card turns on when accepted: the three kinds it offers.
    public static let streakCardPatch = NotificationPrefsPatch(streak: true, practice: true, recap: true)
}

/// Local persistence of one card's "Not now" history (one history per kind, so a "Not now" on one card never silences
/// another).
public struct NotificationCardStore {
    private let defaults: UserDefaults
    private let kind: NotificationCardKind

    public init(kind: NotificationCardKind, defaults: UserDefaults = .standard) {
        self.kind = kind
        self.defaults = defaults
    }

    static func countKey(_ kind: NotificationCardKind) -> String { "lwa.notification-card.\(kind.rawValue).dismissals" }
    static func dateKey(_ kind: NotificationCardKind) -> String { "lwa.notification-card.\(kind.rawValue).lastDismissedAt" }

    public func load() -> ReminderPromptState {
        let seconds = defaults.object(forKey: Self.dateKey(kind)) as? Double
        return ReminderPromptState(
            dismissals: defaults.integer(forKey: Self.countKey(kind)), lastDismissedAt: seconds.map { Date(timeIntervalSince1970: $0) })
    }

    public func recordNotNow(now: Date = Date()) {
        let next = ReminderPromptPolicy.afterNotNow(load(), now: now)
        defaults.set(next.dismissals, forKey: Self.countKey(kind))
        defaults.set(next.lastDismissedAt?.timeIntervalSince1970, forKey: Self.dateKey(kind))
    }
}

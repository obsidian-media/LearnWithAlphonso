import Foundation

/// How the learner answered the one-time notification explanation screen.
public enum FirstLaunchAskOutcome: String, Sendable, Equatable {
    case allowed
    case notNow
}

/// The words of the first-launch notification screen. Owner decision, quoted so a later review does not undo it:
/// "we should do allow notification in a way that when user start the app for the first time it should ask them not
/// when they open a specific feature". This deliberately REVERSES PR #349's in-context-only ask; the three in-context
/// cards stay only as a quiet fallback for people who said "Not now" (see `NotificationCardPolicy`).
/// The same words are on iPhone and Android (approved mock, part B).
public enum FirstLaunchNotificationCopy {
    public static let title = "Want a nudge when it matters?"
    public static let subtitle = "I'm Alphonso, your AI tutor. I'll only ping you for things you care about."
    public static let allow = "Allow notifications"
    public static let notNow = "Not now"
    public static let footer = "You can change this any time in Settings."

    /// Each benefit is a notification the app really sends: the streak reminder (`streak.*` in notification-copy.json),
    /// rehearsal and journey reminders (the `rehearsal` kind), and friend nudges (the `friends` kind).
    public struct Benefit: Equatable, Sendable {
        public let id: String
        public let title: String
        public let note: String
    }

    public static let benefits: [Benefit] = [
        Benefit(id: "streak", title: "Streak reminder", note: "A note before your streak is at risk."),
        Benefit(id: "rehearsal", title: "Rehearsal and journey dates", note: "One a day at most, until your event is over."),
        Benefit(id: "friends", title: "Friend nudges", note: "When a friend cheers you on or sends a freeze."),
    ]
}

public enum FirstLaunchNotificationAsk {
    /// What "Allow notifications" turns on: the three switches the benefits stand for.
    public static let patch = NotificationPrefsPatch(streak: true, rehearsal: true, friends: true)

    /// Whether the explanation screen is due. It is shown at most once per account, and never to someone who has
    /// already answered, was already asked (a "Not now" on any in-context card or the lesson-complete card), or has
    /// already decided at the system level (granted or denied).
    /// - Parameters:
    ///   - permission: the system permission, nil until read (unknown: not shown).
    ///   - outcome: this account's recorded answer to this screen.
    ///   - askedBefore: any older "Not now" history (cards from PR #349 and the lesson-complete card).
    ///   - hasRuntimePrompt: false where the system has no runtime dialog: there "granted" is not a decision, so the
    ///     screen is still due.
    public static func isDue(
        permission: ReminderPermission?, outcome: FirstLaunchAskOutcome?, askedBefore: Bool, hasRuntimePrompt: Bool = true
    ) -> Bool {
        guard let permission, outcome == nil, !askedBefore else { return false }
        switch permission {
        case .notDetermined: return true
        case .denied: return false
        case .granted: return !hasRuntimePrompt
        }
    }
}

/// Local record of the screen's answer, per account (a second account on the phone is asked on its own turn).
public struct FirstLaunchAskStore {
    private let defaults: UserDefaults
    private let userID: String

    public init(userID: String, defaults: UserDefaults = .standard) {
        self.userID = userID
        self.defaults = defaults
    }

    static func key(_ userID: String) -> String { "lwa.notification-first-launch.\(userID).outcome" }

    public func outcome() -> FirstLaunchAskOutcome? {
        defaults.string(forKey: Self.key(userID)).flatMap(FirstLaunchAskOutcome.init(rawValue:))
    }

    public func record(_ outcome: FirstLaunchAskOutcome) {
        defaults.set(outcome.rawValue, forKey: Self.key(userID))
    }

    /// Has this learner said "Not now" to any older ask (the three in-context cards, the lesson-complete card)?
    public func askedBefore() -> Bool {
        if ReminderPromptStore(defaults: defaults).load().dismissals > 0 { return true }
        return NotificationCardKind.allCases.contains {
            NotificationCardStore(kind: $0, userID: userID, defaults: defaults).load().dismissals > 0
        }
    }

    /// The screen is due now, from what the phone knows.
    public func isDue(permission: ReminderPermission?) -> Bool {
        FirstLaunchNotificationAsk.isDue(permission: permission, outcome: outcome(), askedBefore: askedBefore())
    }
}

import Foundation

/// Where tapping a push notification takes the learner. The one pure, testable piece of the tap handling (the
/// UNUserNotificationCenter delegate and the sheet are thin UIKit/SwiftUI I/O in the app target).
///
/// The server sends every push with a `data.type` word beside the alert (supabase/functions/_shared/apns.ts spreads it
/// into the payload's top level): "nudge", "overtake" and, since the support replies, "support". Only "support" has a
/// destination: the Help chat. Anything else, a missing type or a value of another kind returns nil and the tap just
/// opens the app, exactly as before.
public enum NotificationTapDestination: Equatable, Sendable {
    case help
}

public func notificationTapDestination(userInfo: [AnyHashable: Any]) -> NotificationTapDestination? {
    guard let type = userInfo["type"] as? String else { return nil }
    return type == "support" ? .help : nil
}

/// Where a tapped server push goes, as far as this build's screens go. The words come from
/// `NotificationPolicy.tapDestination` (the fixture-pinned reference); this only turns its destination name into a case
/// the app can act on. A destination this build has no screen for returns nil, so the tap just opens the app as before.
/// A rehearsal reminder (a LOCAL notification that carries the same `type` and `id` as a push would) routes here too.
public enum PushTapRoute: Equatable, Hashable, Sendable, Identifiable {
    case help
    /// Today is the Learn tab.
    case today
    case practice
    /// The Learn tab (hearts).
    case learn
    case leaderboard
    case friends
    /// The Duels screen. The id is the duel the push was about; the screen lists the learner's duels, so a duel that no
    /// longer exists lands on a list that simply does not contain it.
    case duels(id: String)
    /// That rehearsal's plan. The id is pinned: if it is no longer active the Rehearse list opens instead, never another
    /// rehearsal's plan (`RehearsalReminderTap`).
    case rehearsal(id: String)
    /// The Rehearse list.
    case rehearsals

    public var id: String {
        switch self {
        case .help: return "help"
        case .today: return "today"
        case .practice: return "practice"
        case .learn: return "learn"
        case .leaderboard: return "leaderboard"
        case .friends: return "friends"
        case .duels(let id): return "duel:\(id)"
        case .rehearsal(let id): return "rehearsal:\(id)"
        case .rehearsals: return "rehearsals"
        }
    }
}

public func pushTapRoute(userInfo: [AnyHashable: Any]) -> PushTapRoute? {
    func text(_ key: String) -> String? {
        if let s = userInfo[key] as? String { return s }
        if let n = userInfo[key] as? Int { return String(n) }
        return nil
    }
    guard let destination = NotificationPolicy.tapDestination(
        type: userInfo["type"] as? String, kind: text("kind"), id: text("id"), build: .new
    ) else { return nil }
    switch destination {
    case "help": return .help
    case "today": return .today
    case "practice": return .practice
    case "learn": return .learn
    case "leaderboard": return .leaderboard
    case "friends": return .friends
    case "rehearsals": return .rehearsals
    default:
        if destination.hasPrefix("duel:") { return .duels(id: String(destination.dropFirst(5))) }
        if destination.hasPrefix("rehearsal:") { return .rehearsal(id: String(destination.dropFirst(10))) }
        return nil
    }
}

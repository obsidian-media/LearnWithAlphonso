import Foundation

/// The words and rules of the streak freeze explainer sheet and the "your freeze saved your streak" card. The strings
/// are the shared set in tests/fixtures/streak-freeze-copy.json (web and Android read the same file; the Kit test
/// reads its byte-identical copy), so a change to one place fails the others. Pure, so the views only render.
public enum StreakFreezeCopy {
    public struct Fact: Sendable, Equatable {
        public let title: String
        public let body: String
    }

    public static let sheetTitle = "Streak freezes"
    public static let sheetSubtitle = "Each one covers one missed day"
    public static let sheetDone = "Got it"

    public static let facts: [Fact] = [
        Fact(
            title: "Miss one day, keep your streak.",
            body: "A freeze is used on its own when you come back after one missed day. Nothing to tap."),
        Fact(title: "Earn one every 10 days.", body: "Hit day 10, 20, 30 and so on."),
        Fact(title: "Only covers one day.", body: "Miss two days in a row and the streak starts over."),
        Fact(title: "Friends can gift one.", body: "Open a friend to send yours."),
    ]

    public static let savedKicker = "Streak saved"
    public static let savedTitle = "Your freeze saved your streak"
    public static let savedDone = "Nice"

    /// A freeze is earned at every multiple of this many days (StreakRule).
    static let milestoneEvery = 10

    /// The next streak length that earns a freeze: 10, 20, 30 ... strictly above `streak`.
    public static func nextMilestone(streak: Int) -> Int {
        (max(0, streak) / milestoneEvery + 1) * milestoneEvery
    }

    /// The one line shown under the header when the learner has no freezes.
    public static func zeroFreezesLine(streak: Int) -> String {
        "Reach a \(nextMilestone(streak: streak))-day streak to earn one."
    }

    /// "1 streak freeze" / "2 streak freezes".
    public static func countText(_ freezes: Int) -> String {
        StreakFreezeShop.ownedText(freezes)
    }

    /// The saved card's body. `savedToday` is whether the saved day is today's local day.
    public static func savedBody(savedToday: Bool, streak: Int, freezes: Int) -> String {
        let left = freezes <= 0 ? "No freezes left." : "\(freezes) freeze\(freezes == 1 ? "" : "s") left."
        if savedToday { return "You missed yesterday, so a freeze covered it. Streak still \(streak). \(left)" }
        return "You missed a day, so a freeze covered it. Your streak is \(streak). \(left)"
    }

    /// Show the saved card when the server has a saved day the learner has not yet dismissed.
    public static func shouldShowSaved(savedOn: String?, seenOn: String?) -> Bool {
        guard let savedOn, !savedOn.isEmpty else { return false }
        return savedOn != seenOn
    }

    /// UserDefaults key for the last saved day the learner dismissed, per signed-in account.
    public static func seenKey(userID: String) -> String {
        "lwa.freezeSavedSeen.v1.\(userID)"
    }
}

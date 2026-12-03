import Foundation

/// The words of the "Leave this lesson?" and "Leave the placement test?" confirmations and the out-of-hearts "Not now".
/// They are the shared set in tests/fixtures/lesson-leave-copy.json (web and Android read the same file; the Kit test
/// reads its byte-identical copy), so a change in one place fails the others.
public enum LessonLeaveCopy {
    public struct Confirmation: Sendable, Equatable {
        public let title: String
        public let body: String
        public let stay: String
        public let leave: String
    }

    public static let lesson = Confirmation(
        title: "Leave this lesson?",
        body: "You will lose your progress in this lesson. Anything you got wrong still comes back in Review.",
        stay: "Keep going",
        leave: "Leave lesson")

    public static let placement = Confirmation(
        title: "Leave the placement test?",
        body: "Your answers so far will not be saved. You can take the test later from Learn.",
        stay: "Keep going",
        leave: "Leave test")

    public static let outOfHeartsNotNow = "Not now"

    /// Whether closing needs a confirmation: only once something would be lost.
    public static func needsConfirmation(answered: Int) -> Bool { answered > 0 }
}

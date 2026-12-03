import XCTest
@testable import LearnWithAlphonsoKit

/// UI/UX audit 2026-12-02 (iOS P3-1, P3-4): the quiet-hours line in Settings comes from the policy's own numbers, and a
/// single heart is not "1 hearts".
final class QuietHoursAndHeartsCopyTests: XCTestCase {
    func testQuietHoursLineSaysTheRulesThePlannerUses() {
        XCTAssertEqual(
            NotificationPolicy.quietHoursLine,
            "Quiet hours: 9:30 pm to 8 am. No reminders then. At most 2 a day.")
    }

    func testClockText() {
        XCTAssertEqual(NotificationPolicy.clockText(minute: 0), "12 am")
        XCTAssertEqual(NotificationPolicy.clockText(minute: 8 * 60), "8 am")
        XCTAssertEqual(NotificationPolicy.clockText(minute: 12 * 60), "12 pm")
        XCTAssertEqual(NotificationPolicy.clockText(minute: 13 * 60 + 5), "1:05 pm")
        XCTAssertEqual(NotificationPolicy.clockText(minute: 21 * 60 + 30), "9:30 pm")
    }

    func testHeartsCountIsSingularForOne() {
        XCTAssertEqual(HeartsEconomy.countText(0), "0 hearts")
        XCTAssertEqual(HeartsEconomy.countText(1), "1 heart")
        XCTAssertEqual(HeartsEconomy.countText(5), "5 hearts")
    }
}

import XCTest
@testable import LearnWithAlphonsoKit

final class NotificationTapTests: XCTestCase {
    func testSupportReplyOpensHelp() {
        // The shape APNs delivers: the alert under "aps", the server's data keys beside it.
        let userInfo: [AnyHashable: Any] = [
            "aps": ["alert": ["title": "Dana \u{00B7} Support team", "body": "You have a reply in Help"], "sound": "default"],
            "type": "support",
        ]
        XCTAssertEqual(notificationTapDestination(userInfo: userInfo), .help)
    }

    func testOtherPushTypesHaveNoDestination() {
        XCTAssertNil(notificationTapDestination(userInfo: ["type": "nudge"]))
        XCTAssertNil(notificationTapDestination(userInfo: ["type": "overtake"]))
        XCTAssertNil(notificationTapDestination(userInfo: ["type": "Support"]))
        XCTAssertNil(notificationTapDestination(userInfo: ["type": "support "]))
    }

    func testMissingOrNonTextTypeHasNoDestination() {
        XCTAssertNil(notificationTapDestination(userInfo: [:]))
        XCTAssertNil(notificationTapDestination(userInfo: ["aps": ["alert": "x"]]))
        XCTAssertNil(notificationTapDestination(userInfo: ["type": 5]))
        XCTAssertNil(notificationTapDestination(userInfo: ["type": ["support"]]))
    }

    func testAnAlertThatMerelyMentionsSupportIsNotARoute() {
        // The words on the lock screen never decide where a tap goes; only the data type does.
        let userInfo: [AnyHashable: Any] = ["aps": ["alert": ["title": "support", "body": "support"]], "type": "nudge"]
        XCTAssertNil(notificationTapDestination(userInfo: userInfo))
    }
}

final class PushTapRouteTests: XCTestCase {
    private func fixtureCases() throws -> [[String: Any]] {
        let url = try XCTUnwrap(Bundle.module.url(forResource: "notification-tap-cases", withExtension: "json", subdirectory: "Fixtures"))
        let doc = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        return try XCTUnwrap(doc["cases"] as? [[String: Any]])
    }

    /// Every "new build" fixture case: the route is the reference's destination, or nil where the app does not route it.
    func testEveryNewBuildFixtureCaseRoutesAsTheReferenceSays() throws {
        var checked = 0
        for c in try fixtureCases() where c["build"] as? String == "new" {
            let name = c["name"] as? String ?? ""
            let data = c["data"] as? [String: Any] ?? [:]
            let route = pushTapRoute(userInfo: data)
            let destination = c["destination"] as? String
            switch destination {
            case "help": XCTAssertEqual(route, .help, name)
            case "today": XCTAssertEqual(route, .today, name)
            case "practice": XCTAssertEqual(route, .practice, name)
            case "learn": XCTAssertEqual(route, .learn, name)
            case "leaderboard": XCTAssertEqual(route, .leaderboard, name)
            case "friends": XCTAssertEqual(route, .friends, name)
            case "rehearsals": XCTAssertEqual(route, .rehearsals, name)
            default:
                if let d = destination, d.hasPrefix("duel:") {
                    XCTAssertEqual(route, .duels(id: String(d.dropFirst(5))), name)
                } else if let d = destination, d.hasPrefix("rehearsal:") {
                    XCTAssertEqual(route, .rehearsal(id: String(d.dropFirst(10))), name)
                } else {
                    // null: this build does not route it
                    XCTAssertNil(route, name)
                }
            }
            checked += 1
        }
        XCTAssertGreaterThanOrEqual(checked, 15)
    }

    func testTheShippedWordsStillRoute() {
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "nudge"]), .today)
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "overtake"]), .leaderboard)
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "support"]), .help)
    }

    func testAGiftDuelNudgeAndOvertakePush() {
        XCTAssertEqual(pushTapRoute(userInfo: ["aps": ["alert": "x"], "type": "friends", "kind": "gift"]), .friends)
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "friends", "kind": "duel", "id": "d9"]), .duels(id: "d9"))
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "friends", "kind": "nudge"]), .today)
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "friends", "kind": "overtake"]), .leaderboard)
    }

    func testPracticeAndHeartsOpenTheirTabs() {
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "practice"]), .practice)
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "hearts"]), .learn)
    }

    func testARehearsalReminderOpensThatPlanOrTheList() {
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "rehearsal", "id": "r1"]), .rehearsal(id: "r1"))
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "rehearsal"]), .rehearsals)
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "rehearsal", "id": ""]), .rehearsals)
        // The local reminder also carries its destination name; the id (not the words) decides.
        XCTAssertEqual(
            pushTapRoute(userInfo: ["type": "rehearsal", "id": "r2", "deepLink": "rehearsal:r2", "aps": ["alert": "interview"]]),
            .rehearsal(id: "r2"))
        XCTAssertNotEqual(pushTapRoute(userInfo: ["type": "rehearsal", "id": "r2"]), .rehearsal(id: "r1"))
    }

    func testANumericDuelIdIsRead() {
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "friends", "kind": "duel", "id": 42]), .duels(id: "42"))
    }

    func testADuelWithoutAnIdOrAnEmptyIdOpensFriends() {
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "friends", "kind": "duel"]), .friends)
        XCTAssertEqual(pushTapRoute(userInfo: ["type": "friends", "kind": "duel", "id": ""]), .friends)
    }

    func testUnknownOrMalformedPushesOnlyOpenTheApp() {
        XCTAssertNil(pushTapRoute(userInfo: [:]))
        XCTAssertNil(pushTapRoute(userInfo: ["type": 5]))
        XCTAssertNil(pushTapRoute(userInfo: ["type": "friends", "kind": 7]))
        XCTAssertNil(pushTapRoute(userInfo: ["type": "friends", "kind": "confetti"]))
        XCTAssertNil(pushTapRoute(userInfo: ["type": "something-new"]))
        XCTAssertNil(pushTapRoute(userInfo: ["type": "Support"]))
    }

    func testTheLockScreenWordsNeverDecideTheRoute() {
        XCTAssertNil(pushTapRoute(userInfo: ["aps": ["alert": ["title": "duel", "body": "friends"]], "type": "x"]))
    }
}

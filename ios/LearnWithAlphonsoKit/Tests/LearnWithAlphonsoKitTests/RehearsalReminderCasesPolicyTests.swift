import XCTest
@testable import LearnWithAlphonsoKit

/// The reference reminder planner's own cases (tests/fixtures/rehearsal-reminder-cases.json, src/lib/rehearsal-reminder-plan.ts),
/// asked of the policy. The rehearsal reminder is ONE rule, so every case must come out the same through
/// `NotificationPolicy.plan`: 7 days from today, the nearest event for each day (the next event takes over the day after
/// the nearest event's day), and the rest day not applying to the event day.
final class RehearsalReminderCasesPolicyTests: XCTestCase {
    private func fixture(_ name: String) throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private func planFor(_ input: [String: Any]) throws -> [NotificationPolicy.PlannedNotification] {
        let today = try XCTUnwrap(input["today"] as? String)
        let actives = try XCTUnwrap(input["actives"] as? [[String: Any]])
        let rehearsals = actives.map { a in
            NotificationPolicy.RehearsalState(
                id: a["id"] as? String ?? "", kind: a["eventKind"] as? String ?? "", eventDate: a["eventDate"] as? String,
                allStagesDone: a["allDone"] as? Bool ?? false, practisedToday: (a["lastRunDay"] as? String) == today)
        }
        var permission = NotificationPolicy.Permission.notDetermined
        switch input["permission"] as? String {
        case "granted"?: permission = .granted
        case "denied"?: permission = .denied
        default: permission = .notDetermined
        }
        let now = try XCTUnwrap(ISO8601DateFormatter().date(from: "\(today)T08:00:00Z"))
        return NotificationPolicy.plan(NotificationPolicy.PlanInput(
            now: now, timeZone: "UTC",
            prefs: NotificationPrefs(
                streak: false, practice: false, rehearsal: input["enabled"] as? Bool ?? false, hearts: false, recap: false,
                friends: false, studyMinute: 18 * 60),
            permission: permission,
            state: NotificationPolicy.PlanState(
                lastActiveDay: nil, streak: 0, freezes: 0, hearts: 5, heartsRefillAt: nil, isPro: false, dueReviewCount: 0,
                weakCategory: nil, rehearsals: rehearsals, restDay: input["restDay"] as? Int)))
    }

    func testEveryReminderCaseComesOutOfPlanTheSame() throws {
        let doc = try fixture("rehearsal-reminder-cases")
        let cases = try XCTUnwrap(doc["cases"] as? [[String: Any]])
        XCTAssertGreaterThanOrEqual(cases.count, 26)
        var withReminders = 0
        for c in cases {
            let name = try XCTUnwrap(c["name"] as? String)
            let planned = try planFor(try XCTUnwrap(c["input"] as? [String: Any]))
            let expected = try XCTUnwrap(c["expected"] as? [[String: Any]])
            XCTAssertEqual(planned.count, expected.count, name)
            if !expected.isEmpty { withReminders += 1 }
            for (got, want) in zip(planned, expected) {
                let moment = try XCTUnwrap(want["moment"] as? String)
                let days = try XCTUnwrap(want["days"] as? Int)
                XCTAssertEqual(String(got.fireAt.prefix(10)), want["day"] as? String, name)
                let rehearsalId = try XCTUnwrap(want["rehearsalId"] as? String)
                XCTAssertEqual(got.deepLink, "rehearsal:\(rehearsalId)", name)
                XCTAssertEqual(got.params["kind"], want["eventKind"] as? String, name)
                XCTAssertEqual(got.type, .rehearsal, name)
                XCTAssertEqual(got.bodyKey, "rehearsal.body.\(moment)", name)
                XCTAssertEqual(got.params["days"], days >= 2 ? String(days) : nil, name)
                // One a day, in the shared study slot, never inside quiet hours.
                XCTAssertEqual(String(got.fireAt.suffix(5)), "18:00", name)
            }
        }
        XCTAssertGreaterThanOrEqual(withReminders, 18)
    }
}

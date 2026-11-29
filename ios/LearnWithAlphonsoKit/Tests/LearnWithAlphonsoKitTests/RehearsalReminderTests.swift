import Foundation
import XCTest
@testable import LearnWithAlphonsoKit

/// The rehearsal reminder on the phone. The decision is NotificationPolicy.plan (pinned to
/// notification-policy-cases.json by NotificationPolicyTests); these tests pin what is specific to the reminder:
/// the cases of the reference reminder planner (rehearsal-reminder-cases.json, a byte-for-byte copy) run through the
/// same Swift policy, the reviewed per-kind words (rehearsal-reminder-copy.json), the feed from the loaded state, and
/// where a tap goes.
final class RehearsalReminderTests: XCTestCase {
    // MARK: - Fixture plumbing

    private func fixture(_ name: String) throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private struct Spec {
        var id: String
        var kind = "interview"
        var eventDate: String?
        var doneStages = 0
        /// `finishedAt` of each finished run.
        var runs: [String] = []
        var counterpart = "a hiring manager at the bakery"
    }

    /// A state as the server sends it, with these active rehearsals in this order.
    private func makeState(_ specs: [Spec], closed: [Spec] = []) throws -> RehearsalState {
        let stages = ["warmup", "conversation", "hard_moments"]
        func run(_ finishedAt: String) -> [String: Any] {
            var r: [String: Any] = ["stage": "warmup", "finishedAt": finishedAt]
            r["momentsShown"] = [String]()
            r["wentWell"] = [String]()
            r["corrections"] = [String]()
            return r
        }
        func rehearsalJSON(_ spec: Spec) -> [String: Any] {
            var r: [String: Any] = ["id": spec.id, "course": "en", "eventKind": spec.kind]
            if let date = spec.eventDate { r["eventDate"] = date } else { r["eventDate"] = NSNull() }
            r["counterpart"] = spec.counterpart
            r["worries"] = "my accent is thick"
            r["status"] = "active"
            r["free"] = true
            r["createdAt"] = "2026-11-20T10:00:00Z"
            r["closedAt"] = NSNull()
            return r
        }
        func activeJSON(_ spec: Spec) -> [String: Any] {
            var progress: [String: Any] = [:]
            for (index, stage) in stages.enumerated() { progress[stage] = index < spec.doneStages ? "done" : "not_started" }
            var entry: [String: Any] = [:]
            entry["rehearsal"] = rehearsalJSON(spec)
            entry["progress"] = progress
            entry["runs"] = spec.runs.map { run($0) }
            return entry
        }
        var root: [String: Any] = [:]
        if let first = specs.first { root["active"] = rehearsalJSON(first) } else { root["active"] = NSNull() }
        // Closed rehearsals (cancelled or done) sit in the history, with their dates: they must never remind.
        root["history"] = closed.map { spec -> [String: Any] in
            var h: [String: Any] = ["id": spec.id, "course": "en", "eventKind": spec.kind, "status": "cancelled", "free": true]
            h["createdAt"] = "2026-11-20T10:00:00Z"
            h["closedAt"] = "2026-11-25T10:00:00Z"
            if let date = spec.eventDate { h["eventDate"] = date }
            return h
        }
        root["freeAvailable"] = false
        root["actives"] = specs.map { activeJSON($0) }
        root["maxActivePro"] = 3
        let data = try JSONSerialization.data(withJSONObject: root)
        return try XCTUnwrap(RehearsalDecoding.state(from: data))
    }

    private func instant(_ text: String) throws -> Date {
        try XCTUnwrap(ISO8601DateFormatter().date(from: text), text)
    }

    /// Plans with ONLY the rehearsal switch on (the reminder's own rules, not the streak's or practice's).
    private func plan(
        today: String, restDay: Int?, rehearsals: [NotificationPolicy.RehearsalState], enabled: Bool = true,
        permission: NotificationPolicy.Permission = .granted, zone: String = "UTC"
    ) throws -> [NotificationPolicy.PlannedNotification] {
        NotificationPolicy.plan(NotificationPolicy.PlanInput(
            now: try instant("\(today)T08:00:00Z"), timeZone: zone,
            prefs: NotificationPrefs(
                streak: false, practice: false, rehearsal: enabled, hearts: false, recap: false, friends: false,
                studyMinute: 18 * 60),
            permission: permission,
            state: NotificationPolicy.PlanState(
                lastActiveDay: nil, streak: 0, freezes: 0, hearts: 5, heartsRefillAt: nil, isPro: false, dueReviewCount: 0,
                weakCategory: nil, rehearsals: rehearsals, restDay: restDay)))
    }

    private func rehearsalId(_ planned: NotificationPolicy.PlannedNotification) -> String {
        String(planned.deepLink.dropFirst("rehearsal:".count))
    }

    // MARK: - The reference planner's cases, through the Swift policy

    /// Where the policy and the reference reminder planner (src/lib/rehearsal-reminder-plan.ts) differ today. The
    /// policy (src/lib/notification-policy.ts) is the contract the phone follows, so these are pinned as they are, with
    /// the days the policy plans. They are REPORTED differences, not wanted behaviour:
    ///  - the policy looks 8 days ahead (today to today + 7), the reference planner 7 (today to today + 6);
    ///  - the policy applies the rest day to the event day too, the reference planner does not;
    ///  - the policy picks the nearest event once, as of today, and does not hand over to the next event after the first
    ///    event's day; the reference planner picks the nearest again for every day.
    /// When the contract changes, these entries go and the cases below must then match exactly.
    private let knownDifferences: [String: [String]] = [
        "ten days out": ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"],
        "seven days out fills the whole window": [
            "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"],
        "eight days out starts tomorrow": [
            "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"],
        "the event day on a rest day still gets its warm-up": [
            "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"],
        "two events: the nearest changes when the nearer one has passed": ["2026-12-01", "2026-12-02", "2026-12-03"],
        "the nearest done does not hand over to the next": ["2026-12-03"],
    ]

    func testEveryReminderCaseMatchesThePolicyExceptTheReportedDifferences() throws {
        let doc = try fixture("rehearsal-reminder-cases")
        let cases = try XCTUnwrap(doc["cases"] as? [[String: Any]])
        XCTAssertGreaterThanOrEqual(cases.count, 25)
        var exact = 0
        for c in cases {
            let name = try XCTUnwrap(c["name"] as? String)
            let input = try XCTUnwrap(c["input"] as? [String: Any])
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
            let planned = try plan(
                today: today, restDay: input["restDay"] as? Int, rehearsals: rehearsals,
                enabled: input["enabled"] as? Bool ?? false, permission: permission)
            let expected = try XCTUnwrap(c["expected"] as? [[String: Any]])

            if let days = knownDifferences[name] {
                XCTAssertEqual(planned.map { String($0.fireAt.prefix(10)) }, days, name)
                continue
            }
            exact += 1
            XCTAssertEqual(planned.count, expected.count, name)
            for (got, want) in zip(planned, expected) {
                XCTAssertEqual(String(got.fireAt.prefix(10)), want["day"] as? String, name)
                XCTAssertEqual(rehearsalId(got), want["rehearsalId"] as? String, name)
                XCTAssertEqual(got.params["kind"], want["eventKind"] as? String, name)
                XCTAssertEqual(got.type, .rehearsal, name)
                let moment = try XCTUnwrap(want["moment"] as? String)
                XCTAssertEqual(got.bodyKey, "rehearsal.body.\(moment)", name)
                let days = try XCTUnwrap(want["days"] as? Int)
                XCTAssertEqual(got.params["days"], days >= 2 ? String(days) : nil, name)
                // One a day, at the study slot, never inside quiet hours.
                XCTAssertEqual(String(got.fireAt.suffix(5)), "18:00", name)
            }
        }
        XCTAssertGreaterThanOrEqual(exact, 19)
        XCTAssertEqual(knownDifferences.count, 6)
    }

    // MARK: - One a day, the nearest event, closed rehearsals (the rules the mutation checks break)

    func testOneReminderADayEvenWithSeveralEventsComingUp() throws {
        let rehearsals = [
            NotificationPolicy.RehearsalState(id: "a", kind: "interview", eventDate: "2026-12-04", allStagesDone: false, practisedToday: false),
            NotificationPolicy.RehearsalState(id: "b", kind: "meeting", eventDate: "2026-12-05", allStagesDone: false, practisedToday: false),
            NotificationPolicy.RehearsalState(id: "c", kind: "presentation", eventDate: "2026-12-04", allStagesDone: false, practisedToday: false),
        ]
        let planned = try plan(today: "2026-12-01", restDay: nil, rehearsals: rehearsals)
        let days = planned.map { String($0.fireAt.prefix(10)) }
        XCTAssertEqual(days.count, Set(days).count, "two reminders on one day")
        XCTAssertEqual(Set(planned.map(rehearsalId)), ["a"], "the nearest event (the first of two on the same day) alone drives it")
    }

    func testTheNearestEventDrivesItWhateverTheOrderOfTheList() throws {
        // The feed keeps the server's order; the planner must still pick the NEAREST dated event, never the first one.
        let later = NotificationPolicy.RehearsalState(id: "later", kind: "meeting", eventDate: "2026-12-06", allStagesDone: false, practisedToday: false)
        let nearer = NotificationPolicy.RehearsalState(id: "nearer", kind: "interview", eventDate: "2026-12-03", allStagesDone: false, practisedToday: false)
        let undated = NotificationPolicy.RehearsalState(id: "undated", kind: "other", eventDate: nil, allStagesDone: false, practisedToday: false)
        for order in [[later, nearer, undated], [undated, later, nearer], [nearer, undated, later]] {
            let planned = try plan(today: "2026-12-01", restDay: nil, rehearsals: order)
            XCTAssertFalse(planned.isEmpty)
            XCTAssertEqual(Set(planned.map(rehearsalId)), ["nearer"], "order \(order.map(\.id))")
        }
    }

    func testAClosedRehearsalNeverRemindsAndTheNextOneTakesOver() throws {
        let both = try makeState([
            Spec(id: "near", kind: "interview", eventDate: "2026-12-03"),
            Spec(id: "far", kind: "meeting", eventDate: "2026-12-06"),
        ])
        let today = "2026-12-01"
        let zone = try XCTUnwrap(TimeZone(identifier: "UTC"))
        let withBoth = try plan(today: today, restDay: nil, rehearsals: RehearsalReminderFeed.states(from: both, today: today, timeZone: zone))
        XCTAssertEqual(Set(withBoth.map(rehearsalId)), ["near"])

        // "near" is cancelled or done: the server no longer lists it as active.
        let afterClose = try makeState(
            [Spec(id: "far", kind: "meeting", eventDate: "2026-12-06")],
            closed: [Spec(id: "near", kind: "interview", eventDate: "2026-12-03")])
        XCTAssertEqual(afterClose.history.map(\.id), ["near"], "the closed one is in the history, not in the actives")
        let planned = try plan(today: today, restDay: nil, rehearsals: RehearsalReminderFeed.states(from: afterClose, today: today, timeZone: zone))
        XCTAssertEqual(Set(planned.map(rehearsalId)), ["far"])
        XCTAssertFalse(planned.contains { rehearsalId($0) == "near" })

        let none = try makeState([])
        XCTAssertEqual(try plan(today: today, restDay: nil, rehearsals: RehearsalReminderFeed.states(from: none, today: today, timeZone: zone)), [])
    }

    func testSwitchOffOrNoPermissionPlansNothing() throws {
        let r = [NotificationPolicy.RehearsalState(id: "a", kind: "interview", eventDate: "2026-12-03", allStagesDone: false, practisedToday: false)]
        XCTAssertEqual(try plan(today: "2026-12-01", restDay: nil, rehearsals: r, enabled: false), [])
        XCTAssertEqual(try plan(today: "2026-12-01", restDay: nil, rehearsals: r, permission: .denied), [])
        XCTAssertEqual(try plan(today: "2026-12-01", restDay: nil, rehearsals: r, permission: .notDetermined), [])
    }

    // MARK: - The feed from the loaded state

    func testTheFeedKeepsTheServersOrderAndNeverDropsOrReorders() throws {
        let state = try makeState([
            Spec(id: "b", eventDate: "2026-12-09"), Spec(id: "a", eventDate: "2026-12-02"), Spec(id: "u", eventDate: nil),
        ])
        let fed = RehearsalReminderFeed.states(from: state, today: "2026-12-01", timeZone: try XCTUnwrap(TimeZone(identifier: "UTC")))
        XCTAssertEqual(fed.map(\.id), ["b", "a", "u"])
        XCTAssertEqual(fed.map(\.eventDate), ["2026-12-09", "2026-12-02", nil])
    }

    func testTheFeedReadsStagesAndTodaysRunsInTheLearnersOwnDay() throws {
        let sydney = try XCTUnwrap(TimeZone(identifier: "Australia/Sydney"))
        let utc = try XCTUnwrap(TimeZone(identifier: "UTC"))
        // 23:30 UTC on Dec 1 is 10:30 on Dec 2 in Sydney.
        let state = try makeState([
            Spec(id: "a", eventDate: "2026-12-05", doneStages: 3, runs: ["2026-12-01T23:30:00Z"]),
            Spec(id: "b", eventDate: "2026-12-06", doneStages: 2, runs: ["2026-11-30T09:00:00.250Z"]),
        ])
        let inSydneyOnDec2 = RehearsalReminderFeed.states(from: state, today: "2026-12-02", timeZone: sydney)
        XCTAssertEqual(inSydneyOnDec2.map(\.practisedToday), [true, false])
        XCTAssertEqual(inSydneyOnDec2.map(\.allStagesDone), [true, false])
        let inUtcOnDec2 = RehearsalReminderFeed.states(from: state, today: "2026-12-02", timeZone: utc)
        XCTAssertEqual(inUtcOnDec2.map(\.practisedToday), [false, false], "a run on Dec 1 UTC is not today (Dec 2) there")
        XCTAssertEqual(RehearsalReminderFeed.states(from: state, today: "2026-12-01", timeZone: utc).map(\.practisedToday), [true, false])
    }

    func testAnUnknownEventKindReadsAsTheGenericOneAndNeverCarriesLearnerText() throws {
        let state = try makeState([Spec(id: "a", kind: "wedding_toast", eventDate: "2026-12-05")])
        let fed = RehearsalReminderFeed.states(from: state, today: "2026-12-01", timeZone: try XCTUnwrap(TimeZone(identifier: "UTC")))
        XCTAssertEqual(fed.first?.kind, "other")
    }

    func testRestDayOnlyPassesAWeekday() {
        XCTAssertEqual(RehearsalReminderFeed.restDay(fromPath: 0), 0)
        XCTAssertEqual(RehearsalReminderFeed.restDay(fromPath: 6), 6)
        XCTAssertNil(RehearsalReminderFeed.restDay(fromPath: PathRestDay.none))
        XCTAssertNil(RehearsalReminderFeed.restDay(fromPath: nil))
        XCTAssertNil(RehearsalReminderFeed.restDay(fromPath: 9))
    }

    // MARK: - The words

    func testEveryKindAndMomentInEveryLanguageMatchesTheReviewedCopy() throws {
        let doc = try fixture("rehearsal-reminder-copy")
        let titles = try XCTUnwrap(doc["title"] as? [String: String])
        let bodies = try XCTUnwrap(doc["bodies"] as? [String: [String: [String: String]]])
        let rules = try XCTUnwrap(doc["rules"] as? [String: Any])
        let maxLength = try XCTUnwrap(rules["maxBodyLength"] as? Int)
        let copy = try XCTUnwrap(RehearsalReminderCopy.bundled)
        XCTAssertEqual(Set(bodies.keys), ["en", "fr", "es"])
        var checked = 0
        for (language, perKind) in bodies {
            XCTAssertEqual(copy.title(language: language), titles[language], language)
            XCTAssertTrue(try XCTUnwrap(titles[language]).contains(language == "en" ? "AI" : "IA"), "the tutor is labelled an AI: \(language)")
            XCTAssertEqual(Set(perKind.keys), Set(RehearsalEventKind.allCases.map(\.rawValue)), language)
            for (kind, moments) in perKind {
                for (moment, template) in moments {
                    let days = moment == "days" ? 5 : nil
                    let want = template.replacingOccurrences(of: "{days}", with: "5")
                    let got = try XCTUnwrap(copy.body(kind: kind, moment: moment, days: days, language: language), "\(language) \(kind) \(moment)")
                    XCTAssertEqual(got, want)
                    XCTAssertFalse(got.contains("!"), got)
                    XCTAssertFalse(got.contains("{"), got)
                    XCTAssertLessThanOrEqual(got.count, maxLength, got)
                    checked += 1
                }
            }
        }
        XCTAssertEqual(checked, 63)
    }

    func testAPlannedReminderIsWordedFromTheReviewedCopyAndNamesOnlyTheKind() throws {
        let copy = try XCTUnwrap(RehearsalReminderCopy.bundled)
        let state = try makeState([Spec(id: "a", kind: "housing", eventDate: "2026-12-06", counterpart: "Mrs Okafor the landlady")])
        let zone = try XCTUnwrap(TimeZone(identifier: "UTC"))
        let planned = try plan(today: "2026-12-01", restDay: nil, rehearsals: RehearsalReminderFeed.states(from: state, today: "2026-12-01", timeZone: zone))
        XCTAssertFalse(planned.isEmpty)
        for item in planned {
            for language in ["en", "fr", "es"] {
                let words = try XCTUnwrap(copy.text(for: item, language: language))
                XCTAssertFalse(words.body.contains("Okafor"))
                XCTAssertFalse(words.body.contains("thick"))
                XCTAssertFalse(words.body.contains("{"))
            }
        }
        // 5 days out, in French: the gender is right (the generic table's one slot says "Ton" for every kind).
        let fiveDays = try XCTUnwrap(planned.first { $0.params["days"] == "5" })
        let fr = try XCTUnwrap(copy.text(for: fiveDays, language: "fr"))
        XCTAssertTrue(fr.body.contains("dans 5 jours"), fr.body)
        XCTAssertEqual(fr.title, "Alphonso (tuteur IA)")
        let meeting = try makeState([Spec(id: "m", kind: "meeting", eventDate: "2026-12-04")])
        let frMeeting = try XCTUnwrap(plan(today: "2026-12-01", restDay: nil, rehearsals: RehearsalReminderFeed.states(from: meeting, today: "2026-12-01", timeZone: zone)).first)
        XCTAssertTrue(try XCTUnwrap(copy.text(for: frMeeting, language: "fr")).body.hasPrefix("Ta réunion"))
    }

    func testOnlyARehearsalNotificationUsesTheReminderCopy() throws {
        let copy = try XCTUnwrap(RehearsalReminderCopy.bundled)
        let streak = NotificationPolicy.PlannedNotification(
            id: "np-study-2026-12-01", type: .streak, fireAt: "2026-12-01T18:00", titleKey: "streak.title",
            bodyKey: "streak.body.noFreeze", params: ["streak": "5"], deepLink: "today")
        XCTAssertNil(copy.text(for: streak, language: "en"))
        // A moment the table does not know is nil, never an empty notification.
        XCTAssertNil(copy.body(kind: "interview", moment: "yesterday", days: nil, language: "en"))
        XCTAssertNil(copy.body(kind: "interview", moment: "days", days: nil, language: "en"))
        // An unknown language reads English.
        XCTAssertEqual(
            copy.body(kind: "interview", moment: "tomorrow", days: nil, language: "de"),
            copy.body(kind: "interview", moment: "tomorrow", days: nil, language: "en"))
    }

    // MARK: - Where a tap goes

    func testATapOpensThatRehearsalsPlanWhileItIsActive() throws {
        let state = try makeState([Spec(id: "a", eventDate: "2026-12-02"), Spec(id: "b", eventDate: "2026-12-09")])
        XCTAssertEqual(RehearsalReminderTap.resolve(id: "b", state: state), .plan(id: "b"), "not the nearest, and not the first")
        XCTAssertEqual(RehearsalReminderTap.resolve(id: "a", state: state), .plan(id: "a"))
    }

    func testAPlannedReminderCarriesItsRehearsalsId() throws {
        let r = NotificationPolicy.RehearsalState(id: "abc-123", kind: "interview", eventDate: "2026-12-03", allStagesDone: false, practisedToday: false)
        let planned = try plan(today: "2026-12-01", restDay: nil, rehearsals: [r])
        XCTAssertFalse(planned.isEmpty)
        XCTAssertEqual(Set(planned.compactMap(\.rehearsalID)), ["abc-123"])
        let other = NotificationPolicy.PlannedNotification(
            id: "np-study-2026-12-01", type: .practice, fireAt: "2026-12-01T18:00", titleKey: "practice.title",
            bodyKey: "practice.body.reviews", params: [:], deepLink: "practice")
        XCTAssertNil(other.rehearsalID)
    }

    // MARK: - The plan screen's card

    private func card(
        _ permission: ReminderPermission? = .notDetermined, prefs: NotificationPrefs? = NotificationPrefs(rehearsal: false),
        state: ReminderPromptState = ReminderPromptState(), at: Date = Date(timeIntervalSince1970: 1_800_000_000), inContext: Bool = true
    ) -> NotificationCardDecision {
        NotificationCardPolicy.decide(
            kind: .rehearsal, permission: permission, prefs: prefs, isPro: nil, state: state, now: at, inContext: inContext)
    }

    func testTheCardOffersTurnOnWhileTheSwitchIsOffOrThePermissionIsNotGranted() {
        XCTAssertEqual(card(.notDetermined), .turnOn)
        XCTAssertEqual(card(.granted), .turnOn, "granted at the system level is not opted in to a new kind")
        XCTAssertEqual(card(.notDetermined, prefs: NotificationPrefs(rehearsal: true)), .turnOn, "on, but never asked: the card asks")
    }

    func testTheCardHidesOnlyWhenTheSwitchIsOnAndThePermissionGranted() {
        XCTAssertEqual(card(.granted, prefs: NotificationPrefs(rehearsal: true)), .hidden)
    }

    func testADeniedPermissionOffersTheSystemSettingsAndNeverTheDialog() {
        XCTAssertEqual(card(.denied), .openSettings)
        XCTAssertEqual(card(.denied, prefs: NotificationPrefs(rehearsal: true)), .openSettings)
        XCTAssertFalse(NotificationCardPolicy.shouldRequestSystemDialog(permission: .denied))
    }

    func testUnknownPermissionOrPrefsNeverShowTheCardAndNeverReadAsDenied() {
        XCTAssertEqual(card(nil), .hidden)
        XCTAssertEqual(card(.granted, prefs: nil), .hidden)
        XCTAssertEqual(card(nil, prefs: nil), .hidden)
    }

    func testTheCardWaitsForItsMomentAndHonoursTheCoolDown() {
        XCTAssertEqual(card(inContext: false), .hidden)
        let now = Date(timeIntervalSince1970: 1_800_000_000)
        let once = ReminderPromptPolicy.afterNotNow(ReminderPromptState(), now: now)
        XCTAssertEqual(card(state: once, at: now.addingTimeInterval(86_400)), .hidden, "3 days apart")
        XCTAssertEqual(card(state: once, at: now.addingTimeInterval(4 * 86_400)), .turnOn)
        let twice = ReminderPromptPolicy.afterNotNow(once, now: now.addingTimeInterval(4 * 86_400))
        XCTAssertEqual(card(state: twice, at: now.addingTimeInterval(30 * 86_400)), .hidden, "at most 2 dismissals")
    }

    func testAcceptingTurnsOnOnlyTheRehearsalSwitch() {
        XCTAssertEqual(NotificationCardPolicy.patch(for: .rehearsal), NotificationPrefsPatch(rehearsal: true))
    }

    func testTheCardIsOfferedOnlyForADatedEventNotYetOver() {
        XCTAssertTrue(RehearsalReminderCard.isDue(eventDate: "2026-12-05", today: "2026-12-01"))
        XCTAssertTrue(RehearsalReminderCard.isDue(eventDate: "2026-12-01", today: "2026-12-01"))
        XCTAssertFalse(RehearsalReminderCard.isDue(eventDate: "2026-11-30", today: "2026-12-01"))
        XCTAssertFalse(RehearsalReminderCard.isDue(eventDate: nil, today: "2026-12-01"))
    }

    func testTheCardWordsNameTheKindAndLabelTheTutorAnAI() {
        let body = NotificationCardCopy.rehearsalBody(event: "interview")
        XCTAssertEqual(body, "Want a reminder about your interview? One a day at most, until it is over. Your tutor is an AI.")
        XCTAssertEqual(NotificationCardCopy.rehearsalBody(event: nil), NotificationCardCopy.rehearsalBody)
        XCTAssertEqual(NotificationCardCopy.accept(.rehearsal), "Remind me")
        XCTAssertFalse(body.contains("!"))
    }

    func testATapOnAClosedRehearsalOpensTheListNeverAnotherPlan() throws {
        let state = try makeState([Spec(id: "a", eventDate: "2026-12-02")])
        XCTAssertEqual(RehearsalReminderTap.resolve(id: "gone", state: state), .list)
        XCTAssertEqual(RehearsalReminderTap.resolve(id: nil, state: state), .list)
        XCTAssertEqual(RehearsalReminderTap.resolve(id: "", state: state), .list)
        let none = try makeState([])
        XCTAssertEqual(RehearsalReminderTap.resolve(id: "a", state: none), .list)
    }

    // MARK: - Hold decision

    private let anchor = Date(timeIntervalSince1970: 1_800_000_000)

    func testUnknownHoldsThePendingReminders() {
        // The feature check has not answered, or the rehearsals / the path have not loaded, or a read failed.
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: nil, known: false, lastKnown: anchor, now: anchor), .hold)
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: nil, known: true, lastKnown: anchor, now: anchor), .hold)
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: true, known: false, lastKnown: anchor, now: anchor), .hold)
    }

    func testOffIsKnownEmptyAndCancels() {
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: false, known: false, lastKnown: anchor, now: anchor), .cancel)
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: false, known: true, lastKnown: anchor, now: anchor), .cancel)
        // Off cancels at once, however fresh the last known moment.
    }

    func testAFailedReadNeverCancelsAValidReminderInsideTheBound() {
        let justBefore = anchor.addingTimeInterval(RehearsalReminderHold.maxHold - 1)
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: true, known: false, lastKnown: anchor, now: justBefore), .hold)
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: nil, known: false, lastKnown: anchor, now: justBefore), .hold)
    }

    func testTheHoldIsBounded() {
        let atBound = anchor.addingTimeInterval(RehearsalReminderHold.maxHold)
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: true, known: false, lastKnown: anchor, now: atBound), .cancel)
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: nil, known: false, lastKnown: anchor, now: atBound), .cancel)
    }

    func testKnownAndOnPlansEvenAfterALongGap() {
        let later = anchor.addingTimeInterval(RehearsalReminderHold.maxHold * 10)
        XCTAssertEqual(RehearsalReminderHold.decide(featureOn: true, known: true, lastKnown: anchor, now: later), .plan)
    }
}

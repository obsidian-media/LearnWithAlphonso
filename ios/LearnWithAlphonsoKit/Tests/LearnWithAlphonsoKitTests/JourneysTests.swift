import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import XCTest
@testable import LearnWithAlphonsoKit

/// Journeys (Rehearsals v4): the shared fixtures decode, the Pro rule (true / false / unknown), a failed read is never
/// "no journey", and the reviewed words stay free of the banned ones. The fixtures are byte-for-byte copies of the web's
/// (tests/fixtures/journey-*.json), guarded by src/lib/rehearsal-native-fixtures.test.ts.
final class JourneysTests: XCTestCase {
    // MARK: Fixture helpers

    private func fixtureData(_ name: String) throws -> Data {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
        return try Data(contentsOf: url)
    }

    private func json(_ name: String) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: fixtureData(name)) as? [String: Any])
    }

    private func apiBody(_ key: String) throws -> Data {
        let value = try XCTUnwrap(try json("journey-api")[key], "journey-api.json has no \(key)")
        return try JSONSerialization.data(withJSONObject: value)
    }

    private func state(_ key: String) throws -> JourneyState {
        try XCTUnwrap(JourneyDecoding.state(from: apiBody(key)), "\(key) did not decode")
    }

    private func journey(_ key: String) throws -> JourneyOut {
        try XCTUnwrap(state(key).journey, "\(key) has no journey")
    }

    private let stateKeys = [
        "none_available_only", "active_dated", "not_sure_yet", "compressed", "free_pro_false", "pro_null",
        "lapsed_step3_started", "complete", "other_course", "share_active", "journeys_off",
    ]

    // MARK: The contract

    func testDecodesEveryApiFixture() throws {
        for key in stateKeys {
            let decoded = try state(key)
            if let j = decoded.journey {
                XCTAssertFalse(j.steps.isEmpty, "\(key): a journey has steps")
                XCTAssertEqual(j.progress.total, j.steps.count, "\(key): the total is the step count")
                XCTAssertEqual(j.steps.map(\.position), Array(1...j.steps.count), "\(key): steps keep the server's order")
            }
        }
        // Every key of the fixture is covered above, or is one of the three that are not states.
        let all = Set(try json("journey-api").keys)
        XCTAssertEqual(all.subtracting(stateKeys), ["_about", "appConfig", "startStep", "errors"])
    }

    func testActiveDatedReadsTheServersValuesAsTheyAre() throws {
        let s = try state("active_dated")
        XCTAssertTrue(s.enabled)
        XCTAssertEqual(s.pro, true)
        let j = try XCTUnwrap(s.journey)
        XCTAssertEqual(j.templateId, "quebec-move")
        XCTAssertEqual(j.anchorDate, "2026-12-20")
        XCTAssertEqual(j.today, "2026-12-01")
        XCTAssertEqual(j.progress, JourneyProgress(done: 2, total: 6))
        XCTAssertEqual(j.steps.map(\.status), [.done, .done, .current, .later, .later, .later])
        XCTAssertEqual(j.steps[3].from, "2026-12-25", "the server's date, never recomputed")
        XCTAssertEqual(j.next.stepKey, "counter")
        XCTAssertEqual(j.nextStep?.key, "counter")
        XCTAssertEqual(j.nextStep?.rehearsalId, "00000000-0000-4000-8000-0000000000b3")
        XCTAssertNil(j.step(key: "nope"))
        XCTAssertNil(j.step(key: nil))
        XCTAssertEqual(j.steps[5].kind, "lesson")
        XCTAssertEqual(j.steps[5].lessons, JourneyStepLessons(done: 1, total: 3, nextLessonId: "fra1p1l3"))
        XCTAssertEqual(j.steps[3].preview?.phrases.count, 3)
        XCTAssertEqual(j.helpsWith["fra2p19u1"], ["First day at work", "Small talk with colleagues"])
        XCTAssertEqual(j.situations.count, 3)
        XCTAssertNil(j.share)
    }

    func testNotSureYetHasNoDateAndStillHasAStepOrder() throws {
        let j = try journey("not_sure_yet")
        XCTAssertNil(j.anchorDate)
        XCTAssertNil(j.steps[0].from)
        XCTAssertNil(j.steps[0].around)
        XCTAssertEqual(j.next.state, "due")
        XCTAssertEqual(j.next.stepKey, "place")
    }

    func testCompleteHasNoNextStepAndASkippedOneStaysSkipped() throws {
        let j = try journey("complete")
        XCTAssertEqual(j.next.state, "complete")
        XCTAssertNil(j.next.stepKey)
        XCTAssertNil(j.nextStep, "complete names no step, and none is picked for it")
        XCTAssertEqual(j.steps[3].status, .skipped)
        XCTAssertEqual(j.steps.filter { $0.status == .done }.count, 5)
    }

    func testNoneAvailableOnlyHasOffersAndNoJourney() throws {
        let s = try state("none_available_only")
        XCTAssertNil(s.journey)
        XCTAssertEqual(s.pro, false)
        XCTAssertEqual(s.available.map(\.id), ["quebec-move"])
        XCTAssertEqual(s.available.first?.firstStepFree, true)
        XCTAssertEqual(s.available.first?.steps, 6)
        XCTAssertEqual(s.available.first?.variety, "fr-CA")
    }

    func testOtherCourseNamesTheJourneyOfAnotherCourse() throws {
        let s = try state("other_course")
        XCTAssertEqual(s.otherCourseJourney, JourneyOtherCourse(course: "fr", title: "Moving to Qu\u{00E9}bec"))
        XCTAssertNil(try state("active_dated").otherCourseJourney)
    }

    func testAShareIsReadWithoutAnyToken() throws {
        let share = try XCTUnwrap(try journey("share_active").share)
        XCTAssertEqual(share.label, "Mum")
        XCTAssertEqual(share.include, JourneyShare.Include(stages: true, phrases: true, dates: false))
        XCTAssertEqual(share.expiresAt, "2026-12-30T10:00:00Z")
        let raw = String(decoding: try apiBody("share_active"), as: UTF8.self)
        XCTAssertFalse(raw.lowercased().contains("token"), "the state never carries a share token")
    }

    func testJourneysOffIsEnabledFalseWithNothingAndUnknownPro() throws {
        let s = try state("journeys_off")
        XCTAssertFalse(s.enabled)
        XCTAssertNil(s.pro)
        XCTAssertNil(s.journey)
        XCTAssertEqual(s.available, [])
    }

    func testUnknownKeysAreIgnored() throws {
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: try apiBody("active_dated")) as? [String: Any])
        object["somethingNew"] = ["a": 1]
        var journeyObject = try XCTUnwrap(object["journey"] as? [String: Any])
        journeyObject["alsoNew"] = true
        var steps = try XCTUnwrap(journeyObject["steps"] as? [[String: Any]])
        steps[0]["stepNew"] = "x"
        journeyObject["steps"] = steps
        object["journey"] = journeyObject
        let data = try JSONSerialization.data(withJSONObject: object)
        XCTAssertEqual(JourneyDecoding.state(from: data), try state("active_dated"))
    }

    func testAnUnknownStatusIsNeitherDoneNorCurrent() throws {
        XCTAssertEqual(JourneyStepStatus(wire: "paused"), .unknown("paused"))
        XCTAssertNotEqual(JourneyStepStatus(wire: "paused"), .done)
        XCTAssertNotEqual(JourneyStepStatus(wire: "paused"), .current)
    }

    func testAppConfigFeature() throws {
        let data = try JSONSerialization.data(withJSONObject: try XCTUnwrap(try json("journey-api")["appConfig"]))
        XCTAssertTrue(JourneyDecoding.journeysEnabled(inAppConfig: data))
        XCTAssertFalse(JourneyDecoding.journeysEnabled(inAppConfig: Data("{\"features\":{\"journeys\":false}}".utf8)))
        XCTAssertFalse(JourneyDecoding.journeysEnabled(inAppConfig: Data("{\"features\":{}}".utf8)))
        XCTAssertFalse(JourneyDecoding.journeysEnabled(inAppConfig: Data("nope".utf8)))
    }

    // MARK: Pro: true, false or unknown

    func testProNullShowsNoChipNoLockStartEnabled() throws {
        let s = try state("pro_null")
        XCTAssertNil(s.pro, "null is unknown, not false")
        let j = try XCTUnwrap(s.journey)
        XCTAssertFalse(JourneyAccess.showChips(pro: s.pro))
        for step in j.steps {
            XCTAssertEqual(JourneyAccess.resolve(pro: s.pro, step: step), .open, "\(step.key): no chip, no lock")
        }
    }

    func testProFalseLocksStepsAfterFirst() throws {
        let s = try state("free_pro_false")
        XCTAssertEqual(s.pro, false)
        let j = try XCTUnwrap(s.journey)
        XCTAssertTrue(JourneyAccess.showChips(pro: s.pro))
        XCTAssertEqual(JourneyAccess.resolve(pro: s.pro, step: j.steps[0]), .free)
        for step in j.steps.dropFirst() {
            XCTAssertEqual(JourneyAccess.resolve(pro: s.pro, step: step), .locked, "\(step.key) needs Pro")
        }
    }

    func testProTrueLocksNothingEvenWhenTheStepsSayPro() throws {
        // A stale per-step `pro` must not lock a learner the server says is Pro.
        let j = try journey("free_pro_false")
        for step in j.steps {
            XCTAssertEqual(JourneyAccess.resolve(pro: true, step: step), .open)
        }
        XCTAssertFalse(JourneyAccess.showChips(pro: true))
    }

    func testLapsedLearnerKeepsTheOpenedStepAndLocksTheRest() throws {
        let s = try state("lapsed_step3_started")
        let j = try XCTUnwrap(s.journey)
        XCTAssertEqual(s.pro, false)
        XCTAssertEqual(j.steps.map { JourneyAccess.resolve(pro: s.pro, step: $0) },
                       [.open, .open, .open, .locked, .locked, .locked])
    }

    func testAnAccessWordThisBuildDoesNotKnowIsOpen() throws {
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: try apiBody("free_pro_false")) as? [String: Any])
        var journeyObject = try XCTUnwrap(object["journey"] as? [String: Any])
        var steps = try XCTUnwrap(journeyObject["steps"] as? [[String: Any]])
        steps[1]["access"] = "vip"
        journeyObject["steps"] = steps
        object["journey"] = journeyObject
        let decoded = try XCTUnwrap(JourneyDecoding.state(from: JSONSerialization.data(withJSONObject: object)))
        XCTAssertEqual(JourneyAccess.resolve(pro: false, step: try XCTUnwrap(decoded.journey).steps[1]), .open)
    }

    func testAWrongTypedProReadsAsUnknownNeverFree() throws {
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: try apiBody("pro_null")) as? [String: Any])
        object["pro"] = "yes"
        let decoded = try XCTUnwrap(JourneyDecoding.state(from: JSONSerialization.data(withJSONObject: object)))
        XCTAssertNil(decoded.pro)
        object.removeValue(forKey: "pro")
        XCTAssertNil(try XCTUnwrap(JourneyDecoding.state(from: JSONSerialization.data(withJSONObject: object))).pro)
    }

    func testResolveProTheServerWinsAndTheStoreCountsOnlyWhenItSaysPro() {
        XCTAssertEqual(JourneyAccess.resolvePro(serverPro: true, storeIsPro: false), true)
        XCTAssertEqual(JourneyAccess.resolvePro(serverPro: false, storeIsPro: true), false)
        XCTAssertNil(JourneyAccess.resolvePro(serverPro: nil, storeIsPro: false), "a store that says no is not trusted")
        XCTAssertNil(JourneyAccess.resolvePro(serverPro: nil, storeIsPro: nil))
        XCTAssertEqual(JourneyAccess.resolvePro(serverPro: nil, storeIsPro: true), true)
        XCTAssertNil(JourneyAccess.resolvePro(serverPro: false, storeIsPro: nil, justPaid: true), "just paid: a false is stale")
        XCTAssertEqual(JourneyAccess.resolvePro(serverPro: true, storeIsPro: nil, justPaid: true), true)
    }

    // MARK: A failed read is not "no journey"

    func testErrorIsNotNoJourney() async throws {
        // The server's retry answer has no `journey` key; a body with no journey key never decodes into a state.
        XCTAssertNil(JourneyDecoding.state(from: Data("{\"error\":\"retry\"}".utf8)))
        XCTAssertNil(JourneyDecoding.state(from: Data("{\"enabled\":true,\"pro\":true,\"available\":[]}".utf8)),
                     "no journey key is not journey: null")
        XCTAssertNil(JourneyDecoding.state(from: Data("<html>502</html>".utf8)))
        XCTAssertNotNil(JourneyDecoding.state(from: Data("{\"enabled\":true,\"pro\":true,\"available\":[],\"journey\":null}".utf8)))

        let failing = JourneyClient(baseURL: URL(string: "https://example.test")!, accessToken: { "t" },
                                    requester: { _ in throw URLError(.notConnectedToInternet) })
        switch await failing.state(course: "fr") {
        case .failure(let e): XCTAssertEqual(e, .failed)
        case .success: XCTFail("a network failure must not read as a state")
        }

        let retrying = JourneyClient(baseURL: URL(string: "https://example.test")!, accessToken: { "t" },
                                     requester: { _ in (Data("{\"error\":\"retry\"}".utf8), httpResponse(503)) })
        switch await retrying.state(course: "fr") {
        case .failure(let e): XCTAssertEqual(e, .retry)
        case .success: XCTFail("a 503 must not read as a state")
        }

        let garbled = JourneyClient(baseURL: URL(string: "https://example.test")!, accessToken: { "t" },
                                    requester: { _ in (Data("{\"error\":\"retry\"}".utf8), httpResponse(200)) })
        switch await garbled.state(course: "fr") {
        case .failure(let e): XCTAssertEqual(e, .failed)
        case .success: XCTFail("a 200 without a journey key must not read as a state")
        }
    }

    func testAMalformedJourneyIsAFailureNotNoJourney() throws {
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: try apiBody("active_dated")) as? [String: Any])
        var journeyObject = try XCTUnwrap(object["journey"] as? [String: Any])
        journeyObject.removeValue(forKey: "steps")
        object["journey"] = journeyObject
        let data = try JSONSerialization.data(withJSONObject: object)
        XCTAssertNil(JourneyDecoding.state(from: data))
    }

    func testTheClientAsksForTheCourseWithABearerToken() async throws {
        let seen = RequestBox()
        let body = try apiBody("active_dated")
        let client = JourneyClient(baseURL: URL(string: "https://example.test")!, accessToken: { "tok" },
                                   requester: { request in
                                       seen.set(request)
                                       return (body, httpResponse(200))
                                   })
        let result = await client.state(course: "fr")
        guard case .success(let s) = result else { return XCTFail("expected a state") }
        XCTAssertNotNil(s.journey)
        let request = try XCTUnwrap(seen.value)
        XCTAssertEqual(request.httpMethod, "GET")
        XCTAssertEqual(request.url?.path, "/api/journey")
        XCTAssertEqual(request.url?.query, "course=fr")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer tok")
    }

    func testEveryErrorFixtureMapsToItsMeaning() throws {
        let rows = try XCTUnwrap(try json("journey-api")["errors"] as? [[String: Any]])
        XCTAssertFalse(rows.isEmpty)
        for row in rows {
            let status = try XCTUnwrap(row["status"] as? Int)
            let body = try XCTUnwrap(row["body"] as? [String: Any])
            let means = try XCTUnwrap(row["means"] as? String)
            let mapped = JourneyError.from(status: status, code: body["error"] as? String, reason: body["reason"] as? String)
            let expected = try XCTUnwrap(JourneyError(rawValue: means), "unknown meaning \(means)")
            XCTAssertEqual(mapped, expected, "\(status) \(body)")
        }
    }

    func testUnreadableStatusesAreFailedNeverNothing() {
        XCTAssertEqual(JourneyError.from(status: 500, code: nil, reason: nil), .failed)
        XCTAssertEqual(JourneyError.from(status: 402, code: "paywall", reason: nil), .paywallJourneyPro)
        XCTAssertEqual(JourneyError.from(status: 401, code: nil, reason: nil), .failed)
    }

    // MARK: Requests

    func testRequestBodiesCarryTheIdsTheyWereGiven() {
        let started = JourneyRequests.start(templateId: "quebec-move", anchorDate: nil)
        XCTAssertEqual(started["action"] as? String, "start")
        XCTAssertEqual(started["templateId"] as? String, "quebec-move")
        XCTAssertTrue(started["anchorDate"] is NSNull, "not sure yet is a null, never an invented date")
        XCTAssertEqual(JourneyRequests.start(templateId: "x", anchorDate: "2027-01-02")["anchorDate"] as? String, "2027-01-02")
        XCTAssertEqual(JourneyRequests.setDate(id: "j", anchorDate: "2027-02-03")["action"] as? String, "set_date")
        let step = JourneyRequests.startStep(id: "j", stepKey: "bank")
        XCTAssertEqual(step["stepKey"] as? String, "bank")
        XCTAssertEqual(step["id"] as? String, "j")
        XCTAssertEqual(JourneyRequests.skip(id: "j", stepKey: "bank")["action"] as? String, "skip")
        XCTAssertEqual(JourneyRequests.unskip(id: "j", stepKey: "bank")["action"] as? String, "unskip")
        XCTAssertEqual(JourneyRequests.end(id: "j")["action"] as? String, "end")
        XCTAssertEqual(JourneyRequests.delete(id: "j")["action"] as? String, "delete")
    }

    // MARK: The rehearsal's journey field

    func testRehearsalDecodesJourneyField() throws {
        let started = try XCTUnwrap(try json("journey-api")["startStep"])
        let data = try JSONSerialization.data(withJSONObject: started)
        let made = try XCTUnwrap(JourneyDecoding.rehearsal(from: data))
        let tag = try XCTUnwrap(made.journey)
        XCTAssertEqual(tag.id, "00000000-0000-4000-8000-0000000000a1")
        XCTAssertEqual(tag.stepKey, "place")
        XCTAssertEqual(tag.position, 1)
        XCTAssertEqual(tag.total, 6)
        XCTAssertEqual(tag.title, "Moving to Québec")
        XCTAssertNil(tag.defaultVoice, "null is no default voice")

        // A default voice, and a build that sees an older answer without the field at all.
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        var rehearsal = try XCTUnwrap(object["rehearsal"] as? [String: Any])
        var journeyObject = try XCTUnwrap(rehearsal["journey"] as? [String: Any])
        journeyObject["defaultVoice"] = "voice-fr-ca-1"
        rehearsal["journey"] = journeyObject
        object["rehearsal"] = rehearsal
        let withVoice = try XCTUnwrap(JourneyDecoding.rehearsal(from: JSONSerialization.data(withJSONObject: object)))
        XCTAssertEqual(withVoice.journey?.defaultVoice, "voice-fr-ca-1")

        rehearsal.removeValue(forKey: "journey")
        object["rehearsal"] = rehearsal
        XCTAssertNil(try XCTUnwrap(JourneyDecoding.rehearsal(from: JSONSerialization.data(withJSONObject: object))).journey)
    }

    func testOrdinaryRehearsalsStillDecodeWithNoJourney() throws {
        let object = try json("rehearsal-api")
        let stateValue = try XCTUnwrap(object["state"])
        let state = try XCTUnwrap(RehearsalDecoding.state(from: JSONSerialization.data(withJSONObject: stateValue)))
        XCTAssertFalse(state.actives.isEmpty)
        for entry in state.actives { XCTAssertNil(entry.rehearsal.journey, "an ordinary rehearsal carries no journey") }
    }

    // MARK: The shared plan and step cases (the app shows the server's values; it plans nothing)

    func testPlanCasesAreWellFormedServerExpectations() throws {
        let cases = try XCTUnwrap(try json("journey-plan-cases")["cases"] as? [[String: Any]])
        XCTAssertFalse(cases.isEmpty)
        for row in cases {
            let name = try XCTUnwrap(row["name"] as? String)
            let expected = try XCTUnwrap(row["expected"] as? [String: Any], name)
            XCTAssertTrue(expected["compressed"] is Bool, "\(name): compressed")
            let steps = try XCTUnwrap(expected["steps"] as? [[String: Any]], name)
            let input = try XCTUnwrap(row["input"] as? [String: Any], name)
            let inputSteps = try XCTUnwrap(input["steps"] as? [[String: Any]], name)
            XCTAssertEqual(steps.count, inputSteps.count, "\(name): one expected row per step")
            for step in steps {
                for field in ["around", "from", "eventDate"] {
                    if let day = step[field] as? String { XCTAssertTrue(isDay(day), "\(name): \(field) \(day)") }
                }
            }
        }
    }

    func testStepCasesAreWellFormedServerExpectations() throws {
        let cases = try XCTUnwrap(try json("journey-step-cases")["cases"] as? [[String: Any]])
        XCTAssertFalse(cases.isEmpty)
        let known: Set<String> = ["notStarted", "inProgress", "done"]
        for row in cases {
            let name = try XCTUnwrap(row["name"] as? String)
            XCTAssertTrue(known.contains(try XCTUnwrap(row["expected"] as? String, name)), "\(name)")
        }
    }

    func testTheDatesTheApiFixtureShowAreDaysNotInstants() throws {
        for key in stateKeys {
            guard let j = try state(key).journey else { continue }
            for day in [j.anchorDate, j.today].compactMap({ $0 }) { XCTAssertTrue(isDay(day), "\(key): \(day)") }
            for step in j.steps {
                for day in [step.around, step.from].compactMap({ $0 }) { XCTAssertTrue(isDay(day), "\(key) \(step.key): \(day)") }
            }
        }
    }

    private func isDay(_ s: String) -> Bool {
        s.count == 10 && s.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil
    }

    // MARK: The words

    func testCopyContainsNoBannedWords() throws {
        let copy = try XCTUnwrap(JourneyCopy(json: fixtureData("journey-copy")))
        XCTAssertGreaterThan(copy.table.count, 80)
        // The two lines that PROMISE there are no scores may use the word.
        let mayNameScores: Set<String> = ["home_footer_no_scores", "share_never_included"]
        let banned: [(String, String)] = [
            ("Rest day", #"rest day"#), ("late", #"\blate\b"#), ("behind", #"\bbehind\b"#), ("ready", #"\bready\b"#),
            ("score", #"\bscores?\b"#), ("percent", #"%|\bpercent\b"#), ("streak", #"\bstreaks?\b"#),
            ("countdown", #"\bcountdown\b|\bhurry\b|\blimited\b"#), ("em dash", "\u{2014}"), ("en dash", "\u{2013}"),
        ]
        for (key, text) in copy.table {
            XCTAssertEqual(text, text.trimmingCharacters(in: .whitespacesAndNewlines), "\(key) is trimmed")
            XCTAssertFalse(text.isEmpty, key)
            for (name, pattern) in banned {
                if name == "score", mayNameScores.contains(key) { continue }
                XCTAssertNil(text.range(of: pattern, options: [.regularExpression, .caseInsensitive]), "\(key) contains \(name)")
            }
        }
        for key in mayNameScores { XCTAssertNotNil(copy.table[key]?.range(of: "scores")) }
    }

    func testTheBundledCopyIsTheFixtureAndFillsSlots() throws {
        let bundled = try XCTUnwrap(JourneyCopy.bundled, "journey-copy.json must ship as a Kit resource")
        let fixture = try XCTUnwrap(JourneyCopy(json: fixtureData("journey-copy")))
        XCTAssertEqual(bundled, fixture)
        XCTAssertEqual(bundled.text("home_nothing_due"), "Nothing due today")
        XCTAssertEqual(bundled.text("card_title", ["title": "Moving to Québec", "done": "2", "total": "6"]),
                       "Your journey: Moving to Québec, 2 of 6 steps")
        XCTAssertNil(bundled.text("no_such_key"))
    }
}

private func httpResponse(_ status: Int) -> HTTPURLResponse {
    HTTPURLResponse(url: URL(string: "https://example.test")!, statusCode: status, httpVersion: nil, headerFields: nil)!
}

/// Holds the last request a stubbed requester saw (the requester closure is `@Sendable`).
private final class RequestBox: @unchecked Sendable {
    private let lock = NSLock()
    private var request: URLRequest?
    func set(_ r: URLRequest) { lock.lock(); request = r; lock.unlock() }
    var value: URLRequest? { lock.lock(); defer { lock.unlock() }; return request }
}

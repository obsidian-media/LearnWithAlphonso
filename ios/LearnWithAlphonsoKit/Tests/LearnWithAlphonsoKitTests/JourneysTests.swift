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
            let raw = try XCTUnwrap(JSONSerialization.jsonObject(with: try apiBody(key)) as? [String: Any])
            XCTAssertEqual(decoded.enabled, raw["enabled"] as? Bool, "\(key): enabled")
            XCTAssertEqual(decoded.pro, raw["pro"] as? Bool, "\(key): pro (null stays nil)")
            let rawOther = raw["otherCourseJourney"] as? [String: Any]
            XCTAssertEqual(decoded.otherCourseJourney?.course, rawOther?["course"] as? String, "\(key): other course")
            XCTAssertEqual(decoded.otherCourseJourney?.title, rawOther?["title"] as? String, "\(key): other title")
            let rawOffers = try XCTUnwrap(raw["available"] as? [[String: Any]])
            XCTAssertEqual(decoded.available.map(\.id), rawOffers.map { $0["id"] as? String ?? "" }, "\(key): offers")
            XCTAssertEqual(decoded.available.map(\.title), rawOffers.map { $0["title"] as? String ?? "" }, "\(key): offer titles")
            XCTAssertEqual(decoded.available.map(\.steps), rawOffers.map { $0["steps"] as? Int ?? -1 }, "\(key): offer steps")
            XCTAssertEqual(decoded.available.map(\.firstStepFree), rawOffers.map { $0["firstStepFree"] as? Bool }, "\(key): firstStepFree")
            XCTAssertEqual(decoded.available.map(\.dateLabel), rawOffers.map { $0["dateLabel"] as? String ?? "" }, "\(key): offer dateLabel")
            XCTAssertEqual(decoded.available.map(\.draft), rawOffers.map { $0["draft"] as? Bool ?? false }, "\(key): offer draft")
            guard let j = decoded.journey else {
                XCTAssertTrue(raw["journey"] is NSNull, "\(key): no journey means journey: null")
                continue
            }
            let rj = try XCTUnwrap(raw["journey"] as? [String: Any])
            XCTAssertEqual(j.id, rj["id"] as? String, "\(key): id")
            XCTAssertEqual(j.templateId, rj["templateId"] as? String, "\(key): templateId")
            XCTAssertEqual(j.course, rj["course"] as? String, "\(key): course")
            XCTAssertEqual(j.title, rj["title"] as? String, "\(key): title")
            XCTAssertEqual(j.variety, rj["variety"] as? String, "\(key): variety")
            XCTAssertEqual(j.dateLabel, rj["dateLabel"] as? String, "\(key): dateLabel")
            XCTAssertEqual(j.anchorDate, rj["anchorDate"] as? String, "\(key): anchorDate")
            XCTAssertEqual(j.today, rj["today"] as? String, "\(key): today")
            XCTAssertEqual(j.compressed, rj["compressed"] as? Bool, "\(key): compressed")
            XCTAssertEqual(j.draft, rj["draft"] as? Bool, "\(key): draft")
            let rp = rj["progress"] as? [String: Any]
            XCTAssertEqual(j.progress.done, rp?["done"] as? Int, "\(key): progress done")
            XCTAssertEqual(j.progress.total, rp?["total"] as? Int, "\(key): progress total")
            let rn = rj["next"] as? [String: Any]
            XCTAssertEqual(j.next.stepKey, rn?["stepKey"] as? String, "\(key): next key")
            XCTAssertEqual(j.next.state, rn?["state"] as? String, "\(key): next state")
            XCTAssertEqual(j.helpsWith, rj["helpsWith"] as? [String: [String]], "\(key): helpsWith")
            let rsit = try XCTUnwrap(rj["situations"] as? [[String: Any]])
            XCTAssertEqual(j.situations.map(\.stepKey), rsit.map { $0["stepKey"] as? String ?? "" }, "\(key): situation keys")
            XCTAssertEqual(j.situations.map(\.title), rsit.map { $0["title"] as? String ?? "" }, "\(key): situation titles")
            XCTAssertEqual(j.situations.map(\.from), rsit.map { $0["from"] as? String }, "\(key): situation from")
            XCTAssertEqual(j.situations.map(\.helpsUnits), rsit.map { $0["helpsUnits"] as? [String] ?? [] }, "\(key): situation units")
            XCTAssertEqual(j.share?.label, (rj["share"] as? [String: Any])?["label"] as? String, "\(key): share label")
            let rsteps = try XCTUnwrap(rj["steps"] as? [[String: Any]])
            XCTAssertEqual(j.steps.count, rsteps.count, "\(key): steps")
            XCTAssertEqual(j.progress.total, j.steps.count, "\(key): the total is the step count")
            for (step, rs) in zip(j.steps, rsteps) {
                let at = "\(key) \(step.key)"
                XCTAssertEqual(step.key, rs["key"] as? String, at)
                XCTAssertEqual(step.position, rs["position"] as? Int, "\(at): position")
                XCTAssertEqual(step.title, rs["title"] as? String, "\(at): title")
                XCTAssertEqual(step.kind, rs["kind"] as? String, "\(at): kind")
                XCTAssertEqual(step.statusWire, rs["status"] as? String, "\(at): status")
                XCTAssertEqual(step.stagesDone, rs["stagesDone"] as? Int, "\(at): stagesDone")
                XCTAssertEqual(step.stagesTotal, rs["stagesTotal"] as? Int, "\(at): stagesTotal")
                XCTAssertEqual(step.around, rs["around"] as? String, "\(at): around")
                XCTAssertEqual(step.from, rs["from"] as? String, "\(at): from")
                XCTAssertEqual(step.due, rs["due"] as? Bool, "\(at): due")
                XCTAssertEqual(step.accessWire, rs["access"] as? String, "\(at): access")
                XCTAssertEqual(step.rehearsalId, rs["rehearsalId"] as? String, "\(at): rehearsalId")
                XCTAssertEqual(step.eventKind, rs["eventKind"] as? String, "\(at): eventKind")
                let rl = rs["lessons"] as? [String: Any]
                XCTAssertEqual(step.lessons?.done, rl?["done"] as? Int, "\(at): lessons done")
                XCTAssertEqual(step.lessons?.total, rl?["total"] as? Int, "\(at): lessons total")
                XCTAssertEqual(step.lessons?.nextLessonId, rl?["nextLessonId"] as? String, "\(at): next lesson")
                let rv = rs["preview"] as? [String: Any]
                XCTAssertEqual(step.preview?.note, rv?["note"] as? String, "\(at): preview note")
                XCTAssertEqual(step.preview?.counterpart, rv?["counterpart"] as? String, "\(at): preview counterpart")
                XCTAssertEqual(step.preview?.phrases.map(\.text), (rv?["phrases"] as? [[String: Any]])?.map { $0["text"] as? String ?? "" }, "\(at): phrases")
                XCTAssertEqual(step.preview?.stageGoals, rv?["stageGoals"] as? [String], "\(at): stage goals")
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

    func testAWrongTypedProReadsAsUnknownNeverFree() throws {
        // Start from a state whose steps are marked Pro, so a wrong-typed `pro` read as false would visibly lock them.
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: try apiBody("free_pro_false")) as? [String: Any])
        let wrong: [Any] = ["false", "true", "yes", 0, 1, [Any](), NSNull()]
        for value in wrong {
            object["pro"] = value
            let data = try JSONSerialization.data(withJSONObject: object)
            let decoded = try XCTUnwrap(JourneyDecoding.state(from: data), "\(value)")
            XCTAssertNil(decoded.pro, "pro: \(value) is unknown, not a Pro state")
        }
        object.removeValue(forKey: "pro")
        let missing = try JSONSerialization.data(withJSONObject: object)
        XCTAssertNil(try XCTUnwrap(JourneyDecoding.state(from: missing)).pro)
        object["pro"] = false
        let real = try JSONSerialization.data(withJSONObject: object)
        XCTAssertEqual(try XCTUnwrap(JourneyDecoding.state(from: real)).pro, false)
    }

    func testProNullWithStepsMarkedProOrFreeShowsNoChipAndNoLock() throws {
        // The shared pro_null fixture has only "open" steps, so on its own it cannot tell a lock from no lock. Feed the
        // unknown Pro state steps the server MARKED free and pro and require them to show as open all the same.
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: try apiBody("pro_null")) as? [String: Any])
        var journeyObject = try XCTUnwrap(object["journey"] as? [String: Any])
        var steps = try XCTUnwrap(journeyObject["steps"] as? [[String: Any]])
        steps[0]["access"] = "free"
        for index in 1..<steps.count { steps[index]["access"] = "pro" }
        journeyObject["steps"] = steps
        object["journey"] = journeyObject
        let data = try JSONSerialization.data(withJSONObject: object)
        let s = try XCTUnwrap(JourneyDecoding.state(from: data))
        XCTAssertNil(s.pro)
        let j = try XCTUnwrap(s.journey)
        XCTAssertEqual(j.steps.map(\.accessWire), ["free", "pro", "pro", "pro", "pro", "pro"])
        XCTAssertFalse(JourneyAccess.showChips(pro: s.pro))
        for step in j.steps {
            XCTAssertEqual(JourneyAccess.resolve(pro: s.pro, step: step), .open, "\(step.key): unknown Pro marks nothing")
        }
        // The same steps with Pro known to be false do lock, so the check above is not vacuous.
        XCTAssertEqual(JourneyAccess.resolve(pro: false, step: j.steps[0]), .free)
        XCTAssertEqual(JourneyAccess.resolve(pro: false, step: j.steps[1]), .locked)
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

    // MARK: Strict decoding, like the web's parseJourneyState

    /// The `active_dated` body with `change` applied to the root, the journey or its first step.
    private func mutated(_ level: String, _ change: (inout [String: Any]) -> Void) throws -> Data {
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: try apiBody("active_dated")) as? [String: Any])
        var journeyObject = try XCTUnwrap(object["journey"] as? [String: Any])
        var steps = try XCTUnwrap(journeyObject["steps"] as? [[String: Any]])
        var offers = try XCTUnwrap(object["available"] as? [[String: Any]])
        if level == "step" { change(&steps[0]) }
        if level == "offer" { change(&offers[0]) }
        journeyObject["steps"] = steps
        if level == "journey" { change(&journeyObject) }
        object["journey"] = journeyObject
        object["available"] = offers
        if level == "root" { change(&object) }
        return try JSONSerialization.data(withJSONObject: object)
    }

    func testTheUnmutatedBodyDecodes() throws {
        XCTAssertNotNil(JourneyDecoding.state(from: try mutated("root") { _ in }))
    }

    func testAMalformedJourneyIsAFailureNotNoJourney() throws {
        XCTAssertNil(JourneyDecoding.state(from: try mutated("journey") { $0.removeValue(forKey: "steps") }))
        XCTAssertNil(JourneyDecoding.state(from: try mutated("root") { $0["journey"] = "oops" }))
    }

    func testABadStepFailsTheWholeState() throws {
        for key in ["key", "title", "position", "kind", "status", "access", "stagesDone", "stagesTotal", "due", "rehearsalId", "preview", "lessons"] {
            XCTAssertNil(JourneyDecoding.state(from: try mutated("step") { $0.removeValue(forKey: key) }), "a step with no \(key)")
        }
        XCTAssertNil(JourneyDecoding.state(from: try mutated("step") { $0["status"] = "paused" }), "a status outside the contract")
        XCTAssertNil(JourneyDecoding.state(from: try mutated("step") { $0["access"] = "vip" }), "an access word outside the contract")
        XCTAssertNil(JourneyDecoding.state(from: try mutated("step") { $0["kind"] = "quiz" }), "a kind outside the contract")
        XCTAssertNil(JourneyDecoding.state(from: try mutated("step") { $0["stagesDone"] = "2" }), "stagesDone is a number")
        XCTAssertNil(JourneyDecoding.state(from: try mutated("step") { $0["due"] = "yes" }), "due is a boolean")
        XCTAssertNil(JourneyDecoding.state(from: try mutated("step") { $0["rehearsalId"] = 7 }), "rehearsalId is a string or null")
    }

    func testABadAvailableItemFailsTheWholeStateInsteadOfBeingDropped() throws {
        for key in ["id", "title", "blurb", "steps", "dateLabel", "firstStepFree", "draft"] {
            XCTAssertNil(JourneyDecoding.state(from: try mutated("offer") { $0.removeValue(forKey: key) }), "an offer with no \(key)")
        }
        XCTAssertNil(JourneyDecoding.state(from: try mutated("offer") { $0["steps"] = "six" }))
        XCTAssertNil(JourneyDecoding.state(from: try mutated("root") { $0["available"] = "none" }))
    }

    func testABadJourneyFieldFailsTheState() throws {
        for key in ["id", "templateId", "course", "title", "dateLabel", "anchorDate", "today", "compressed", "progress", "next", "situations", "helpsWith", "share", "draft"] {
            XCTAssertNil(JourneyDecoding.state(from: try mutated("journey") { $0.removeValue(forKey: key) }), "a journey with no \(key)")
        }
    }

    func testFirstStepFreeNullIsNotFalse() throws {
        let data = try mutated("offer") { $0["firstStepFree"] = NSNull() }
        let s = try XCTUnwrap(JourneyDecoding.state(from: data))
        XCTAssertNil(s.available[0].firstStepFree, "null is unknown")
        XCTAssertNotEqual(s.available[0].firstStepFree, false)
        let yes = try XCTUnwrap(JourneyDecoding.state(from: try mutated("offer") { $0["firstStepFree"] = true }))
        XCTAssertEqual(yes.available[0].firstStepFree, true)
        let no = try XCTUnwrap(JourneyDecoding.state(from: try mutated("offer") { $0["firstStepFree"] = false }))
        XCTAssertEqual(no.available[0].firstStepFree, false)
        XCTAssertNil(JourneyDecoding.state(from: try mutated("offer") { $0["firstStepFree"] = "true" }))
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

    func testFallbacksMatchTheWebClient() {
        XCTAssertEqual(JourneyError.from(status: 500, code: nil, reason: nil), .failed)
        XCTAssertEqual(JourneyError.from(status: 402, code: "paywall", reason: nil), .paywallJourneyPro)
        XCTAssertEqual(JourneyError.from(status: 402, code: "paywall", reason: "something_new"), .paywallJourneyPro,
                       "a 402 reason this build does not know reads as the Pro paywall")
        XCTAssertEqual(JourneyError.from(status: 402, code: nil, reason: "journey_free_used"), .paywallJourneyFreeUsed)
        XCTAssertEqual(JourneyError.from(status: 404, code: "something_new", reason: nil), .notFound)
        XCTAssertEqual(JourneyError.from(status: 404, code: nil, reason: nil), .notFound)
        XCTAssertEqual(JourneyError.from(status: 400, code: "something_new", reason: nil), .invalid)
        XCTAssertEqual(JourneyError.from(status: 409, code: "something_new", reason: nil), .failed)
        XCTAssertEqual(JourneyError.from(status: 503, code: nil, reason: nil), .retry)
    }

    func testA401IsAuthNotAFailureToRetry() async throws {
        XCTAssertEqual(JourneyError.from(status: 401, code: nil, reason: nil), .auth)
        XCTAssertEqual(JourneyError.from(status: 401, code: "unauthorized", reason: nil), .auth)
        let expired = JourneyClient(baseURL: URL(string: "https://example.test")!, accessToken: { "t" },
                                    requester: { _ in (Data("{\"error\":\"Unauthorized\"}".utf8), httpResponse(401)) })
        switch await expired.state(course: "fr") {
        case .failure(let e): XCTAssertEqual(e, .auth)
        case .success: XCTFail("a 401 must not read as a state")
        }
        switch await expired.startStep(id: "j", stepKey: "bank") {
        case .failure(let e): XCTAssertEqual(e, .auth)
        case .success: XCTFail("a 401 must not read as a rehearsal")
        }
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

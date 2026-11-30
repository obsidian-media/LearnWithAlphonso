import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import XCTest
@testable import LearnWithAlphonsoKit

/// The logic behind the Journey screens (Rehearsals v4, C2): nothing is fetched or shown unless journeys are known to be
/// on; every state of the shared fixture becomes the right screen; a failed read is an error and never "no journey"; Pro
/// unknown is never free; a step opens its OWN rehearsal; the voice follows journeyVoice; the words come from the shared
/// table. The model is driven through the real client with a stubbed network, so the requests it makes are counted.
@MainActor
final class JourneyScreensTests: XCTestCase {
    // MARK: Fixtures and the stubbed network

    private func fixtureData(_ name: String) throws -> Data {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
        return try Data(contentsOf: url)
    }

    private func fixtureObject(_ name: String) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: fixtureData(name)) as? [String: Any])
    }

    private func apiBody(_ key: String) throws -> Data {
        let value = try XCTUnwrap(try fixtureObject("journey-api")[key], "journey-api.json has no \(key)")
        return try JSONSerialization.data(withJSONObject: value)
    }

    private func journeyState(_ key: String) throws -> JourneyState {
        try XCTUnwrap(JourneyDecoding.state(from: apiBody(key)), "\(key) did not decode")
    }

    /// The fixture's `pro_null`-style body: any state with `pro` forced to null.
    private func bodyWithUnknownPro(_ key: String) throws -> Data {
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: apiBody(key)) as? [String: Any])
        object["pro"] = NSNull()
        return try JSONSerialization.data(withJSONObject: object)
    }

    private let appConfigOn = Data("{\"features\":{\"rehearsals\":true,\"journeys\":true}}".utf8)
    private let appConfigOff = Data("{\"features\":{\"rehearsals\":true,\"journeys\":false}}".utf8)
    private let base = URL(string: "https://example.test")!

    private func makeModel(_ wire: Wire, course: String = "fr") -> JourneyModel {
        let base = self.base
        return JourneyModel(
            course: course,
            clientProvider: {
                JourneyClient(baseURL: base, accessToken: { "t" }, requester: { try wire.respond($0) })
            },
            flagProbe: {
                JourneyFlag(await JourneysFeature.probe(
                    baseURL: base, accessToken: { "t" }, requester: { try wire.respond($0) }))
            })
    }

    /// A wire that says journeys are on and answers every GET with this fixture body.
    private func onWire(_ stateKey: String = "active_dated") throws -> Wire {
        let wire = Wire()
        wire.appConfig = appConfigOn
        let body = try apiBody(stateKey)
        wire.journey = { _ in (body, 200) }
        return wire
    }

    // MARK: Live safety: off or unknown means nothing is fetched and nothing is shown

    func testFlagOffFetchesNothingAndShowsNothing() async throws {
        let wire = Wire()
        wire.appConfig = appConfigOff
        wire.journey = { _ in (Data(), 500) }
        let model = makeModel(wire)
        await model.start()
        XCTAssertEqual(model.flag, .off)
        XCTAssertEqual(wire.journeyRequests.count, 0, "no /api/journey call while journeys are off")
        XCTAssertEqual(model.content, .hidden)
        XCTAssertEqual(model.listEntry, .hidden)
        XCTAssertNil(model.state)
        // Nothing can be started either: a stray call is refused before any request.
        await model.refresh()
        let failure = await model.startJourney(templateId: "quebec-move", anchorDate: nil)
        XCTAssertNotNil(failure)
        await model.openStep(key: "place")
        XCTAssertEqual(wire.journeyRequests.count, 0)
        XCTAssertNil(model.opened)
    }

    func testFlagMissingOrMalformedIsOffNeverAnErrorRow() async throws {
        for body in ["{\"features\":{\"rehearsals\":true}}", "{\"features\":{\"journeys\":\"true\"}}", "{}", "[]", "not json"] {
            let wire = Wire()
            wire.appConfig = Data(body.utf8)
            wire.journey = { _ in (Data(), 500) }
            let model = makeModel(wire)
            await model.start()
            XCTAssertNotEqual(model.flag, .on, body)
            XCTAssertEqual(wire.journeyRequests.count, 0, "\(body): no /api/journey call")
            XCTAssertEqual(model.content, .hidden, "\(body): nothing at all, not an error")
            XCTAssertEqual(model.listEntry, .hidden, body)
        }
    }

    func testFlagThatCannotBeReadIsUnknownAndShowsNothing() async throws {
        let wire = Wire()
        wire.appConfig = nil  // the app-config ask fails (offline)
        wire.journey = { _ in (Data(), 500) }
        let model = makeModel(wire)
        await model.start()
        XCTAssertEqual(model.flag, .unknown)
        XCTAssertEqual(wire.journeyRequests.count, 0)
        XCTAssertEqual(model.content, .hidden, "an unknown switch is not an error row")
        XCTAssertEqual(model.listEntry, .hidden)

        // A non-200 answer is unknown too.
        let errored = Wire()
        errored.appConfig = appConfigOn  // even a body that says "on" does not count behind a 503
        errored.appConfigStatus = 503
        let second = makeModel(errored)
        await second.start()
        XCTAssertEqual(second.content, .hidden)
        XCTAssertEqual(errored.journeyRequests.count, 0)
    }

    func testTheProbeSendsTheLearnersTokenAndNoTokenIsUnknown() async throws {
        let wire = try onWire()
        let model = makeModel(wire)
        await model.start()
        let ask = try XCTUnwrap(wire.requests.first { $0.url?.path == "/api/app-config" })
        XCTAssertEqual(ask.value(forHTTPHeaderField: "Authorization"), "Bearer t")
        XCTAssertEqual(model.flag, .on, "the server answers true only for a signed-in caller")

        // No token: unknown, and no request is made at all.
        let none = Wire()
        none.appConfig = appConfigOn
        let answer = await JourneysFeature.probe(baseURL: base, accessToken: { nil }, requester: { try none.respond($0) })
        XCTAssertEqual(answer, .unknown)
        let empty = await JourneysFeature.probe(baseURL: base, accessToken: { "" }, requester: { try none.respond($0) })
        XCTAssertEqual(empty, .unknown)
        XCTAssertEqual(none.requests.count, 0)
        XCTAssertEqual(JourneyFlag(.unknown), .unknown)
        XCTAssertEqual(JourneyFlag(.cancelled), .unknown)
    }

    func testTheSwitchAnswerIsKeptTenMinutesPerAccount() async throws {
        let wire = try onWire()
        let cache = JourneyFlagCache()
        var clock = Date(timeIntervalSince1970: 1_000_000)
        let base = self.base
        func make(_ key: String, _ at: Date) -> JourneyModel {
            JourneyModel(
                course: "fr", flagKey: key, flagCache: cache, now: { at },
                clientProvider: { JourneyClient(baseURL: base, accessToken: { "t" }, requester: { try wire.respond($0) }) },
                flagProbe: {
                    JourneyFlag(await JourneysFeature.probe(
                        baseURL: base, accessToken: { "t" }, requester: { try wire.respond($0) }))
                })
        }
        func asks() -> Int { wire.requests.filter { $0.url?.path == "/api/app-config" }.count }
        await make("u1", clock).start()
        await make("u1", clock.addingTimeInterval(120)).start()
        XCTAssertEqual(asks(), 1, "opening the list again does not ask again")
        await make("u2", clock.addingTimeInterval(120)).start()
        XCTAssertEqual(asks(), 2, "another account's answer is never reused")
        clock = clock.addingTimeInterval(JourneyFlagCache.answerSeconds + 1)
        await make("u1", clock).start()
        XCTAssertEqual(asks(), 3, "after ten minutes it asks again")

        // A failed ask is held for a short while only.
        let offline = Wire()
        offline.appConfig = nil
        let failing = JourneyFlagCache()
        func makeFailing(_ at: Date) -> JourneyModel {
            JourneyModel(
                course: "fr", flagKey: "u", flagCache: failing, now: { at },
                clientProvider: { nil },
                flagProbe: {
                    JourneyFlag(await JourneysFeature.probe(
                        baseURL: base, accessToken: { "t" }, requester: { try offline.respond($0) }))
                })
        }
        await makeFailing(clock).start()
        await makeFailing(clock.addingTimeInterval(10)).start()
        XCTAssertEqual(offline.requests.count, 1)
        await makeFailing(clock.addingTimeInterval(JourneyFlagCache.failureSeconds + 1)).start()
        XCTAssertEqual(offline.requests.count, 2)
    }

    func testFlagOnReadsTheCourseOnce() async throws {
        let wire = try onWire()
        let model = makeModel(wire)
        await model.start()
        XCTAssertEqual(model.flag, .on)
        XCTAssertEqual(wire.journeyRequests.count, 1)
        XCTAssertEqual(wire.journeyRequests.first?.httpMethod, "GET")
        XCTAssertEqual(wire.journeyRequests.first?.url?.query, "course=fr")
        guard case .home(let journey) = model.content else { return XCTFail("expected the home") }
        XCTAssertEqual(journey.id, "00000000-0000-4000-8000-0000000000a1")
    }

    func testAnOffAnswerOnAnAccountThatHasAJourneyStillShowsNothing() async throws {
        let wire = try onWire("journeys_off")
        let model = makeModel(wire)
        await model.start()
        XCTAssertEqual(model.content, .hidden, "enabled: false hides everything")
        XCTAssertEqual(model.listEntry, .hidden)
    }

    // MARK: Every state of the shared fixture becomes the right screen

    func testEveryStateFixtureMapsToItsScreen() async throws {
        let homes = ["active_dated", "not_sure_yet", "compressed", "complete", "free_pro_false", "pro_null",
                     "lapsed_step3_started", "share_active"]
        for key in homes {
            let model = makeModel(try onWire(key))
            await model.start()
            guard case .home(let journey) = model.content else { XCTFail("\(key): expected the home"); continue }
            XCTAssertEqual(journey.course, "fr", key)
        }
        let pick = makeModel(try onWire("none_available_only"))
        await pick.start()
        guard case .pick(let offers) = pick.content else { return XCTFail("expected the pick list") }
        XCTAssertEqual(offers.map(\.id), ["quebec-move"])

        // The journey is in French: Spanish shows the switch-course note and nothing else.
        let other = makeModel(try onWire("other_course"), course: "es")
        await other.start()
        guard case .otherCourse(let course, let title) = other.content else { return XCTFail("expected the other-course note") }
        XCTAssertEqual(course, "fr")
        XCTAssertFalse(title.isEmpty)
        XCTAssertEqual(JourneyText.text(.cardOtherCourse, ["course": JourneyText.courseLabel(course)]),
                       "Your journey is in French. Switch to French to continue.")

        let off = makeModel(try onWire("journeys_off"))
        await off.start()
        XCTAssertEqual(off.content, .hidden)
    }

    func testFlagOnWithOnlyDraftsOffersNoDeadPickScreen() throws {
        let state = try XCTUnwrap(JourneyDecoding.state(from: Data(
            "{\"enabled\":true,\"pro\":true,\"available\":[],\"journey\":null}".utf8)))
        XCTAssertEqual(JourneyContent.make(flag: .on, load: .loaded(state), course: "fr"), .nothingAvailable)
        XCTAssertEqual(JourneyListEntry.make(flag: .on, load: .loaded(state), course: "fr"), .hidden)
    }

    // MARK: A failed read is an error with a retry, never "no journey"

    func testFailedReadIsAnErrorNeverThePickList() async throws {
        let retry = Wire()
        retry.appConfig = appConfigOn
        retry.journey = { _ in (Data("{\"error\":\"retry\"}".utf8), 503) }
        let model = makeModel(retry)
        await model.start()
        XCTAssertEqual(model.content, .error(.retry))
        XCTAssertEqual(model.listEntry, .hidden, "the list draws nothing for a failed read; the screen has the retry")

        let offline = Wire()
        offline.appConfig = appConfigOn
        offline.failJourney = true
        let second = makeModel(offline)
        await second.start()
        XCTAssertEqual(second.content, .error(.failed))
        for model in [model, second] {
            if case .pick = model.content { XCTFail("a failed read must never show the pick list") }
            if case .nothingAvailable = model.content { XCTFail("a failed read must not read as nothing available") }
        }

        // A garbled 200 (no journey key) is a failure too.
        let garbled = Wire()
        garbled.appConfig = appConfigOn
        garbled.journey = { _ in (Data("{\"error\":\"retry\"}".utf8), 200) }
        let third = makeModel(garbled)
        await third.start()
        XCTAssertEqual(third.content, .error(.failed))

        // The retry reads again and recovers.
        let body = try apiBody("active_dated")
        retry.journey = { _ in (body, 200) }
        await model.refresh()
        guard case .home = model.content else { return XCTFail("the retry should show the home") }
    }

    func testAnExpiredSessionIsItsOwnAnswerNotARetry() async throws {
        let wire = Wire()
        wire.appConfig = appConfigOn
        wire.journey = { _ in (Data("{\"error\":\"Unauthorized\"}".utf8), 401) }
        let model = makeModel(wire)
        await model.start()
        XCTAssertEqual(model.content, .signIn)
        XCTAssertNotEqual(model.content, .error(.auth))
        XCTAssertNotEqual(model.content, .error(.failed))
        XCTAssertEqual(JourneyText.signIn, "Please sign in again to see your journey.")

        // No client at all (signed out) is the same answer.
        let signedOut = JourneyModel(
            course: "fr", clientProvider: { nil }, flagProbe: { .on })
        await signedOut.start()
        XCTAssertEqual(signedOut.content, .signIn)
    }

    func testAFailedRefreshKeepsWhatIsOnScreenWithANote() async throws {
        let wire = try onWire()
        let model = makeModel(wire)
        await model.start()
        wire.journey = { _ in (Data("{\"error\":\"retry\"}".utf8), 503) }
        await model.refresh()
        guard case .home = model.content else { return XCTFail("a failed refresh must not blank the journey") }
        XCTAssertEqual(model.note, JourneyText.error(.retry))
    }

    // MARK: Pro unknown is not free

    func testProNullShowsNoChipNoLockNoPaywallAndStartIsNotBlocked() async throws {
        // The strong version: steps marked Pro and Free by the server, with Pro unknown.
        let wire = Wire()
        wire.appConfig = appConfigOn
        let unknown = try bodyWithUnknownPro("free_pro_false")
        let startBody = try JSONSerialization.data(withJSONObject: try XCTUnwrap(try fixtureObject("journey-api")["startStep"]))
        wire.journey = { request in request.httpMethod == "GET" ? (unknown, 200) : (startBody, 200) }
        let model = makeModel(wire)
        await model.start()
        XCTAssertNil(model.pro)
        let journey = try XCTUnwrap(model.state?.journey)
        XCTAssertTrue(journey.steps.contains { $0.accessWire == "pro" }, "the fixture marks steps Pro")
        for step in journey.steps {
            let row = JourneyStepRowModel.make(step: step, pro: model.pro)
            XCTAssertNil(row.chip, "\(step.key): no chip while Pro is unknown")
            XCTAssertEqual(JourneyAccess.resolve(pro: model.pro, step: step), .open, "\(step.key): no lock")
        }
        // Start on a "Pro" step still sends the request: the server decides.
        await model.openStep(key: "bank")
        XCTAssertEqual(wire.journeyRequests.filter { $0.httpMethod == "POST" }.count, 1)
        XCTAssertNil(model.paywall, "the paywall opens only from the server's 402")
        XCTAssertNotNil(model.opened)
    }

    func testProFalseMarksStepsAndOnlyTheServersAnswerOpensThePaywall() async throws {
        let wire = Wire()
        wire.appConfig = appConfigOn
        let body = try apiBody("free_pro_false")
        wire.journey = { request in
            if request.httpMethod == "GET" { return (body, 200) }
            return (Data("{\"error\":\"paywall\",\"reason\":\"journey_pro\"}".utf8), 402)
        }
        let model = makeModel(wire)
        await model.start()
        XCTAssertEqual(model.pro, false)
        let journey = try XCTUnwrap(model.state?.journey)
        XCTAssertEqual(JourneyStepRowModel.make(step: journey.steps[0], pro: model.pro).chip, "Free")
        for step in journey.steps.dropFirst() {
            XCTAssertEqual(JourneyStepRowModel.make(step: step, pro: model.pro).chip, "Pro", step.key)
        }
        XCTAssertNil(model.paywall, "reading Pro as false opens nothing by itself")
        await model.openStep(key: "bank")
        XCTAssertEqual(model.paywall, .journeyPro)
        XCTAssertNil(model.opened)

        wire.journey = { request in
            if request.httpMethod == "GET" { return (body, 200) }
            return (Data("{\"error\":\"paywall\",\"reason\":\"journey_free_used\"}".utf8), 402)
        }
        model.dismissPaywall()
        await model.openStep(key: "place")
        XCTAssertEqual(model.paywall, .journeyFreeUsed)
    }

    func testJustPaidReadsAServerNotProAsUnknownAndTheStoreOnlyRaisesToPro() async throws {
        let model = makeModel(try onWire("free_pro_false"))
        await model.start()
        XCTAssertEqual(model.pro, false)
        model.justPaid = true
        XCTAssertNil(model.pro, "a checkout just finished: the server's not-Pro is stale")
        model.justPaid = false
        model.storeIsPro = true
        XCTAssertEqual(model.pro, false, "the server's answer wins over the store")
        let unknown = makeModel(try onWire("pro_null"))
        await unknown.start()
        unknown.storeIsPro = false
        XCTAssertNil(unknown.pro, "a store that says not-Pro is not trusted on its own")
        unknown.storeIsPro = true
        XCTAssertEqual(unknown.pro, true)
    }

    func testThePickLineAboutAFreeStepNeedsAKnownNotPro() throws {
        // The screen shows it only when `pro == false`; the model's `pro` is the one it asks.
        let offers = try journeyState("none_available_only").available
        XCTAssertTrue(offers.contains { $0.firstStepFree == true })
        XCTAssertEqual(JourneyAccess.showChips(pro: nil), false)
        XCTAssertEqual(JourneyAccess.showChips(pro: false), true)
    }

    // MARK: A step opens its own rehearsal, never "the first active"

    func testOpenStepUsesTheStepsRehearsalIdAndMakesNoRequest() async throws {
        let wire = try onWire()
        let model = makeModel(wire)
        await model.start()
        let journey = try XCTUnwrap(model.state?.journey)
        let counter = try XCTUnwrap(journey.step(key: "counter"))
        XCTAssertEqual(counter.rehearsalId, "00000000-0000-4000-8000-0000000000b3")
        await model.openStep(key: "counter")
        XCTAssertEqual(model.opened, JourneyOpened(rehearsalId: "00000000-0000-4000-8000-0000000000b3", stepKey: "counter"))
        XCTAssertEqual(wire.journeyRequests.filter { $0.httpMethod == "POST" }.count, 0, "an open step is continued, not started again")
        // Another step with its own rehearsal opens THAT one.
        await model.closeOpened()
        await model.openStep(key: "bank")
        XCTAssertEqual(model.opened?.rehearsalId, "00000000-0000-4000-8000-0000000000b2")
    }

    func testStartingAStepPinsItByKeyAndOpensWhatTheServerMade() async throws {
        let wire = Wire()
        wire.appConfig = appConfigOn
        let stateBody = try apiBody("not_sure_yet")
        let startBody = try JSONSerialization.data(withJSONObject: try XCTUnwrap(try fixtureObject("journey-api")["startStep"]))
        wire.journey = { request in request.httpMethod == "GET" ? (stateBody, 200) : (startBody, 200) }
        let model = makeModel(wire)
        await model.start()
        await model.openStep(key: "place")
        let post = try XCTUnwrap(wire.journeyRequests.first { $0.httpMethod == "POST" })
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap(post.httpBody)) as? [String: Any])
        XCTAssertEqual(sent["action"] as? String, "start_step")
        XCTAssertEqual(sent["stepKey"] as? String, "place")
        XCTAssertEqual(sent["id"] as? String, model.state?.journey?.id)
        let made = try XCTUnwrap(model.opened)
        XCTAssertEqual(made.stepKey, "place")
        XCTAssertEqual(made.rehearsalId, try XCTUnwrap(JourneyDecoding.rehearsal(from: startBody)).id)
    }

    func testAKeyThatIsNotInTheJourneyOpensNothing() async throws {
        let wire = try onWire()
        let model = makeModel(wire)
        await model.start()
        await model.openStep(key: "no-such-step")
        XCTAssertNil(model.opened)
        XCTAssertEqual(wire.journeyRequests.filter { $0.httpMethod == "POST" }.count, 0)
    }

    func testAStepAnotherDeviceOpenedIsOpenedAfterReadingAgain() async throws {
        let wire = Wire()
        wire.appConfig = appConfigOn
        let before = try apiBody("not_sure_yet")
        let after = try apiBody("active_dated")
        let counter = [Data(before), Data(after)]
        let calls = Counter()
        wire.journey = { request in
            if request.httpMethod == "POST" { return (Data("{\"error\":\"step_already_open\"}".utf8), 409) }
            return (counter[min(calls.next(), 1)], 200)
        }
        let model = makeModel(wire)
        await model.start()
        // "counter" has no rehearsal in `not_sure_yet`, but has one in `active_dated`.
        await model.openStep(key: "counter")
        XCTAssertEqual(model.opened?.rehearsalId, "00000000-0000-4000-8000-0000000000b3")
    }

    func testTheRehearsalListNeverTreatsAJourneyStepAsOrdinaryOrFirst() throws {
        let ordinary = try rehearsalActive(id: "11111111-1111-4111-8111-111111111111", journey: nil, date: "2026-12-20")
        let step = try rehearsalActive(id: "22222222-2222-4222-8222-222222222222", journey: "place", date: "2026-11-30")
        // The server's order is by date, so the journey step comes FIRST here.
        let state = try rehearsalState(actives: [step, ordinary])
        XCTAssertEqual(state.actives.map(\.id), ["22222222-2222-4222-8222-222222222222", "11111111-1111-4111-8111-111111111111"])
        XCTAssertEqual(state.nearest?.id, "11111111-1111-4111-8111-111111111111", "a journey step is never the nearest")
        XCTAssertEqual(state.ordinaryActives.count, 1)
        XCTAssertEqual(state.journeyActives.count, 1)

        let rows = RehearsalList.rows(state: state, today: "2026-12-01")
        XCTAssertEqual(rows.map(\.id), ["11111111-1111-4111-8111-111111111111"], "the list holds ordinary rehearsals only")

        // Nothing picked: the ordinary one. The journey step is reachable only by its own id.
        XCTAssertEqual(RehearsalSelection.resolve(selected: nil, state: state), .select("11111111-1111-4111-8111-111111111111"))
        XCTAssertEqual(RehearsalSelection.resolve(selected: "22222222-2222-4222-8222-222222222222", state: state),
                       .select("22222222-2222-4222-8222-222222222222"))
        XCTAssertEqual(RehearsalSelection.resolve(selected: "33333333-3333-4333-8333-333333333333", state: state), .list,
                       "a rehearsal that is gone is the list, never another plan")

        // Only journey steps going: nothing to default to, so the list, not the first step.
        let onlyJourney = try rehearsalState(actives: [step])
        XCTAssertNil(onlyJourney.nearest)
        XCTAssertEqual(RehearsalSelection.resolve(selected: nil, state: onlyJourney), .list)
        XCTAssertEqual(RehearsalSelection.resolve(selected: nil, state: try rehearsalState(actives: [])), .picker)
    }

    func testListSectionCountsOrdinaryOnly() throws {
        let ordinary = try rehearsalActive(id: "11111111-1111-4111-8111-111111111111", journey: nil, date: "2026-12-20")
        let steps = [
            try rehearsalActive(id: "22222222-2222-4222-8222-222222222222", journey: "place", date: "2026-11-30"),
            try rehearsalActive(id: "44444444-4444-4444-8444-444444444444", journey: "bank", date: "2026-12-05"),
        ]
        let state = try rehearsalState(actives: steps + [ordinary])
        XCTAssertEqual(RehearsalList.counter(state: state, pro: .pro), "1 of \(state.maxActivePro) rehearsals going")
        XCTAssertNil(RehearsalList.counter(state: state, pro: .free))
        XCTAssertNil(RehearsalList.addDetail(state: state, pro: .pro))
        // A free learner with only journey steps meets no gate on Add.
        let onlyJourney = try rehearsalState(actives: steps)
        XCTAssertEqual(RehearsalAddGate.decide(state: onlyJourney, pro: .pro), .allow)
        XCTAssertFalse(RehearsalList.showsLapseBanner(state: onlyJourney, pro: .free))
        // Free with one ordinary going is still the limit sheet.
        XCTAssertEqual(RehearsalAddGate.decide(state: state, pro: .free), .freeLimit)
    }

    func testTheRehearsalReadAsksForJourneyStepsOnlyWhenTheScreenNeedsThem() async throws {
        let seen = RequestLog()
        let object = try fixtureObject("rehearsal-api")
        let body = try JSONSerialization.data(withJSONObject: try XCTUnwrap(object["state"]))
        let client = RehearsalClient(baseURL: base, accessToken: { "t" }, requester: { request in
            seen.add(request)
            return (body, http(200))
        })
        _ = await client.state(course: "fr")
        _ = await client.state(course: "fr", journeyAware: true)
        let queries = seen.all.map { $0.url?.query ?? "" }
        XCTAssertEqual(queries, ["course=fr", "course=fr&v=4"], "v=4 only where journey steps are needed")
    }

    // MARK: Next today

    func testNextTodayCopyIsNothingDueTodayNeverRestDay() throws {
        // free_pro_false: the next step is not due and not started.
        let quiet = try XCTUnwrap(try journeyState("free_pro_false").journey)
        guard case .notDue(let title, let line, let step) = JourneyNextToday.make(journey: quiet) else {
            return XCTFail("expected the quiet card")
        }
        XCTAssertEqual(title, "Nothing due today")
        XCTAssertFalse(title.lowercased().contains("rest day"))
        XCTAssertEqual(step.key, "place")
        XCTAssertTrue(line.hasPrefix("Next practice, Find a place to live, starts "), line)
        XCTAssertTrue(line.hasSuffix("Want to start early?"), line)
        XCTAssertEqual(JourneyStepAction.make(step: step, early: true).label, "Start early")

        // active_dated: the counter step is started (a rehearsal exists), so it is Continue, never "start early".
        let dated = try XCTUnwrap(try journeyState("active_dated").journey)
        guard case .due(let kicker, let dueTitle, let dueLine, let dueStep) = JourneyNextToday.make(journey: dated) else {
            return XCTFail("a started step is due")
        }
        XCTAssertEqual(kicker, "Next today")
        XCTAssertEqual(dueTitle, "Visit a service counter")
        XCTAssertTrue(dueLine.hasPrefix("Stage 2 of 3: "), dueLine)
        XCTAssertTrue(dueLine.contains("About 6 minutes with Alphonso (AI)."), dueLine)
        XCTAssertEqual(JourneyStepAction.make(step: dueStep).label, "Continue")

        // compressed and not_sure_yet: the first step is due now.
        for key in ["compressed", "not_sure_yet"] {
            let journey = try XCTUnwrap(try journeyState(key).journey)
            guard case .due(_, let name, _, let first) = JourneyNextToday.make(journey: journey) else {
                XCTFail("\(key): the first step is due"); continue
            }
            XCTAssertEqual(first.key, journey.next.stepKey, key)
            XCTAssertFalse(name.isEmpty)
        }

        let finished = try XCTUnwrap(try journeyState("complete").journey)
        XCTAssertEqual(JourneyNextToday.make(journey: finished),
                       .complete(title: "Journey complete", body: "You practised every step. Keep your phrases handy."))
    }

    func testNextTodayNamesTheServersStepByKeyNeverTheFirstNotDone() throws {
        let journey = try mutatedJourney("active_dated") { $0["next"] = ["stepKey": "no-such-step", "state": "due"] }
        XCTAssertEqual(JourneyNextToday.make(journey: journey), .nothing)
        // And a pointer to a later step is that step, not the earlier unfinished one.
        let pointed = try mutatedJourney("not_sure_yet") { $0["next"] = ["stepKey": "clinic", "state": "due"] }
        guard case .due(_, let title, _, let step) = JourneyNextToday.make(journey: pointed) else { return XCTFail("expected due") }
        XCTAssertEqual(step.key, "clinic")
        XCTAssertEqual(title, step.title)
    }

    // MARK: Rows, the home header and the step panel

    func testRowsSayWhereAStepStandsInWords() throws {
        let journey = try XCTUnwrap(try journeyState("active_dated").journey)
        let done = JourneyStepRowModel.make(step: journey.steps[0], pro: true)
        XCTAssertEqual(done.statusLine, "Done")
        XCTAssertTrue(done.isDone)
        XCTAssertTrue(done.spoken.contains("Find a place to live") && done.spoken.contains("Done"), done.spoken)
        let partway = JourneyStepRowModel.make(step: try XCTUnwrap(journey.step(key: "counter")), pro: true)
        XCTAssertEqual(partway.statusLine, "1 of 3 stages done")
        XCTAssertTrue(partway.isCurrent)
        XCTAssertEqual(partway.tag, "Rehearsal")
        let later = JourneyStepRowModel.make(step: try XCTUnwrap(journey.step(key: "clinic")), pro: true)
        XCTAssertTrue(later.statusLine.hasPrefix("Practise from "), later.statusLine)
        XCTAssertNotNil(later.realThingLine)

        let undated = try XCTUnwrap(try journeyState("not_sure_yet").journey)
        XCTAssertEqual(JourneyStepRowModel.make(step: undated.steps[1], pro: true).statusLine, "No date yet")
        XCTAssertNil(JourneyStepRowModel.make(step: undated.steps[1], pro: true).realThingLine, "no date, no \"real thing\" line")
    }

    func testHeaderSaysNotSetForNotSureYetAndNeverGuessesADate() throws {
        let undated = try XCTUnwrap(try journeyState("not_sure_yet").journey)
        XCTAssertEqual(JourneyHeader.dateLine(journey: undated), "Move date: not set")
        XCTAssertEqual(JourneyHeader.dateButton(journey: undated), "Add a date")
        let dated = try XCTUnwrap(try journeyState("active_dated").journey)
        XCTAssertEqual(JourneyHeader.dateButton(journey: dated), "Change")
        // today 2026-12-01 to 2026-12-20 is 19 days, from the SERVER's today.
        XCTAssertEqual(JourneyHeader.dateLine(journey: dated), "Move date: Sunday 20 December \u{00B7} That is 19 days from now")
        XCTAssertEqual(JourneyHeader.progress(journey: dated), "2 of 6 steps done")
        let compressed = try XCTUnwrap(try journeyState("compressed").journey)
        XCTAssertTrue(compressed.compressed)
        XCTAssertEqual(JourneyText.text(.dateCompressed), "Your date is close, so the first steps sit in the same weeks. Nothing is skipped.")
    }

    func testStepActionsAreKeyedAndNeverBlockedByPro() throws {
        let journey = try XCTUnwrap(try journeyState("lapsed_step3_started").journey)
        // A lapsed learner keeps the opened step: Continue, by its own id.
        let counter = try XCTUnwrap(journey.step(key: "counter"))
        XCTAssertEqual(JourneyStepAction.make(step: counter), .continueRehearsal(rehearsalId: "00000000-0000-4000-8000-0000000000b3"))
        // A Pro step still offers Start (the server answers 402); the phone does not hide it.
        let clinic = try XCTUnwrap(journey.step(key: "clinic"))
        XCTAssertEqual(clinic.accessWire, "pro")
        XCTAssertEqual(JourneyStepAction.make(step: clinic), .start(stepKey: "clinic", early: true))
        XCTAssertEqual(JourneyStepAction.make(step: journey.steps[0]), .none, "a finished step offers nothing")
        let detail = try XCTUnwrap(JourneyStepDetail.make(step: clinic))
        XCTAssertTrue(detail.talkingTo.hasPrefix("Talking to "), detail.talkingTo)
        XCTAssertEqual(detail.goals.count, 3)
        XCTAssertFalse(detail.phrases.isEmpty)
        XCTAssertNil(JourneyStepDetail.make(step: counter), "a started step has no preview")
    }

    func testSkipAndUndoPostTheirOwnActionsForTheNamedStep() async throws {
        let wire = Wire()
        wire.appConfig = appConfigOn
        let body = try apiBody("active_dated")
        wire.journey = { _ in (body, 200) }
        let model = makeModel(wire)
        await model.start()
        await model.setSkipped(true, stepKey: "clinic")
        await model.setSkipped(false, stepKey: "clinic")
        await model.setSkipped(true, stepKey: "no-such-step")
        let posts = try wire.journeyRequests.filter { $0.httpMethod == "POST" }.map {
            try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap($0.httpBody)) as? [String: Any])
        }
        XCTAssertEqual(posts.map { $0["action"] as? String }, ["skip", "unskip"])
        XCTAssertEqual(posts.map { $0["stepKey"] as? String }, ["clinic", "clinic"])
    }

    // MARK: The Rehearse list

    func testTheRehearseListShowsAtMostTwoJourneyStepsAndAnOfferWhenThereIsNone() throws {
        let section = JourneyListEntry.make(flag: .on, load: .loaded(try journeyState("active_dated")), course: "fr")
        guard case .section(let heading, let rows, let seeAll) = section else { return XCTFail("expected the section") }
        XCTAssertEqual(heading, "Your journey")
        XCTAssertEqual(seeAll, "See all steps")
        XCTAssertEqual(rows.map(\.id), ["counter", "clinic"], "the step the server named and the one after it")
        XCTAssertLessThanOrEqual(rows.count, JourneyListEntry.maxRows)
        XCTAssertEqual(rows[0].tag, "Journey: Moving to Québec \u{00B7} step 3 of 6")

        XCTAssertEqual(JourneyListEntry.make(flag: .on, load: .loaded(try journeyState("none_available_only")), course: "fr"),
                       .offer(text: "Moving or starting a job abroad? Plan your conversations"))
        XCTAssertEqual(JourneyListEntry.make(flag: .on, load: .loaded(try journeyState("active_dated")), course: "es"), .hidden,
                       "another course's journey is not in this course's list")
        for flag in [JourneyFlag.off, .unknown, .checking] {
            XCTAssertEqual(JourneyListEntry.make(flag: flag, load: .loaded(try journeyState("active_dated")), course: "fr"), .hidden)
        }
        XCTAssertEqual(JourneyListEntry.make(flag: .on, load: .failed(.failed), course: "fr"), .hidden)
        XCTAssertEqual(JourneyListEntry.make(flag: .on, load: .failed(.auth), course: "fr"), .hidden)
    }

    func testBannerComesFromTheRehearsalsOwnJourneyField() throws {
        let object = try XCTUnwrap(try fixtureObject("journey-api")["startStep"])
        let made = try XCTUnwrap(JourneyDecoding.rehearsal(from: JSONSerialization.data(withJSONObject: object)))
        let banner = try XCTUnwrap(JourneyBanner.make(for: made.journey))
        XCTAssertEqual(banner.title, "Moving to Québec \u{00B7} step 1 of 6")
        XCTAssertEqual(banner.back, "Back to journey")
        XCTAssertEqual(banner.dateNote, "from your journey")
        XCTAssertEqual(banner.changeDate, "Change your journey date")
        XCTAssertTrue(banner.footer.hasPrefix("This rehearsal belongs to your journey."))
        XCTAssertNil(JourneyBanner.make(for: nil), "an ordinary rehearsal has no banner")

        var retired = try XCTUnwrap(JSONSerialization.jsonObject(with: JSONSerialization.data(withJSONObject: object)) as? [String: Any])
        var rehearsal = try XCTUnwrap(retired["rehearsal"] as? [String: Any])
        var tag = try XCTUnwrap(rehearsal["journey"] as? [String: Any])
        tag["title"] = ""
        rehearsal["journey"] = tag
        retired["rehearsal"] = rehearsal
        let gone = try XCTUnwrap(JourneyDecoding.rehearsal(from: JSONSerialization.data(withJSONObject: retired)))
        XCTAssertEqual(try XCTUnwrap(JourneyBanner.make(for: gone.journey)).title, "step 1 of 6")
    }

    // MARK: The date sheet

    func testDateSheetRefusesAPastDateAndTheCalmLimit() {
        var entry = JourneyDateEntry(today: "2026-12-01", initialDate: "2026-11-30")
        XCTAssertTrue(entry.passed)
        XCTAssertFalse(entry.usable)
        XCTAssertEqual(entry.daysLine, "That date has passed. Pick a date from today on.")

        entry.date = "2026-12-01"
        XCTAssertTrue(entry.usable)
        XCTAssertEqual(entry.daysLine, "That is today")
        entry.date = "2026-12-02"
        XCTAssertEqual(entry.daysLine, "That is 1 day from now")
        entry.date = "2026-12-13"
        XCTAssertEqual(entry.daysLine, "That is 12 days from now")

        // 540 days is the last; 541 is refused.
        entry.date = JourneyDates.addDays("2026-12-01", 540)
        XCTAssertEqual(entry.date, "2028-05-24", "leap day included")
        XCTAssertTrue(entry.usable)
        entry.date = JourneyDates.addDays("2026-12-01", 541)
        XCTAssertTrue(entry.tooFar)
        XCTAssertFalse(entry.usable)
        XCTAssertNil(entry.daysLine)
        XCTAssertEqual(entry.latest, "2028-05-24")
    }

    func testNotSureYetPlansWithoutADateAndNeverSendsOne() {
        var entry = JourneyDateEntry(today: "2026-12-01", initialDate: "2026-11-30")
        entry.hasDate = false
        XCTAssertTrue(entry.usable, "not sure yet needs no date")
        XCTAssertNil(entry.anchorDate, "it is sent as null")
        XCTAssertEqual(JourneyText.text(.dateNotSureNote), "No problem. We keep the steps in order, without dates, and ask again when you know.")
        entry.hasDate = true
        entry.date = "2026-12-20"
        XCTAssertEqual(entry.anchorDate, "2026-12-20")
    }

    func testDaysFromNowUsesTheGivenTodayNeverThePhonesClock() {
        // A "today" far from the real date: a sum that read the clock would call this date passed.
        let entry = JourneyDateEntry(today: "1999-01-01", initialDate: "1999-01-11")
        XCTAssertEqual(entry.days, 10)
        XCTAssertEqual(entry.daysLine, "That is 10 days from now")
        XCTAssertTrue(entry.usable)
    }

    func testStartingAJourneySendsTheTemplateAndTheDateOrNull() async throws {
        let wire = Wire()
        wire.appConfig = appConfigOn
        let none = try apiBody("none_available_only")
        let started = try apiBody("not_sure_yet")
        wire.journey = { request in request.httpMethod == "GET" ? (none, 200) : (started, 200) }
        let model = makeModel(wire)
        await model.start()
        guard case .pick = model.content else { return XCTFail("expected the pick list") }
        let failure = await model.startJourney(templateId: "quebec-move", anchorDate: nil)
        XCTAssertNil(failure)
        let post = try XCTUnwrap(wire.journeyRequests.first { $0.httpMethod == "POST" })
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap(post.httpBody)) as? [String: Any])
        XCTAssertEqual(sent["templateId"] as? String, "quebec-move")
        XCTAssertTrue(sent["anchorDate"] is NSNull)
        guard case .home = model.content else { return XCTFail("a started journey is the home") }
    }

    func testARefusedStartIsWordsNotACrash() async throws {
        let wire = Wire()
        wire.appConfig = appConfigOn
        let none = try apiBody("none_available_only")
        wire.journey = { request in
            request.httpMethod == "GET" ? (none, 200) : (Data("{\"error\":\"invalid_date\"}".utf8), 400)
        }
        let model = makeModel(wire)
        await model.start()
        let failure = await model.startJourney(templateId: "quebec-move", anchorDate: "2020-01-01")
        XCTAssertEqual(failure, "That date has passed. Pick a date from today on.")
        guard case .pick = model.content else { return XCTFail("a refused start leaves the pick list") }
    }

    // MARK: The voice (mirrors src/lib/journey-voice.test.ts)

    func testExplicitAllowedChoiceAlwaysWins() {
        let prefs = VoicePrefs(choices: [.alphonso: ["es": "aura-2-agustina-es"]])
        XCTAssertEqual(
            JourneyVoice.voice(prefs: prefs, character: .alphonso, course: "es", defaultVoice: "aura-2-alvaro-es"),
            "aura-2-agustina-es")
    }

    func testNoChoiceUsesTheJourneysVoice() {
        XCTAssertEqual(
            JourneyVoice.voice(prefs: VoicePrefs(), character: .alphonso, course: "es", defaultVoice: "aura-2-alvaro-es"),
            "aura-2-alvaro-es")
    }

    func testAMissingOrUnknownJourneyVoiceFallsBackToTheLearnersOwnNeverNothing() {
        for bad in [nil, "", "aura-2-nobody-es", "aura-2-agathe-fr"] as [String?] {
            XCTAssertEqual(
                JourneyVoice.voice(prefs: VoicePrefs(), character: .alphonso, course: "es", defaultVoice: bad),
                VoiceCatalog.defaultVoice(.alphonso, course: "es"), "\(bad ?? "nil")")
        }
        let french = VoicePrefs(choices: [.alphonso: ["fr": "aura-2-agathe-fr"]])
        XCTAssertEqual(
            JourneyVoice.voice(prefs: french, character: .alphonso, course: "fr", defaultVoice: nil), "aura-2-agathe-fr")
    }

    func testHectorKeepsHectorsVoiceTheJourneyVoiceIsNeverAppliedToThePro() {
        let other = "aura-2-agustina-es"
        XCTAssertNotEqual(other, VoiceCatalog.defaultVoice(.hector, course: "es"))
        XCTAssertEqual(
            JourneyVoice.voice(prefs: VoicePrefs(), character: .hector, course: "es", defaultVoice: other),
            VoiceCatalog.defaultVoice(.hector, course: "es"))
    }

    func testAnOrdinaryRehearsalsVoiceIsUnchanged() {
        // No journey voice at all (an ordinary rehearsal): exactly what VoicePrefs said before.
        let prefs = VoicePrefs(choices: [.alphonso: ["es": "aura-2-agustina-es"]])
        for character in VoiceCharacter.allCases {
            for course in ["en", "fr", "es"] {
                XCTAssertEqual(
                    JourneyVoice.voice(prefs: prefs, character: character, course: course, defaultVoice: nil),
                    prefs.voice(character, course: course))
            }
        }
    }

    // MARK: The words

    func testEveryKeyTheScreensUseIsInTheSharedTable() throws {
        let copy = try XCTUnwrap(JourneyCopy.bundled)
        for key in JourneyKey.allCases {
            XCTAssertNotNil(copy.table[key.rawValue], "journey-copy.json has no \(key.rawValue)")
            XCTAssertFalse(JourneyText.text(key).isEmpty, key.rawValue)
        }
        XCTAssertTrue(JourneyText.isAvailable)
    }

    func testScreenWordsAreTheReviewedOnesAndNeverRestDay() throws {
        XCTAssertEqual(JourneyText.text(.homeNothingDue), "Nothing due today")
        XCTAssertEqual(JourneyText.text(.aiLabel), "Tutors are AI")
        for key in JourneyKey.allCases {
            XCTAssertFalse(JourneyText.text(key).lowercased().contains("rest day"), key.rawValue)
        }
        // Every error word is a sentence, and an auth failure is not worded as a retry loop.
        for e in [JourneyError.invalidDate, .unknownTemplate, .notFound, .notEnabled, .journeyExists, .stepNotNext,
                  .stepAlreadyOpen, .unfinishedStep, .retry, .failed, .invalid] {
            XCTAssertFalse(JourneyText.error(e).isEmpty, "\(e)")
        }
    }

    // MARK: Source guards

    func testNoJourneySourceFindsItsStepAsTheFirstOfAnything() throws {
        let kit = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let app = kit.deletingLastPathComponent().appendingPathComponent("LearnWithAlphonso/Sources")
        let strict = [
            kit.appendingPathComponent("Sources/LearnWithAlphonsoKit/JourneyScreens.swift"),
            app.appendingPathComponent("JourneyViews.swift"),
        ]
        for file in strict {
            let text = try String(contentsOf: file, encoding: .utf8)
            XCTAssertNil(text.range(of: #"\.first\b|\.first\("#, options: .regularExpression), "\(file.lastPathComponent) takes a first")
            XCTAssertNil(text.range(of: #"actives\[0\]|steps\[0\]\.key"#, options: .regularExpression), file.lastPathComponent)
        }
        // The rehearsal sources may look an entry up BY ID, never pick one by position.
        let rehearsal = [
            kit.appendingPathComponent("Sources/LearnWithAlphonsoKit/Rehearsals.swift"),
            app.appendingPathComponent("RehearsalViews.swift"),
        ]
        let pattern = try NSRegularExpression(
            pattern: #"\bactives\.(first|last|min|max|sorted|randomElement)\b|\bactives\[0\]"#)
        for file in rehearsal {
            let lines = try String(contentsOf: file, encoding: .utf8).components(separatedBy: "\n")
            for (number, line) in lines.enumerated() {
                let range = NSRange(line.startIndex..., in: line)
                guard pattern.firstMatch(in: line, range: range) != nil else { continue }
                XCTAssertTrue(line.contains("$0.id == id"), "\(file.lastPathComponent):\(number + 1) picks an active by position: \(line)")
            }
        }
    }

    // MARK: Builders

    private func mutatedJourney(_ key: String, _ change: (inout [String: Any]) -> Void) throws -> JourneyOut {
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: apiBody(key)) as? [String: Any])
        var journey = try XCTUnwrap(object["journey"] as? [String: Any])
        change(&journey)
        object["journey"] = journey
        let state = try XCTUnwrap(JourneyDecoding.state(from: JSONSerialization.data(withJSONObject: object)))
        return try XCTUnwrap(state.journey)
    }

    /// One active entry of `rehearsal-api.json`'s state, with a new id and (for a journey step) a journey tag.
    private func rehearsalActive(id: String, journey stepKey: String?, date: String) throws -> [String: Any] {
        let state = try XCTUnwrap(try fixtureObject("rehearsal-api")["state"] as? [String: Any])
        var entry = try XCTUnwrap((state["actives"] as? [[String: Any]])?.first)
        var rehearsal = try XCTUnwrap(entry["rehearsal"] as? [String: Any])
        rehearsal["id"] = id
        rehearsal["eventDate"] = date
        if let stepKey {
            rehearsal["journey"] = [
                "id": "00000000-0000-4000-8000-0000000000a1", "stepKey": stepKey, "position": 1, "total": 6,
                "title": "Moving to Québec", "defaultVoice": NSNull(),
            ] as [String: Any]
            // Opened under Pro: not the free one, so a careless "any non-free active" reading would see a lapse.
            rehearsal["free"] = false
        } else {
            rehearsal.removeValue(forKey: "journey")
        }
        entry["rehearsal"] = rehearsal
        entry["id"] = id
        return entry
    }

    private func rehearsalState(actives: [[String: Any]]) throws -> RehearsalState {
        var state = try XCTUnwrap(try fixtureObject("rehearsal-api")["state"] as? [String: Any])
        state["actives"] = actives
        if actives.isEmpty { state["active"] = NSNull() }
        return try XCTUnwrap(RehearsalDecoding.state(from: JSONSerialization.data(withJSONObject: state)))
    }
}

// MARK: - The stubbed network

private func http(_ status: Int) -> HTTPURLResponse {
    HTTPURLResponse(url: URL(string: "https://example.test")!, statusCode: status, httpVersion: nil, headerFields: nil)!
}

private final class RequestLog: @unchecked Sendable {
    private let lock = NSLock()
    private var requests: [URLRequest] = []
    func add(_ request: URLRequest) { lock.lock(); requests.append(request); lock.unlock() }
    var all: [URLRequest] { lock.lock(); defer { lock.unlock() }; return requests }
}

private final class Counter: @unchecked Sendable {
    private let lock = NSLock()
    private var value = 0
    func next() -> Int { lock.lock(); defer { lock.unlock() }; let current = value; value += 1; return current }
}

/// One fake server: `/api/app-config` and `/api/journey`, with every request recorded.
private final class Wire: @unchecked Sendable {
    private let log = RequestLog()
    var appConfig: Data?
    var appConfigStatus = 200
    var failJourney = false
    var journey: @Sendable (URLRequest) -> (Data, Int) = { _ in (Data(), 500) }

    var requests: [URLRequest] { log.all }
    var journeyRequests: [URLRequest] { log.all.filter { $0.url?.path == "/api/journey" } }

    func respond(_ request: URLRequest) throws -> (Data, URLResponse) {
        log.add(request)
        if request.url?.path == "/api/app-config" {
            guard let appConfig else { throw URLError(.notConnectedToInternet) }
            // Like the server: the switch is worked out for the signed-in caller, so no Bearer token reads as off.
            if request.value(forHTTPHeaderField: "Authorization") != "Bearer t" {
                return (Data("{\"features\":{\"rehearsals\":true,\"journeys\":false}}".utf8), http(appConfigStatus))
            }
            return (appConfig, http(appConfigStatus))
        }
        if failJourney { throw URLError(.notConnectedToInternet) }
        let (data, status) = journey(request)
        return (data, http(status))
    }
}

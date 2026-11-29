import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import XCTest
@testable import LearnWithAlphonsoKit

/// Several rehearsals at once (Rehearsals v3): the shared fixtures decode, the cap and limit rules the screens rely on,
/// the list, "+N more", and the retry of the feature check. The fixtures are byte-for-byte copies of the web's
/// (tests/fixtures/rehearsal-api.json, rehearsal-path-cases.json), guarded by src/lib/rehearsal-native-fixtures.test.ts.
final class RehearsalsSeveralTests: XCTestCase {
    private let a = "11111111-1111-4111-8111-111111111111"
    private let b = "33333333-3333-4333-8333-333333333333"
    private let c = "44444444-4444-4444-8444-444444444444"

    // MARK: Fixture helpers

    private func json(_ name: String) throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private func api(_ key: String) throws -> Any { try XCTUnwrap(try json("rehearsal-api")[key]) }

    private func state(_ key: String) throws -> RehearsalState {
        let data = try JSONSerialization.data(withJSONObject: try api(key))
        return try XCTUnwrap(RehearsalDecoding.state(from: data))
    }

    private func response(_ status: Int) -> HTTPURLResponse {
        HTTPURLResponse(url: URL(string: "https://example.test")!, statusCode: status, httpVersion: nil, headerFields: nil)!
    }

    // MARK: The contract: actives and the cap

    func testTheSharedStateCarriesTwoActivesNearestFirst() throws {
        let s = try state("state")
        XCTAssertEqual(s.actives.map(\.id), [a, b])
        XCTAssertEqual(s.maxActivePro, 3)
        XCTAssertEqual(s.actives[0].progress?.isDone(.warmup), true)
        XCTAssertEqual(s.actives[0].nextStage, .conversation)
        XCTAssertEqual(s.actives[0].runs.count, 1)
        XCTAssertNil(s.actives[1].rehearsal.eventDate, "undated sorts last, as the server sent it")
        XCTAssertEqual(s.actives[1].nextStage, .warmup)
        XCTAssertEqual(s.actives[1].runs, [])
    }

    func testTheOldSingleActiveFieldsAreTheFirstOfActives() throws {
        for key in ["state", "stateAtCap"] {
            let s = try state(key)
            let first = try XCTUnwrap(s.actives.first)
            XCTAssertEqual(s.active, first.rehearsal, key)
            XCTAssertEqual(s.progress, first.progress, key)
            XCTAssertEqual(s.nextStage, first.nextStage, key)
            XCTAssertEqual(s.runs, first.runs, key)
            XCTAssertEqual(s.nearest, first, key)
        }
    }

    func testTheCapFixtureHasThreeAndTheCap() throws {
        let s = try state("stateAtCap")
        XCTAssertEqual(s.actives.map(\.id), [c, a, b])
        XCTAssertEqual(s.actives.count, s.maxActivePro)
    }

    func testTheEmptyStateHasNoActives() throws {
        let s = try state("stateEmpty")
        XCTAssertEqual(s.actives, [])
        XCTAssertEqual(s.maxActivePro, 3)
        XCTAssertNil(s.nearest)
    }

    func testAnOlderServerWithNoActivesReadsTheOneActiveAsTheWholeList() throws {
        var older = try XCTUnwrap(try api("state") as? [String: Any])
        older.removeValue(forKey: "actives")
        older.removeValue(forKey: "maxActivePro")
        let s = try XCTUnwrap(RehearsalDecoding.state(from: try JSONSerialization.data(withJSONObject: older)))
        XCTAssertEqual(s.actives.map(\.id), [a])
        XCTAssertEqual(s.actives.first?.nextStage, .conversation)
        XCTAssertEqual(s.actives.first?.runs.count, 1)
        XCTAssertEqual(s.maxActivePro, RehearsalLimits.defaultMaxActivePro)
    }

    func testABadCapReadsAsTheDefault() throws {
        var odd = try XCTUnwrap(try api("state") as? [String: Any])
        odd["maxActivePro"] = 0
        let s = try XCTUnwrap(RehearsalDecoding.state(from: try JSONSerialization.data(withJSONObject: odd)))
        XCTAssertEqual(s.maxActivePro, 3)
    }

    func testOneUnreadableActiveIsDroppedNotTheWholeList() throws {
        var odd = try XCTUnwrap(try api("state") as? [String: Any])
        var list = try XCTUnwrap(odd["actives"] as? [[String: Any]])
        list.append(["rehearsal": "not a rehearsal"])
        odd["actives"] = list
        let s = try XCTUnwrap(RehearsalDecoding.state(from: try JSONSerialization.data(withJSONObject: odd)))
        XCTAssertEqual(s.actives.map(\.id), [a, b])
    }

    func testEntryFindsOnlyAnActiveOne() throws {
        let s = try state("state")
        XCTAssertEqual(s.entry(id: b)?.id, b)
        XCTAssertNil(s.entry(id: "22222222-2222-4222-8222-222222222222"), "a closed rehearsal is not an entry")
        XCTAssertNil(s.entry(id: nil))
    }

    // MARK: The new answers

    func testEveryV3ErrorFixtureMapsToItsMeaning() throws {
        let rows = try XCTUnwrap(try api("errorsV3") as? [[String: Any]])
        XCTAssertEqual(rows.count, 3)
        for row in rows {
            let status = try XCTUnwrap(row["status"] as? Int)
            let body = try XCTUnwrap(row["body"] as? [String: Any])
            let means = try XCTUnwrap(row["means"] as? String)
            let got = RehearsalError.from(
                status: status, code: body["error"] as? String, reason: body["reason"] as? String, limit: body["limit"] as? Int)
            XCTAssertEqual(got.rawValue, means, "\(status) \(body)")
        }
    }

    func testALimitOfOneIsAFreeLearnerWhoLostARaceNotTheProCap() {
        XCTAssertEqual(RehearsalError.from(status: 409, code: "limit_reached", limit: 1), .activeExists)
        XCTAssertEqual(RehearsalError.from(status: 409, code: "limit_reached", limit: 3), .limitReached)
        XCTAssertEqual(RehearsalError.from(status: 409, code: "limit_reached"), .activeExists, "no number: never the Pro words")
    }

    func testAPlain402StillMeansThePaywallForAnOlderServer() {
        XCTAssertEqual(RehearsalError.from(status: 402, code: "paywall"), .paywall)
        XCTAssertEqual(RehearsalError.from(status: 402, code: "paywall", reason: "free_used"), .paywall)
        XCTAssertEqual(RehearsalError.from(status: 402, code: "paywall", reason: "pro_needed"), .proNeeded)
        XCTAssertEqual(RehearsalError.from(status: 409, code: "closed"), .closed)
        XCTAssertEqual(RehearsalError.from(status: 409, code: "active_exists"), .activeExists)
    }

    func testTheClientReadsTheReasonAndLimitFromTheBody() async {
        func client(_ status: Int, _ body: String) -> RehearsalClient {
            RehearsalClient(
                baseURL: URL(string: "https://example.test")!, accessToken: { "t" },
                requester: { _ in
                    (Data(body.utf8), HTTPURLResponse(url: URL(string: "https://example.test")!, statusCode: status, httpVersion: nil, headerFields: nil)!)
                })
        }
        let capped = await client(409, #"{"error":"limit_reached","limit":3,"active":3}"#).create(course: "en", preset: "p", eventDate: nil)
        XCTAssertEqual(capped.failureValue, .limitReached)
        let race = await client(409, #"{"error":"limit_reached","limit":1,"active":1}"#).create(course: "en", preset: "p", eventDate: nil)
        XCTAssertEqual(race.failureValue, .activeExists)
        let pro = await client(402, #"{"error":"paywall","reason":"pro_needed"}"#).create(course: "en", preset: "p", eventDate: nil)
        XCTAssertEqual(pro.failureValue, .proNeeded)
        let free = await client(402, #"{"error":"paywall","reason":"free_used"}"#).create(course: "en", preset: "p", eventDate: nil)
        XCTAssertEqual(free.failureValue, .paywall)
    }

    // MARK: The add gate and the sheets

    func testAProLearnerBelowTheCapMayAddAndAtTheCapGetsTheCapSheet() throws {
        let two = try state("state")
        XCTAssertEqual(RehearsalAddGate.decide(state: two, pro: .pro), .allow)
        let three = try state("stateAtCap")
        XCTAssertEqual(RehearsalAddGate.decide(state: three, pro: .pro), .proCap(limit: 3))
    }

    func testAFreeLearnerNeverSeesTheCapSheet() throws {
        let three = try state("stateAtCap")
        XCTAssertEqual(RehearsalAddGate.decide(state: three, pro: .free), .freeLimit)
        let one = try state("state")
        XCTAssertEqual(RehearsalAddGate.decide(state: one, pro: .free), .freeLimit)
        let none = try state("stateEmpty")
        XCTAssertEqual(RehearsalAddGate.decide(state: none, pro: .free), .allow, "the free rehearsal is still available")
    }

    func testAFreeLearnerWithTheFreeOneUsedAndNothingGoingGetsTheLimitSheet() throws {
        var json = try XCTUnwrap(try api("stateEmpty") as? [String: Any])
        json["freeAvailable"] = false
        let s = try XCTUnwrap(RehearsalDecoding.state(from: try JSONSerialization.data(withJSONObject: json)))
        XCTAssertEqual(RehearsalAddGate.decide(state: s, pro: .free), .freeUsed, "finished, not 'in use': the history-aware sheet")
        XCTAssertEqual(RehearsalAddGate.decide(state: s, pro: .pro), .allow)
        XCTAssertEqual(RehearsalAddGate.decide(state: s, pro: .unknown), .unavailable)
    }

    func testAnUnknownProStateNeverShowsASheetItCannotBackUp() throws {
        XCTAssertEqual(RehearsalAddGate.decide(state: try state("stateAtCap"), pro: .unknown), .allow, "the server decides")
        XCTAssertEqual(RehearsalAddGate.decide(state: try state("stateEmpty"), pro: .unknown), .allow, "free one is available")
    }

    func testARefusedCreateShowsTheMatchingSheet() {
        XCTAssertEqual(RehearsalAddGate.sheet(for: .paywall, maxActive: 3), .freeLimit)
        XCTAssertEqual(RehearsalAddGate.sheet(for: .proNeeded, maxActive: 3), .freeLimit)
        XCTAssertEqual(RehearsalAddGate.sheet(for: .limitReached, maxActive: 3), .proCap(limit: 3))
        XCTAssertNil(RehearsalAddGate.sheet(for: .activeExists, maxActive: 3), "a free double-tap race is not a Pro cap")
        XCTAssertNil(RehearsalAddGate.sheet(for: .failed, maxActive: 3))
        XCTAssertNil(RehearsalAddGate.sheet(for: .blockedText, maxActive: 3))
    }

    func testTheSheetCopyTakesItsNumbersFromTheServer() {
        let cap = RehearsalLimitSheetCopy.make(.proCap(limit: 3))
        XCTAssertEqual(cap.title, "You have 3 rehearsals going")
        XCTAssertNil(cap.primary)
        XCTAssertEqual(cap.secondary, "Got it")
        XCTAssertEqual(RehearsalLimitSheetCopy.make(.proCap(limit: 5)).title, "You have 5 rehearsals going")
        let free = RehearsalLimitSheetCopy.make(.freeLimit)
        XCTAssertEqual(free.title, "Free limit reached")
        XCTAssertEqual(free.subtitle, "Your free rehearsal is in use")
        XCTAssertEqual(free.primary, "See Pro")
        XCTAssertEqual(free.secondary, "Not now")
        XCTAssertTrue(free.body.contains("one free rehearsal"))
        XCTAssertEqual(free.bullets.count, 2)
        XCTAssertTrue(free.bullets.contains { $0.contains("Hector (AI tutor)") })
    }

    // MARK: The list

    func testTheListShowsACardPerActiveInTheServersOrder() throws {
        let rows = RehearsalList.rows(state: try state("stateAtCap"), today: "2026-11-28")
        XCTAssertEqual(rows.map(\.id), [c, a, b])
        XCTAssertEqual(rows[0].stagesDone, 0)
        XCTAssertEqual(rows[1].stagesDone, 1)
        XCTAssertEqual(rows[1].nextStageLabel, "The real conversation")
        XCTAssertTrue(rows[1].dateLine.contains("3 days to go"), rows[1].dateLine)
        XCTAssertEqual(rows[2].dateLine, "Date not set yet")
        XCTAssertEqual(rows[1].spoken, "Job interview, \(rows[1].dateLine), 1 of 3 stages done, next: The real conversation")
        XCTAssertFalse(rows.contains { $0.isOverdue })
    }

    func testAnEventThatHasPassedOffersHowDidItGo() throws {
        let rows = RehearsalList.rows(state: try state("state"), today: "2026-12-03")
        XCTAssertTrue(rows[0].isOverdue)
        XCTAssertTrue(rows[0].spoken.hasSuffix(", the event has passed"), rows[0].spoken)
        XCTAssertEqual(rows[0].howDidItGoLabel, "How did it go? Job interview")
        XCTAssertFalse(rows[1].isOverdue, "an undated one is never overdue")
        XCTAssertFalse(rows[1].spoken.contains("passed"))
        let today = RehearsalList.rows(state: try state("state"), today: "2026-12-01")
        XCTAssertFalse(today[0].isOverdue, "the event day is not overdue")
    }

    func testPastShowsTheClosedOnesAtMostThree() throws {
        let past = RehearsalList.past(state: try state("state"))
        XCTAssertEqual(past.count, 1)
        XCTAssertEqual(past[0].chip, "Finished")
        XCTAssertTrue(past[0].detail.contains("3 of 3 stages"), past[0].detail)
        XCTAssertEqual(RehearsalList.pastShown, 3)
    }

    func testTheCounterIsForProOnlyAndTheAddRowSaysWhenItIsFull() throws {
        let two = try state("state")
        XCTAssertEqual(RehearsalList.counter(state: two, pro: .pro), "2 of 3 rehearsals going")
        XCTAssertNil(RehearsalList.counter(state: two, pro: .free))
        XCTAssertNil(RehearsalList.counter(state: two, pro: .unknown))
        XCTAssertNil(RehearsalList.addDetail(state: two, pro: .pro))
        let three = try state("stateAtCap")
        XCTAssertEqual(RehearsalList.addDetail(state: three, pro: .pro), "3 of 3 in use")
        XCTAssertNil(RehearsalList.addDetail(state: three, pro: .free))
    }

    func testTheLapseBannerShowsOnlyWhenRehearsalsMadeUnderProAreStillGoing() throws {
        let three = try state("stateAtCap")
        XCTAssertTrue(RehearsalList.showsLapseBanner(state: three, pro: .free), "a rehearsal with free=false was made under Pro")
        XCTAssertFalse(RehearsalList.showsLapseBanner(state: three, pro: .pro))
        XCTAssertFalse(RehearsalList.showsLapseBanner(state: three, pro: .unknown), "unknown is never 'ended'")
        // A free learner whose only rehearsal is the free one: nothing ended.
        var json = try XCTUnwrap(try api("state") as? [String: Any])
        var list = try XCTUnwrap(json["actives"] as? [[String: Any]])
        list.removeLast()
        json["actives"] = list
        let freeOnly = try XCTUnwrap(RehearsalDecoding.state(from: try JSONSerialization.data(withJSONObject: json)))
        XCTAssertFalse(RehearsalList.showsLapseBanner(state: freeOnly, pro: .free))
        XCTAssertEqual(RehearsalList.lapseButton, "Get Pro back")
    }

    // MARK: Learn: the chip and "+N more"

    func testTheLearnCardCarriesACountChipOnlyForSeveral() throws {
        XCTAssertEqual(RehearsalLearnEntry.chip(state: try state("state")), "2 going")
        XCTAssertEqual(RehearsalLearnEntry.chip(state: try state("stateAtCap")), "3 going")
        XCTAssertNil(RehearsalLearnEntry.chip(state: try state("stateEmpty")))
        XCTAssertNil(RehearsalLearnEntry.chip(state: nil))
        // The card itself still names the nearest event.
        XCTAssertEqual(RehearsalLearnEntry.card(state: try state("state")).title, "Rehearsal")
    }

    func testTheMoreLinkCountsTheOthers() {
        XCTAssertNil(RehearsalLearnEntry.moreLink(count: 0))
        XCTAssertEqual(RehearsalLearnEntry.moreLink(count: 1), "+1 more rehearsal")
        XCTAssertEqual(RehearsalLearnEntry.moreLink(count: 2), "+2 more rehearsals")
        XCTAssertEqual(RehearsalLearnEntry.standaloneLink(count: 2), "Your rehearsals (2)")
        XCTAssertNil(RehearsalLearnEntry.standaloneLink(count: 0))
    }

    // MARK: The path reads pinnedMore

    private func pathData(_ key: String, pinnedMore: Int?) throws -> Data {
        var path = try XCTUnwrap(try json("learning-path.fixtures")[key] as? [String: Any])
        if let pinnedMore { path["pinnedMore"] = pinnedMore }
        return try JSONSerialization.data(withJSONObject: ["path": path])
    }

    func testThePathReadsPinnedMoreAndAbsentIsZero() throws {
        let with = try XCTUnwrap(try LearningPathDecoding.path(from: try pathData("rehearsalStage", pinnedMore: 2)))
        XCTAssertEqual(with.pinnedMore, 2)
        XCTAssertEqual(with.moreRehearsals, 2)
        XCTAssertNotNil(with.pinnedItem)
        let without = try XCTUnwrap(try LearningPathDecoding.path(from: try pathData("rehearsalStage", pinnedMore: nil)))
        XCTAssertNil(without.pinnedMore)
        XCTAssertEqual(without.moreRehearsals, 0)
        let negative = try XCTUnwrap(try LearningPathDecoding.path(from: try pathData("rehearsalStage", pinnedMore: -4)))
        XCTAssertEqual(negative.moreRehearsals, 0)
    }

    /// The path ENGINE is server code; its cases are shared so every platform reads the same answers. What iOS can check is
    /// that every expected pinned item and count in them decodes into the models Learn reads.
    func testEveryExpectedPinnedItemInTheSharedPathCasesDecodes() throws {
        let cases = try XCTUnwrap(try json("rehearsal-path-cases")["cases"] as? [[String: Any]])
        XCTAssertGreaterThanOrEqual(cases.count, 12)
        var sawMore = false
        for c in cases {
            let name = (c["name"] as? String) ?? "?"
            let expected = try XCTUnwrap(c["expected"] as? [String: Any], name)
            let pinned = try XCTUnwrap(expected["pinned"] as? [Any], name)
            let decoded = try JSONDecoder().decode([PathPinned].self, from: try JSONSerialization.data(withJSONObject: pinned))
            XCTAssertEqual(decoded.count, pinned.count, name)
            let more = try XCTUnwrap(expected["pinnedMore"] as? Int, name)
            if more > 0 { sawMore = true }
            // The same count, carried by a path, reads back as the "+N more" the card shows.
            let path = try XCTUnwrap(try LearningPathDecoding.path(from: try pathData("onTrack", pinnedMore: more)), name)
            XCTAssertEqual(path.moreRehearsals, more, name)
            XCTAssertEqual(RehearsalLearnEntry.moreLink(count: path.moreRehearsals) != nil, more > 0, name)
        }
        XCTAssertTrue(sawMore, "the shared cases include a path with other rehearsals going")
    }

    // MARK: The feature check: retry without hammering

    func testTheProbeSeparatesAFailureToAskFromAnAnswerOfOff() async {
        let base = URL(string: "https://example.test")!
        func probe(_ status: Int, _ body: String) async -> RehearsalFeature.Probe {
            await RehearsalFeature.probe(baseURL: base) { _ in
                (Data(body.utf8), HTTPURLResponse(url: base, statusCode: status, httpVersion: nil, headerFields: nil)!)
            }
        }
        let on = await probe(200, #"{"features":{"rehearsals":true}}"#)
        XCTAssertEqual(on, .on)
        let off = await probe(200, #"{"features":{"rehearsals":false}}"#)
        XCTAssertEqual(off, .off)
        let none = await probe(200, #"{}"#)
        XCTAssertEqual(none, .off, "an answer with no switch is the server saying off")
        let server = await probe(503, "")
        XCTAssertEqual(server, .unknown)
        let junk = await probe(200, "not json")
        XCTAssertEqual(junk, .unknown)
        let thrown = await RehearsalFeature.probe(baseURL: base) { _ in throw URLError(.timedOut) }
        XCTAssertEqual(thrown, .unknown)
    }

    func testIsEnabledIsStillFalseForEverythingButOn() async {
        let base = URL(string: "https://example.test")!
        let timedOut = await RehearsalFeature.isEnabled(baseURL: base) { _ in throw URLError(.timedOut) }
        XCTAssertFalse(timedOut)
        let on = await RehearsalFeature.isEnabled(baseURL: base) { _ in
            (Data(#"{"features":{"rehearsals":true}}"#.utf8), HTTPURLResponse(url: base, statusCode: 200, httpVersion: nil, headerFields: nil)!)
        }
        XCTAssertTrue(on)
    }

    func testAFailedCheckIsAskedAgainButNotImmediately() {
        let t0 = Date(timeIntervalSince1970: 1_000_000)
        var retry = RehearsalFeatureRetry()
        XCTAssertTrue(retry.shouldCheck(now: t0), "never asked: ask")
        retry.begin(now: t0)
        XCTAssertFalse(retry.shouldCheck(now: t0.addingTimeInterval(1)), "one in flight: a second trigger does not send another")
        retry.record(.unknown, now: t0.addingTimeInterval(5))
        XCTAssertFalse(retry.shouldCheck(now: t0.addingTimeInterval(5 + 29)), "too soon after a failure")
        XCTAssertTrue(retry.shouldCheck(now: t0.addingTimeInterval(5 + 30)), "the card must not stay hidden until relaunch")
    }

    func testTheWaitAfterRepeatedFailuresDoublesAndStopsAtTenMinutes() {
        var now = Date(timeIntervalSince1970: 2_000_000)
        var retry = RehearsalFeatureRetry()
        var waits: [TimeInterval] = []
        for _ in 0..<8 {
            XCTAssertTrue(retry.shouldCheck(now: now))
            retry.begin(now: now)
            retry.record(.unknown, now: now)
            waits.append(retry.wait)
            XCTAssertFalse(retry.shouldCheck(now: now.addingTimeInterval(retry.wait - 1)))
            now = now.addingTimeInterval(retry.wait)
        }
        XCTAssertEqual(waits, [30, 60, 120, 240, 480, 600, 600, 600])
    }

    func testAnAnsweredOnIsNeverAskedAgain() {
        let t0 = Date(timeIntervalSince1970: 3_000_000)
        var retry = RehearsalFeatureRetry()
        retry.begin(now: t0)
        retry.record(.on, now: t0)
        XCTAssertFalse(retry.shouldCheck(now: t0.addingTimeInterval(86_400)))
    }

    func testAnAnsweredOffIsAskedAgainOnlyEveryTenMinutes() {
        let t0 = Date(timeIntervalSince1970: 4_000_000)
        var retry = RehearsalFeatureRetry()
        retry.begin(now: t0)
        retry.record(.off, now: t0)
        XCTAssertFalse(retry.shouldCheck(now: t0.addingTimeInterval(599)))
        XCTAssertTrue(retry.shouldCheck(now: t0.addingTimeInterval(600)))
    }

    func testASuccessAfterFailuresResetsTheBackoff() {
        let t0 = Date(timeIntervalSince1970: 5_000_000)
        var retry = RehearsalFeatureRetry()
        for _ in 0..<3 { retry.begin(now: t0); retry.record(.unknown, now: t0) }
        XCTAssertEqual(retry.wait, 120)
        retry.begin(now: t0)
        retry.record(.off, now: t0)
        retry.begin(now: t0.addingTimeInterval(600))
        retry.record(.unknown, now: t0.addingTimeInterval(600))
        XCTAssertEqual(retry.wait, 30, "a definite answer in between starts the backoff again")
    }

    // MARK: Review fixes: selection, Pro state, phrases, retry

    func testTheRehearsalOnScreenStaysPinnedWhenAnAdjustReordersTheList() throws {
        // Moving A's date past B's: the server now sends [B, A]. A learner who opened A stays on A.
        var json = try XCTUnwrap(try api("state") as? [String: Any])
        let list = try XCTUnwrap(json["actives"] as? [[String: Any]])
        json["actives"] = [list[1], list[0]]
        let reordered = try XCTUnwrap(RehearsalDecoding.state(from: try JSONSerialization.data(withJSONObject: json)))
        XCTAssertEqual(reordered.nearest?.id, b)
        XCTAssertEqual(RehearsalSelection.resolve(selected: a, state: reordered), .select(a))
        XCTAssertEqual(RehearsalSelection.resolve(selected: nil, state: reordered), .select(b), "nothing opened yet: the nearest")
    }

    func testAnOpenedRehearsalThatIsNoLongerActiveGoesBackToTheList() throws {
        let s = try state("state")
        XCTAssertEqual(RehearsalSelection.resolve(selected: "22222222-2222-4222-8222-222222222222", state: s), .list)
        XCTAssertEqual(RehearsalSelection.resolve(selected: a, state: try state("stateEmpty")), .picker)
    }

    func testProIsNeverReadAsFreeWhileTheStoreIsStillLoading() {
        XCTAssertEqual(RehearsalProStatus.resolve(hectorAvailable: nil, storeIsPro: false), .unknown, "store 'no' is not trusted alone")
        XCTAssertEqual(RehearsalProStatus.resolve(hectorAvailable: nil, storeIsPro: nil), .unknown)
        XCTAssertEqual(RehearsalProStatus.resolve(hectorAvailable: nil, storeIsPro: true), .pro)
        XCTAssertEqual(RehearsalProStatus.resolve(hectorAvailable: true, storeIsPro: false), .pro, "the server's answer wins")
        XCTAssertEqual(RehearsalProStatus.resolve(hectorAvailable: false, storeIsPro: nil), .free)
        // An unknown state shows neither the lapse banner nor a blocked Add.
        XCTAssertFalse(RehearsalList.showsLapseBanner(state: try! state("stateAtCap"), pro: .unknown))
    }

    func testARefusedFreeCreateWithNothingGoingUsesTheHistorySheet() {
        XCTAssertTrue(RehearsalAddGate.usesHistorySheet(for: .paywall, hasActive: false))
        XCTAssertFalse(RehearsalAddGate.usesHistorySheet(for: .paywall, hasActive: true))
        XCTAssertFalse(RehearsalAddGate.usesHistorySheet(for: .proNeeded, hasActive: false))
    }

    func testAnEmptyActivesListWithAnActiveSetFallsBackToTheActive() throws {
        var json = try XCTUnwrap(try api("state") as? [String: Any])
        json["actives"] = [Any]()
        let s = try XCTUnwrap(RehearsalDecoding.state(from: try JSONSerialization.data(withJSONObject: json)))
        XCTAssertEqual(s.actives.map(\.id), [a])
        json["active"] = NSNull()
        let none = try XCTUnwrap(RehearsalDecoding.state(from: try JSONSerialization.data(withJSONObject: json)))
        XCTAssertEqual(none.actives, [])
    }

    func testThePhraseStoreKeepsEachRehearsalsPhrasesAndNeverLendsAnothers() throws {
        let suite = "rehearsal-several-\(UUID().uuidString)"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = RehearsalPhraseStore(defaults: defaults)
        let s = try state("stateAtCap")
        store.save(actives: s.actives)
        XCTAssertEqual(store.load(course: "en", rehearsalId: a)?.rehearsalId, a)
        XCTAssertEqual(store.load(course: "en", rehearsalId: c)?.rehearsalId, c)
        XCTAssertNil(store.load(course: "en", rehearsalId: "22222222-2222-4222-8222-222222222222"))
        XCTAssertEqual(store.load(course: "en")?.rehearsalId, c, "no id: the first (nearest) one")
        XCTAssertNil(store.load(course: "fr", rehearsalId: a))
        store.save(actives: [])
        XCTAssertNil(store.load(course: "en"))
    }

    func testACancelledLookIsNotAFailureAndTheNextAppearanceAsksAgain() {
        let t0 = Date(timeIntervalSince1970: 6_000_000)
        var retry = RehearsalFeatureRetry()
        retry.begin(now: t0)
        retry.record(.cancelled, now: t0.addingTimeInterval(1))
        XCTAssertTrue(retry.shouldCheck(now: t0.addingTimeInterval(2)), "cancelled: due again at once")
        XCTAssertEqual(retry.wait, RehearsalFeatureRetry.firstRetry, "and no failure was counted")
    }

    func testAThrowingRequestInACancelledTaskIsCancelledNotUnknown() async {
        let base = URL(string: "https://example.test")!
        let result = await Task {
            withUnsafeCurrentTask { $0?.cancel() }
            return await RehearsalFeature.probe(baseURL: base) { _ in throw URLError(.cancelled) }
        }.value
        XCTAssertEqual(result, .cancelled)
    }

    func testTheLoopWhileOnLearnKnowsWhenTheNextLookIsDue() {
        let t0 = Date(timeIntervalSince1970: 7_000_000)
        var retry = RehearsalFeatureRetry()
        XCTAssertEqual(retry.secondsUntilNextCheck(now: t0), 0)
        retry.begin(now: t0)
        retry.record(.unknown, now: t0)
        XCTAssertEqual(retry.secondsUntilNextCheck(now: t0.addingTimeInterval(10)), 20)
        retry.begin(now: t0.addingTimeInterval(30))
        retry.record(.on, now: t0.addingTimeInterval(30))
        XCTAssertNil(retry.secondsUntilNextCheck(now: t0.addingTimeInterval(31)), "an answered on: no loop")
    }
}

private extension Result {
    var failureValue: Failure? {
        if case .failure(let e) = self { return e }
        return nil
    }
}

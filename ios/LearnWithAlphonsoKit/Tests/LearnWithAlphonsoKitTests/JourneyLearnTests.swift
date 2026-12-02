import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import XCTest
@testable import LearnWithAlphonsoKit

/// Journeys on Learn: the card, the "My situations" strip and the "Helps with" chip. The decisions live in
/// JourneyLearn.swift as pure functions; these tests pin the rules the web's review found (tests/fixtures/journey-api.json
/// is the shared contract): the per-account flag gates everything, a failed read is a retry and never the offer,
/// "Not now" is per account and course, "Helps with" opens a step by key, and an unknown Pro changes nothing here.
final class JourneyLearnTests: XCTestCase {
    // MARK: Helpers

    private func fixtureData(_ name: String) throws -> Data {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
        return try Data(contentsOf: url)
    }

    private func body(_ key: String) throws -> [String: Any] {
        let all = try XCTUnwrap(JSONSerialization.jsonObject(with: fixtureData("journey-api")) as? [String: Any])
        return try XCTUnwrap(all[key] as? [String: Any], "journey-api.json has no \(key)")
    }

    private func state(_ key: String, edit: (inout [String: Any]) -> Void = { _ in }) throws -> JourneyState {
        var object = try body(key)
        edit(&object)
        let data = try JSONSerialization.data(withJSONObject: object)
        return try XCTUnwrap(JourneyDecoding.state(from: data), "\(key) did not decode")
    }

    private func edited(_ key: String, journey edit: (inout [String: Any]) -> Void) throws -> JourneyState {
        try state(key) { object in
            var journey = object["journey"] as? [String: Any] ?? [:]
            edit(&journey)
            object["journey"] = journey
        }
    }

    private var copy: JourneyCopy { JourneyCopy.bundled! }

    private final class MemoryStore: JourneyDismissalStore {
        struct Boom: Error {}
        var values: [String: Data] = [:]
        var readThrows = false
        var writeThrows = false
        func read(_ key: String) throws -> Data? {
            if readThrows { throw Boom() }
            return values[key]
        }
        func write(_ key: String, _ value: Data) throws {
            if writeThrows { throw Boom() }
            values[key] = value
        }
    }

    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    private func card(
        _ load: JourneyLearnLoad?, course: String = "fr", user: String? = "u1", store: JourneyDismissalStore = MemoryStore(),
        visit: Set<String> = [], at: Date? = nil
    ) -> JourneyLearnCard {
        JourneyLearnLogic.card(
            load: load, course: course, userID: user, copy: copy, store: store, dismissedThisVisit: visit, now: at ?? now)
    }

    // MARK: The per-account flag gates everything

    private final class Counter: @unchecked Sendable { var calls = 0 }

    func testNothingIsFetchedUnlessTheFlagIsKnownOn() async throws {
        let ready = try state("active_dated")
        for flag: RehearsalFeature.Probe in [.off, .unknown, .cancelled] {
            let counter = Counter()
            let load = await JourneyLearnLoader.load(flag: flag, course: "fr") { _ in
                counter.calls += 1
                return .success(ready)
            }
            XCTAssertEqual(load, .off, "\(flag)")
            XCTAssertEqual(counter.calls, 0, "\(flag): /api/journey must not be called")
        }
        let counter = Counter()
        let on = await JourneyLearnLoader.load(flag: .on, course: "fr") { course in
            counter.calls += 1
            XCTAssertEqual(course, "fr")
            return .success(ready)
        }
        XCTAssertEqual(on, .ready(ready))
        XCTAssertEqual(counter.calls, 1)
    }

    func testAFailedReadWithTheFlagOnIsFailedNeverOff() async {
        for error: JourneyError in [.failed, .retry, .auth, .notEnabled] {
            let load = await JourneyLearnLoader.load(flag: .on, course: "fr") { _ in .failure(error) }
            XCTAssertEqual(load, .failed, "\(error): a failed read is a retry, not nothing and not no journey")
        }
    }

    func testCourseNamesComeFromTheAppCatalog() {
        for code in ["en", "fr", "es"] {
            XCTAssertEqual(JourneyLearnLogic.courseLabel(code), FirstRun.courseNames[code])
        }
    }

    func testFlagOffOrUnknownShowsNothingAtAll() throws {
        XCTAssertEqual(card(.off), .none)
        XCTAssertEqual(card(nil), .none)
        XCTAssertNil(JourneyLearnLogic.strip(load: .off, course: "fr", copy: copy))
        XCTAssertNil(JourneyLearnLogic.strip(load: nil, course: "fr", copy: copy))
        XCTAssertNil(JourneyLearnLogic.helpsWith(load: .off, course: "fr", unitID: "fra2p3u1", copy: copy))
        XCTAssertNil(JourneyLearnLogic.helpsWith(load: nil, course: "fr", unitID: "fra2p3u1", copy: copy))
    }

    func testFlagProbeReadsTheLearnersOwnAnswerWithTheirToken() async throws {
        func probe(_ json: String, status: Int = 200, token: String? = "tok", counter: Counter = Counter(), headers: HeadersBox = HeadersBox()) async -> RehearsalFeature.Probe {
            await JourneysFeature.probe(
                baseURL: URL(string: "https://example.test")!, accessToken: { token },
                requester: { request in
                    counter.calls += 1
                    headers.authorization = request.value(forHTTPHeaderField: "Authorization")
                    headers.path = request.url?.path
                    return (Data(json.utf8), HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
                })
        }
        let box = HeadersBox()
        let on = await probe(#"{"features":{"journeys":true}}"#, headers: box)
        XCTAssertEqual(on, .on)
        XCTAssertEqual(box.authorization, "Bearer tok")
        XCTAssertEqual(box.path, "/api/app-config")
        let off = await probe(#"{"features":{"journeys":false}}"#)
        XCTAssertEqual(off, .off)
        let missing = await probe(#"{"features":{}}"#)
        XCTAssertEqual(missing, .off)
        let stringTrue = await probe(#"{"features":{"journeys":"true"}}"#)
        XCTAssertEqual(stringTrue, .off, "only a real true is on")
        let bad = await probe(#"{"features":{"journeys":true}}"#, status: 500)
        XCTAssertEqual(bad, .unknown)
        let junk = await probe("not json")
        XCTAssertEqual(junk, .unknown)
        let counter = Counter()
        let noToken = await probe(#"{"features":{"journeys":true}}"#, token: nil, counter: counter)
        XCTAssertEqual(noToken, .unknown, "no signed-in account: never on")
        XCTAssertEqual(counter.calls, 0)
    }

    private final class HeadersBox: @unchecked Sendable {
        var authorization: String?
        var path: String?
    }

    func testFlagProbeThatThrowsIsUnknownNotOn() async {
        struct Down: Error {}
        let result = await JourneysFeature.probe(
            baseURL: URL(string: "https://example.test")!, accessToken: { "tok" }, requester: { _ in throw Down() })
        XCTAssertEqual(result, .unknown)
    }

    // MARK: A failed read

    func testFailedReadIsARetryRowAndNeverTheOffer() throws {
        let result = card(.failed)
        guard case .retry(let message, let button) = result else { return XCTFail("expected a retry row, got \(result)") }
        XCTAssertEqual(message, copy.text("error_load"))
        XCTAssertEqual(button, copy.text("retry"))
        // And a failed read leaves the strip and the chip out.
        XCTAssertNil(JourneyLearnLogic.strip(load: .failed, course: "fr", copy: copy))
        XCTAssertNil(JourneyLearnLogic.helpsWith(load: .failed, course: "fr", unitID: "fra2p3u1", copy: copy))
    }

    func testJourneysOffForTheAccountShowsNothing() throws {
        XCTAssertEqual(card(.ready(try state("journeys_off"))), .none)
    }

    // MARK: The offer, and "Not now"

    func testOfferShowsWhenJourneysAreAvailableAndNoneStarted() throws {
        let result = card(.ready(try state("none_available_only")))
        guard case .offer(let offer) = result else { return XCTFail("expected the offer, got \(result)") }
        XCTAssertEqual(offer.title, copy.text("card_offer"))
        XCTAssertEqual(offer.line, copy.text("pick_free_line"))
        XCTAssertEqual(offer.action, copy.text("card_offer_action"), "the offer has a visible primary button")
        XCTAssertEqual(offer.action, "Plan a journey")
        XCTAssertEqual(offer.notNow, copy.text("pick_not_now"))
        XCTAssertEqual(offer.label, copy.text("card_label_offer"))
    }

    func testOfferIsHiddenWhenNothingIsAvailable() throws {
        let empty = try state("none_available_only") { $0["available"] = [Any]() }
        XCTAssertEqual(card(.ready(empty)), .none, "a card that opens an empty pick screen is a dead feature")
    }

    func testNotNowIsKeptPerAccountAndCourse() throws {
        let ready = JourneyLearnLoad.ready(try state("none_available_only"))
        let store = MemoryStore()
        let key = JourneyOfferDismissal.key(userID: "u1", course: "fr")
        XCTAssertTrue(JourneyOfferDismissal.dismiss(key: key, store: store, now: now))
        XCTAssertEqual(card(ready, course: "fr", user: "u1", store: store), .none, "hidden for that account and course")
        guard case .offer = card(ready, course: "fr", user: "u2", store: store) else { return XCTFail("another account still sees it") }
        guard case .offer = card(ready, course: "es", user: "u1", store: store) else { return XCTFail("another course still sees it") }
        XCTAssertNotEqual(key, JourneyOfferDismissal.key(userID: "u2", course: "fr"))
        XCTAssertNotEqual(key, JourneyOfferDismissal.key(userID: "u1", course: "es"))
    }

    func testNotNowHidesFourteenDaysThenTwiceMeansNever() throws {
        let ready = JourneyLearnLoad.ready(try state("none_available_only"))
        let store = MemoryStore()
        let key = JourneyOfferDismissal.key(userID: "u1", course: "fr")
        let day: TimeInterval = 86_400
        JourneyOfferDismissal.dismiss(key: key, store: store, now: now)
        XCTAssertEqual(card(ready, store: store, at: now.addingTimeInterval(13 * day)), .none)
        guard case .offer = card(ready, store: store, at: now.addingTimeInterval(14 * day + 1)) else {
            return XCTFail("the offer returns after 14 days")
        }
        let later = now.addingTimeInterval(15 * day)
        JourneyOfferDismissal.dismiss(key: key, store: store, now: later)
        XCTAssertEqual(card(ready, store: store, at: later.addingTimeInterval(400 * day)), .none, "the second Not now is for good")
    }

    func testAThrowingStoreNeverBreaksTheCard() throws {
        let ready = JourneyLearnLoad.ready(try state("none_available_only"))
        let store = MemoryStore()
        store.readThrows = true
        guard case .offer = card(ready, store: store) else { return XCTFail("an unreadable store means not dismissed") }
        store.readThrows = false
        store.writeThrows = true
        let key = JourneyOfferDismissal.key(userID: "u1", course: "fr")
        XCTAssertFalse(JourneyOfferDismissal.dismiss(key: key, store: store, now: now))
        // The write failed, but the visit remembers the tap: the card hides for this visit.
        XCTAssertEqual(card(ready, store: store, visit: [key]), .none)
    }

    // MARK: The active journey, another course

    func testActiveCardFromTheServersWords() throws {
        let result = card(.ready(try state("active_dated")))
        guard case .active(let a) = result else { return XCTFail("expected the active card, got \(result)") }
        XCTAssertEqual(a.label, "Your journey")
        XCTAssertTrue(a.title.hasPrefix("Your journey: "), a.title)
        XCTAssertNil(a.draftChip, "an approved journey carries no draft chip")
        XCTAssertEqual(a.body, "Visit a service counter. Nothing due today")
        XCTAssertEqual(a.linkLabel, copy.text("strip_all_steps"), "not due: All steps, not Continue")
        XCTAssertEqual(a.stepKey, "counter")
        XCTAssertEqual(a.aiLabel, "Tutors are AI")
    }

    func testDueStepOffersContinueAndOpensThatStepByKey() throws {
        guard case .active(let a) = card(.ready(try state("not_sure_yet"))) else { return XCTFail("expected active") }
        XCTAssertEqual(a.linkLabel, copy.text("home_continue"))
        XCTAssertEqual(a.stepKey, "place")
        XCTAssertEqual(a.body, "Find a place to live. ")
    }

    func testCompleteJourneyShowsTheClosingLinesAndNoStep() throws {
        guard case .active(let a) = card(.ready(try state("complete"))) else { return XCTFail("expected active") }
        XCTAssertEqual(a.body, "\(copy.text("home_complete_title")!). \(copy.text("home_complete_body")!)")
        XCTAssertNil(a.stepKey)
    }

    func testAJourneyInAnotherCourseIsOnlyTheSwitchCourseLine() throws {
        let line = "Your journey is in French. Switch to French to continue."
        XCTAssertEqual(card(.ready(try state("active_dated")), course: "en"), .otherCourse(line: line))
        XCTAssertEqual(card(.ready(try state("other_course")), course: "en"), .otherCourse(line: line))
        // otherCourseJourney alone (no journey object) is the same line, and never the offer.
        let only = try state("other_course") { $0["journey"] = NSNull() }
        XCTAssertEqual(card(.ready(only), course: "en"), .otherCourse(line: line))
        XCTAssertNil(JourneyLearnLogic.strip(load: .ready(try state("active_dated")), course: "en", copy: copy))
        XCTAssertNil(JourneyLearnLogic.helpsWith(load: .ready(try state("active_dated")), course: "en", unitID: "fra2p3u1", copy: copy))
    }

    func testProUnknownShowsNoChipNoLockAndTheSameCardAsPro() throws {
        guard case .active(let unknown) = card(.ready(try state("pro_null"))),
              case .active(let free) = card(.ready(try state("free_pro_false"))) else { return XCTFail("expected active cards") }
        XCTAssertNil(try state("pro_null").pro)
        for a in [unknown, free] {
            let all = [a.label, a.title, a.body, a.linkLabel, a.aiLabel, a.draftChip ?? ""].joined(separator: "|")
            XCTAssertFalse(all.contains(copy.text("chip_pro")!), "no Pro chip on Learn: \(all)")
            XCTAssertFalse(all.contains(copy.text("chip_free")!), "no Free chip on Learn: \(all)")
        }
        guard case .active(let pro) = card(.ready(try state("pro_null") { $0["pro"] = true })) else { return XCTFail("expected active") }
        XCTAssertEqual(unknown, pro, "Learn's card does not depend on Pro: unknown looks like Pro")
    }

    // MARK: "My situations"

    func testStripShowsAtMostThreeChipsWithTheServersDates() throws {
        let strip = try XCTUnwrap(JourneyLearnLogic.strip(load: .ready(try state("active_dated")), course: "fr", copy: copy))
        XCTAssertEqual(strip.title, "My situations")
        XCTAssertEqual(strip.chips.map(\.stepKey), ["counter", "clinic", "firstday"])
        XCTAssertEqual(strip.chips[0].fromLine, "Practise from Thu 17 Dec")

        let five = try edited("active_dated") { journey in
            let sits = journey["situations"] as! [[String: Any]]
            journey["situations"] = sits + sits.map { s in var t = s; t["stepKey"] = "x" + (s["stepKey"] as! String); return t }
        }
        let capped = try XCTUnwrap(JourneyLearnLogic.strip(load: .ready(five), course: "fr", copy: copy))
        XCTAssertEqual(capped.chips.count, 3)
    }

    func testStripWithNoDateSaysNoDateYet() throws {
        let strip = try XCTUnwrap(JourneyLearnLogic.strip(load: .ready(try state("not_sure_yet")), course: "fr", copy: copy))
        XCTAssertEqual(strip.chips.map(\.fromLine), ["No date yet", "No date yet", "No date yet"])
    }

    func testStripIsHiddenWhenThereAreNoSituationsOrNoJourney() throws {
        XCTAssertNil(JourneyLearnLogic.strip(load: .ready(try state("complete")), course: "fr", copy: copy))
        XCTAssertNil(JourneyLearnLogic.strip(load: .ready(try state("none_available_only")), course: "fr", copy: copy))
        XCTAssertNil(JourneyLearnLogic.strip(load: .ready(try state("journeys_off")), course: "fr", copy: copy))
    }

    func testShortDayUsesFixedEnglishNames() {
        XCTAssertEqual(JourneyLearnLogic.shortDay("2026-12-03"), "Thu 3 Dec")
        XCTAssertEqual(JourneyLearnLogic.shortDay("2026-12-01"), "Tue 1 Dec")
        XCTAssertEqual(JourneyLearnLogic.shortDay("2027-02-26"), "Fri 26 Feb")
        XCTAssertNil(JourneyLearnLogic.shortDay("soon"))
        XCTAssertNil(JourneyLearnLogic.shortDay("2026-13-01"))
    }

    // MARK: "Helps with"

    func testHelpsWithOpensTheStepByKeyNotByTitle() throws {
        let ready = JourneyLearnLoad.ready(try state("active_dated"))
        let chip = try XCTUnwrap(JourneyLearnLogic.helpsWith(load: ready, course: "fr", unitID: "fra2p3u1", copy: copy))
        XCTAssertEqual(chip.text, "Helps with: Visit a service counter")
        XCTAssertEqual(chip.stepKey, "counter")

        // A unit that helps two steps lists both titles and opens the situation that lists it.
        let both = try XCTUnwrap(JourneyLearnLogic.helpsWith(
            load: .ready(try state("not_sure_yet")), course: "fr", unitID: "fra1p2u1", copy: copy))
        XCTAssertEqual(both.text, "Helps with: Find a place to live, Open a bank account")
        XCTAssertEqual(both.stepKey, "place")

        // The title the chip prints does not match any situation title: the key still comes from helpsUnits.
        let renamed = try edited("active_dated") { journey in
            journey["helpsWith"] = ["fra2p3u1": ["A reworded heading"]]
        }
        let byKey = try XCTUnwrap(JourneyLearnLogic.helpsWith(load: .ready(renamed), course: "fr", unitID: "fra2p3u1", copy: copy))
        XCTAssertEqual(byKey.text, "Helps with: A reworded heading")
        XCTAssertEqual(byKey.stepKey, "counter")
    }

    func testHelpsWithForAUnitNoSituationListsOpensTheJourneyHome() throws {
        // fra1p1u1 helps "Small talk with colleagues", a step further out that is not among the three situations.
        let chip = try XCTUnwrap(JourneyLearnLogic.helpsWith(
            load: .ready(try state("active_dated")), course: "fr", unitID: "fra1p1u1", copy: copy))
        XCTAssertEqual(chip.text, "Helps with: Small talk with colleagues")
        XCTAssertNil(chip.stepKey)
    }

    func testHelpsWithOnlyForListedUnits() throws {
        let ready = JourneyLearnLoad.ready(try state("active_dated"))
        XCTAssertNil(JourneyLearnLogic.helpsWith(load: ready, course: "fr", unitID: "not-a-unit", copy: copy))
        XCTAssertNil(JourneyLearnLogic.helpsWith(load: .ready(try state("complete")), course: "fr", unitID: "fra2p3u1", copy: copy))
    }

    func testLearnWordsAreAllInTheBundledCopy() {
        for key in ["card_draft", "strip_title", "card_label_active", "card_label_offer", "card_title", "card_offer", "card_offer_action",
                    "card_other_course", "unit_helps_with", "status_from", "status_no_date", "error_load", "retry",
                    "pick_not_now", "pick_free_line", "home_continue", "strip_all_steps", "ai_label"] {
            XCTAssertNotNil(copy.text(key), "journey-copy.json is missing \(key)")
        }
    }
}

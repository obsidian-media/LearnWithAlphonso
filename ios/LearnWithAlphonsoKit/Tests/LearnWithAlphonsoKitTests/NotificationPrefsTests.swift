import Foundation
import XCTest
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
@testable import LearnWithAlphonsoKit

/// The prefs model, its three RPCs and the write-locally-first cache, against Fixtures/notification-prefs.json (a
/// byte-for-byte copy of the contract the SQL and the web tests run).
final class NotificationPrefsTests: XCTestCase {
    private func fixture() throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle.module.url(forResource: "notification-prefs", withExtension: "json", subdirectory: "Fixtures"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private func cache() -> NotificationPrefsCache {
        let name = "np-\(UUID().uuidString)"
        let d = UserDefaults(suiteName: name)!
        d.removePersistentDomain(forName: name)
        return NotificationPrefsCache(defaults: d)
    }

    private final class Captured: @unchecked Sendable {
        private let lock = NSLock()
        private var items: [URLRequest] = []
        func add(_ r: URLRequest) { lock.lock(); items.append(r); lock.unlock() }
        var all: [URLRequest] { lock.lock(); defer { lock.unlock() }; return items }
    }

    private func client(status: Int = 200, body: String, captured: Captured) -> ProgressSyncClient {
        ProgressSyncClient(supabaseURL: URL(string: "https://x.test")!, anonKey: "k", accessToken: "jwt") { request in
            captured.add(request)
            return (Data(body.utf8), HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
        }
    }

    private func patch(from object: [String: Any]) -> NotificationPrefsPatch {
        NotificationPrefsPatch(
            streak: object["streak"] as? Bool, practice: object["practice"] as? Bool, rehearsal: object["rehearsal"] as? Bool,
            hearts: object["hearts"] as? Bool, recap: object["recap"] as? Bool, friends: object["friends"] as? Bool,
            studyMinute: object["study_minute"] as? Int)
    }

    // MARK: - Model

    func testTheDefaultsAreTheFixturesDefaults() throws {
        let d = try XCTUnwrap(fixture()["defaults"] as? [String: Any])
        let defaults = NotificationPrefs.defaults
        XCTAssertEqual(defaults.streak, d["streak"] as? Bool)
        XCTAssertEqual(defaults.practice, d["practice"] as? Bool)
        XCTAssertEqual(defaults.rehearsal, d["rehearsal"] as? Bool)
        XCTAssertEqual(defaults.hearts, d["hearts"] as? Bool)
        XCTAssertEqual(defaults.recap, d["recap"] as? Bool)
        XCTAssertEqual(defaults.friends, d["friends"] as? Bool)
        XCTAssertEqual(defaults.studyMinute, d["study_minute"] as? Int)
    }

    func testStudyMinuteRangeIsThePickersRange() throws {
        let keys = try XCTUnwrap(fixture()["keys"] as? [String: Any])
        let range = try XCTUnwrap(keys["studyMinute"] as? [String: Int])
        let options = NotificationPrefs.studyMinuteOptions()
        XCTAssertEqual(options.first, range["min"])
        XCTAssertEqual(options.last, range["max"])
        XCTAssertEqual(options.count, 53)  // 08:00 to 21:00 in quarter hours
        let step = try XCTUnwrap(range["step"])
        XCTAssertEqual(Set(zip(options, options.dropFirst()).map { $1 - $0 }), Set([step]))
        XCTAssertTrue(NotificationPrefs.isValidStudyMinute(1080))
        XCTAssertFalse(NotificationPrefs.isValidStudyMinute(470))
        XCTAssertFalse(NotificationPrefs.isValidStudyMinute(1275))
        XCTAssertFalse(NotificationPrefs.isValidStudyMinute(500))
    }

    func testEveryValidFixturePatchAppliedToTheDefaultsGivesTheFixtureRow() throws {
        let list = try XCTUnwrap(fixture()["validPatches"] as? [[String: Any]])
        XCTAssertFalse(list.isEmpty)
        for c in list {
            let name = c["name"] as? String ?? ""
            let applied = NotificationPrefs.defaults.applying(patch(from: try XCTUnwrap(c["patch"] as? [String: Any])))
            let row = try XCTUnwrap(c["response"] as? [String: Any])
            let data = try JSONSerialization.data(withJSONObject: row)
            XCTAssertEqual(applied, try JSONDecoder().decode(NotificationPrefs.self, from: data), name)
        }
    }

    func testAPatchSendsOnlyItsKeysUnderTheDatabaseNames() {
        let json = NotificationPrefsPatch(hearts: true, studyMinute: 1260).jsonObject
        XCTAssertEqual(Set(json.keys), ["hearts", "study_minute"])
        XCTAssertEqual(json["hearts"] as? Bool, true)
        XCTAssertEqual(json["study_minute"] as? Int, 1260)
        XCTAssertTrue(NotificationPrefsPatch().isEmpty)
        XCTAssertFalse(NotificationPrefsPatch(recap: false).isEmpty)
        let merged = NotificationPrefsPatch(streak: true, recap: true).merged(with: NotificationPrefsPatch(streak: false))
        XCTAssertEqual(merged, NotificationPrefsPatch(streak: false, recap: true))
    }

    func testADecoderRefusesAMalformedRow() {
        let good = #"{"streak":true,"practice":true,"rehearsal":false,"hearts":false,"recap":true,"friends":true,"study_minute":1080,"updated_at":null}"#
        XCTAssertNoThrow(try JSONDecoder().decode(NotificationPrefs.self, from: Data(good.utf8)))
        let badTime = good.replacingOccurrences(of: "1080", with: "1275")
        XCTAssertThrowsError(try JSONDecoder().decode(NotificationPrefs.self, from: Data(badTime.utf8)))
        let badSwitch = good.replacingOccurrences(of: "\"streak\":true", with: "\"streak\":1")
        XCTAssertThrowsError(try JSONDecoder().decode(NotificationPrefs.self, from: Data(badSwitch.utf8)))
        let missing = good.replacingOccurrences(of: "\"friends\":true,", with: "")
        XCTAssertThrowsError(try JSONDecoder().decode(NotificationPrefs.self, from: Data(missing.utf8)))
    }

    // MARK: - RPCs

    func testGetIsTheOwnRpcAndAcceptsARowOrAOneRowArray() async throws {
        let row = #"{"streak":true,"practice":true,"rehearsal":false,"hearts":false,"recap":true,"friends":true,"study_minute":1080,"updated_at":null}"#
        for body in [row, "[\(row)]"] {
            let captured = Captured()
            let prefs = try await client(body: body, captured: captured).fetchNotificationPrefs()
            XCTAssertEqual(prefs, .defaults)
            let request = try XCTUnwrap(captured.all.first)
            XCTAssertEqual(request.url?.path, "/rest/v1/rpc/get_my_notification_prefs")
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer jwt")
        }
    }

    func testSetSendsTheWrappedPatchAndReturnsTheRow() async throws {
        let captured = Captured()
        let row = #"{"streak":true,"practice":true,"rehearsal":false,"hearts":true,"recap":true,"friends":true,"study_minute":1260,"updated_at":"2026-12-02T10:00:00+00:00"}"#
        let prefs = try await client(body: row, captured: captured).saveNotificationPrefs(NotificationPrefsPatch(hearts: true, studyMinute: 1260))
        XCTAssertEqual(prefs.hearts, true)
        XCTAssertEqual(prefs.studyMinute, 1260)
        let request = try XCTUnwrap(captured.all.first)
        XCTAssertEqual(request.url?.path, "/rest/v1/rpc/set_my_notification_prefs")
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: try XCTUnwrap(request.httpBody)) as? [String: Any])
        let sent = try XCTUnwrap(body["_patch"] as? [String: Any])
        XCTAssertEqual(Set(sent.keys), ["hearts", "study_minute"])
    }

    func testAServerRefusalOrAMalformedRowThrows() async {
        let refused = client(status: 400, body: #"{"code":"22023","message":"unknown key"}"#, captured: Captured())
        do { _ = try await refused.saveNotificationPrefs(NotificationPrefsPatch(hearts: true)); XCTFail("expected a throw") } catch {}
        let malformed = client(body: #"{"streak":true}"#, captured: Captured())
        do { _ = try await malformed.fetchNotificationPrefs(); XCTFail("expected a throw") } catch {}
    }

    func testReportLocalPlanSendsDayAndPlannedPairs() async throws {
        let captured = Captured()
        let written = try await client(body: "2", captured: captured).reportLocalPlan([(day: "2026-12-02", planned: 2), (day: "2026-12-03", planned: 1)])
        XCTAssertEqual(written, 2)
        let request = try XCTUnwrap(captured.all.first)
        XCTAssertEqual(request.url?.path, "/rest/v1/rpc/report_local_plan")
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: try XCTUnwrap(request.httpBody)) as? [String: Any])
        let days = try XCTUnwrap(body["_days"] as? [[String: Any]])
        XCTAssertEqual(days.count, 2)
        XCTAssertEqual(days[0]["day"] as? String, "2026-12-02")
        XCTAssertEqual(days[0]["planned"] as? Int, 2)
        XCTAssertEqual(days[1]["planned"] as? Int, 1)
    }

    // MARK: - The phone's copy and the write-locally-first rule

    private struct Refused: Error {}

    func testAnEmptyCacheIsTheDefaults() {
        XCTAssertEqual(cache().load(), .defaults)
        XCTAssertTrue(cache().pending().isEmpty)
    }

    func testAToggleChangesTheLocalValueAtOnceAndKeepsTheServerWriteOwedWhenItFails() async {
        let c = cache()
        let result = await NotificationPrefsSync.apply(NotificationPrefsPatch(streak: false), cache: c) { _ in throw Refused() }
        XCTAssertFalse(result.streak)
        XCTAssertFalse(c.load().streak)
        XCTAssertEqual(c.pending(), NotificationPrefsPatch(streak: false))
    }

    func testASuccessfulWriteSettlesWhatWasOwed() async {
        let c = cache()
        let result = await NotificationPrefsSync.apply(NotificationPrefsPatch(recap: false), cache: c) { owed in
            NotificationPrefs.defaults.applying(owed)
        }
        XCTAssertFalse(result.recap)
        XCTAssertTrue(c.pending().isEmpty)
        XCTAssertFalse(c.load().recap)
    }

    func testTwoQuickChangesAreBothOwedAndSentTogether() async {
        let c = cache()
        _ = await NotificationPrefsSync.apply(NotificationPrefsPatch(streak: false), cache: c) { _ in throw Refused() }
        final class Seen: @unchecked Sendable { var patch: NotificationPrefsPatch? }
        let seen = Seen()
        _ = await NotificationPrefsSync.apply(NotificationPrefsPatch(hearts: true), cache: c) { owed in
            seen.patch = owed
            return NotificationPrefs.defaults.applying(owed)
        }
        XCTAssertEqual(seen.patch, NotificationPrefsPatch(streak: false, hearts: true))
        XCTAssertTrue(c.pending().isEmpty)
        XCTAssertEqual(c.load().streak, false)
        XCTAssertEqual(c.load().hearts, true)
    }

    func testRefreshSendsWhatIsOwedBeforeReadingAndOfflineTheCacheStands() async {
        let c = cache()
        _ = await NotificationPrefsSync.apply(NotificationPrefsPatch(friends: false), cache: c) { _ in throw Refused() }
        // Offline: nothing changes, the local choice stands, the change stays owed.
        let offline = await NotificationPrefsSync.refresh(cache: c, fetch: { throw Refused() }, save: { _ in throw Refused() })
        XCTAssertFalse(offline.friends)
        XCTAssertEqual(c.pending(), NotificationPrefsPatch(friends: false))
        // Back online: the owed change goes first, and a stale server row never overwrites it.
        let online = await NotificationPrefsSync.refresh(
            cache: c, fetch: { NotificationPrefs.defaults }, save: { NotificationPrefs.defaults.applying($0) })
        XCTAssertFalse(online.friends)
        XCTAssertTrue(c.pending().isEmpty)
    }

    func testAPermanentRefusalIsDroppedAndTheServersRowIsReadInstead() async {
        let refusal = ProgressSyncError.server(status: 400, message: "unknown key")
        XCTAssertTrue(NotificationPrefsSync.isPermanentRefusal(refusal))
        XCTAssertFalse(NotificationPrefsSync.isPermanentRefusal(ProgressSyncError.server(status: 503, message: nil)))
        XCTAssertFalse(NotificationPrefsSync.isPermanentRefusal(ProgressSyncError.server(status: 429, message: nil)))
        XCTAssertFalse(NotificationPrefsSync.isPermanentRefusal(Refused()))
        let c = cache()
        c.setPending(NotificationPrefsPatch(friends: false))
        let server = NotificationPrefs(streak: false)
        let got = await NotificationPrefsSync.refresh(cache: c, fetch: { server }, save: { _ in throw refusal })
        XCTAssertTrue(c.pending().isEmpty)
        XCTAssertEqual(got, server)
        // A refused write on a toggle is not kept owed either.
        _ = await NotificationPrefsSync.apply(NotificationPrefsPatch(hearts: true), cache: c) { _ in throw refusal }
        XCTAssertTrue(c.pending().isEmpty)
        // A transient failure still is.
        _ = await NotificationPrefsSync.apply(NotificationPrefsPatch(hearts: true), cache: c) { _ in throw ProgressSyncError.server(status: 503, message: nil) }
        XCTAssertEqual(c.pending(), NotificationPrefsPatch(hearts: true))
    }

    func testNothingIsWrittenBackAfterTheAccountChanged() async {
        let c = cache()
        let got = await NotificationPrefsSync.apply(
            NotificationPrefsPatch(recap: false), cache: c,
            save: { NotificationPrefs.defaults.applying($0) }, isCurrent: { false })
        XCTAssertFalse(got.recap)  // the local change was made before the sign-out
        XCTAssertFalse(c.pending().isEmpty)  // not settled, not re-cached from the old account's answer
        let other = cache()
        _ = await NotificationPrefsSync.refresh(
            cache: other, fetch: { NotificationPrefs(streak: false) }, save: { _ in throw Refused() }, isCurrent: { false })
        XCTAssertEqual(other.load(), .defaults)
    }

    func testRefreshAdoptsTheServersRowWhenNothingIsOwed() async {
        let c = cache()
        let server = NotificationPrefs(streak: true, practice: false, rehearsal: true, hearts: false, recap: true, friends: true, studyMinute: 1200)
        let got = await NotificationPrefsSync.refresh(cache: c, fetch: { server }, save: { _ in throw Refused() })
        XCTAssertEqual(got, server)
        XCTAssertEqual(c.load(), server)
    }

    func testThePracticeFactsSurviveARestartAndClearWithTheAccount() {
        let name = "np-practice-\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: name)!
        defaults.removePersistentDomain(forName: name)
        let facts = NotificationPracticeCache(defaults: defaults)
        XCTAssertEqual(facts.load(), NotificationPracticeCache.Facts())
        facts.setDueReviewCount(7)
        facts.setOpenCategories(["articles", "plurals"])
        XCTAssertEqual(NotificationPracticeCache(defaults: defaults).load(), NotificationPracticeCache.Facts(dueReviewCount: 7, weakCategory: "articles"))
        facts.setOpenCategories([])
        facts.setDueReviewCount(-3)
        XCTAssertEqual(facts.load(), NotificationPracticeCache.Facts())
        XCTAssertTrue(AccountCacheKeys.all.contains(NotificationPracticeCache.key))
    }

    func testTheCacheKeysAreClearedAtSignOut() {
        XCTAssertTrue(AccountCacheKeys.all.contains(NotificationPrefsCache.key))
        XCTAssertTrue(AccountCacheKeys.all.contains(NotificationPrefsCache.pendingKey))
    }
}

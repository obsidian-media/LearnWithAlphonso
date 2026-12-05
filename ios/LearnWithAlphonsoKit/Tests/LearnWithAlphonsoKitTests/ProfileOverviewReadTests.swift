import XCTest
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
@testable import LearnWithAlphonsoKit

final class ProfileOverviewReadTests: XCTestCase {
    private final class Log: @unchecked Sendable {
        private let lock = NSLock()
        private var items: [String] = []
        func add(_ s: String) { lock.lock(); items.append(s); lock.unlock() }
        var all: [String] { lock.lock(); defer { lock.unlock() }; return items }
    }

    func testOneBatchedReadWithOneRequestPerSourceAndCourseScopedFilters() async throws {
        let log = Log()
        let client = ProgressSyncClient(supabaseURL: URL(string: "https://x.test")!, anonKey: "k", accessToken: "t") { request in
            log.add(request.url!.path + "?" + (request.url!.query ?? ""))
            var headers: [String: String] = [:]
            var body: Any = [[String: Any]]()
            switch request.url!.path {
            case "/rest/v1/profiles": body = [["display_name": "Ada", "avatar_seed": "animal:fox", "country": "FR"]]
            case "/rest/v1/language_progress": body = [["language": "en", "xp": 120, "cefr_level": "A2", "league_tier": "silver"], ["language": "fr", "xp": 900, "cefr_level": "A1", "league_tier": "sapphire"]]
            case "/rest/v1/user_progress": body = [["streak": 4, "longest_streak": 9, "streak_freezes": 1]]
            case "/rest/v1/review_items":
                if request.url!.query!.contains("saved_word") { headers["Content-Range"] = "0-0/7" }
            case "/rest/v1/mastered_words": headers["Content-Range"] = "0-0/12"
            default: break
            }
            let data = try JSONSerialization.data(withJSONObject: body)
            return (data, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: headers)!)
        }
        let o = try await client.fetchProfileOverview(userID: "u1", course: "en", now: Date(timeIntervalSince1970: 1_793_000_000))
        XCTAssertEqual(o.displayName, "Ada")
        XCTAssertEqual(o.country, "FR")
        XCTAssertEqual(o.savedWords, 7)
        XCTAssertEqual(o.streak, 4)
        XCTAssertEqual(o.longestStreak, 9)
        XCTAssertEqual(o.courses.count, 2)
        // No N+1: 15 table reads plus the friends and league rpcs, each exactly once.
        let calls = log.all
        XCTAssertEqual(calls.count, 17)
        XCTAssertEqual(calls.filter { $0.contains("weakness_label") && $0.contains("language=eq.en") }.count, 1)
        XCTAssertTrue(calls.contains { $0.hasPrefix("/rest/v1/rpc/get_friends_progress") })
    }

    /// A learner with 1500 completions across courses: PostgREST serves 1000 per request, so the profile must ask for
    /// the second page. Without paging only the first 1000 would arrive and the totals below would be short.
    private func completionsClient(log: Log, failSecondPage: Bool) -> ProgressSyncClient {
        let rows: [[String: Any]] = (0..<1500).map { ["lesson_id": "l\($0)", "language": "es", "correct": 1, "total": 2] }
        return ProgressSyncClient(supabaseURL: URL(string: "https://x.test")!, anonKey: "k", accessToken: "t") { request in
            var headers: [String: String] = [:]
            var body: Any = [[String: Any]]()
            var status = 200
            if request.url!.path == "/rest/v1/lesson_completions" {
                log.add(request.url!.query ?? "")
                let items = URLComponents(url: request.url!, resolvingAgainstBaseURL: false)!.queryItems ?? []
                let offset = Int(items.first { $0.name == "offset" }?.value ?? "") ?? 0
                if failSecondPage && offset > 0 {
                    status = 500
                } else {
                    let page = Array(rows[offset..<min(offset + 1000, rows.count)])
                    body = page
                    headers["Content-Range"] = "\(offset)-\(offset + page.count - 1)/1500"
                }
            }
            let data = try JSONSerialization.data(withJSONObject: body)
            return (data, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: headers)!)
        }
    }

    func testEveryLessonCompletionIsReadPastTheThousandRowCap() async throws {
        let log = Log()
        let o = try await completionsClient(log: log, failSecondPage: false)
            .fetchProfileOverview(userID: "u1", course: "es", now: Date(timeIntervalSince1970: 1_793_000_000))
        XCTAssertEqual(o.completions.count, 1500)
        XCTAssertEqual(o.completions.last?.lessonID, "l1499")
        let queries = log.all
        XCTAssertEqual(queries.count, 2)
        XCTAssertTrue(queries[0].contains("offset=0") && queries[0].contains("limit=1000"))
        XCTAssertTrue(queries[1].contains("offset=1000") && queries[1].contains("limit=1000"))
        XCTAssertTrue(queries.allSatisfy { $0.contains("order=id") && $0.contains("user_id=eq.u1") })
    }

    func testAFailedSecondPageFailsTheReadInsteadOfShowingHalfTheCompletions() async {
        let log = Log()
        do {
            _ = try await completionsClient(log: log, failSecondPage: true)
                .fetchProfileOverview(userID: "u1", course: "es", now: Date(timeIntervalSince1970: 1_793_000_000))
            XCTFail("a page-2 error must fail the whole read")
        } catch {
            XCTAssertEqual(log.all.count, 2)
        }
    }

    private func profileDataClient(failLeague: Bool) -> ProgressSyncClient {
        ProgressSyncClient(supabaseURL: URL(string: "https://x.test")!, anonKey: "k", accessToken: "t") { request in
            var headers: [String: String] = [:]
            var body: Any = [[String: Any]]()
            var status = 200
            switch request.url!.path {
            case "/rest/v1/profiles": body = [["display_name": "Ada"]]
            case "/rest/v1/mastered_words": headers["Content-Range"] = "0-0/12"
            case "/rest/v1/rpc/get_my_league_standing":
                if failLeague { status = 500 } else {
                    XCTAssertEqual(String(data: request.httpBody ?? Data(), encoding: .utf8), "{\"_course\":\"en\"}")
                    body = [["league_tier": "silver", "rank": 3, "size": 20, "week_start": "2026-11-02", "week_end": "2026-11-08", "week_xp": 150]]
                }
            case "/rest/v1/learning_days": body = [["day": "2026-11-07", "lesson_seconds": 600, "practice_seconds": 90]]
            case "/rest/v1/learner_time_zones": body = [["time_zone": "Europe/Paris"]]
            case "/rest/v1/skill_days": body = [["day": "2026-11-07", "skill": "grammar", "right_answers": 3, "total_answers": 4]]
            default: break
            }
            let data = try JSONSerialization.data(withJSONObject: body)
            return (data, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: headers)!)
        }
    }

    func testProfileDataReadsAreMapped() async throws {
        let o = try await profileDataClient(failLeague: false).fetchProfileOverview(userID: "u1", course: "en", now: Date(timeIntervalSince1970: 1_793_000_000))
        XCTAssertEqual(o.learning, [ProfileLearningDay(day: "2026-11-07", lessonSeconds: 600, practiceSeconds: 90)])
        XCTAssertEqual(o.masteredWords, 12)
        XCTAssertEqual(o.league, ProfileLeagueStanding(leagueTier: "silver", rank: 3, size: 20, weekStart: "2026-11-02", weekEnd: "2026-11-08", weekXP: 150))
        XCTAssertEqual(o.timeZone, "Europe/Paris")
        XCTAssertEqual(o.skills, [ProfileSkillDay(day: "2026-11-07", skill: "grammar", right: 3, total: 4)])
    }

    func testFailingLeagueRpcLeavesTheRestOfTheOverviewIntact() async throws {
        let o = try await profileDataClient(failLeague: true).fetchProfileOverview(userID: "u1", course: "en", now: Date(timeIntervalSince1970: 1_793_000_000))
        XCTAssertNil(o.league)
        XCTAssertEqual(o.displayName, "Ada")
        XCTAssertEqual(o.masteredWords, 12)
        XCTAssertEqual(o.learning.count, 1)
        XCTAssertEqual(o.timeZone, "Europe/Paris")
    }

    // Final QA 2026-11-21: at Friday 19:21 in Los Angeles (Saturday 03:21 UTC) the week strip said Saturday "not yet
    // today". The streak books the learner's local day, so Profile's today is the local day in the stored zone.
    func testTodayIsTheLocalDayInTheStoredZoneSoTheWeekStripMatchesTheStreak() async throws {
        let log = Log()
        let client = ProgressSyncClient(supabaseURL: URL(string: "https://x.test")!, anonKey: "k", accessToken: "t") { request in
            log.add(request.url!.path + "?" + (request.url!.query ?? ""))
            let body: Any = request.url!.path == "/rest/v1/learner_time_zones" ? [["time_zone": "America/Los_Angeles"]] : [[String: Any]]()
            let data = try JSONSerialization.data(withJSONObject: body)
            return (data, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: [:])!)
        }
        let fridayEvening = ISO8601DateFormatter().date(from: "2026-11-21T03:21:00Z")!
        let o = try await client.fetchProfileOverview(userID: "u1", course: "en", now: fridayEvening)
        XCTAssertEqual(o.today, "2026-11-20")
        XCTAssertEqual(o.localToday, "2026-11-20") // the header streak reads the same day
        let week = ProfileMath.weekRings(today: o.today, activity: [], speech: [])
        XCTAssertEqual(week.days.firstIndex { $0.state == .today }, 4) // Friday, not Saturday
        // The reads start early enough for a stored zone a day behind this device.
        XCTAssertTrue(log.all.contains { $0.hasPrefix("/rest/v1/speech_days") && $0.contains("day=gte.2026-11-16") })
    }

    /// No stored zone: the server books the UTC date, so Profile's today is that date too, whatever the device's zone.
    func testWithNoStoredZoneTodayIsTheServersUTCDay() async throws {
        let client = ProgressSyncClient(supabaseURL: URL(string: "https://x.test")!, anonKey: "k", accessToken: "t") { request in
            let data = try JSONSerialization.data(withJSONObject: [[String: Any]]())
            return (data, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: [:])!)
        }
        let fridayEvening = ISO8601DateFormatter().date(from: "2026-11-21T03:21:00Z")!
        let o = try await client.fetchProfileOverview(userID: "u1", course: "en", now: fridayEvening)
        XCTAssertEqual(o.today, "2026-11-21")
        XCTAssertEqual(o.localToday, "2026-11-21")
    }
}

import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import XCTest
@testable import LearnWithAlphonsoKit

/// Covers the RLS-safe, non-adversarial PostgREST operations (a user's own
/// row, auth.uid() = user_id enforced server-side; see
/// supabase/migrations/20260725012934_..._progress.sql's
/// "user_progress_write_own"/"user_progress_update_own" policies), plus
/// completeLesson, which calls the complete-lesson Edge Function instead
/// of PostgREST directly (see that method's doc comment and
/// supabase/functions/complete-lesson/index.ts for why).
final class ProgressSyncClientTests: XCTestCase {
    private let supabaseURL = URL(string: "https://example.supabase.co")!
    private let userID = "11111111-1111-1111-1111-111111111111"

    private func makeClient(
        response: @escaping @Sendable (URLRequest) async throws -> (Data, URLResponse)
    ) -> ProgressSyncClient {
        ProgressSyncClient(supabaseURL: supabaseURL, anonKey: "publishable-key", accessToken: "user-access-token", requester: response)
    }

    private func jsonResponse(for url: URL, body: Any, status: Int = 200) -> (Data, URLResponse) {
        let data = try! JSONSerialization.data(withJSONObject: body)
        let http = HTTPURLResponse(url: url, statusCode: status, httpVersion: nil, headerFields: nil)!
        return (data, http)
    }

    // MARK: - loseHeart

    // Now calls the lose_heart RPC (supabase/migrations/
    // 20260920050000_revoke_direct_gamification_writes.sql) instead of a
    // direct user_progress read+PATCH -- that table no longer grants
    // direct INSERT/UPDATE to `authenticated`.
    func testLoseHeartPostsToTheRpcAndReturnsTheResolvedHearts() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["hearts": 2, "hearts_refill_at": NSNull()]])
        }

        let result = try await client.loseHeart()

        XCTAssertEqual(result.hearts, 2)
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/lose_heart"))
    }

    func testLoseHeartSurfacesTheServerResolvedZeroHearts() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["hearts": 0, "hearts_refill_at": "2026-09-20T12:30:00+00:00"]])
        }

        let result = try await client.loseHeart()
        XCTAssertEqual(result.hearts, 0)
    }

    // MARK: - setCefrLevel

    // Now calls the set_cefr_level RPC (same migration as loseHeart above)
    // instead of a direct language_progress upsert.
    func testSetCefrLevelPostsToTheRpc() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            let http = HTTPURLResponse(url: request.url!, statusCode: 204, httpVersion: nil, headerFields: nil)!
            return (Data(), http)
        }

        try await client.setCefrLevel(course: "en", level: "B1")

        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/set_cefr_level"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_language"] as? String, "en")
        XCTAssertEqual(payload["_level"] as? String, "B1")
    }

    // MARK: - savePlacementResult

    // Now calls the save_placement_result RPC (same migration as loseHeart
    // above) instead of a direct upsert.
    func testSavePlacementResultPostsLevelAndScoreToTheRpc() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            // PostgREST returns a scalar-returning RPC's result as a bare
            // JSON fragment (here, a quoted timestamptz string) -- this
            // client doesn't decode it, so the exact body doesn't matter.
            let http = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return ("\"2026-09-20T12:00:00+00:00\"".data(using: .utf8)!, http)
        }

        try await client.savePlacementResult(course: "en", level: "A2", score: 73)

        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/save_placement_result"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_language"] as? String, "en")
        XCTAssertEqual(payload["_level"] as? String, "A2")
        XCTAssertEqual(payload["_score"] as? Int, 73)
    }

    // MARK: - startLessonSession

    func testStartLessonSessionPostsToTheEdgeFunctionAndReturnsTheToken() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: ["token": "payload.sig"])
        }

        let token = try await client.startLessonSession(lessonID: "u1l1", course: "en")

        XCTAssertEqual(token, "payload.sig")
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/functions/v1/start-lesson-session"))
        XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer user-access-token")
        XCTAssertEqual(request.value(forHTTPHeaderField: "apikey"), "publishable-key")
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["lessonId"] as? String, "u1l1")
        XCTAssertEqual(payload["course"] as? String, "en")
    }

    func testStartLessonSessionSurfacesTheEdgeFunctionsErrorShape() async {
        let client = makeClient { request in
            let body = try! JSONSerialization.data(withJSONObject: ["error": "Lesson not found"])
            let response = HTTPURLResponse(url: request.url!, statusCode: 404, httpVersion: nil, headerFields: nil)!
            return (body, response)
        }

        do {
            _ = try await client.startLessonSession(lessonID: "missing", course: "en")
            XCTFail("Expected an error")
        } catch {
            XCTAssertEqual(error as? ProgressSyncError, .server(status: 404, message: "Lesson not found"))
        }
    }

    // MARK: - completeLesson

    func testCompleteLessonPostsToTheEdgeFunctionAndDecodesTheResult() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                "xpGain": 100,
                "newlyUnlocked": ["xp_100", "perfect_1"],
                "heartsBonus": "perfect",
                "progress": [
                    "xp": 100,
                    "streak": 1,
                    "longestStreak": 1,
                    "lastActiveDate": "2026-09-18",
                    "hearts": 4,
                    "heartsRefillAt": NSNull(),
                    "streakFreezes": 0,
                    "leagueTier": "bronze",
                ],
            ])
        }

        let result = try await client.completeLesson(
            lessonID: "u1l1",
            total: 8,
            answers: [LessonAnswer(questionId: "q1", answer: "Good morning.")],
            course: "en",
            sessionToken: "a.b",
            completedAt: Date(timeIntervalSince1970: 0)
        )

        XCTAssertEqual(result.xpGain, 100)
        XCTAssertEqual(result.newlyUnlocked, ["xp_100", "perfect_1"])
        XCTAssertEqual(result.heartsBonus, "perfect")
        XCTAssertEqual(result.progress, LessonCompletionProgress(
            xp: 100, streak: 1, longestStreak: 1, lastActiveDate: "2026-09-18",
            hearts: 4, heartsRefillAt: nil, streakFreezes: 0, leagueTier: "bronze"
        ))

        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/functions/v1/complete-lesson"))
        XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer user-access-token")
        XCTAssertEqual(request.value(forHTTPHeaderField: "apikey"), "publishable-key")
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["lessonId"] as? String, "u1l1")
        XCTAssertEqual(payload["total"] as? Int, 8)
        let answers = try XCTUnwrap(payload["answers"] as? [[String: String]])
        XCTAssertEqual(answers, [["questionId": "q1", "answer": "Good morning."]])
        XCTAssertEqual(payload["course"] as? String, "en")
        XCTAssertEqual(payload["sessionToken"] as? String, "a.b")
        XCTAssertEqual(payload["completedAt"] as? String, "1970-01-01T00:00:00Z")
    }

    func testCompleteLessonSurfacesTheEdgeFunctionsErrorShape() async {
        let client = makeClient { request in
            let body = try! JSONSerialization.data(withJSONObject: ["error": "Invalid or expired lesson session"])
            let response = HTTPURLResponse(url: request.url!, statusCode: 403, httpVersion: nil, headerFields: nil)!
            return (body, response)
        }

        do {
            _ = try await client.completeLesson(lessonID: "u1l1", total: 8, answers: [], course: "en", sessionToken: "bad")
            XCTFail("Expected an error")
        } catch {
            XCTAssertEqual(error as? ProgressSyncError, .server(status: 403, message: "Invalid or expired lesson session"))
        }
    }

    // MARK: - fetchDueReviews

    func testFetchDueReviewsReadsDueRowsThenTheExactCount() async throws {
        let requests = TestCapture<[URLRequest]>([])
        let client = makeClient { request in
            requests.value.append(request)
            if request.httpMethod == "HEAD" {
                let response = HTTPURLResponse(
                    url: request.url!, statusCode: 200, httpVersion: nil,
                    headerFields: ["Content-Range": "0-1/7"]
                )!
                return (Data(), response)
            }
            let rows: [[String: Any]] = [[
                "item_key": "u1l1:q1", "lesson_id": "u1l1", "level": "A1",
                "ease": 2.3, "interval_days": 1, "repetitions": 1, "due_on": "2026-09-19",
                "last_reviewed_at": "2026-09-18T10:00:00+00:00",
            ]]
            return self.jsonResponse(for: request.url!, body: rows)
        }

        let result = try await client.fetchDueReviews(course: "en")

        XCTAssertEqual(result.due, [
            ReviewItem(itemKey: "u1l1:q1", lessonId: "u1l1", level: "A1", ease: 2.3, intervalDays: 1, repetitions: 1, dueOn: "2026-09-19", lastReviewedAt: "2026-09-18T10:00:00+00:00", hasReviewSnapshot: true),
        ])
        XCTAssertEqual(result.total, 7)
        XCTAssertEqual(requests.value.count, 2)
        XCTAssertEqual(requests.value[0].httpMethod, "GET")
        XCTAssertTrue(requests.value[0].url!.absoluteString.contains("/rest/v1/review_items"))
        XCTAssertTrue(requests.value[0].url!.query!.contains("due_on=lte."))
        XCTAssertEqual(requests.value[1].httpMethod, "HEAD")
    }

    /// A never-reviewed row (last_reviewed_at present and null) has a known snapshot; a row without the column
    /// does not. Treating the two alike is what got offline re-reviews dropped as superseded.
    func testFetchDueReviewsMarksTheSnapshotKnownOnlyWhenTheColumnIsPresent() async throws {
        let client = makeClient { request in
            if request.httpMethod == "HEAD" {
                let response = HTTPURLResponse(
                    url: request.url!, statusCode: 200, httpVersion: nil,
                    headerFields: ["Content-Range": "0-1/2"]
                )!
                return (Data(), response)
            }
            let rows: [[String: Any]] = [
                ["item_key": "u1l1:q1", "lesson_id": "u1l1", "level": "A1", "ease": 2.5,
                 "interval_days": 1, "repetitions": 0, "due_on": "2026-09-19", "last_reviewed_at": NSNull()],
                ["item_key": "u1l1:q2", "lesson_id": "u1l1", "level": "A1", "ease": 2.5,
                 "interval_days": 1, "repetitions": 0, "due_on": "2026-09-19"],
            ]
            return self.jsonResponse(for: request.url!, body: rows)
        }

        let result = try await client.fetchDueReviews(course: "en")

        XCTAssertEqual(result.due.map(\.hasReviewSnapshot), [true, false])
        XCTAssertEqual(result.due.map(\.lastReviewedAt), [nil, nil])
    }

    func testFetchDueReviewsDecodesWeaknessSourcedRows() async throws {
        let client = makeClient { request in
            if request.httpMethod == "HEAD" {
                let response = HTTPURLResponse(
                    url: request.url!, statusCode: 200, httpVersion: nil,
                    headerFields: ["Content-Range": "0-0/1"]
                )!
                return (Data(), response)
            }
            let rows: [[String: Any]] = [[
                "item_key": "weakness:abc123", "lesson_id": "weakness", "level": "A1",
                "ease": 2.5, "interval_days": 0, "repetitions": 0, "due_on": "2026-09-20",
                "source": "weakness", "weakness_display": "Past-tense verbs",
                "prompt": "She ___ to the store yesterday.",
                "choices": ["go", "goes", "went", "gone"], "answer_index": 2,
                "explanation": "Past tense of 'go' is 'went'.",
            ]]
            return self.jsonResponse(for: request.url!, body: rows)
        }

        let result = try await client.fetchDueReviews(course: "en")

        let item = try XCTUnwrap(result.due.first)
        XCTAssertEqual(item.source, "weakness")
        XCTAssertEqual(item.weaknessDisplay, "Past-tense verbs")
        XCTAssertEqual(item.choices, ["go", "goes", "went", "gone"])
        XCTAssertEqual(item.answerIndex, 2)
    }

    func testFetchDueReviewsDefaultsSourceToLessonWhenColumnIsAbsent() async throws {
        let client = makeClient { request in
            if request.httpMethod == "HEAD" {
                let response = HTTPURLResponse(
                    url: request.url!, statusCode: 200, httpVersion: nil,
                    headerFields: ["Content-Range": "0-0/1"]
                )!
                return (Data(), response)
            }
            let rows: [[String: Any]] = [[
                "item_key": "lesson1:q1", "lesson_id": "lesson1", "level": "A1",
                "ease": 2.5, "interval_days": 0, "repetitions": 0, "due_on": "2026-09-20",
            ]]
            return self.jsonResponse(for: request.url!, body: rows)
        }

        let result = try await client.fetchDueReviews(course: "en")

        XCTAssertEqual(result.due.first?.source, "lesson")
    }

    // MARK: - fetchUnlockedAchievements

    func testFetchUnlockedAchievementsGetsAndDecodesTheRows() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                ["achievement_id": "streak_3", "progress": 3],
                ["achievement_id": "xp_100", "progress": 100],
            ])
        }

        let rows = try await client.fetchUnlockedAchievements()

        XCTAssertEqual(rows, [
            UnlockedAchievement(achievementID: "streak_3", progress: 3),
            UnlockedAchievement(achievementID: "xp_100", progress: 100),
        ])
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "GET")
        XCTAssertTrue(request.url!.absoluteString.contains("/rest/v1/user_achievements"))
    }

    func testFetchUnlockedAchievementsReturnsAnEmptyArrayWhenNoneAreUnlockedYet() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }

        let rows = try await client.fetchUnlockedAchievements()

        XCTAssertEqual(rows, [])
    }

    // MARK: - gradeReview

    func testGradeReviewPostsToTheEdgeFunctionAndReturnsTheOutcome() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: ["retired": false, "dueOn": "2026-09-22"])
        }

        let result = try await client.gradeReview(
            itemKey: "u1l1:q1", answer: "cat", course: "en", attemptID: "stable-queue-id",
            expectedDueOn: "2026-09-22", expectedLastReviewedAt: nil)

        XCTAssertEqual(result, ReviewGradeOutcome(retired: false, dueOn: "2026-09-22"))
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/functions/v1/grade-review"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["itemKey"] as? String, "u1l1:q1")
        XCTAssertEqual(payload["answer"] as? String, "cat")
        XCTAssertEqual(payload["course"] as? String, "en")
        XCTAssertEqual(payload["attemptId"] as? String, "stable-queue-id")
        XCTAssertEqual(payload["expectedDueOn"] as? String, "2026-09-22")
        XCTAssertTrue(payload["expectedLastReviewedAt"] is NSNull)
    }

    func testGradeReviewSurfacesANotDueError() async {
        let client = makeClient { request in
            let body = try! JSONSerialization.data(withJSONObject: ["error": "This item isn't due yet"])
            let response = HTTPURLResponse(url: request.url!, statusCode: 400, httpVersion: nil, headerFields: nil)!
            return (body, response)
        }

        do {
            _ = try await client.gradeReview(itemKey: "u1l1:q1", answer: "cat", course: "en")
            XCTFail("Expected an error")
        } catch {
            XCTAssertEqual(error as? ProgressSyncError, .server(status: 400, message: "This item isn't due yet"))
        }
    }

    // MARK: - claimReviewClearBonus

    func testClaimReviewClearBonusPostsToTheRpcAndReturnsTheResult() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["granted": true, "hearts": 5]])
        }

        let result = try await client.claimReviewClearBonus(course: "en")

        XCTAssertEqual(result, ReviewClearBonus(granted: true, hearts: 5))
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/claim_review_clear_bonus"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_course"] as? String, "en")
    }

    // MARK: - buyStreakFreezeWithXp (V3 package 2)

    func testBuyStreakFreezeWithXpReturnsTheSuccessfulPurchaseResult() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["ok": true, "streak_freezes": 3, "xp": 375]])
        }

        let result = try await client.buyStreakFreezeWithXp(course: "en")

        XCTAssertEqual(result, .ok(streakFreezes: 3, xp: 375))
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/buy_streak_freeze_with_xp"))
    }

    func testBuyStreakFreezeWithXpSurfacesAnInsufficientXpRejectionWithTheBalance() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["ok": false, "reason": "insufficient-xp", "streak_freezes": 2, "xp": 40]])
        }
        let result = try await client.buyStreakFreezeWithXp(course: "en")
        XCTAssertEqual(result, .insufficientXp(streakFreezes: 2, xp: 40))
    }

    func testBuyStreakFreezeWithXpTreatsUnauthenticatedAsSignedOutNotAsNoXp() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["ok": false, "reason": "unauthenticated"]])
        }
        let result = try await client.buyStreakFreezeWithXp(course: "en")
        XCTAssertEqual(result, .signedOut)
    }

    func testFetchStreakFreezeStatusReadsTheRequestedCoursesXpAndTheAccountFreezes() async throws {
        let seen = TestCapture<[URLRequest]>([])
        let client = makeClient { request in
            seen.value.append(request)
            if request.url!.path.hasSuffix("/language_progress") {
                return self.jsonResponse(for: request.url!, body: [["xp": 130]])
            }
            return self.jsonResponse(for: request.url!, body: [["streak_freezes": 3]])
        }
        let status = try await client.fetchStreakFreezeStatus(course: "es")
        XCTAssertEqual(status, StreakFreezeStatus(xp: 130, streakFreezes: 3))
        let language = try XCTUnwrap(seen.value.first { $0.url!.path.hasSuffix("/language_progress") })
        XCTAssertTrue(language.url!.absoluteString.contains("language=eq.es"))
    }

    func testFetchStreakFreezeStatusDefaultsToZeroWithoutRows() async throws {
        let client = makeClient { request in self.jsonResponse(for: request.url!, body: [[String: Any]]()) }
        let status = try await client.fetchStreakFreezeStatus(course: "fr")
        XCTAssertEqual(status, StreakFreezeStatus(xp: 0, streakFreezes: 0))
    }

    func testFetchFreezeSavedOnSelectsOnlyThatColumnFromUserProgress() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["freeze_saved_on": "2026-12-01"]])
        }
        let day = try await client.fetchFreezeSavedOn()
        XCTAssertEqual(day, "2026-12-01")
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "GET")
        XCTAssertTrue(request.url!.path.hasSuffix("/user_progress"))
        XCTAssertTrue(request.url!.absoluteString.contains("select=freeze_saved_on"))
        XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer user-access-token")
    }

    func testFetchFreezeSavedOnIsNilForANullColumn() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["freeze_saved_on": NSNull()]])
        }
        let day = try await client.fetchFreezeSavedOn()
        XCTAssertNil(day)
    }

    func testFetchFreezeSavedOnIsNilWithoutARow() async throws {
        let client = makeClient { request in self.jsonResponse(for: request.url!, body: [[String: Any]]()) }
        let day = try await client.fetchFreezeSavedOn()
        XCTAssertNil(day)
    }

    // MARK: - duels (V3 package 2)

    func testCreateDuelPostsTheOpponentAndCourse() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["ok": true, "reason": NSNull(), "duel_id": "d1"]])
        }

        let result = try await client.createDuel(opponentID: "friend-1", course: "en")

        XCTAssertTrue(result.ok)
        XCTAssertEqual(result.duelID, "d1")
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/create_duel"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_opponent_id"] as? String, "friend-1")
        XCTAssertEqual(payload["_course"] as? String, "en")
    }

    func testRespondToDuelPostsTheAcceptFlag() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["ok": true, "reason": NSNull()]])
        }

        let result = try await client.respondToDuel(duelID: "d1", accept: true)

        XCTAssertTrue(result.ok)
        let request = try XCTUnwrap(captured.value)
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_duel_id"] as? String, "d1")
        XCTAssertEqual(payload["_accept"] as? Bool, true)
    }

    func testFetchMyDuelsDecodesTheRows() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [[
                "duel_id": "d1", "challenger_id": "u1", "opponent_id": "u2", "course": "en",
                "status": "active", "challenger_xp_start": 100, "opponent_xp_start": 50,
                "challenger_xp_now": 150, "opponent_xp_now": 80, "winner_id": NSNull(), "ends_at": "2026-09-23T00:00:00Z",
            ]])
        }

        let duels = try await client.fetchMyDuels()

        XCTAssertEqual(duels, [Duel(
            duelID: "d1", challengerID: "u1", opponentID: "u2", course: "en", status: "active",
            challengerXPStart: 100, opponentXPStart: 50, challengerXPNow: 150, opponentXPNow: 80,
            winnerID: nil, endsAt: "2026-09-23T00:00:00Z"
        )])
    }

    // MARK: - claimWeeklyQuest (V3 package 2)

    func testClaimWeeklyQuestPostsQuestIdCourseAndWeekStart() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["ok": true, "reason": NSNull(), "xp": 130]])
        }

        let result = try await client.claimWeeklyQuest(questID: "weekly_xp_150", course: "en", weekStart: "2026-09-14")

        XCTAssertTrue(result.ok)
        XCTAssertEqual(result.xp, 130)
        let request = try XCTUnwrap(captured.value)
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_quest_id"] as? String, "weekly_xp_150")
        XCTAssertEqual(payload["_week_start"] as? String, "2026-09-14")
    }

    // MARK: - fetchLeaderboard

    func testFetchLeaderboardPostsScopeAndPeriodAndDecodesTheRows() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                ["user_id": "u1", "display_name": "Ada", "country": "US", "avatar_seed": "ada", "xp": 300],
                ["user_id": "u2", "display_name": "Grace", "country": NSNull(), "avatar_seed": "grace", "xp": 150],
            ])
        }

        let rows = try await client.fetchLeaderboard(scope: "friends", period: "weekly")

        XCTAssertEqual(rows, [
            LeaderboardRow(userID: "u1", displayName: "Ada", country: "US", avatarSeed: "ada", xp: 300),
            LeaderboardRow(userID: "u2", displayName: "Grace", country: nil, avatarSeed: "grace", xp: 150),
        ])
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/get_leaderboard"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_scope"] as? String, "friends")
        XCTAssertEqual(payload["_period"] as? String, "weekly")
    }

    func testFetchLeaderboardReturnsAnEmptyArrayForAnUnauthenticatedCaller() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }

        let rows = try await client.fetchLeaderboard(scope: "global", period: "all-time")

        XCTAssertEqual(rows, [])
    }

    // MARK: - getMyFriendCode

    // 2026-09-30 audit finding (fresh-context pre-ship review): this
    // method had zero test coverage since it was added alongside
    // acceptFriendInvite's code-based rewrite -- only that sibling
    // method's own tests were updated for the new parameter.
    func testGetMyFriendCodePostsToTheRpcAndReturnsTheCode() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["code": "a1b2c3d4e5f6"]])
        }

        let code = try await client.getMyFriendCode()

        XCTAssertEqual(code, "a1b2c3d4e5f6")
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/get_or_create_my_friend_code"))
    }

    func testGetMyFriendCodeReturnsNilWhenTheRpcReturnsNoRows() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }

        let code = try await client.getMyFriendCode()

        XCTAssertNil(code)
    }

    // MARK: - acceptFriendInvite

    func testAcceptFriendInvitePostsTheCodeAndReturnsTheResult() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["ok": true, "message": "friends now"]])
        }

        let result = try await client.acceptFriendInvite(code: "aB3xY9")

        XCTAssertTrue(result.ok)
        XCTAssertEqual(result.message, "friends now")
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/accept_friend_invite"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_code"] as? String, "aB3xY9")
    }

    func testAcceptFriendInviteSurfacesAServerRejectionAsAFalseOkNotAThrow() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["ok": false, "message": "cannot invite yourself"]])
        }

        let result = try await client.acceptFriendInvite(code: "aB3xY9")

        XCTAssertFalse(result.ok)
        XCTAssertEqual(result.message, "cannot invite yourself")
    }

    // MARK: - getFriendInvitePreview

    func testGetFriendInvitePreviewPostsTheCodeAndReadsTheRow() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["ok": true, "is_self": false, "display_name": "Ada", "avatar_seed": "1"]])
        }

        let preview = try await client.getFriendInvitePreview(code: "aB3xY9")

        XCTAssertEqual(preview, .init(isFound: true, isSelf: false, displayName: "Ada"))
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/get_friend_invite_preview"))
        let payload = try JSONSerialization.jsonObject(with: try XCTUnwrap(request.httpBody)) as! [String: Any]
        XCTAssertEqual(payload["_code"] as? String, "aB3xY9")
    }

    func testGetFriendInvitePreviewReportsAnUnknownCodeAsNotFound() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["ok": false, "is_self": false]])
        }
        let preview = try await client.getFriendInvitePreview(code: "zzzzzz")
        XCTAssertFalse(preview.isFound)
    }

    // MARK: - removeFriend

    func testRemoveFriendPostsTheFriendIdAndReturnsTheResult() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["ok": true, "message": "removed"]])
        }

        let result = try await client.removeFriend(friendID: "u1")

        XCTAssertTrue(result.ok)
        XCTAssertEqual(result.message, "removed")
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/remove_friend"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["_friend_id"] as? String, "u1")
    }

    func testRemoveFriendSurfacesAServerRejectionAsAFalseOkNotAThrow() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["ok": false, "message": "cannot remove yourself"]])
        }

        let result = try await client.removeFriend(friendID: "u1")

        XCTAssertFalse(result.ok)
        XCTAssertEqual(result.message, "cannot remove yourself")
    }

    // MARK: - fetchFriendsProgress

    func testFetchFriendsProgressPostsToTheRpcAndDecodesTheRows() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                ["user_id": "u1", "display_name": "Ada", "avatar_seed": "ada", "streak": 12, "week_xp": 300],
            ])
        }

        let rows = try await client.fetchFriendsProgress()

        XCTAssertEqual(rows, [FriendProgress(userID: "u1", displayName: "Ada", avatarSeed: "ada", streak: 12, weekXP: 300)])
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/get_friends_progress"))
    }

    func testFetchFriendsProgressReturnsAnEmptyArrayWhenTheUserHasNoFriendsYet() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }

        let rows = try await client.fetchFriendsProgress()

        XCTAssertEqual(rows, [])
    }

    // MARK: - fetchFriendActivity

    func testFetchFriendActivityGetsAndDecodesEveryEventTypesPayload() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                ["id": "e1", "user_id": "u1", "event_type": "lesson_completed", "payload": ["lessonId": "u1l1", "xpGain": 50], "created_at": "2026-09-20T01:23:45.678901+00:00"],
                ["id": "e2", "user_id": "u2", "event_type": "streak_milestone", "payload": ["streak": 7], "created_at": "2026-09-19T00:00:00+00:00"],
                ["id": "e3", "user_id": "u3", "event_type": "league_promotion", "payload": ["newTier": "silver"], "created_at": "2026-09-18T00:00:00Z"],
            ])
        }

        let events = try await client.fetchFriendActivity()

        XCTAssertEqual(events.count, 3)
        XCTAssertEqual(events[0], FriendActivityEvent(id: "e1", userID: "u1", eventType: "lesson_completed", createdAt: events[0].createdAt, lessonID: "u1l1", xpGain: 50, streak: nil, newTier: nil))
        XCTAssertEqual(events[1].streak, 7)
        XCTAssertEqual(events[2].newTier, "silver")
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "GET")
        XCTAssertTrue(request.url!.absoluteString.contains("/rest/v1/friend_activity_events"))
        XCTAssertTrue(request.url!.query!.contains("order=created_at.desc"))
    }

    // MARK: - nudges

    func testSendNudgePostsOnlyTheRecipientId() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [] as [Int])
        }

        try await client.sendNudge(recipientID: "friend-1")

        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/nudges"))
        let body = try XCTUnwrap(request.httpBody)
        let payload = try JSONSerialization.jsonObject(with: body) as! [String: Any]
        XCTAssertEqual(payload["recipient_id"] as? String, "friend-1")
        XCTAssertNil(payload["sender_id"], "sender_id defaults to auth.uid() server-side")
    }

    func testFetchUnreadNudgesFiltersToUnreadOnly() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                ["id": "n1", "sender_id": "friend-1", "created_at": "2026-09-20T01:00:00+00:00"],
            ])
        }

        let nudges = try await client.fetchUnreadNudges()

        XCTAssertEqual(nudges, [Nudge(id: "n1", senderID: "friend-1", createdAt: nudges[0].createdAt)])
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.query!.contains("read_at=is.null"))
    }

    func testMarkNudgesReadPatchesTheGivenIds() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [] as [Int])
        }

        try await client.markNudgesRead(ids: ["n1", "n2"])

        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "PATCH")
        XCTAssertTrue(request.url!.absoluteString.contains("id=in.(n1,n2)"))
    }

    func testMarkNudgesReadIsANoOpForAnEmptyList() async throws {
        let callCount = TestCapture(0)
        let client = makeClient { request in
            callCount.value += 1
            return self.jsonResponse(for: request.url!, body: [] as [Int])
        }

        try await client.markNudgesRead(ids: [])

        XCTAssertEqual(callCount.value, 0)
    }

    // MARK: - fetchCefrLevel (V3 package 3a)

    func testFetchCefrLevelReturnsTheLevel() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["cefr_level": "B1"]])
        }

        let level = try await client.fetchCefrLevel(course: "en")

        XCTAssertEqual(level, "B1")
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.contains("/rest/v1/language_progress"))
        XCTAssertTrue(request.url!.query!.contains("language=eq.en"))
    }

    func testFetchCefrLevelReturnsNilWhenNoRowExistsYet() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }
        let level = try await client.fetchCefrLevel(course: "en")
        XCTAssertNil(level)
    }

    // MARK: - fetchCompletedLessonIds (2026-09-29 TestFlight feedback)

    func testFetchCompletedLessonIdsReturnsIdsOrderedMostRecentFirst() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                ["lesson_id": "u1l2"], ["lesson_id": "u1l1"],
            ])
        }

        let ids = try await client.fetchCompletedLessonIds(course: "en")

        XCTAssertEqual(ids, ["u1l2", "u1l1"])
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.contains("/rest/v1/lesson_completions"))
        XCTAssertTrue(request.url!.query!.contains("language=eq.en"))
        XCTAssertTrue(request.url!.query!.contains("order=completed_at.desc"))
    }

    func testFetchCompletedLessonIdsReturnsEmptyWhenNoneCompletedYet() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }
        let ids = try await client.fetchCompletedLessonIds(course: "en")
        XCTAssertEqual(ids, [])
    }

    // MARK: - fetchLessonBest (round 6: per-answer XP on a replay)

    func testFetchLessonBestReadsTheLessonsCompletionRow() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["correct": 6]])
        }
        let best = try await client.fetchLessonBest(lessonID: "u1l1", course: "en")
        XCTAssertEqual(best, 6)
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.contains("/rest/v1/lesson_completions"))
        XCTAssertTrue(request.url!.query!.contains("lesson_id=eq.u1l1"))
        XCTAssertTrue(request.url!.query!.contains("language=eq.en"))
        XCTAssertTrue(request.url!.query!.contains("select=correct"))
    }

    func testFetchLessonBestIsNilForALessonNeverCompleted() async throws {
        let client = makeClient { request in self.jsonResponse(for: request.url!, body: [] as [[String: Any]]) }
        let best = try await client.fetchLessonBest(lessonID: "u1l1", course: "en")
        XCTAssertNil(best)
    }

    func testCompletionResultCarriesTheServersCount() throws {
        let json = #"{"xpGain":60,"correct":7,"newlyUnlocked":[],"heartsBonus":null,"progress":{"xp":160,"streak":1,"longestStreak":1,"lastActiveDate":"2026-11-06","hearts":5,"heartsRefillAt":null,"streakFreezes":0,"leagueTier":"bronze"}}"#
        let result = try JSONDecoder().decode(LessonCompletionResult.self, from: Data(json.utf8))
        XCTAssertEqual(result.correct, 7)
        let older = try JSONDecoder().decode(LessonCompletionResult.self, from: Data(json.replacingOccurrences(of: #""correct":7,"#, with: "").utf8))
        XCTAssertNil(older.correct)
    }

    // MARK: - fetchPlacementTakenAt (iOS placement exam)

    func testFetchPlacementTakenAtReturnsTheTimestamp() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["placement_taken_at": "2026-09-25T00:00:00Z"]])
        }

        let takenAt = try await client.fetchPlacementTakenAt(course: "en")

        XCTAssertEqual(takenAt, "2026-09-25T00:00:00Z")
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.contains("/rest/v1/language_progress"))
        XCTAssertTrue(request.url!.query!.contains("language=eq.en"))
    }

    func testFetchPlacementTakenAtReturnsNilWhenNoRowExistsYet() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }
        let takenAt = try await client.fetchPlacementTakenAt(course: "en")
        XCTAssertNil(takenAt)
    }

    func testFetchPlacementTakenAtReturnsNilWhenTheRowExistsButPlacementWasNeverTaken() async throws {
        // The exact gap this method exists to close: a language_progress
        // row from ordinary lesson activity, cefr_level defaulted to 'A1',
        // placement_taken_at still null.
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["placement_taken_at": NSNull()]])
        }
        let takenAt = try await client.fetchPlacementTakenAt(course: "en")
        XCTAssertNil(takenAt)
    }

    // MARK: - fetchProgress (progress-not-shown-after-update fix, 2026-09-24)

    func testFetchProgressComposesBothTables() async throws {
        let paths = TestCapture<[String]>([])
        let client = makeClient { request in
            let url = request.url!
            paths.value.append(url.path)
            if url.path.contains("language_progress") {
                return self.jsonResponse(for: url, body: [["xp": 1234, "league_tier": "gold"]])
            }
            return self.jsonResponse(for: url, body: [[
                "streak": 7,
                "longest_streak": 9,
                "last_active_date": "2026-09-24",
                "hearts": 3,
                // Deliberately far in the future (not "due" yet) -- this test
                // is about composing both tables' fields correctly, not the
                // restore-if-due resolution covered separately below. A
                // refill time in the past here would trigger the new
                // restoreHeartsIfDue call and break this test's "exactly 2
                // requests" assertion.
                "hearts_refill_at": "2099-09-24T01:23:45.678901+00:00",
                "streak_freezes": 2,
            ]])
        }

        // Awaited into a local first: XCTUnwrap takes an autoclosure, and an
        // `async` call cannot appear inside one.
        let fetched = try await client.fetchProgress()
        let progress = try XCTUnwrap(fetched)

        // xp/leagueTier must come from language_progress -- user_progress.xp
        // has been frozen since the 2026-09-08 multi-course migration.
        XCTAssertEqual(progress.xp, 1234)
        XCTAssertEqual(progress.leagueTier, "gold")
        XCTAssertEqual(progress.streak, 7)
        XCTAssertEqual(progress.longestStreak, 9)
        XCTAssertEqual(progress.hearts, 3)
        XCTAssertEqual(progress.streakFreezes, 2)
        XCTAssertEqual(progress.lastActiveDate, "2026-09-24")
        // PostgREST returns fractional-second timestamps; heartsRefillAt is
        // epoch milliseconds. 2099-09-24T01:23:45.678901Z is
        // 4093896225678.901 ms; ISO8601DateFormatter truncates below the
        // millisecond, so the parsed value lands on ...678.0 -- hence the
        // 1ms accuracy rather than an exact match.
        XCTAssertEqual(try XCTUnwrap(progress.heartsRefillAt), 4093896225678, accuracy: 1)
        XCTAssertEqual(paths.value.count, 2)
    }

    /// The header shows the active course: its row, not whichever course was updated last.
    func testFetchProgressForACourseReadsThatCoursesRow() async throws {
        let languageQueries = TestCapture<[String]>([])
        let client = makeClient { request in
            let url = request.url!
            if url.path.contains("language_progress") {
                languageQueries.value.append(url.query ?? "")
                return self.jsonResponse(for: url, body: [["xp": 80, "league_tier": "bronze"]])
            }
            return self.jsonResponse(for: url, body: [["streak": 1, "longest_streak": 1, "last_active_date": "2026-11-17", "hearts": 5, "streak_freezes": 0]])
        }
        let fetched = try await client.fetchProgress(course: "fr")
        XCTAssertEqual(fetched?.xp, 80)
        XCTAssertEqual(languageQueries.value.count, 1)
        XCTAssertTrue(languageQueries.value[0].contains("language=eq.fr"), languageQueries.value[0])
        _ = try await client.fetchProgress()
        XCTAssertFalse(languageQueries.value[1].contains("language="), "no course keeps the most-recent-row meaning")
    }

    /// Every review attempt carries its freshness snapshot and attempt id, whichever screen sends it.
    func testGradingAReviewAttemptSendsItsSnapshotAndAttemptID() async throws {
        let bodies = TestCapture<[[String: Any]]>([])
        let client = makeClient { request in
            bodies.value.append(try! JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any])
            return self.jsonResponse(for: request.url!, body: ["retired": false, "dueOn": "2026-11-20", "correct": true])
        }
        let attempt = PendingReviewGrade(
            itemKey: "lesson:a1l1:q1", answer: "the cat", course: "en", queuedAt: Date(timeIntervalSince1970: 1_794_927_600),
            expectedDueOn: "2026-11-17", expectedLastReviewedAt: "2026-11-10T09:00:00Z")
        _ = try await client.gradeReview(attempt)
        let body = try XCTUnwrap(bodies.value.first)
        XCTAssertEqual(body["expectedDueOn"] as? String, "2026-11-17")
        XCTAssertEqual(body["expectedLastReviewedAt"] as? String, "2026-11-10T09:00:00Z")
        XCTAssertEqual(body["attemptId"] as? String, attempt.queueIdentity)
        XCTAssertEqual(body["answer"] as? String, "the cat")
    }

    // MARK: - fetchProgress resolves an elapsed refill (2026-09-29 audit)

    // A plain read of user_progress never re-resolved an elapsed refill
    // timer -- only the write-path RPCs did -- so a user who ran out of
    // hearts, waited past the 30-minute window, then reopened the app saw
    // "0 Hearts" indefinitely. fetchProgress must now call
    // restore_hearts_if_due itself when the read-back refill time has
    // already passed.
    func testFetchProgressResolvesAnElapsedRefillViaTheRestoreRpc() async throws {
        let paths = TestCapture<[String]>([])
        let client = makeClient { request in
            let url = request.url!
            paths.value.append(url.path)
            if url.path.contains("language_progress") {
                return self.jsonResponse(for: url, body: [["xp": 10, "league_tier": "bronze"]])
            }
            if url.path.contains("rpc/restore_hearts_if_due") {
                return self.jsonResponse(for: url, body: [["hearts": 5, "hearts_refill_at": NSNull()]])
            }
            // The plain user_progress read: 0 hearts, refill time already
            // in the past relative to any real clock.
            return self.jsonResponse(for: url, body: [[
                "streak": 4,
                "longest_streak": 4,
                "last_active_date": "2020-01-01",
                "hearts": 0,
                "hearts_refill_at": "2020-01-01T00:00:00+00:00",
                "streak_freezes": 0,
            ]])
        }

        let fetched = try await client.fetchProgress()
        let progress = try XCTUnwrap(fetched)

        XCTAssertEqual(progress.hearts, 5)
        XCTAssertNil(progress.heartsRefillAt)
        XCTAssertTrue(paths.value.contains { $0.contains("rpc/restore_hearts_if_due") })
    }

    func testFetchProgressDoesNotCallRestoreWhenNoRefillIsDueYet() async throws {
        let paths = TestCapture<[String]>([])
        let client = makeClient { request in
            let url = request.url!
            paths.value.append(url.path)
            if url.path.contains("language_progress") {
                return self.jsonResponse(for: url, body: [["xp": 10, "league_tier": "bronze"]])
            }
            return self.jsonResponse(for: url, body: [[
                "streak": 4,
                "longest_streak": 4,
                "last_active_date": "2026-09-24",
                "hearts": 3,
                "hearts_refill_at": NSNull(),
                "streak_freezes": 0,
            ]])
        }

        let fetched = try await client.fetchProgress()
        let progress = try XCTUnwrap(fetched)

        XCTAssertEqual(progress.hearts, 3)
        XCTAssertFalse(paths.value.contains { $0.contains("rpc/restore_hearts_if_due") })
        XCTAssertEqual(paths.value.count, 2)
    }

    // MARK: - restoreHeartsIfDue

    func testRestoreHeartsIfDuePostsToTheRpcAndReturnsTheResolvedState() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["hearts": 5, "hearts_refill_at": NSNull()]])
        }

        let result = try await client.restoreHeartsIfDue()

        XCTAssertEqual(result.hearts, 5)
        XCTAssertNil(result.heartsRefillAt)
        let request = try XCTUnwrap(captured.value)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url!.absoluteString.hasSuffix("/rest/v1/rpc/restore_hearts_if_due"))
    }

    func testFetchProgressAsksForTheMostRecentlyUpdatedCourse() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            if request.url!.path.contains("language_progress"), captured.value == nil {
                captured.value = request
            }
            return self.jsonResponse(for: request.url!, body: [["xp": 1, "league_tier": "bronze"]])
        }

        _ = try await client.fetchProgress()

        // Must not hardcode a course: a French-only learner would otherwise
        // be shown their empty English numbers.
        let query = try XCTUnwrap(captured.value?.url?.query)
        XCTAssertFalse(query.contains("language=eq."))
        XCTAssertTrue(query.contains("order=updated_at.desc"))
        XCTAssertTrue(query.contains("limit=1"))
    }

    func testFetchProgressReturnsNilWhenNoCourseRowExists() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }
        let progress = try await client.fetchProgress()
        XCTAssertNil(progress)
    }

    func testFetchProgressDefaultsHeartsToFullWhenUserProgressRowIsMissing() async throws {
        let client = makeClient { request in
            let url = request.url!
            if url.path.contains("language_progress") {
                return self.jsonResponse(for: url, body: [["xp": 10, "league_tier": "bronze"]])
            }
            return self.jsonResponse(for: url, body: [] as [[String: Any]])
        }

        // Awaited into a local first: XCTUnwrap takes an autoclosure, and an
        // `async` call cannot appear inside one.
        let fetched = try await client.fetchProgress()
        let progress = try XCTUnwrap(fetched)

        // The schema default is 5. Showing 0 hearts to someone who has all
        // of them would read as a bug.
        XCTAssertEqual(progress.hearts, 5)
        XCTAssertEqual(progress.streak, 0)
        XCTAssertNil(progress.heartsRefillAt)
    }

    // MARK: - fetchWeaknessTrend (V3 package 3b)

    func testFetchWeaknessTrendAggregatesPerCategory() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                ["category": "past-tense", "event_type": "detected", "created_at": "2026-09-01T00:00:00Z"],
                ["category": "past-tense", "event_type": "detected", "created_at": "2026-09-05T00:00:00Z"],
                ["category": "past-tense", "event_type": "resolved", "created_at": "2026-09-10T00:00:00Z"],
                ["category": "articles", "event_type": "detected", "created_at": "2026-09-02T00:00:00Z"],
                ["category": "articles", "event_type": "resolved", "created_at": "2026-09-03T00:00:00Z"],
            ])
        }

        let trend = try await client.fetchWeaknessTrend()

        XCTAssertEqual(trend, [
            WeaknessTrendEntry(category: "past-tense", detectedCount: 2, resolvedCount: 1, openCount: 1, lastEventAt: "2026-09-10T00:00:00Z"),
            WeaknessTrendEntry(category: "articles", detectedCount: 1, resolvedCount: 1, openCount: 0, lastEventAt: "2026-09-03T00:00:00Z"),
        ])
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.absoluteString.contains("/rest/v1/weakness_events"))
    }

    func testFetchWeaknessTrendForACourseAsksOnlyForThatCourse() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }
        _ = try await client.fetchWeaknessTrend(course: "fr")
        let scoped = try XCTUnwrap(captured.value?.url?.absoluteString)
        XCTAssertTrue(scoped.contains("course=eq.fr"))
        _ = try await client.fetchWeaknessTrend()
        let all = try XCTUnwrap(captured.value?.url?.absoluteString)
        XCTAssertFalse(all.contains("course="))
    }

    func testFetchWeaknessTrendReturnsEmptyWhenNoEvents() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }
        let trend = try await client.fetchWeaknessTrend()
        XCTAssertEqual(trend, [])
    }

    // MARK: - fetchHectorAllowanceUsedUp (BACKLOG 0.0-bq #5)

    func testHectorAllowanceReadsTodaysUTCRowForKindHector() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [["count": 150]])
        }
        let now = ISO8601DateFormatter().date(from: "2026-11-12T23:30:00Z")!
        let usedUp = await client.fetchHectorAllowanceUsedUp(limit: 150, now: now)
        XCTAssertTrue(usedUp)
        let url = try XCTUnwrap(captured.value).url!.absoluteString
        XCTAssertTrue(url.contains("/rest/v1/ai_usage"))
        XCTAssertTrue(url.contains("day=eq.2026-11-12"))
        XCTAssertTrue(url.contains("kind=eq.hector"))
    }

    func testHectorAllowanceIsNotUsedUpOneShortOrWithNoRow() async {
        let short = makeClient { request in
            self.jsonResponse(for: request.url!, body: [["count": 149]])
        }
        let none = makeClient { request in self.jsonResponse(for: request.url!, body: [] as [[String: Any]]) }
        let shortUsedUp = await short.fetchHectorAllowanceUsedUp(limit: 150)
        let noneUsedUp = await none.fetchHectorAllowanceUsedUp(limit: 150)
        XCTAssertFalse(shortUsedUp)
        XCTAssertFalse(noneUsedUp)
    }

    func testHectorAllowanceFailsOpenWhenTheReadFails() async {
        let client = makeClient { _ in throw URLError(.notConnectedToInternet) }
        let usedUp = await client.fetchHectorAllowanceUsedUp(limit: 150)
        XCTAssertFalse(usedUp)
    }

    func testHectorAllowanceWithNoLimitFromTheServerDoesNotEvenRead() async {
        let reads = TestCapture<Int>(0)
        let client = makeClient { request in
            reads.value += 1
            return self.jsonResponse(for: request.url!, body: [["count": 99_999]])
        }
        let usedUp = await client.fetchHectorAllowanceUsedUp(limit: nil)
        XCTAssertFalse(usedUp)
        XCTAssertEqual(reads.value, 0)
    }

    func testHectorAllowanceFollowsTheServersLimitNotAConstant() async {
        let client = makeClient { request in self.jsonResponse(for: request.url!, body: [["count": 150]]) }
        let atLimit = await client.fetchHectorAllowanceUsedUp(limit: 150)
        let underLimit = await client.fetchHectorAllowanceUsedUp(limit: 200)
        XCTAssertTrue(atLimit)
        XCTAssertFalse(underLimit)
    }

    // MARK: - fetchActivityXP

    func testFetchActivityXPSumsXpEarnedOverTheDateRange() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let client = makeClient { request in
            captured.value = request
            return self.jsonResponse(for: request.url!, body: [
                ["xp_earned": 40], ["xp_earned": 60],
            ])
        }

        let total = try await client.fetchActivityXP(userID: "u1", from: "2026-09-08", to: "2026-09-15")

        XCTAssertEqual(total, 100)
        let request = try XCTUnwrap(captured.value)
        XCTAssertTrue(request.url!.query!.contains("day=gte.2026-09-08"))
        XCTAssertTrue(request.url!.query!.contains("day=lt.2026-09-15"))
    }

    func testFetchActivityXPReturnsZeroForNoActivity() async throws {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: [] as [[String: Any]])
        }

        let total = try await client.fetchActivityXP(userID: "u1", from: "2026-09-08", to: "2026-09-15")

        XCTAssertEqual(total, 0)
    }

    // MARK: - error handling

    func testThrowsAReadableErrorWhenSupabaseRejectsAWrite() async {
        let client = makeClient { request in
            let body = try! JSONSerialization.data(withJSONObject: ["message": "new row violates row-level security policy"])
            let response = HTTPURLResponse(url: request.url!, statusCode: 403, httpVersion: nil, headerFields: nil)!
            return (body, response)
        }

        do {
            try await client.setCefrLevel(course: "en", level: "B1")
            XCTFail("Expected an error")
        } catch {
            XCTAssertEqual(error as? ProgressSyncError, .server(status: 403, message: "new row violates row-level security policy"))
        }
    }

    // MARK: - Learning flow

    func testDefaultTimeoutClampsTo30SecondsAndKeepsShorterOnes() {
        var long = URLRequest(url: URL(string: "https://x")!)
        long.timeoutInterval = 60
        XCTAssertEqual(ProgressSyncClient.withDefaultTimeout(long).timeoutInterval, 30)
        var short = URLRequest(url: URL(string: "https://x")!)
        short.timeoutInterval = 10
        XCTAssertEqual(ProgressSyncClient.withDefaultTimeout(short).timeoutInterval, 10)
        XCTAssertEqual(ProgressSyncClient.defaultTimeout, 30)
    }

    func testStartLessonSessionThrowsOutOfHeartsWithTheRefillTime() async {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: ["error": "out-of-hearts", "refillAt": "2026-10-08T12:30:00.000Z"], status: 409)
        }
        do {
            _ = try await client.startLessonSession(lessonID: "u1l1", course: "en")
            XCTFail("expected outOfHearts")
        } catch {
            XCTAssertEqual(error as? ProgressSyncError, .outOfHearts(refillAt: Date(timeIntervalSince1970: 1_791_462_600)))
        }
    }

    func testStartLessonSessionOutOfHeartsWithoutATimer() async {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: ["error": "out-of-hearts", "refillAt": NSNull()], status: 409)
        }
        do {
            _ = try await client.startLessonSession(lessonID: "u1l1", course: "en")
            XCTFail("expected outOfHearts")
        } catch {
            XCTAssertEqual(error as? ProgressSyncError, .outOfHearts(refillAt: nil))
        }
    }

    func testStartLessonSessionForALessonNotUnlockedThrowsLessonLockedAndIsNeverQueued() async {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: ["error": "lesson-locked"], status: 409)
        }
        do {
            _ = try await client.startLessonSession(lessonID: "u9l1", course: "en")
            XCTFail("expected lessonLocked")
        } catch {
            XCTAssertEqual(error as? ProgressSyncError, .lessonLocked)
            let classified = LessonCompletionError.classify(error)
            XCTAssertEqual(classified, .rejected(code: "lesson-locked"))
            XCTAssertEqual(classified.finishDisposition, .showFailure)
            XCTAssertEqual(classified.userMessage, "This lesson opens once the earlier lessons are done, so this attempt can't be saved.")
        }
    }

    func testAnOther409IsStillAPlainServerError() async {
        let client = makeClient { request in
            self.jsonResponse(for: request.url!, body: ["error": "something-else"], status: 409)
        }
        do {
            _ = try await client.startLessonSession(lessonID: "u1l1", course: "en")
            XCTFail("expected an error")
        } catch {
            XCTAssertEqual(error as? ProgressSyncError, .server(status: 409, message: "something-else"))
        }
    }

    func testBuyHeartWithXpCallsTheSameRpcAsTheWebAndParsesEachOutcome() async throws {
        let captured = TestCapture<URLRequest?>(nil)
        let rows: [[[String: Any]]] = [
            [["ok": true, "reason": NSNull(), "hearts": 1, "xp": 70]],
            [["ok": false, "reason": "hearts-full", "hearts": 5, "xp": NSNull()]],
            [["ok": false, "reason": "insufficient-xp", "hearts": 0, "xp": 20]],
            [["ok": false, "reason": "unauthenticated", "hearts": NSNull(), "xp": NSNull()]],
        ]
        let index = TestCapture(0)
        let client = makeClient { request in
            captured.value = request
            defer { index.value += 1 }
            return self.jsonResponse(for: request.url!, body: rows[index.value])
        }
        let first = try await client.buyHeartWithXp(course: "fr")
        XCTAssertEqual(first, .ok(hearts: 1, xp: 70))
        XCTAssertTrue(captured.value!.url!.absoluteString.hasSuffix("rest/v1/rpc/buy_heart_with_xp"))
        let body = try JSONSerialization.jsonObject(with: captured.value!.httpBody!) as! [String: Any]
        XCTAssertEqual(body as? [String: String], ["_course": "fr"], "no cost is sent: the RPC fixes the price")
        let second = try await client.buyHeartWithXp(course: "fr")
        XCTAssertEqual(second, .heartsFull(hearts: 5))
        let third = try await client.buyHeartWithXp(course: "fr")
        XCTAssertEqual(third, .insufficientXp(xp: 20))
        let fourth = try await client.buyHeartWithXp(course: "fr")
        XCTAssertEqual(fourth, .signedOut, "a signed-out answer is not an XP shortage")
    }
}

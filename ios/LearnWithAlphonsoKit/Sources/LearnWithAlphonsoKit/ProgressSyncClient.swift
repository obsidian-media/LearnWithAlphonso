import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum ProgressSyncError: Error, Equatable {
    case badResponse
    case server(status: Int, message: String?)
    case invalidPayload
    /// start-lesson-session's 409 at 0 hearts. `refillAt` is nil when the server has no refill timer.
    case outOfHearts(refillAt: Date?)
    /// start-lesson-session's 409 for a lesson this learner has not unlocked yet (the earlier lessons come first).
    case lessonLocked
}

/// The outcome of `buy_heart_with_xp(_course)`, the same SECURITY DEFINER RPC the web's buyHeartWithXpRemote
/// calls (the price is fixed server-side).
public enum BuyHeartResult: Sendable, Equatable {
    case ok(hearts: Int, xp: Int)
    case heartsFull(hearts: Int?)
    case insufficientXp(xp: Int?)
    /// The RPC saw no signed-in user.
    case signedOut
}

public struct HeartsResult: Sendable, Equatable {
    public let hearts: Int
}

/// `heartsRefillAt` is epoch milliseconds, matching
/// LessonCompletionProgress.heartsRefillAt's own convention.
public struct HeartsRefillResult: Sendable, Equatable {
    public let hearts: Int
    public let heartsRefillAt: Double?
}

/// V3 package 3b -- one aggregated row from `weakness_events`
/// (supabase/migrations/20260921000000_v3_weakness_trend_log.sql), mirrors
/// weakness-trend.functions.ts's WeaknessTrendEntry.
public struct WeaknessTrendEntry: Sendable, Equatable {
    public let category: String
    public let detectedCount: Int
    public let resolvedCount: Int
    public let openCount: Int
    public let lastEventAt: String
}

/// V3 package 2 -- mirrors sync.functions.ts's BuyStreakFreezeResult.
public enum BuyStreakFreezeResult: Sendable, Equatable {
    case ok(streakFreezes: Int, xp: Int)
    /// `xp` is the balance of the course the purchase was for, so the caller can show the real shortfall.
    case insufficientXp(streakFreezes: Int?, xp: Int?)
    case signedOut
}

/// What the streak-freeze row needs for ONE course: that course's XP (the purchase is charged against it) and the
/// account-wide freeze count.
public struct StreakFreezeStatus: Sendable, Equatable {
    public let xp: Int
    public let streakFreezes: Int
    public init(xp: Int, streakFreezes: Int) {
        self.xp = xp
        self.streakFreezes = streakFreezes
    }
}

/// V3 package 2 -- one row of `get_my_duels` (supabase/migrations/
/// 20260920060000_v3_engagement_mechanics.sql). `status` is "pending" |
/// "active" | "declined" | "completed".
public struct Duel: Sendable, Equatable, Identifiable {
    public var id: String { duelID }
    public let duelID: String
    public let challengerID: String
    public let opponentID: String
    public let course: String
    public let status: String
    public let challengerXPStart: Int
    public let opponentXPStart: Int
    public let challengerXPNow: Int
    public let opponentXPNow: Int
    public let winnerID: String?
    public let endsAt: String?
}

/// Matches review.functions.ts's `ReviewItem` shape exactly. `source`
/// discriminates a real lesson-question item ("lesson", the default)
/// from a synthetic weakness-detection item ("weakness") that carries
/// its own embedded gradable content instead of pointing at a real
/// lessons/questions row -- see docs/archive/2026-09/
/// 2026-09-20-hector-weakness-detection-design.md.
public struct ReviewItem: Sendable, Equatable {
    public let itemKey: String
    public let lessonId: String
    public let level: String
    public let ease: Double
    public let intervalDays: Int
    public let repetitions: Int
    public let dueOn: String
    public let lastReviewedAt: String?
    /// True only when `dueOn`/`lastReviewedAt` came straight from the server row. An item rebuilt from a cache
    /// written before lastReviewedAt was stored has an unknown snapshot: grading it must send none (the server then
    /// skips the freshness check), because a nil here would read as "never reviewed" and be marked superseded.
    public let hasReviewSnapshot: Bool
    public let source: String
    public let weaknessDisplay: String?
    public let prompt: String?
    public let choices: [String]?
    public let answerIndex: Int?
    public let explanation: String?

    public init(
        itemKey: String, lessonId: String, level: String, ease: Double,
        intervalDays: Int, repetitions: Int, dueOn: String, lastReviewedAt: String? = nil,
        hasReviewSnapshot: Bool = false,
        source: String = "lesson", weaknessDisplay: String? = nil,
        prompt: String? = nil, choices: [String]? = nil,
        answerIndex: Int? = nil, explanation: String? = nil
    ) {
        self.itemKey = itemKey
        self.lessonId = lessonId
        self.level = level
        self.ease = ease
        self.intervalDays = intervalDays
        self.repetitions = repetitions
        self.dueOn = dueOn
        self.lastReviewedAt = lastReviewedAt
        self.hasReviewSnapshot = hasReviewSnapshot
        self.source = source
        self.weaknessDisplay = weaknessDisplay
        self.prompt = prompt
        self.choices = choices
        self.answerIndex = answerIndex
        self.explanation = explanation
    }

    /// True when the row carries its own answer key (prompt/choices/answer)
    /// instead of pointing at a bundled lesson question: Hector weakness
    /// items and saved words.
    public var isSelfContained: Bool { source == "weakness" || source == "saved_word" || source == "podcast_quiz" }
}

public struct DueReviews: Sendable, Equatable {
    public let due: [ReviewItem]
    public let total: Int

    public init(due: [ReviewItem], total: Int) {
        self.due = due
        self.total = total
    }
}

public struct ReviewGradeOutcome: Sendable, Equatable {
    public let retired: Bool
    public let dueOn: String
    /// The verdict the server actually scheduled on. Displayed rather than
    /// re-derived on device: for a "translate" item the server may have asked
    /// an AI grader about a wording the curated list did not anticipate, and a
    /// second derivation here would show the learner one answer while the
    /// scheduler recorded the other. Nil from a server predating this field.
    public let correct: Bool?
    /// True when a different device already advanced this review item; this answer was not applied.
    public let superseded: Bool

    public init(retired: Bool, dueOn: String, correct: Bool? = nil, superseded: Bool = false) {
        self.retired = retired
        self.dueOn = dueOn
        self.correct = correct
        self.superseded = superseded
    }

    /// Whether the item this outcome is for should still count as due on
    /// `today` (a `YYYY-MM-DD` string). A retired item never does; otherwise
    /// it does when the server scheduled it for today or earlier -- which is
    /// what a wrong answer gets, so those correctly stay in the badge count.
    /// ISO dates compare correctly as plain strings.
    public func isStillDue(on today: String) -> Bool {
        !retired && dueOn <= today
    }
}

public struct ReviewClearBonus: Sendable, Equatable {
    public let granted: Bool
    public let hearts: Int?
}

/// Matches `get_leaderboard`'s row shape exactly (supabase/migrations/
/// 20260822065513_*.sql) -- no `isYou` flag from the server, same as the
/// web app: the caller compares `userID` against `Session.userID` itself.
public struct LeaderboardRow: Sendable, Equatable {
    public let userID: String
    public let displayName: String
    public let country: String?
    public let avatarSeed: String
    public let xp: Int
}

/// Matches `get_friends_progress`'s row shape exactly (supabase/migrations/
/// 20260912041500_accept_friend_invite.sql).
public struct FriendProgress: Sendable, Equatable {
    public let userID: String
    public let displayName: String
    public let avatarSeed: String
    public let streak: Int
    public let weekXP: Int
}

/// One row of `friend_activity_events` (supabase/migrations/
/// 20260920010000_friend_activity_events.sql), readable for the caller's
/// own events and their accepted friends' (RLS-enforced server-side, not
/// filtered client-side). `eventType` is "lesson_completed" |
/// "streak_milestone" | "league_promotion" -- the payload fields below are
/// a flattened union of every event type's shape (only the ones relevant
/// to `eventType` are non-nil) rather than a nested `[String: Any]`, so
/// this stays a plain Equatable value type.
public struct FriendActivityEvent: Sendable, Equatable, Identifiable {
    public let id: String
    public let userID: String
    public let eventType: String
    public let createdAt: Date
    /// "lesson_completed" only -- resolve to a title via
    /// ContentStore.findLesson(id:course:), same bundled-content pattern
    /// used everywhere else in this app, rather than the Edge Function
    /// looking up and shipping a title itself.
    public let lessonID: String?
    /// "lesson_completed" only.
    public let xpGain: Int?
    /// "streak_milestone" only.
    public let streak: Int?
    /// "league_promotion" only.
    public let newTier: String?
}

/// One row of `nudges` (supabase/migrations/20260920020000_nudges.sql) --
/// a lightweight "hey, come back" ping between accepted friends. See
/// FriendsView.swift's doc comment for why this is deliberately the
/// weaker, polling-based V2 approach (no real push), and
/// ARCHITECTURE.md's note on what a real V3 version needs.
public struct Nudge: Sendable, Equatable, Identifiable {
    public let id: String
    public let senderID: String
    public let createdAt: Date
}

/// One row of `user_achievements` -- an achievement this user has actually
/// unlocked (or made progress toward), matched against the bundled
/// `Achievement` catalog (`ContentStore.achievements`) by `achievementID`.
public struct UnlockedAchievement: Sendable, Equatable {
    public let achievementID: String
    public let progress: Int
}

/// Matches the complete-lesson Edge Function's response shape exactly
/// (supabase/functions/complete-lesson/index.ts's final jsonResponse call).
public struct LessonCompletionProgress: Sendable, Decodable, Equatable {
    public let xp: Int
    public let streak: Int
    public let longestStreak: Int
    public let lastActiveDate: String
    public let hearts: Int
    /// Epoch milliseconds a pending heart refill completes at, or nil if
    /// hearts are full / a bonus just cleared the timer.
    public let heartsRefillAt: Double?
    public let streakFreezes: Int
    public let leagueTier: String
    /// user_progress.day_basis: "utc" until the account's first completion under local days, then "local". The
    /// streak display needs it for the one-time UTC bridge (StreakRule). Nil when not read (complete-lesson's
    /// response does not carry it; a completion always leaves it "local").
    public let dayBasis: String?

    public init(
        xp: Int, streak: Int, longestStreak: Int, lastActiveDate: String, hearts: Int, heartsRefillAt: Double?,
        streakFreezes: Int, leagueTier: String, dayBasis: String? = nil
    ) {
        self.xp = xp
        self.streak = streak
        self.longestStreak = longestStreak
        self.lastActiveDate = lastActiveDate
        self.hearts = hearts
        self.heartsRefillAt = heartsRefillAt
        self.streakFreezes = streakFreezes
        self.leagueTier = leagueTier
        self.dayBasis = dayBasis
    }

    /// The same values with a known day basis.
    public func withDayBasis(_ dayBasis: String?) -> LessonCompletionProgress {
        LessonCompletionProgress(
            xp: xp, streak: streak, longestStreak: longestStreak, lastActiveDate: lastActiveDate, hearts: hearts,
            heartsRefillAt: heartsRefillAt, streakFreezes: streakFreezes, leagueTier: leagueTier, dayBasis: dayBasis)
    }
}

public struct LessonCompletionResult: Sendable, Decodable, Equatable {
    public let xpGain: Int
    /// Right answers by the server's own grading: the count `xpGain` was computed from, so the complete screen's XP
    /// lines (right answers, perfect bonus, already earned) use it. Nil from a server older than this field.
    public var correct: Int? = nil
    public let newlyUnlocked: [String]
    /// "streak" | "perfect" | nil -- which heart bonus (if any) this
    /// completion earned. See hearts.ts's streakHeartMilestoneReached /
    /// perfectLessonBonusEarned for the rules.
    public let heartsBonus: String?
    public let progress: LessonCompletionProgress
}

/// One real question's raw submission -- §0.1-d #6: complete-lesson used to
/// trust a client-claimed list of which questions were missed, with no
/// check that any answer was ever actually graded. The server now re-grades
/// every submission itself (supabase/functions/complete-lesson/index.ts),
/// so the client sends what it actually answered, one entry per real
/// question in the lesson, rather than a claimed pass/fail.
public struct LessonAnswer: Sendable, Equatable {
    public let questionId: String
    public let answer: String
    /// The goal of the goal-flavoured version the learner was shown (GoalVariants.swift); nil for the base question.
    /// The server grades the base and this one version only.
    public let variantGoal: String?

    public init(questionId: String, answer: String, variantGoal: String? = nil) {
        self.questionId = questionId
        self.answer = answer
        self.variantGoal = variantGoal
    }
}

/// Calls for the RLS-safe subset of src/lib/sync.functions.ts -- operations
/// where a user legitimately controls their own data with no adversarial
/// trust concern (spending their own heart, setting their own declared CEFR
/// level, recording their own placement-test result). Reads use direct
/// PostgREST (`auth.uid() = user_id` RLS policies enforce "own row only"
/// server-side); writes to user_progress/language_progress go through the
/// lose_heart/set_cefr_level/save_placement_result SECURITY DEFINER RPCs
/// instead (supabase/migrations/20260920050000_revoke_direct_gamification_writes.sql)
/// -- those tables no longer grant direct INSERT/UPDATE to `authenticated`.
///
/// completeLesson is the other exception -- it calls the complete-lesson
/// Supabase Edge Function (supabase/functions/complete-lesson/index.ts)
/// rather than PostgREST directly, since granting XP needs a server-only
/// secret (LESSON_SESSION_SECRET) that can never ship in this binary. See
/// docs/archive/2026-09/2026-09-17-complete-lesson-edge-function-design.md
/// for the full design.
public final class ProgressSyncClient: Sendable {
    public typealias Requester = @Sendable (URLRequest) async throws -> (Data, URLResponse)

    // internal (not private) so feature-specific extension files
    // (ProgressSyncClient+Teams.swift, +Season.swift, +Challenges.swift)
    // can add methods without editing this shared file directly --
    // those three plans can land in parallel without conflicting here.
    // Still not public: external consumers of the Kit can't touch these.
    let supabaseURL: URL
    let anonKey: String
    let accessToken: String
    let requester: Requester

    /// Every request this client sends gives up after 30 s of no progress, instead of URLRequest's default 60 s.
    /// A lesson completion that hangs is then classified as a timeout and queued, rather than leaving the
    /// learner on a spinner.
    public static let defaultTimeout: TimeInterval = 30

    public static func withDefaultTimeout(_ request: URLRequest) -> URLRequest {
        var request = request
        if request.timeoutInterval > defaultTimeout { request.timeoutInterval = defaultTimeout }
        return request
    }

    public init(
        supabaseURL: URL,
        anonKey: String,
        accessToken: String,
        requester: @escaping Requester = { try await URLSession.shared.data(for: ProgressSyncClient.withDefaultTimeout($0)) }
    ) {
        self.supabaseURL = supabaseURL
        self.anonKey = anonKey
        self.accessToken = accessToken
        self.requester = requester
    }

    /// Calls the `lose_heart` SECURITY DEFINER RPC (supabase/migrations/
    /// 20260920050000_revoke_direct_gamification_writes.sql) rather than a
    /// direct user_progress read+PATCH -- that table no longer grants
    /// direct INSERT/UPDATE to `authenticated`. The RPC resolves auth.uid()
    /// server-side, so no userID parameter is needed any more.
    public func loseHeart() async throws -> HeartsResult {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/lose_heart"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: [String: String]())

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let hearts = rows.first?["hearts"] as? Int else {
            throw ProgressSyncError.invalidPayload
        }
        return HeartsResult(hearts: hearts)
    }

    /// Calls the `restore_hearts_if_due` SECURITY DEFINER RPC (supabase/
    /// migrations/20260918141500_hearts_economy_rpcs.sql) -- the server-side
    /// counterpart to HeartsEconomy.resolveHeartsRefill, this Kit's own pure
    /// port of the same resolution logic that a 2026-09-29 whole-codebase
    /// audit found was never wired into any iOS write path. Row-locked, so
    /// safe to call speculatively -- a no-op if no refill is actually due
    /// yet, the same contract sync.functions.ts's restoreHeartsRemote
    /// documents for the web client, which calls this identical RPC.
    public func restoreHeartsIfDue() async throws -> HeartsRefillResult {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/restore_hearts_if_due"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: [String: String]())

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first,
              let hearts = row["hearts"] as? Int else {
            throw ProgressSyncError.invalidPayload
        }
        let refillAt = (row["hearts_refill_at"] as? String)
            .flatMap(Self.parsePostgresTimestamp)
            .map { $0.timeIntervalSince1970 * 1000 }
        return HeartsRefillResult(hearts: hearts, heartsRefillAt: refillAt)
    }

    /// Calls the `set_cefr_level` SECURITY DEFINER RPC (same migration as
    /// loseHeart above) rather than a direct language_progress upsert.
    public func setCefrLevel(course: String, level: String) async throws {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/set_cefr_level"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_language": course, "_level": level])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
    }

    /// Calls the `save_placement_result` SECURITY DEFINER RPC (same
    /// migration as loseHeart above) rather than a direct upsert.
    public func savePlacementResult(course: String, level: String, score: Int) async throws {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/save_placement_result"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "_language": course, "_level": level, "_score": score,
        ])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
    }

    /// Calls the start-lesson-session Edge Function -- POST
    /// {supabaseURL}/functions/v1/start-lesson-session with the user's own
    /// JWT. Returns the HMAC session token `completeLesson` requires as
    /// proof this lesson was actually opened. The web app gets this token
    /// from startLessonSession, a TanStack Start server function reachable
    /// only via the web app's own RPC layer -- start-lesson-session is the
    /// same issuance exposed over plain HTTP so this native client can
    /// call it too (see supabase/functions/start-lesson-session/index.ts).
    public func startLessonSession(lessonID: String, course: String) async throws -> String {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("functions/v1/start-lesson-session"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        let payload: [String: Any] = ["lessonId": lessonID, "course": course]
        request.httpBody = try JSONSerialization.data(withJSONObject: payload)

        let (data, response) = try await requester(request)
        if let http = response as? HTTPURLResponse, http.statusCode == 409,
           let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            switch object["error"] as? String {
            case "out-of-hearts"?:
                throw ProgressSyncError.outOfHearts(
                    refillAt: (object["refillAt"] as? String).flatMap(Self.parsePostgresTimestamp))
            case "lesson-locked"?:
                throw ProgressSyncError.lessonLocked
            default:
                break
            }
        }
        try Self.requireSuccess(data: data, response: response)
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let token = object["token"] as? String else {
            throw ProgressSyncError.invalidPayload
        }
        return token
    }

    /// Calls the complete-lesson Edge Function -- POST
    /// {supabaseURL}/functions/v1/complete-lesson with the user's own JWT
    /// (same auth pattern as the PostgREST calls above, just a different
    /// endpoint). `sessionToken` must come from a prior startLessonSession
    /// call above.
    public func completeLesson(
        lessonID: String,
        total: Int,
        answers: [LessonAnswer],
        course: String,
        sessionToken: String,
        completedAt: Date? = nil
    ) async throws -> LessonCompletionResult {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("functions/v1/complete-lesson"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        var payload: [String: Any] = [
            "lessonId": lessonID,
            "total": total,
            "answers": answers.map { a -> [String: Any] in
                var row: [String: Any] = ["questionId": a.questionId, "answer": a.answer]
                if let goal = a.variantGoal { row["variantGoal"] = goal }
                return row
            },
            "course": course,
            "sessionToken": sessionToken,
        ]
        if let completedAt {
            payload["completedAt"] = ISO8601DateFormatter().string(from: completedAt)
        }
        request.httpBody = try JSONSerialization.data(withJSONObject: payload)

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        do {
            return try JSONDecoder().decode(LessonCompletionResult.self, from: data)
        } catch {
            throw ProgressSyncError.invalidPayload
        }
    }

    /// Items due today (plus overdue), oldest first -- direct PostgREST
    /// reads under RLS (`ri_own_all`: auth.uid() = user_id), same as
    /// loseHeart/setCefrLevel above. No trust-sensitive derivation here
    /// (unlike gradeReview), so no Edge Function needed.
    public func fetchDueReviews(course: String) async throws -> DueReviews {
        let today = ISO8601DateFormatter().string(from: Date()).prefix(10)
        var dueRequest = restRequest(path: "review_items", query: [
            URLQueryItem(name: "select", value: "item_key,lesson_id,level,ease,interval_days,repetitions,due_on,last_reviewed_at,source,weakness_display,prompt,choices,answer_index,explanation"),
            URLQueryItem(name: "language", value: "eq.\(course)"),
            URLQueryItem(name: "due_on", value: "lte.\(today)"),
            URLQueryItem(name: "order", value: "due_on.asc"),
            URLQueryItem(name: "limit", value: "20"),
        ])
        dueRequest.httpMethod = "GET"
        let (dueData, dueResponse) = try await requester(dueRequest)
        try Self.requireSuccess(data: dueData, response: dueResponse)
        guard let rows = try? JSONSerialization.jsonObject(with: dueData) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        let due = rows.compactMap { row -> ReviewItem? in
            guard let itemKey = row["item_key"] as? String,
                  let lessonId = row["lesson_id"] as? String,
                  let level = row["level"] as? String,
                  let ease = row["ease"] as? Double,
                  let intervalDays = row["interval_days"] as? Int,
                  let repetitions = row["repetitions"] as? Int,
                  let dueOn = row["due_on"] as? String else { return nil }
            return ReviewItem(
                itemKey: itemKey, lessonId: lessonId, level: level, ease: ease,
                intervalDays: intervalDays, repetitions: repetitions, dueOn: dueOn,
                lastReviewedAt: row["last_reviewed_at"] as? String,
                hasReviewSnapshot: row.keys.contains("last_reviewed_at"),
                source: row["source"] as? String ?? "lesson",
                weaknessDisplay: row["weakness_display"] as? String,
                prompt: row["prompt"] as? String,
                choices: row["choices"] as? [String],
                answerIndex: row["answer_index"] as? Int,
                explanation: row["explanation"] as? String
            )
        }

        var countRequest = restRequest(path: "review_items", query: [
            URLQueryItem(name: "select", value: "item_key"),
            URLQueryItem(name: "language", value: "eq.\(course)"),
        ])
        countRequest.httpMethod = "HEAD"
        countRequest.setValue("count=exact", forHTTPHeaderField: "Prefer")
        let (_, countResponse) = try await requester(countRequest)
        let total: Int
        if let httpResponse = countResponse as? HTTPURLResponse,
           let contentRange = httpResponse.value(forHTTPHeaderField: "Content-Range"),
           let countStr = contentRange.split(separator: "/").last,
           let parsed = Int(countStr) {
            total = parsed
        } else {
            total = due.count
        }
        return DueReviews(due: due, total: total)
    }

    /// Direct PostgREST `GET` on `user_achievements`, RLS-scoped to
    /// `auth.uid() = user_id` server-side -- no Edge Function needed, same
    /// reasoning as fetchDueReviews' review_items read above.
    public func fetchUnlockedAchievements() async throws -> [UnlockedAchievement] {
        var request = restRequest(path: "user_achievements", query: [
            URLQueryItem(name: "select", value: "achievement_id,progress"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.compactMap { row -> UnlockedAchievement? in
            guard let achievementID = row["achievement_id"] as? String,
                  let progress = row["progress"] as? Int else { return nil }
            return UnlockedAchievement(achievementID: achievementID, progress: progress)
        }
    }

    /// Calls the grade-review Edge Function -- re-derives correctness
    /// server-side against the real question, same trust-boundary
    /// reasoning as completeLesson. See
    /// supabase/functions/grade-review/index.ts.
    /// Sends one review attempt with everything it carries: the attempt id that makes a retry idempotent, and the
    /// freshness snapshot taken when the learner answered. Every caller (Review's Check and Next, and the offline
    /// queue) goes through this, so none can drop the snapshot: Review's translate Check used to call the long
    /// form without it, and a stale grade from it applied over a newer review on another device.
    public func gradeReview(_ attempt: PendingReviewGrade) async throws -> ReviewGradeOutcome {
        try await gradeReview(
            itemKey: attempt.itemKey, answer: attempt.answer, course: attempt.course, attemptID: attempt.queueIdentity,
            expectedDueOn: attempt.expectedDueOn, expectedLastReviewedAt: attempt.expectedLastReviewedAt,
            variantGoal: attempt.variantGoal)
    }

    public func gradeReview(itemKey: String, answer: String, course: String, attemptID: String? = nil, expectedDueOn: String? = nil, expectedLastReviewedAt: String? = nil, variantGoal: String? = nil) async throws -> ReviewGradeOutcome {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("functions/v1/grade-review"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        var payload: [String: Any] = ["itemKey": itemKey, "answer": answer, "course": course]
        if let attemptID { payload["attemptId"] = attemptID }
        // The goal of the goal-flavoured version the learner was shown; the server grades the base and that one.
        if let variantGoal { payload["variantGoal"] = variantGoal }
        if let expectedDueOn {
            payload["expectedDueOn"] = expectedDueOn
            payload["expectedLastReviewedAt"] = expectedLastReviewedAt ?? NSNull()
        }
        request.httpBody = try JSONSerialization.data(withJSONObject: payload)

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let retired = object["retired"] as? Bool,
              let dueOn = object["dueOn"] as? String else {
            throw ProgressSyncError.invalidPayload
        }
        // `correct` is optional for compatibility with a deployed function that
        // predates it -- an older server simply yields nil, and the caller
        // falls back to grading locally exactly as it did before.
        return ReviewGradeOutcome(
            retired: retired, dueOn: dueOn, correct: object["correct"] as? Bool,
            superseded: object["superseded"] as? Bool ?? false)
    }

    /// Calls the `claim_review_clear_bonus` SECURITY DEFINER RPC directly
    /// -- safe for a client to call as-is (it re-checks the due count and
    /// the once-per-day guard atomically under a row lock server-side,
    /// using auth.uid() internally; see
    /// supabase/migrations/20260918141500_hearts_economy_rpcs.sql).
    public func claimReviewClearBonus(course: String) async throws -> ReviewClearBonus {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/claim_review_clear_bonus"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_course": course])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first,
              let granted = row["granted"] as? Bool else {
            throw ProgressSyncError.invalidPayload
        }
        return ReviewClearBonus(granted: granted, hearts: row["hearts"] as? Int)
    }

    /// Calls the `get_leaderboard` SECURITY DEFINER RPC directly -- same
    /// direct-RPC-via-PostgREST pattern as claimReviewClearBonus above.
    /// `scope` is "global" | "friends" | "country", `period` is "weekly" |
    /// "all-time"; the RPC itself fails closed to an empty result for an
    /// unauthenticated caller rather than throwing.
    public func fetchLeaderboard(scope: String, period: String) async throws -> [LeaderboardRow] {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/get_leaderboard"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_scope": scope, "_period": period])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.compactMap { row -> LeaderboardRow? in
            guard let userID = row["user_id"] as? String,
                  let displayName = row["display_name"] as? String,
                  let avatarSeed = row["avatar_seed"] as? String,
                  let xp = row["xp"] as? Int else { return nil }
            return LeaderboardRow(userID: userID, displayName: displayName, country: row["country"] as? String, avatarSeed: avatarSeed, xp: xp)
        }
    }

    /// Calls the `get_or_create_my_friend_code` SECURITY DEFINER RPC --
    /// the caller's own opaque, stable, shareable invite code (see
    /// accept_friend_invite's own doc comment below for why this
    /// replaced sharing the caller's raw uuid). Generated on first call,
    /// same code returned on every call after.
    public func getMyFriendCode() async throws -> String? {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/get_or_create_my_friend_code"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: [String: String]())

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.first?["code"] as? String
    }

    /// Who an invite code belongs to, for the "Add {name} as a friend?" screen (`get_friend_invite_preview`, the only
    /// thing that can look a code up). `isFound` is false for an unknown code.
    public struct FriendInvitePreview: Equatable, Sendable {
        public let isFound: Bool
        public let isSelf: Bool
        public let displayName: String?
        public init(isFound: Bool, isSelf: Bool, displayName: String?) {
            self.isFound = isFound; self.isSelf = isSelf; self.displayName = displayName
        }
    }

    public func getFriendInvitePreview(code: String) async throws -> FriendInvitePreview {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/get_friend_invite_preview"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_code": code])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        guard let row = rows.first else { return FriendInvitePreview(isFound: false, isSelf: false, displayName: nil) }
        return FriendInvitePreview(
            isFound: row["ok"] as? Bool ?? false,
            isSelf: row["is_self"] as? Bool ?? false,
            displayName: row["display_name"] as? String
        )
    }

    /// Calls the `accept_friend_invite` SECURITY DEFINER RPC -- self-invite,
    /// invalid-code and blocked-user are handled server-side (`ok: false` +
    /// a message), not client-side validation. Not currently wired into any
    /// UI in this slice (invite acceptance happens via the existing web
    /// route -- see FriendsView.swift's doc comment); provided so a future
    /// in-app accept flow (Universal Links, or a manual code-entry
    /// fallback) doesn't need to add this call from scratch.
    ///
    /// 2026-09-30 audit (Codex/Fable): this used to take the inviter's raw
    /// uuid, which any authenticated user could supply for any other user
    /// to force a mutual friendship with zero consent -- uuids are already
    /// incidentally exposed via leaderboard/team/duel rows. Now takes the
    /// inviter's opaque per-user invite code instead (see
    /// 20260930140000_fix_friend_invite_forgeable_uuid.sql), which is only
    /// ever learned by a user the inviter deliberately shared it with.
    public func acceptFriendInvite(code: String) async throws -> (ok: Bool, message: String) {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/accept_friend_invite"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_code": code])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first,
              let ok = row["ok"] as? Bool,
              let message = row["message"] as? String else {
            throw ProgressSyncError.invalidPayload
        }
        return (ok, message)
    }

    /// Calls the `remove_friend` SECURITY DEFINER RPC (supabase/migrations/
    /// 20260922020500_remove_friend.sql) -- deletes both directions of the
    /// friendship atomically, same shape as acceptFriendInvite above.
    /// Remove-only, no blocking (see that migration's header comment for
    /// why blocking was deliberately left out of this slice).
    public func removeFriend(friendID: String) async throws -> (ok: Bool, message: String) {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/remove_friend"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_friend_id": friendID])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first,
              let ok = row["ok"] as? Bool,
              let message = row["message"] as? String else {
            throw ProgressSyncError.invalidPayload
        }
        return (ok, message)
    }

    /// Calls the `get_friends_progress` SECURITY DEFINER RPC -- the
    /// logged-in user's own friends list with stats, ordered by `week_xp
    /// DESC` server-side.
    public func fetchFriendsProgress() async throws -> [FriendProgress] {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/get_friends_progress"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: [String: String]())

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.compactMap { row -> FriendProgress? in
            guard let userID = row["user_id"] as? String,
                  let displayName = row["display_name"] as? String,
                  let avatarSeed = row["avatar_seed"] as? String,
                  let streak = row["streak"] as? Int,
                  let weekXP = row["week_xp"] as? Int else { return nil }
            return FriendProgress(userID: userID, displayName: displayName, avatarSeed: avatarSeed, streak: streak, weekXP: weekXP)
        }
    }

    /// Direct PostgREST `GET` on `friend_activity_events`, RLS-scoped to
    /// the caller's own events + their accepted friends' -- no Edge
    /// Function needed for this read side (only the write side, in
    /// complete-lesson, needed touching).
    public func fetchFriendActivity() async throws -> [FriendActivityEvent] {
        var request = restRequest(path: "friend_activity_events", query: [
            URLQueryItem(name: "select", value: "id,user_id,event_type,payload,created_at"),
            URLQueryItem(name: "order", value: "created_at.desc"),
            URLQueryItem(name: "limit", value: "50"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.compactMap { row -> FriendActivityEvent? in
            guard let id = row["id"] as? String,
                  let userID = row["user_id"] as? String,
                  let eventType = row["event_type"] as? String,
                  let createdAtString = row["created_at"] as? String,
                  let createdAt = Self.parsePostgresTimestamp(createdAtString) else { return nil }
            let payload = row["payload"] as? [String: Any] ?? [:]
            return FriendActivityEvent(
                id: id, userID: userID, eventType: eventType, createdAt: createdAt,
                lessonID: payload["lessonId"] as? String,
                xpGain: payload["xpGain"] as? Int,
                streak: payload["streak"] as? Int,
                newTier: payload["newTier"] as? String
            )
        }
    }

    /// Sender is implicit server-side (`sender_id DEFAULT auth.uid()`, see
    /// the migration) -- this body only ever needs the recipient. RLS's
    /// `WITH CHECK` additionally requires the recipient be an accepted
    /// friend, so this throws (a 403) for anyone else.
    public func sendNudge(recipientID: String) async throws {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/nudges"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["recipient_id": recipientID])
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
    }

    public func fetchUnreadNudges() async throws -> [Nudge] {
        var request = restRequest(path: "nudges", query: [
            URLQueryItem(name: "select", value: "id,sender_id,created_at"),
            URLQueryItem(name: "read_at", value: "is.null"),
            URLQueryItem(name: "order", value: "created_at.desc"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.compactMap { row -> Nudge? in
            guard let id = row["id"] as? String,
                  let senderID = row["sender_id"] as? String,
                  let createdAtString = row["created_at"] as? String,
                  let createdAt = Self.parsePostgresTimestamp(createdAtString) else { return nil }
            return Nudge(id: id, senderID: senderID, createdAt: createdAt)
        }
    }

    public func markNudgesRead(ids: [String]) async throws {
        guard !ids.isEmpty else { return }
        var request = restRequest(path: "nudges", query: [
            URLQueryItem(name: "id", value: "in.(\(ids.joined(separator: ",")))"),
        ])
        request.httpMethod = "PATCH"
        request.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["read_at": ISO8601DateFormatter().string(from: Date())])
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
    }

    /// Calls the `buy_streak_freeze_with_xp` SECURITY DEFINER RPC (V3
    /// package 2, supabase/migrations/20260920060000_v3_engagement_mechanics.sql)
    /// -- same direct-RPC pattern as claimReviewClearBonus above. No
    /// "streak-freezes-full" case (unlike hearts, there's no cap).
    public func buyStreakFreezeWithXp(course: String) async throws -> BuyStreakFreezeResult {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/buy_streak_freeze_with_xp"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_course": course])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first,
              let ok = row["ok"] as? Bool else {
            throw ProgressSyncError.invalidPayload
        }
        if !ok {
            if (row["reason"] as? String) == "unauthenticated" { return .signedOut }
            return .insufficientXp(streakFreezes: row["streak_freezes"] as? Int, xp: row["xp"] as? Int)
        }
        return .ok(streakFreezes: row["streak_freezes"] as? Int ?? 0, xp: row["xp"] as? Int ?? 0)
    }

    /// XP of `course` and the account's freeze count. `fetchProgress()` returns the most recently updated course's
    /// row, which is not necessarily the course a purchase is charged to, so the shop reads this instead.
    public func fetchStreakFreezeStatus(course: String) async throws -> StreakFreezeStatus {
        var languageRequest = restRequest(path: "language_progress", query: [
            URLQueryItem(name: "select", value: "xp"),
            URLQueryItem(name: "language", value: "eq.\(course)"),
            URLQueryItem(name: "limit", value: "1"),
        ])
        languageRequest.httpMethod = "GET"
        let (languageData, languageResponse) = try await requester(languageRequest)
        try Self.requireSuccess(data: languageData, response: languageResponse)
        let xp = ((try? JSONSerialization.jsonObject(with: languageData) as? [[String: Any]])?.first?["xp"] as? Int) ?? 0

        var userRequest = restRequest(path: "user_progress", query: [URLQueryItem(name: "select", value: "streak_freezes")])
        userRequest.httpMethod = "GET"
        let (userData, userResponse) = try await requester(userRequest)
        try Self.requireSuccess(data: userData, response: userResponse)
        let freezes = ((try? JSONSerialization.jsonObject(with: userData) as? [[String: Any]])?.first?["streak_freezes"] as? Int) ?? 0
        return StreakFreezeStatus(xp: xp, streakFreezes: freezes)
    }

    /// The learner's local day (YYYY-MM-DD) a streak freeze last saved their streak, from the caller's own
    /// `user_progress` row (RLS), or nil when no freeze has saved it or there is no row. The server writes it; the
    /// client never infers a spend.
    public func fetchFreezeSavedOn() async throws -> String? {
        var request = restRequest(path: "user_progress", query: [
            URLQueryItem(name: "select", value: "freeze_saved_on"),
            URLQueryItem(name: "limit", value: "1"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        guard let day = rows.first?["freeze_saved_on"] as? String, !day.isEmpty else { return nil }
        return day
    }

    /// Spends the fixed heart price in XP of `course` for one heart, through the same RPC as the web. Used by the
    /// out-of-hearts sheet. Hearts-full and insufficient-XP are outcomes, not errors.
    public func buyHeartWithXp(course: String) async throws -> BuyHeartResult {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/buy_heart_with_xp"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_course": course])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first, let ok = row["ok"] as? Bool else {
            throw ProgressSyncError.invalidPayload
        }
        if ok { return .ok(hearts: row["hearts"] as? Int ?? 0, xp: row["xp"] as? Int ?? 0) }
        let reason = row["reason"] as? String
        if reason == "hearts-full" { return .heartsFull(hearts: row["hearts"] as? Int) }
        if reason == "unauthenticated" { return .signedOut }
        return .insufficientXp(xp: row["xp"] as? Int)
    }

    /// Calls the `create_duel` SECURITY DEFINER RPC (V3 package 2) --
    /// friendship/self-challenge/duplicate-duel validation all happen
    /// server-side, see that RPC's own comment.
    public func createDuel(opponentID: String, course: String) async throws -> (ok: Bool, reason: String?, duelID: String?) {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/create_duel"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_opponent_id": opponentID, "_course": course])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first,
              let ok = row["ok"] as? Bool else {
            throw ProgressSyncError.invalidPayload
        }
        return (ok, row["reason"] as? String, row["duel_id"] as? String)
    }

    /// Calls the `respond_to_duel` SECURITY DEFINER RPC (V3 package 2).
    public func respondToDuel(duelID: String, accept: Bool) async throws -> (ok: Bool, reason: String?) {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/respond_to_duel"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_duel_id": duelID, "_accept": accept])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first,
              let ok = row["ok"] as? Bool else {
            throw ProgressSyncError.invalidPayload
        }
        return (ok, row["reason"] as? String)
    }

    /// Calls the `get_my_duels` SECURITY DEFINER RPC (V3 package 2) --
    /// also lazily resolves any of the caller's active duels whose window
    /// has closed, as a side effect server-side (see that RPC's comment).
    public func fetchMyDuels() async throws -> [Duel] {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/get_my_duels"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: [String: String]())

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.compactMap { row -> Duel? in
            guard let duelID = row["duel_id"] as? String,
                  let challengerID = row["challenger_id"] as? String,
                  let opponentID = row["opponent_id"] as? String,
                  let course = row["course"] as? String,
                  let status = row["status"] as? String else { return nil }
            return Duel(
                duelID: duelID, challengerID: challengerID, opponentID: opponentID, course: course,
                status: status,
                challengerXPStart: row["challenger_xp_start"] as? Int ?? 0,
                opponentXPStart: row["opponent_xp_start"] as? Int ?? 0,
                challengerXPNow: row["challenger_xp_now"] as? Int ?? 0,
                opponentXPNow: row["opponent_xp_now"] as? Int ?? 0,
                winnerID: row["winner_id"] as? String,
                endsAt: row["ends_at"] as? String
            )
        }
    }

    /// Calls the `claim_weekly_quest` SECURITY DEFINER RPC (V3 package 2)
    /// -- re-verifies the quest was actually completed server-side before
    /// paying out its reward, see that RPC's own comment for why it
    /// doesn't take metric/target/reward as caller-supplied parameters.
    public func claimWeeklyQuest(questID: String, course: String, weekStart: String) async throws -> (ok: Bool, reason: String?, xp: Int?) {
        // Only weekly_quests ids. A weekly challenge template id is a different id space and the server answers
        // `unknown-quest` for it, which callers used to flatten into a connection error.
        guard WeeklyQuests.isQuestID(questID) else { throw ProgressSyncError.invalidPayload }
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/claim_weekly_quest"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "_quest_id": questID, "_course": course, "_week_start": weekStart,
        ])

        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
              let row = rows.first,
              let ok = row["ok"] as? Bool else {
            throw ProgressSyncError.invalidPayload
        }
        return (ok, row["reason"] as? String, row["xp"] as? Int)
    }

    /// Sums `activity_days.xp_earned` over `[from, to)` -- used by the
    /// weekly recap (docs/v2-kickoffs/03-leaderboards.md's "Deepened
    /// feature 2") to show a past week's total without a new RPC;
    /// `get_leaderboard`'s own weekly-XP subquery reads the same table,
    /// just for the *current* week's date range instead of an arbitrary
    /// past one.
    public func fetchActivityXP(userID: String, from: String, to: String) async throws -> Int {
        var request = restRequest(path: "activity_days", query: [
            URLQueryItem(name: "select", value: "xp_earned"),
            URLQueryItem(name: "user_id", value: "eq.\(userID)"),
            URLQueryItem(name: "day", value: "gte.\(from)"),
            URLQueryItem(name: "day", value: "lt.\(to)"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.reduce(0) { $0 + (($1["xp_earned"] as? Int) ?? 0) }
    }

    /// V3 package 3a: direct PostgREST `GET` on `language_progress`,
    /// RLS-scoped to `auth.uid() = user_id` -- a read, so the
    /// 20260920050000 grant revocation (INSERT/UPDATE only) doesn't apply.
    /// Used by ConversationSessionView to adapt AI conversation difficulty
    /// to the learner's real level. Returns nil if the row doesn't exist
    /// yet (e.g. this course was never opened) rather than throwing --
    /// callers should treat that the same as "no adaptation available."
    /// Reads the signed-in user's *current* progress straight from the
    /// database, without needing a lesson completion to happen first.
    ///
    /// Why this exists: until 2026-09-24 the app had **no read path for
    /// the user's own progress at all**. `LessonCompletionProgress` only
    /// ever arrived as the *response to* `completeLesson`, so
    /// `SyncEngine.sync` could only report it as a side effect of pushing
    /// a queued completion. With nothing queued -- the normal state for a
    /// user who has already synced and then updates or reinstalls the app
    /// -- `SyncQueueStore.cachedProgress` stayed nil, and
    /// `StatusHeaderView` renders nothing at all when it is nil. Net
    /// effect: a fresh install showed **no streak, hearts, XP or league**
    /// until the user happened to finish a lesson. Reported by a real
    /// tester as "the user can't find or figure out his progress".
    ///
    /// Composed from the same two tables `complete-lesson` itself writes,
    /// so the two can't disagree:
    /// - `language_progress` (per course) -> `xp`, `league_tier`. **Not**
    ///   `user_progress.xp`: that column has been frozen since the
    ///   2026-09-08 multi-course migration and is no longer written by
    ///   anything -- reading it would show a months-stale number.
    /// - `user_progress` (per user) -> streak, hearts and friends.
    ///
    /// `xp` and `league_tier` are per-course. With `course` (what sync
    /// passes: the learner's active course) this reads that course's row,
    /// because the header shows the course on screen: "most recently
    /// updated" showed a learner on French the XP of the English lesson
    /// they last synced. Without it, the first row by `updated_at desc`,
    /// i.e. whatever course the user last completed a lesson in. Never a
    /// hardcoded course: that would show a French-only learner their
    /// (empty) English numbers.
    ///
    /// Returns nil when the user has no `language_progress` row at all
    /// (i.e. genuinely no progress yet, or none in `course`), which the
    /// caller should treat as "nothing to show", not as an error.
    public func fetchProgress(course: String? = nil) async throws -> LessonCompletionProgress? {
        var languageQuery = [
            URLQueryItem(name: "select", value: "xp,league_tier"),
            URLQueryItem(name: "order", value: "updated_at.desc"),
            URLQueryItem(name: "limit", value: "1"),
        ]
        if let course { languageQuery.append(URLQueryItem(name: "language", value: "eq.\(course)")) }
        var languageRequest = restRequest(path: "language_progress", query: languageQuery)
        languageRequest.httpMethod = "GET"
        let (languageData, languageResponse) = try await requester(languageRequest)
        try Self.requireSuccess(data: languageData, response: languageResponse)
        guard
            let languageRows = try? JSONSerialization.jsonObject(with: languageData) as? [[String: Any]],
            let languageRow = languageRows.first
        else {
            return nil
        }

        var userRequest = restRequest(path: "user_progress", query: [
            URLQueryItem(
                name: "select",
                value: "streak,longest_streak,last_active_date,hearts,hearts_refill_at,streak_freezes,day_basis"
            ),
        ])
        userRequest.httpMethod = "GET"
        let (userData, userResponse) = try await requester(userRequest)
        try Self.requireSuccess(data: userData, response: userResponse)
        let userRow = (try? JSONSerialization.jsonObject(with: userData) as? [[String: Any]])?.first ?? [:]

        let refillAt = (userRow["hearts_refill_at"] as? String)
            .flatMap(Self.parsePostgresTimestamp)
            .map { $0.timeIntervalSince1970 * 1000 }

        var resolvedHearts = userRow["hearts"] as? Int ?? 5
        var resolvedRefillAt = refillAt

        // 2026-09-29 whole-codebase audit: a plain read of user_progress
        // never re-resolves an elapsed refill timer -- only the write-path
        // RPCs (lose_heart, buy_heart_with_xp, restore_hearts_if_due) do.
        // A user who hits 0 hearts, waits out the 30-minute window without
        // completing another lesson, then reopens the app saw "0 Hearts"
        // indefinitely. Mirrors web's restoreHeartsRemote: only calls the
        // RPC when a refill actually looks due, and best-effort -- a failed
        // resolve here just means the stale (but not incorrect-in-a-new-way)
        // values from the read above are shown, same as before this fix.
        if let refillAtMillis = refillAt, refillAtMillis <= Date().timeIntervalSince1970 * 1000,
           let restored = try? await restoreHeartsIfDue() {
            resolvedHearts = restored.hearts
            resolvedRefillAt = restored.heartsRefillAt
        }

        return LessonCompletionProgress(
            xp: languageRow["xp"] as? Int ?? 0,
            streak: userRow["streak"] as? Int ?? 0,
            longestStreak: userRow["longest_streak"] as? Int ?? 0,
            lastActiveDate: userRow["last_active_date"] as? String ?? "",
            // `hearts` defaults to 5 in the schema, so a missing row means
            // a full set rather than zero -- showing 0 hearts to someone
            // who has all of them would read as a bug.
            hearts: resolvedHearts,
            heartsRefillAt: resolvedRefillAt,
            streakFreezes: userRow["streak_freezes"] as? Int ?? 0,
            leagueTier: languageRow["league_tier"] as? String ?? "bronze",
            dayBasis: userRow["day_basis"] as? String
        )
    }

    /// TestFlight feedback (2026-09-29): "there is a circle with color
    /// beside each lesson but they need to change color as the user
    /// successfully completes that lesson" -- LessonBrowserView's row
    /// accent had never been wired to real completion data at all
    /// (`index == 0 ? ember : moss`, unconditionally). Ordered by
    /// `completed_at` descending so the caller can also use the first
    /// element as "the most recently completed lesson" for a
    /// scroll-to-where-you-left-off affordance, without a second request.
    public func fetchCompletedLessonIds(course: String) async throws -> [String] {
        var request = restRequest(path: "lesson_completions", query: [
            URLQueryItem(name: "select", value: "lesson_id"),
            URLQueryItem(name: "language", value: "eq.\(course)"),
            URLQueryItem(name: "order", value: "completed_at.desc"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.compactMap { $0["lesson_id"] as? String }
    }

    /// The best score this account has on one lesson (its lesson_completions row), or nil when it has never been
    /// completed. A replay pays only past this best, so the lesson's per-answer XP starts from it.
    public func fetchLessonBest(lessonID: String, course: String) async throws -> Int? {
        var request = restRequest(path: "lesson_completions", query: [
            URLQueryItem(name: "select", value: "correct"),
            URLQueryItem(name: "lesson_id", value: "eq.\(lessonID)"),
            URLQueryItem(name: "language", value: "eq.\(course)"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.compactMap { $0["correct"] as? Int }.max()
    }

    public func fetchCefrLevel(course: String) async throws -> String? {
        var request = restRequest(path: "language_progress", query: [
            URLQueryItem(name: "select", value: "cefr_level"),
            URLQueryItem(name: "language", value: "eq.\(course)"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.first?["cefr_level"] as? String
    }

    /// Whether today's Hector allowance is used up (BACKLOG 0.0-bq #5): the learner's own `ai_usage` row for today's
    /// UTC day and kind `hector` (RLS lets them read it). Any failure answers false, so Hector still greets and the
    /// server stays the real guard.
    public func fetchHectorAllowanceUsedUp(limit: Int?, now: Date = Date()) async -> Bool {
        // No limit from the server: nothing to compare against, so do not even read the usage row.
        guard limit != nil else { return false }
        var request = restRequest(path: "ai_usage", query: [
            URLQueryItem(name: "select", value: "count"),
            URLQueryItem(name: "day", value: "eq.\(HectorAllowance.utcDay(now))"),
            URLQueryItem(name: "kind", value: "eq.hector"),
        ])
        request.httpMethod = "GET"
        guard let (data, response) = try? await requester(request),
              (try? Self.requireSuccess(data: data, response: response)) != nil,
              let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return false }
        return HectorAllowance.isUsedUp(counts: rows.compactMap { $0["count"] as? Int }, limit: limit)
    }

    /// Whether -- and when -- this course's placement test has been taken.
    /// **Not** the same question as `fetchCefrLevel` returning non-nil:
    /// `language_progress.cefr_level` defaults to `'A1'` and that row can
    /// exist from ordinary lesson-completion activity with placement never
    /// having run at all (mirrors the web app's own `learn.tsx`, which
    /// gates its placement banner on `Boolean(placementTakenAt)`, not on
    /// whether a course row exists). Nil means either no row yet or a row
    /// whose `placement_taken_at` is still null -- both read as "not
    /// placed yet" to every caller.
    public func fetchPlacementTakenAt(course: String) async throws -> String? {
        var request = restRequest(path: "language_progress", query: [
            URLQueryItem(name: "select", value: "placement_taken_at"),
            URLQueryItem(name: "language", value: "eq.\(course)"),
        ])
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }
        return rows.first?["placement_taken_at"] as? String
    }

    /// Mirrors weakness-trend.functions.ts's getWeaknessTrend exactly: reads
    /// the full `weakness_events` history for this user and aggregates it
    /// into per-category detected/resolved counts client-side (a few
    /// hundred rows at most, no need for a DB view). See that file's doc
    /// comment for why `openCount` is `max(0, detected - resolved)` rather
    /// than a simple "not yet resolved" flag.
    ///
    /// `course` scopes the read to one course's events (a French learner's Hector must not hear English grammar
    /// topics); nil reads every course, which the achievements trend wants.
    public func fetchWeaknessTrend(course: String? = nil) async throws -> [WeaknessTrendEntry] {
        var query = [
            URLQueryItem(name: "select", value: "category,event_type,created_at"),
            URLQueryItem(name: "order", value: "created_at.asc"),
        ]
        if let course { query.append(URLQueryItem(name: "course", value: "eq.\(course)")) }
        var request = restRequest(path: "weakness_events", query: query)
        request.httpMethod = "GET"
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw ProgressSyncError.invalidPayload
        }

        var order: [String] = []
        var byCategory: [String: (detected: Int, resolved: Int, lastEventAt: String)] = [:]
        for row in rows {
            guard let category = row["category"] as? String,
                  let eventType = row["event_type"] as? String,
                  let createdAt = row["created_at"] as? String else { continue }
            var entry = byCategory[category] ?? (detected: 0, resolved: 0, lastEventAt: createdAt)
            if eventType == "detected" { entry.detected += 1 } else { entry.resolved += 1 }
            entry.lastEventAt = createdAt
            if byCategory[category] == nil { order.append(category) }
            byCategory[category] = entry
        }

        return order
            .map { category -> WeaknessTrendEntry in
                let v = byCategory[category]!
                return WeaknessTrendEntry(
                    category: category,
                    detectedCount: v.detected,
                    resolvedCount: v.resolved,
                    openCount: max(0, v.detected - v.resolved),
                    lastEventAt: v.lastEventAt
                )
            }
            .sorted { a, b in
                if a.openCount != b.openCount { return a.openCount > b.openCount }
                return a.lastEventAt > b.lastEventAt
            }
    }

    /// Claims this device's APNs token for the signed-in account through `claim_device_token`
    /// (supabase/migrations/20261012400000_claim_device_token.sql). A token belongs to one physical device, so
    /// the function also removes the same token from any other account: a shared phone whose previous account
    /// never got to clean up (offline, expired session) stops receiving that account's nudges. Re-registering
    /// the same token (app relaunch) just refreshes `updated_at`.
    public func registerDeviceToken(_ token: String) async throws {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/claim_device_token"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["_token": token, "_platform": "ios"])
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
    }

    /// Called on sign-out by AuthAccountCleanup with the ending session's
    /// access token, so the previous account's nudges stop reaching this
    /// device. Deletes only this device's own row -- RLS's own-row policy
    /// would reject deleting anyone else's regardless.
    public func unregisterDeviceToken(_ token: String) async throws {
        var request = restRequest(path: "device_tokens", query: [
            URLQueryItem(name: "token", value: "eq.\(token)"),
        ])
        request.httpMethod = "DELETE"
        request.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        // Short on purpose: sign-out cleanup runs before the next sign-in can start, so an offline request must
        // not hold it for URLSession's 60 s default. claim_device_token covers a delete that never lands.
        request.timeoutInterval = 8
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
    }

    /// PostgREST returns `timestamptz` columns with fractional-second
    /// precision (e.g. "2026-09-20T01:23:45.678901+00:00"), which the
    /// default `ISO8601DateFormatter()` fails to parse -- try with
    /// fractional seconds first, fall back to without.
    ///
    /// Not `private` (2026-09-30 whole-codebase audit): `private` in
    /// Swift is file-scoped, not type-scoped, so this was invisible to
    /// ProgressSyncClient+Teams.swift -- which is exactly why that file
    /// re-implemented the same parse with plain `ISO8601DateFormatter()`
    /// instead of calling this, reintroducing the bug this helper exists
    /// to fix. `joined_at`/`switch_locked_until` are real `timestamptz`
    /// columns (supabase/migrations/20260922040000_teams.sql), so a real
    /// response almost always carries fractional seconds and would fail
    /// to parse there -- collapsing getMyTeam() to nil (TeamsView shows
    /// "no team" for someone who has one) and silently dropping every
    /// row from getTeamMembers() via compactMap (empty member list, the
    /// owner/kick UI never renders).
    static func parsePostgresTimestamp(_ string: String) -> Date? {
        let withFractionalSeconds = ISO8601DateFormatter()
        withFractionalSeconds.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = withFractionalSeconds.date(from: string) {
            return date
        }
        return ISO8601DateFormatter().date(from: string)
    }

    // internal, not private -- see the stored-properties comment above;
    // ProgressSyncClient+Profile.swift (theme sync) calls this too, same
    // reasoning as requireSuccess's own widening.
    func restRequest(path: String, query: [URLQueryItem]) -> URLRequest {
        var components = URLComponents(url: supabaseURL.appendingPathComponent("rest/v1/\(path)"), resolvingAgainstBaseURL: false)!
        components.queryItems = query
        var request = URLRequest(url: components.url!)
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        return request
    }

    // internal, not private -- see the stored-properties comment above;
    // same reasoning, extension files in other feature plans call this too.
    static func requireSuccess(data: Data, response: URLResponse) throws {
        guard let httpResponse = response as? HTTPURLResponse else {
            throw ProgressSyncError.badResponse
        }
        guard (200...299).contains(httpResponse.statusCode) else {
            throw ProgressSyncError.server(status: httpResponse.statusCode, message: errorMessage(from: data))
        }
    }

    private static func errorMessage(from data: Data) -> String? {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return nil
        }
        // "message"/"msg"/"hint" are PostgREST's error shape; "error" is the
        // complete-lesson Edge Function's ({ error: "..." }, see index.ts).
        let message = (object["message"] as? String) ?? (object["msg"] as? String)
            ?? (object["hint"] as? String) ?? (object["error"] as? String)
        guard let message, !message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            return nil
        }
        return message
    }
}

import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// The learner's notification wishes: one switch per type and the "time to study" minute. The same keys as the
/// `notification_prefs` row and `src/lib/notification-prefs.ts` (the contract is Fixtures/notification-prefs.json).
/// A switch on does not override the operating system: no OS permission, no notification.
public struct NotificationPrefs: Equatable, Sendable, Codable {
    public var streak: Bool
    public var practice: Bool
    public var rehearsal: Bool
    public var hearts: Bool
    public var recap: Bool
    public var friends: Bool
    /// Minutes after local midnight: 08:00 to 21:00 in quarter hours.
    public var studyMinute: Int

    public init(
        streak: Bool = true, practice: Bool = true, rehearsal: Bool = false, hearts: Bool = false, recap: Bool = true,
        friends: Bool = true, studyMinute: Int = NotificationPolicy.defaultStudyMinute
    ) {
        self.streak = streak
        self.practice = practice
        self.rehearsal = rehearsal
        self.hearts = hearts
        self.recap = recap
        self.friends = friends
        self.studyMinute = studyMinute
    }

    /// What the database returns for a learner with no row (a test pins it to the fixture).
    public static let defaults = NotificationPrefs()

    enum CodingKeys: String, CodingKey {
        case streak, practice, rehearsal, hearts, recap, friends
        case studyMinute = "study_minute"
    }

    /// Strict, like the web's `parsePrefsRow`: every switch must be a boolean and the time a valid picker value, so a
    /// malformed response never overwrites what the learner chose.
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.streak = try c.decode(Bool.self, forKey: .streak)
        self.practice = try c.decode(Bool.self, forKey: .practice)
        self.rehearsal = try c.decode(Bool.self, forKey: .rehearsal)
        self.hearts = try c.decode(Bool.self, forKey: .hearts)
        self.recap = try c.decode(Bool.self, forKey: .recap)
        self.friends = try c.decode(Bool.self, forKey: .friends)
        let minute = try c.decode(Int.self, forKey: .studyMinute)
        guard Self.isValidStudyMinute(minute) else {
            throw DecodingError.dataCorruptedError(forKey: .studyMinute, in: c, debugDescription: "study_minute out of range")
        }
        self.studyMinute = minute
    }

    public static func isValidStudyMinute(_ minute: Int) -> Bool {
        minute >= NotificationPolicy.studyMin && minute <= NotificationPolicy.studyMax && minute % NotificationPolicy.studyStep == 0
    }

    /// Every allowed picker value, in order.
    public static func studyMinuteOptions() -> [Int] {
        Array(stride(from: NotificationPolicy.studyMin, through: NotificationPolicy.studyMax, by: NotificationPolicy.studyStep))
    }

    /// Applies a patch.
    public func applying(_ patch: NotificationPrefsPatch) -> NotificationPrefs {
        var next = self
        if let v = patch.streak { next.streak = v }
        if let v = patch.practice { next.practice = v }
        if let v = patch.rehearsal { next.rehearsal = v }
        if let v = patch.hearts { next.hearts = v }
        if let v = patch.recap { next.recap = v }
        if let v = patch.friends { next.friends = v }
        if let v = patch.studyMinute { next.studyMinute = v }
        return next
    }
}

/// Only the keys to change; a nil key is left alone.
public struct NotificationPrefsPatch: Equatable, Sendable, Codable {
    public var streak: Bool?
    public var practice: Bool?
    public var rehearsal: Bool?
    public var hearts: Bool?
    public var recap: Bool?
    public var friends: Bool?
    public var studyMinute: Int?

    public init(
        streak: Bool? = nil, practice: Bool? = nil, rehearsal: Bool? = nil, hearts: Bool? = nil, recap: Bool? = nil,
        friends: Bool? = nil, studyMinute: Int? = nil
    ) {
        self.streak = streak
        self.practice = practice
        self.rehearsal = rehearsal
        self.hearts = hearts
        self.recap = recap
        self.friends = friends
        self.studyMinute = studyMinute
    }

    public var isEmpty: Bool { self == NotificationPrefsPatch() }

    /// The RPC's `_patch` object: only the keys that are set, under the database's names.
    public var jsonObject: [String: Any] {
        var out: [String: Any] = [:]
        if let v = streak { out["streak"] = v }
        if let v = practice { out["practice"] = v }
        if let v = rehearsal { out["rehearsal"] = v }
        if let v = hearts { out["hearts"] = v }
        if let v = recap { out["recap"] = v }
        if let v = friends { out["friends"] = v }
        if let v = studyMinute { out["study_minute"] = v }
        return out
    }

    /// Later keys win: what is still owed to the server after two quick changes.
    public func merged(with later: NotificationPrefsPatch) -> NotificationPrefsPatch {
        NotificationPrefsPatch(
            streak: later.streak ?? streak, practice: later.practice ?? practice, rehearsal: later.rehearsal ?? rehearsal,
            hearts: later.hearts ?? hearts, recap: later.recap ?? recap, friends: later.friends ?? friends,
            studyMinute: later.studyMinute ?? studyMinute)
    }

    enum CodingKeys: String, CodingKey {
        case streak, practice, rehearsal, hearts, recap, friends
        case studyMinute = "study_minute"
    }
}

// MARK: - The three RPCs (supabase/migrations/20261204110000_notification_prefs.sql)

extension ProgressSyncClient {
    /// The caller's preferences; the defaults when the learner has never saved any (the database answers that).
    public func fetchNotificationPrefs() async throws -> NotificationPrefs {
        try Self.parseNotificationPrefs(try await notificationRPC("get_my_notification_prefs", body: [:]))
    }

    /// Saves a patch and returns the full row. The database refuses unknown keys and out-of-range times (22023).
    public func saveNotificationPrefs(_ patch: NotificationPrefsPatch) async throws -> NotificationPrefs {
        try Self.parseNotificationPrefs(try await notificationRPC("set_my_notification_prefs", body: ["_patch": patch.jsonObject]))
    }

    /// The phone's report of how many local notifications it has planned for today and tomorrow, so the server's
    /// daily cap counts them. Best effort: the server refuses a day that is not the learner's today or tomorrow in
    /// the stored zone (22023), so callers send the zone first and ignore a refusal.
    @discardableResult
    public func reportLocalPlan(_ days: [(day: String, planned: Int)]) async throws -> Int {
        let body: [String: Any] = ["_days": days.map { ["day": $0.day, "planned": $0.planned] as [String: Any] }]
        let data = try await notificationRPC("report_local_plan", body: body)
        return (try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed]) as? Int) ?? 0
    }

    private func notificationRPC(_ name: String, body: [String: Any]) async throws -> Data {
        var request = URLRequest(url: supabaseURL.appendingPathComponent("rest/v1/rpc/\(name)"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await requester(request)
        try Self.requireSuccess(data: data, response: response)
        return data
    }

    /// One row, or a one-row array (PostgREST answers a set-returning function either way).
    static func parseNotificationPrefs(_ data: Data) throws -> NotificationPrefs {
        let decoder = JSONDecoder()
        if let row = try? decoder.decode(NotificationPrefs.self, from: data) { return row }
        if let rows = try? decoder.decode([NotificationPrefs].self, from: data), let first = rows.first { return first }
        throw ProgressSyncError.invalidPayload
    }
}

// MARK: - The phone's copy of the preferences

/// The last preferences this phone saw, kept so the planner runs offline, and the changes still owed to the server.
/// Both keys are in `AccountCacheKeys.all`: a sign-out or account deletion clears them.
public struct NotificationPrefsCache {
    public static let key = "notificationPrefs.v1"
    public static let pendingKey = "notificationPrefsPending.v1"
    private let defaults: UserDefaults

    public init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    /// The cached preferences, or the defaults when nothing is cached (or it cannot be read).
    public func load() -> NotificationPrefs {
        guard let data = defaults.data(forKey: Self.key),
              let prefs = try? JSONDecoder().decode(NotificationPrefs.self, from: data) else { return .defaults }
        return prefs
    }

    public func save(_ prefs: NotificationPrefs) {
        guard let data = try? JSONEncoder().encode(prefs) else { return }
        defaults.set(data, forKey: Self.key)
    }

    /// What the server has not been told yet.
    public func pending() -> NotificationPrefsPatch {
        guard let data = defaults.data(forKey: Self.pendingKey),
              let patch = try? JSONDecoder().decode(NotificationPrefsPatch.self, from: data) else { return NotificationPrefsPatch() }
        return patch
    }

    public func setPending(_ patch: NotificationPrefsPatch) {
        if patch.isEmpty {
            defaults.removeObject(forKey: Self.pendingKey)
        } else if let data = try? JSONEncoder().encode(patch) {
            defaults.set(data, forKey: Self.pendingKey)
        }
    }
}

/// The write-locally-first rule: a toggle never waits for the network, and a failed write is kept and retried.
/// Only a failure that can heal (no network, a timeout, a 5xx, rate limiting) stays owed; a refusal that will never
/// succeed (a 4xx such as 22023) is dropped, so it cannot wedge the sync and stop the server's row being read.
public enum NotificationPrefsSync {
    public typealias Fetch = () async throws -> NotificationPrefs
    public typealias Save = (NotificationPrefsPatch) async throws -> NotificationPrefs

    /// True for a server refusal that retrying cannot fix (4xx other than timeout and rate limiting).
    public static func isPermanentRefusal(_ error: Error) -> Bool {
        guard case let ProgressSyncError.server(status, _) = error else { return false }
        return (400..<500).contains(status) && status != 408 && status != 429
    }

    /// A change from the Settings screen. The local copy changes first and is what the planner uses at once; the
    /// server write follows. A transient failure leaves the change owed (retried by `refresh`); a permanent refusal
    /// drops it. `isCurrent` is false once the account changed (sign-out): nothing is written back then.
    @discardableResult
    public static func apply(
        _ patch: NotificationPrefsPatch, cache: NotificationPrefsCache, save: Save, isCurrent: () -> Bool = { true }
    ) async -> NotificationPrefs {
        let local = cache.load().applying(patch)
        cache.save(local)
        let owed = cache.pending().merged(with: patch)
        cache.setPending(owed)
        do {
            let confirmed = try await save(owed)
            guard isCurrent() else { return cache.load() }
            // Settled only when nothing newer was changed while the write ran; a newer change stays owed, and the
            // local value (which already includes it) stays too.
            if cache.pending() == owed {
                cache.setPending(NotificationPrefsPatch())
                cache.save(confirmed)
            }
        } catch {
            guard isCurrent() else { return cache.load() }
            if isPermanentRefusal(error), cache.pending() == owed { cache.setPending(NotificationPrefsPatch()) }
        }
        return cache.load()
    }

    /// At launch and sign-in: first send what is still owed, then read. Offline (or on a transient failure) the
    /// cached copy stands. A permanently refused owed change is dropped and the server's row is read instead.
    /// Returns the preferences the planner should use.
    public static func refresh(
        cache: NotificationPrefsCache, fetch: Fetch, save: Save, isCurrent: () -> Bool = { true }
    ) async -> NotificationPrefs {
        let owed = cache.pending()
        if !owed.isEmpty {
            do {
                let confirmed = try await save(owed)
                guard isCurrent() else { return cache.load() }
                cache.setPending(NotificationPrefsPatch())
                cache.save(confirmed)
                return cache.load()
            } catch {
                guard isCurrent(), isPermanentRefusal(error) else { return cache.load() }
                cache.setPending(NotificationPrefsPatch())
            }
        }
        if let row = try? await fetch(), isCurrent() { cache.save(row) }
        return cache.load()
    }
}


/// The two practice facts only a screen can read (the review queue's due count, the top open weakness), kept so a
/// restart plans the practice reminder from what was last seen instead of forgetting it until that screen is opened
/// again. Cleared with the other account caches.
public struct NotificationPracticeCache {
    public static let key = "notificationPractice.v1"
    private let defaults: UserDefaults

    public struct Facts: Equatable, Codable, Sendable {
        public var dueReviewCount: Int
        public var weakCategory: String?

        public init(dueReviewCount: Int = 0, weakCategory: String? = nil) {
            self.dueReviewCount = dueReviewCount
            self.weakCategory = weakCategory
        }
    }

    public init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    public func load() -> Facts {
        guard let data = defaults.data(forKey: Self.key),
              let facts = try? JSONDecoder().decode(Facts.self, from: data) else { return Facts() }
        return facts
    }

    private func save(_ facts: Facts) {
        guard let data = try? JSONEncoder().encode(facts) else { return }
        defaults.set(data, forKey: Self.key)
    }

    public func setDueReviewCount(_ count: Int) {
        var facts = load()
        facts.dueReviewCount = max(0, count)
        save(facts)
    }

    /// The most relevant open category (callers pass them most-relevant first), or nil once none is open.
    public func setOpenCategories(_ categories: [String]) {
        var facts = load()
        facts.weakCategory = categories.first
        save(facts)
    }
}

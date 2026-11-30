import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

// Journeys (Rehearsals v4): a hand-written list of rehearsals planned against one real date ("Moving to Québec").
// The server owns everything that matters (which journey, which step is next, every date, what is locked); this file
// reads its answers and holds the few pure rules the screens share. It mirrors src/lib/journeys.server.ts and the
// shared contract tests/fixtures/journey-api.json (a byte-for-byte copy sits in this package's test Fixtures, guarded by
// src/lib/rehearsal-native-fixtures.test.ts). The app never plans dates itself: it shows the server's values.
//
// Three rules the shapes below exist to keep:
//  - `pro` is true, false or UNKNOWN (null). Unknown is never read as free: no chip, no lock, Start enabled.
//  - A read that fails is `.failed`, never "no journey": the pick list must not appear because the network dropped.
//  - There is no "first" journey and no "first" step anywhere: a screen opens the step it was given (`stepKey`).

// MARK: - Models

/// The journey the learner has in another course ("Your journey is in French"). Nothing else about it is shown.
public struct JourneyOtherCourse: Decodable, Equatable, Sendable {
    public let course: String
    public let title: String
}

/// One journey the learner could start, from the server's list. Draft journeys come only to preview accounts.
public struct JourneyOffer: Decodable, Equatable, Sendable, Identifiable {
    public let id: String
    public let title: String
    public let blurb: String
    public let steps: Int
    public let variety: String?
    public let dateLabel: String
    /// true, false, or nil when the server could not tell. NEVER read nil as false.
    public let firstStepFree: Bool?
    public let draft: Bool

    /// Strict, like the web's parser: an offer that cannot be read fails the whole state (an error), it is not dropped
    /// and not filled with "" or 0.
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        blurb = try c.decode(String.self, forKey: .blurb)
        steps = try c.decode(Int.self, forKey: .steps)
        variety = (try? c.decodeIfPresent(String.self, forKey: .variety)) ?? nil
        dateLabel = try c.decode(String.self, forKey: .dateLabel)
        // The key must be there; its value is a boolean or null.
        firstStepFree = try c.decode(Bool?.self, forKey: .firstStepFree)
        draft = try c.decode(Bool.self, forKey: .draft)
    }

    private enum Keys: String, CodingKey { case id, title, blurb, steps, variety, dateLabel, firstStepFree, draft }
}

public struct JourneyProgress: Decodable, Equatable, Sendable {
    public let done: Int
    public let total: Int
}

public struct JourneyPhrase: Decodable, Equatable, Sendable {
    public let text: String
    public let meaning: String
}

/// What a step that has not started shows ("Step preview"): hand-written, never the learner's words.
public struct JourneyStepPreview: Decodable, Equatable, Sendable {
    public let note: String
    public let counterpart: String
    public let phrases: [JourneyPhrase]
    public let stageGoals: [String]
}

/// A lesson step's progress: how many of its three lessons are done and which one is next.
public struct JourneyStepLessons: Decodable, Equatable, Sendable {
    public let done: Int
    public let total: Int
    public let nextLessonId: String?
}

/// Where a step stands, as the server decided it. A word this build does not know is `.unknown`, never a state the
/// screens act on (not done, not current).
public enum JourneyStepStatus: Equatable, Sendable {
    case done, current, later, skipped
    case unknown(String)

    public init(wire: String) {
        switch wire {
        case "done": self = .done
        case "current": self = .current
        case "later": self = .later
        case "skipped": self = .skipped
        default: self = .unknown(wire)
        }
    }
}

public struct JourneyStepOut: Decodable, Equatable, Sendable, Identifiable {
    public let key: String
    public let position: Int
    public let title: String
    /// "rehearsal" or "lesson".
    public let kind: String
    public let statusWire: String
    public let stagesDone: Int
    public let stagesTotal: Int
    /// YYYY-MM-DD, or nil when the journey has no date yet. Shown as the server sent it, never recomputed.
    public let around: String?
    public let from: String?
    public let due: Bool
    /// "free" (the one free step), "pro" (needs Pro) or "open" (the server says nothing blocks it, or it could not tell).
    public let accessWire: String
    /// The rehearsal filed under this step once it has been started, else nil. A step opens THIS id, never "the first
    /// active rehearsal".
    public let rehearsalId: String?
    public let eventKind: String?
    public let preview: JourneyStepPreview?
    public let lessons: JourneyStepLessons?

    public var id: String { key }
    public var status: JourneyStepStatus { JourneyStepStatus(wire: statusWire) }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        key = try c.decode(String.self, forKey: .key)
        position = try c.decode(Int.self, forKey: .position)
        title = try c.decode(String.self, forKey: .title)
        // Strict, like the web's parser: a step that cannot be read (a missing field, a status, kind or access word
        // outside the contract) fails the whole state. Nothing is defaulted to "" or 0.
        kind = try Self.oneOf(c, .kind, ["rehearsal", "lesson"])
        statusWire = try Self.oneOf(c, .status, ["done", "current", "later", "skipped"])
        accessWire = try Self.oneOf(c, .access, ["free", "pro", "open"])
        stagesDone = try c.decode(Int.self, forKey: .stagesDone)
        stagesTotal = try c.decode(Int.self, forKey: .stagesTotal)
        due = try c.decode(Bool.self, forKey: .due)
        // These keys must be there; their value is a string / object or null.
        rehearsalId = try c.decode(String?.self, forKey: .rehearsalId)
        preview = try c.decode(JourneyStepPreview?.self, forKey: .preview)
        lessons = try c.decode(JourneyStepLessons?.self, forKey: .lessons)
        around = (try? c.decodeIfPresent(String.self, forKey: .around)) ?? nil
        from = (try? c.decodeIfPresent(String.self, forKey: .from)) ?? nil
        eventKind = (try? c.decodeIfPresent(String.self, forKey: .eventKind)) ?? nil
    }

    private static func oneOf(_ c: KeyedDecodingContainer<Keys>, _ key: Keys, _ allowed: Set<String>) throws -> String {
        let value = try c.decode(String.self, forKey: key)
        guard allowed.contains(value) else {
            throw DecodingError.dataCorruptedError(forKey: key, in: c, debugDescription: "unknown word \(value)")
        }
        return value
    }

    private enum Keys: String, CodingKey {
        case key, position, title, kind, status, stagesDone, stagesTotal, around, from, due, access
        case rehearsalId, eventKind, preview, lessons
    }
}

/// The server's pointer to the next step: `state` is "due", "not_due" or "complete"; `stepKey` is nil when complete.
public struct JourneyNext: Decodable, Equatable, Sendable {
    public let stepKey: String?
    public let state: String
}

/// A step the learner has not reached yet, with the units that would help (the Learn strip and the unit chip).
public struct JourneySituation: Decodable, Equatable, Sendable {
    public let stepKey: String
    public let title: String
    public let from: String?
    public let helpsUnits: [String]
}

/// The learner's own share link as the server describes it. Never the token or its hash.
public struct JourneyShare: Decodable, Equatable, Sendable {
    public struct Include: Decodable, Equatable, Sendable {
        public let stages: Bool
        public let phrases: Bool
        public let dates: Bool
    }

    public let label: String
    public let include: Include
    public let expiresAt: String
}

public struct JourneyOut: Decodable, Equatable, Sendable, Identifiable {
    public let id: String
    public let templateId: String
    public let course: String
    public let title: String
    public let variety: String?
    public let dateLabel: String
    /// YYYY-MM-DD, or nil for "not sure yet".
    public let anchorDate: String?
    /// The server's calendar day for this learner (YYYY-MM-DD). Display never reads the phone's clock for plan dates.
    public let today: String
    public let compressed: Bool
    public let progress: JourneyProgress
    public let steps: [JourneyStepOut]
    public let next: JourneyNext
    public let situations: [JourneySituation]
    /// Unit id -> the titles of the steps it helps with.
    public let helpsWith: [String: [String]]
    public let share: JourneyShare?
    /// What a share link would list with phrases on: the server's own choice (the page's builder), five at most. Empty from
    /// an older server.
    public let sharePhrases: [String]
    public let draft: Bool

    /// The step with this key, or nil. There is no "first step" accessor on purpose.
    public func step(key: String?) -> JourneyStepOut? {
        guard let key else { return nil }
        return steps.first { $0.key == key }
    }

    /// The step the server named as next, or nil when complete.
    public var nextStep: JourneyStepOut? { step(key: next.stepKey) }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        templateId = try c.decode(String.self, forKey: .templateId)
        course = try c.decode(String.self, forKey: .course)
        title = try c.decode(String.self, forKey: .title)
        variety = (try? c.decodeIfPresent(String.self, forKey: .variety)) ?? nil
        // Strict, like the web's parser: a journey that cannot be read is an error, never a half-read one.
        dateLabel = try c.decode(String.self, forKey: .dateLabel)
        anchorDate = try c.decode(String?.self, forKey: .anchorDate)
        today = try c.decode(String.self, forKey: .today)
        compressed = try c.decode(Bool.self, forKey: .compressed)
        progress = try c.decode(JourneyProgress.self, forKey: .progress)
        steps = try c.decode([JourneyStepOut].self, forKey: .steps)
        next = try c.decode(JourneyNext.self, forKey: .next)
        situations = try c.decode([JourneySituation].self, forKey: .situations)
        helpsWith = try c.decode([String: [String]].self, forKey: .helpsWith)
        share = try c.decode(JourneyShare?.self, forKey: .share)
        sharePhrases = (try? c.decodeIfPresent([String].self, forKey: .sharePhrases)) ?? []
        draft = try c.decode(Bool.self, forKey: .draft)
    }

    private enum Keys: String, CodingKey {
        case id, templateId, course, title, variety, dateLabel, anchorDate, today, compressed, progress, steps
        case next, situations, helpsWith, share, sharePhrases, draft
    }
}

/// `GET /api/journey` and the state every action answers with.
public struct JourneyState: Decodable, Equatable, Sendable {
    /// False when journeys are off for this account (nothing to show; the learner can still end or delete what they have).
    public let enabled: Bool
    /// true is Pro, false is not Pro, nil is "could not tell". NEVER read nil as false.
    public let pro: Bool?
    public let otherCourseJourney: JourneyOtherCourse?
    public let available: [JourneyOffer]
    public let journey: JourneyOut?

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        enabled = try c.decode(Bool.self, forKey: .enabled)
        // `try?` on purpose: a wrong type is "unknown", never "free".
        pro = (try? c.decodeIfPresent(Bool.self, forKey: .pro)) ?? nil
        otherCourseJourney = (try? c.decodeIfPresent(JourneyOtherCourse.self, forKey: .otherCourseJourney)) ?? nil
        // Strict: one offer that cannot be read fails the state; it is not dropped from the list.
        available = try c.decode([JourneyOffer].self, forKey: .available)
        journey = try c.decodeIfPresent(JourneyOut.self, forKey: .journey)
    }

    private enum Keys: String, CodingKey { case enabled, pro, otherCourseJourney, available, journey }
}


// MARK: - Decoding

public enum JourneyDecoding {
    /// Checks the shape the screens read: an `enabled` boolean, an `available` list and a `journey` KEY (its value may
    /// be null). A body with no `journey` key (the server's retry answer, a proxy's error page) is nil, so it can never
    /// be taken for "the learner has no journey".
    public static func state(from data: Data) -> JourneyState? {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              object["enabled"] is Bool, object["available"] is [Any], object.keys.contains("journey")
        else { return nil }
        return try? JSONDecoder().decode(JourneyState.self, from: data)
    }

    /// `features.journeys` in an `/api/app-config` answer. Missing, malformed or false is off.
    public static func journeysEnabled(inAppConfig data: Data) -> Bool {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let features = object["features"] as? [String: Any],
              let on = features["journeys"] as? Bool else { return false }
        return on
    }

    /// `{ rehearsal }` from `start_step`: the rehearsal filed under the step.
    public static func rehearsal(from data: Data) -> Rehearsal? { RehearsalDecoding.rehearsal(from: data) }
}

// MARK: - Pro and access

/// What a step looks like for the learner's Pro state.
public enum JourneyStepAccess: Equatable, Sendable {
    /// Nothing is marked: no chip, no lock, Start works.
    case open
    /// The one free step: a "Free" chip, Start works.
    case free
    /// Needs Pro: a "Pro" chip and a lock; Start opens the paywall (reason `journey_pro`).
    case locked
}

public enum JourneyAccess {
    /// The look of one step. The server's per-step `access` only counts when the server also said the learner is NOT
    /// Pro: with `pro == true` nothing is locked, and with `pro == nil` (unknown: loading, an outage, just paid) nothing
    /// is marked at all, so Start stays enabled and the server decides on the tap. An access word this build does not
    /// know is `.open`.
    public static func resolve(pro: Bool?, step: JourneyStepOut) -> JourneyStepAccess {
        guard pro == false else { return .open }
        switch step.accessWire {
        case "pro": return .locked
        case "free": return .free
        default: return .open
        }
    }

    /// Whether the Free / Pro chips show at all: only when the server said the learner is not Pro.
    public static func showChips(pro: Bool?) -> Bool { pro == false }

    /// The Pro state for the journey screens: the server's answer wins; the store counts only when it says Pro. A store
    /// that says "not Pro" is not trusted on its own (it also says that while loading or after a failed read). While
    /// `justPaid`, a server `false` is stale and reads as unknown.
    public static func resolvePro(serverPro: Bool?, storeIsPro: Bool?, justPaid: Bool = false) -> Bool? {
        if let serverPro {
            if serverPro { return true }
            return justPaid ? nil : false
        }
        return storeIsPro == true ? true : nil
    }
}

// MARK: - Errors and results

public enum JourneyError: String, Error, Equatable, Sendable {
    /// A 401: the session is gone. The app asks the learner to sign in; it is not a failure to retry.
    case auth
    case invalidDate = "invalid_date"
    /// A share label the rule refuses (400 `invalid_label`).
    case invalidLabel = "invalid_label"
    /// A share label the server's blocked-term check refuses (400 `blocked_text`).
    case blockedText = "blocked_text"
    case invalid
    case paywallJourneyPro = "paywall_journey_pro"
    case paywallJourneyFreeUsed = "paywall_journey_free_used"
    case unknownTemplate = "unknown_template"
    case notFound = "not_found"
    case notEnabled = "not_enabled"
    case journeyExists = "journey_exists"
    case stepNotNext = "step_not_next"
    case stepAlreadyOpen = "step_already_open"
    case unfinishedStep = "unfinished_step"
    /// A 503 `retry`: try again, nothing was decided.
    case retry
    /// Offline, a timeout or an answer that could not be read. Never "no journey".
    case failed

    /// Reads a failed answer by status, error code and (for a 402) reason.
    public static func from(status: Int, code: String?, reason: String?) -> JourneyError {
        switch (status, code) {
        case (401, _): return .auth
        case (402, _):
            // Any 402 is the paywall; a reason this build does not know reads as the Pro one, as on the web.
            return reason == "journey_free_used" ? .paywallJourneyFreeUsed : .paywallJourneyPro
        case (400, "invalid_date"): return .invalidDate
        case (400, "invalid_label"): return .invalidLabel
        case (400, "blocked_text"): return .blockedText
        case (400, _): return .invalid
        case (404, "unknown_template"): return .unknownTemplate
        case (404, "not_enabled"): return .notEnabled
        case (404, _): return .notFound
        case (409, "journey_exists"): return .journeyExists
        case (409, "step_not_next"): return .stepNotNext
        case (409, "step_already_open"): return .stepAlreadyOpen
        case (409, "unfinished_step"): return .unfinishedStep
        case (503, _): return .retry
        default: return .failed
        }
    }
}

// MARK: - Copy

/// The reviewed journey words (Resources/journey-copy.json, a byte-for-byte copy of tests/fixtures/journey-copy.json):
/// one flat key -> string table the web, iOS and Android all read, with `{name}` slots.
public struct JourneyCopy: Sendable, Equatable {
    public let table: [String: String]

    public init?(json: Data) {
        guard let parsed = try? JSONSerialization.jsonObject(with: json) as? [String: Any] else { return nil }
        var table: [String: String] = [:]
        for (key, value) in parsed { if let text = value as? String { table[key] = text } }
        guard table["home_nothing_due"] != nil else { return nil }
        self.table = table
    }

    public static let bundled: JourneyCopy? = {
        guard let url = Bundle.module.url(forResource: "journey-copy", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return JourneyCopy(json: data)
    }()

    /// The words for a key with every `{slot}` filled from `values`; nil for a key the table does not have.
    public func text(_ key: String, _ values: [String: String] = [:]) -> String? {
        guard var line = table[key] else { return nil }
        for (slot, value) in values { line = line.replacingOccurrences(of: "{\(slot)}", with: value) }
        return line
    }
}

// MARK: - Requests

/// The POST bodies, as plain dictionaries so a test reads exactly what is sent.
public enum JourneyRequests {
    /// `anchorDate` is YYYY-MM-DD, or nil for "not sure yet" (sent as null).
    public static func start(templateId: String, anchorDate: String?) -> [String: Any] {
        ["action": "start", "templateId": templateId, "anchorDate": anchorDate.map { $0 as Any } ?? NSNull()]
    }

    public static func setDate(id: String, anchorDate: String?) -> [String: Any] {
        ["action": "set_date", "id": id, "anchorDate": anchorDate.map { $0 as Any } ?? NSNull()]
    }

    public static func startStep(id: String, stepKey: String) -> [String: Any] {
        ["action": "start_step", "id": id, "stepKey": stepKey]
    }

    public static func skip(id: String, stepKey: String) -> [String: Any] {
        ["action": "skip", "id": id, "stepKey": stepKey]
    }

    public static func unskip(id: String, stepKey: String) -> [String: Any] {
        ["action": "unskip", "id": id, "stepKey": stepKey]
    }

    public static func end(id: String) -> [String: Any] { ["action": "end", "id": id] }
    public static func delete(id: String) -> [String: Any] { ["action": "delete", "id": id] }
}

// MARK: - The client

/// Calls this repo's own `/api/journey`, the same route the web screens use. Same auth as the other clients here (the
/// user's access token as a Bearer header, one refresh-and-retry on a 401). A failed read is `.failure`, never a state
/// with no journey in it.
public final class JourneyClient: Sendable {
    public typealias Requester = @Sendable (URLRequest) async throws -> (Data, URLResponse)

    private let baseURL: URL
    private let accessToken: @Sendable () -> String
    private let refreshAccessToken: (@Sendable () async -> String?)?
    private let requester: Requester

    public init(
        baseURL: URL,
        accessToken: @escaping @Sendable () -> String,
        refreshAccessToken: (@Sendable () async -> String?)? = nil,
        requester: @escaping Requester = { try await URLSession.shared.data(for: $0) }
    ) {
        self.baseURL = baseURL
        self.accessToken = accessToken
        self.refreshAccessToken = refreshAccessToken
        self.requester = requester
    }

    public func state(course: String) async -> Result<JourneyState, JourneyError> {
        var parts = URLComponents(url: baseURL.appendingPathComponent("api/journey"), resolvingAgainstBaseURL: false)!
        parts.queryItems = [URLQueryItem(name: "course", value: course)]
        var request = URLRequest(url: parts.url!)
        request.httpMethod = "GET"
        switch await send(request) {
        case .failure(let e): return .failure(e)
        case .success(let data):
            guard let state = JourneyDecoding.state(from: data) else { return .failure(.failed) }
            return .success(state)
        }
    }

    public func start(templateId: String, anchorDate: String?) async -> Result<JourneyState, JourneyError> {
        await action(JourneyRequests.start(templateId: templateId, anchorDate: anchorDate))
    }

    public func setDate(id: String, anchorDate: String?) async -> Result<JourneyState, JourneyError> {
        await action(JourneyRequests.setDate(id: id, anchorDate: anchorDate))
    }

    public func skip(id: String, stepKey: String) async -> Result<JourneyState, JourneyError> {
        await action(JourneyRequests.skip(id: id, stepKey: stepKey))
    }

    public func unskip(id: String, stepKey: String) async -> Result<JourneyState, JourneyError> {
        await action(JourneyRequests.unskip(id: id, stepKey: stepKey))
    }

    public func end(id: String) async -> Result<JourneyState, JourneyError> {
        await action(JourneyRequests.end(id: id))
    }

    public func delete(id: String) async -> Result<JourneyState, JourneyError> {
        await action(JourneyRequests.delete(id: id))
    }

    /// Starts (or reopens) the rehearsal filed under a step. The answer is `{ rehearsal }`, not a state.
    public func startStep(id: String, stepKey: String) async -> Result<Rehearsal, JourneyError> {
        switch await post(JourneyRequests.startStep(id: id, stepKey: stepKey)) {
        case .failure(let e): return .failure(e)
        case .success(let data):
            guard let made = JourneyDecoding.rehearsal(from: data) else { return .failure(.failed) }
            return .success(made)
        }
    }

    func action(_ body: [String: Any]) async -> Result<JourneyState, JourneyError> {
        switch await post(body) {
        case .failure(let e): return .failure(e)
        case .success(let data):
            guard let state = JourneyDecoding.state(from: data) else { return .failure(.failed) }
            return .success(state)
        }
    }

    /// `noStore` is for an answer that holds a secret (the share link): it is never read from or kept in a URL cache.
    func post(_ body: [String: Any], noStore: Bool = false) async -> Result<Data, JourneyError> {
        var request = URLRequest(url: baseURL.appendingPathComponent("api/journey"))
        request.httpMethod = "POST"
        if noStore { request.cachePolicy = .reloadIgnoringLocalCacheData }
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        return await send(request)
    }

    private func send(_ request: URLRequest) async -> Result<Data, JourneyError> {
        var request = request
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(accessToken())", forHTTPHeaderField: "Authorization")
        do {
            var (data, response) = try await requester(request)
            if (response as? HTTPURLResponse)?.statusCode == 401, let refreshAccessToken, let token = await refreshAccessToken() {
                request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
                (data, response) = try await requester(request)
            }
            guard let http = response as? HTTPURLResponse else { return .failure(.failed) }
            guard (200...299).contains(http.statusCode) else {
                let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
                return .failure(JourneyError.from(
                    status: http.statusCode, code: object?["error"] as? String, reason: object?["reason"] as? String))
            }
            return .success(data)
        } catch {
            return .failure(.failed)
        }
    }
}

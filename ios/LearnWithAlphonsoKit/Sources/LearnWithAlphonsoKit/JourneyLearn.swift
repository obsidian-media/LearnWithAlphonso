import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

// Journeys on Learn (Rehearsals v4): the "Your journey" card, the "My situations" strip and the "Helps with" unit chip.
// This file holds every decision those three make, as pure functions, so the SwiftUI views only draw. It ports the web's
// src/components/learn/{JourneyCard,SituationsStrip,HelpsWithChip}.tsx, journey-offer-dismissal.ts and
// src/lib/use-journeys-flag.ts rule for rule. All words come from the bundled journey-copy.json (JourneyCopy).
//
// The rules the shapes below exist to keep:
//  - LIVE SAFETY: journeys are off in production. Nothing is fetched, and no card, strip or chip exists, unless the
//    learner's own `features.journeys` read is known to be true. Unknown, failed or off is the same: nothing at all (no
//    error row, no layout shift).
//  - A retry row appears only when the flag is known true AND the journey read failed. A failed read is never the offer.
//  - "Not now" is remembered per account AND course: 14 days, twice at most, then never.
//  - "Helps with" opens the step by its KEY (through `situations[].helpsUnits`), never by matching a title.
//  - The Learn map is never reordered or filtered by any of this.

// MARK: - The per-account switch

/// `features.journeys` from `GET /api/app-config`, read WITH the learner's token (the switch is per account: the preview
/// list and the rehearsals switch both feed it). Only a body that says exactly `true` is `.on`; no token, a failure, a
/// bad body or a non-200 is `.unknown`, which no screen treats as on.
public enum JourneysFeature {
    public static func probe(
        baseURL: URL,
        accessToken: @Sendable () async -> String?,
        timeout: TimeInterval = 5,
        requester: JourneyClient.Requester = { try await URLSession.shared.data(for: $0) }
    ) async -> RehearsalFeature.Probe {
        guard let token = await accessToken(), !token.isEmpty else { return .unknown }
        var request = URLRequest(url: baseURL.appendingPathComponent("api/app-config"))
        request.timeoutInterval = timeout
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        guard let (data, response) = try? await requester(request) else { return Task.isCancelled ? .cancelled : .unknown }
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              (try? JSONSerialization.jsonObject(with: data)) is [String: Any] else { return .unknown }
        return JourneyDecoding.journeysEnabled(inAppConfig: data) ? .on : .off
    }
}

// MARK: - Loading

/// What Learn knows about the journey for the course on screen. There is no "loading" case: while a read is in flight
/// the holder keeps `nil` (or its previous answer for the same course), so the surfaces do not flicker.
public enum JourneyLearnLoad: Equatable, Sendable {
    /// The switch is not known to be on for this account: nothing was fetched and nothing shows.
    case off
    case ready(JourneyState)
    /// The switch is on and the read failed: a retry, never "no journey".
    case failed
}

public enum JourneyLearnLoader {
    /// Reads the journey only when the flag is known `.on`; for anything else `fetch` is never called.
    public static func load(
        flag: RehearsalFeature.Probe,
        course: String,
        fetch: (String) async -> Result<JourneyState, JourneyError>
    ) async -> JourneyLearnLoad {
        guard flag == .on else { return .off }
        switch await fetch(course) {
        case .success(let state): return .ready(state)
        case .failure: return .failed
        }
    }
}

// MARK: - "Not now"

/// Where the dismissal is kept. May throw (a full or unavailable store): a failed read means "not dismissed", a failed
/// write means the card hides for this visit only.
public protocol JourneyDismissalStore {
    func read(_ key: String) throws -> Data?
    func write(_ key: String, _ value: Data) throws
}

/// The app's store: UserDefaults (a per-device convenience, like the web's localStorage).
public struct UserDefaultsJourneyDismissalStore: JourneyDismissalStore {
    private let defaults: UserDefaults
    public init(defaults: UserDefaults = .standard) { self.defaults = defaults }
    public func read(_ key: String) throws -> Data? { defaults.data(forKey: key) }
    public func write(_ key: String, _ value: Data) throws { defaults.set(value, forKey: key) }
}

public enum JourneyOfferDismissal {
    public static let hideDays = 14
    public static let maxDismissals = 2

    private struct Stored: Codable {
        var count: Int
        /// Milliseconds since 1970, like the web.
        var until: Double
    }

    /// One key per account and course, so one learner's "Not now" never hides the offer for another account or course.
    public static func key(userID: String, course: String) -> String {
        "alphonso.journeyOffer.dismissed.\(userID).\(course)"
    }

    private static func read(_ key: String, _ store: JourneyDismissalStore) -> Stored {
        guard let data = try? store.read(key), let stored = try? JSONDecoder().decode(Stored.self, from: data) else {
            return Stored(count: 0, until: 0)
        }
        return stored
    }

    /// Hidden for 14 days after a "Not now", and for good after the second one.
    public static func isHidden(key: String, store: JourneyDismissalStore, now: Date) -> Bool {
        let stored = read(key, store)
        return stored.count >= maxDismissals || now.timeIntervalSince1970 * 1000 < stored.until
    }

    /// Records one "Not now". False when the write failed (the caller still hides the card for this visit).
    @discardableResult
    public static func dismiss(key: String, store: JourneyDismissalStore, now: Date) -> Bool {
        let stored = read(key, store)
        let next = Stored(count: stored.count + 1, until: now.timeIntervalSince1970 * 1000 + Double(hideDays) * 86_400_000)
        guard let data = try? JSONEncoder().encode(next) else { return false }
        do { try store.write(key, data); return true } catch { return false }
    }
}

// MARK: - What Learn shows

public struct JourneyActiveCard: Equatable, Sendable {
    public let label: String
    public let title: String
    /// "Draft" for a draft journey (a preview account only), else nil.
    public let draftChip: String?
    public let body: String
    public let linkLabel: String
    /// The step the link opens by key; nil opens the journey home.
    public let stepKey: String?
    /// "Tutors are AI".
    public let aiLabel: String
}

public struct JourneyOfferCard: Equatable, Sendable {
    public let label: String
    public let title: String
    public let line: String
    public let notNow: String
}

public enum JourneyLearnCard: Equatable, Sendable {
    case none
    /// The flag is known on and the read failed.
    case retry(message: String, button: String)
    case active(JourneyActiveCard)
    /// "Your journey is in French. Switch to French to continue." and nothing else.
    case otherCourse(line: String)
    case offer(JourneyOfferCard)
}

public struct JourneyStripChip: Equatable, Sendable {
    public let stepKey: String
    public let title: String
    public let fromLine: String
}

public struct JourneyStrip: Equatable, Sendable {
    public let title: String
    public let allSteps: String
    /// At most three.
    public let chips: [JourneyStripChip]
}

public struct JourneyHelpsWithChip: Equatable, Sendable {
    public let text: String
    /// The step it opens by key; nil (a unit with no situation yet) opens the journey home.
    public let stepKey: String?
}

public enum JourneyLearnLogic {
    public static let maxStripChips = 3

    /// The card under the rehearsal rail card. `load == nil` is "still reading": nothing.
    public static func card(
        load: JourneyLearnLoad?,
        course: String,
        userID: String?,
        copy: JourneyCopy,
        store: JourneyDismissalStore,
        dismissedThisVisit: Set<String> = [],
        now: Date = Date()
    ) -> JourneyLearnCard {
        guard let load else { return .none }
        let state: JourneyState
        switch load {
        case .off: return .none
        case .failed:
            guard let message = copy.text("error_load"), let button = copy.text("retry") else { return .none }
            return .retry(message: message, button: button)
        case .ready(let ready): state = ready
        }
        guard state.enabled else { return .none }

        if let journey = state.journey, journey.course == course {
            return active(journey, copy: copy).map(JourneyLearnCard.active) ?? .none
        }
        if let other = state.journey?.course ?? state.otherCourseJourney?.course {
            let line = copy.text("card_other_course", ["course": courseLabel(other)])
            return line.map { .otherCourse(line: $0) } ?? .none
        }
        let key = JourneyOfferDismissal.key(userID: userID ?? "unknown", course: course)
        if state.available.isEmpty || dismissedThisVisit.contains(key)
            || JourneyOfferDismissal.isHidden(key: key, store: store, now: now) { return .none }
        guard let label = copy.text("card_label_offer"), let title = copy.text("card_offer"),
              let line = copy.text("pick_free_line"), let notNow = copy.text("pick_not_now") else { return .none }
        return .offer(JourneyOfferCard(label: label, title: title, line: line, notNow: notNow))
    }

    private static func active(_ j: JourneyOut, copy: JourneyCopy) -> JourneyActiveCard? {
        let next = j.nextStep
        let body: String
        if j.next.state == "complete" {
            guard let title = copy.text("home_complete_title"), let text = copy.text("home_complete_body") else { return nil }
            body = "\(title). \(text)"
        } else {
            body = (next.map { "\($0.title). " } ?? "") + (j.next.state == "not_due" ? (copy.text("home_nothing_due") ?? "") : "")
        }
        guard let label = copy.text("card_label_active"),
              let title = copy.text("card_title", ["title": j.title, "done": String(j.progress.done), "total": String(j.progress.total)]),
              let linkLabel = copy.text(j.next.state == "due" ? "home_continue" : "strip_all_steps"),
              let ai = copy.text("ai_label") else { return nil }
        return JourneyActiveCard(
            label: label, title: title, draftChip: j.draft ? copy.text("card_draft") : nil, body: body,
            linkLabel: linkLabel, stepKey: next?.key, aiLabel: ai)
    }

    /// "My situations": up to three chips above the Learn map, from the server's `situations`. Nothing when journeys are
    /// not known on, the read is not ready, the journey is in another course, or there are no situations.
    public static func strip(load: JourneyLearnLoad?, course: String, copy: JourneyCopy) -> JourneyStrip? {
        guard let j = journey(load, course: course) else { return nil }
        let chips = j.situations.prefix(maxStripChips).map {
            JourneyStripChip(stepKey: $0.stepKey, title: $0.title, fromLine: fromLine($0.from, copy: copy))
        }
        guard !chips.isEmpty, let title = copy.text("strip_title"), let all = copy.text("strip_all_steps") else { return nil }
        return JourneyStrip(title: title, allSteps: all, chips: chips)
    }

    /// "Helps with: Bank account" for a unit the server lists in `helpsWith`. The step it opens is found by KEY through the
    /// situations that list this unit, never by matching a title; a unit with no situation opens the journey home.
    public static func helpsWith(load: JourneyLearnLoad?, course: String, unitID: String, copy: JourneyCopy) -> JourneyHelpsWithChip? {
        guard let j = journey(load, course: course), let titles = j.helpsWith[unitID], !titles.isEmpty,
              let text = copy.text("unit_helps_with", ["step": titles.joined(separator: ", ")]) else { return nil }
        return JourneyHelpsWithChip(text: text, stepKey: j.situations.first { $0.helpsUnits.contains(unitID) }?.stepKey)
    }

    /// The journey for this course, only when the read is ready and journeys are on for the account.
    private static func journey(_ load: JourneyLearnLoad?, course: String) -> JourneyOut? {
        guard case .ready(let state)? = load, state.enabled, let j = state.journey, j.course == course else { return nil }
        return j
    }

    // MARK: Words

    /// "Practise from Thu 3 Dec" or "No date yet".
    public static func fromLine(_ from: String?, copy: JourneyCopy) -> String {
        if let from, let day = shortDay(from), let line = copy.text("status_from", ["date": day]) { return line }
        return copy.text("status_no_date") ?? ""
    }

    private static let dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    private static let monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

    /// "Thu 3 Dec" from YYYY-MM-DD, with fixed English names like the web (never the phone's locale or clock).
    public static func shortDay(_ day: String) -> String? {
        let parts = day.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3, (1...12).contains(parts[1]), (1...31).contains(parts[2]) else { return nil }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC") ?? .current
        guard let date = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])) else { return nil }
        let weekday = calendar.component(.weekday, from: date) - 1
        return "\(dayNames[weekday]) \(parts[2]) \(monthNames[parts[1] - 1])"
    }

    public static func courseLabel(_ wireCode: String) -> String {
        switch wireCode {
        case "en": return "English"
        case "fr": return "French"
        case "es": return "Spanish"
        default: return wireCode
        }
    }
}

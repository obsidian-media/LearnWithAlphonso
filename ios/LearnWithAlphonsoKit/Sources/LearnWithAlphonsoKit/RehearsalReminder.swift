import Foundation

/// The rehearsal reminder, on the phone. The DECISION (which day, which rehearsal, which words) is
/// `NotificationPolicy.plan`, the one planner for every local notification (a rehearsal competes for the one study slot
/// a day). This file is what feeds it and what words it: the loaded rehearsal state turned into the policy's rehearsal
/// inputs, the reviewed per-kind reminder copy, and where a tap on a reminder goes.
///
/// Three rules these pieces hold, because the v3 audit found each of them broken once:
/// - The reminder is about the NEAREST dated event. The feed keeps the server's order (nearest first) and the policy picks
///   the nearest dated one by its date; nothing here ever takes "the first active" by position.
/// - Unknown is not "none". A state that has not loaded (or whose read failed) is a nil `RehearsalState`; the scheduler
///   keeps what is already pending for it instead of planning an empty list that would cancel a valid reminder.
/// - A reminder says the event KIND only ("Your interview is in 5 days"), never a word of the learner's own.
public enum RehearsalReminderFeed {
    /// The loaded state as the policy's rehearsal inputs, in the server's order. `today` is the learner's local day
    /// (yyyy-MM-dd) at the moment of planning: "practised today" is any finished run whose LOCAL day is today. Only the
    /// course the state belongs to is ever fed (the caller loads one course at a time).
    public static func states(from state: RehearsalState, today: String, timeZone: TimeZone) -> [NotificationPolicy.RehearsalState] {
        state.history.map { h in
            NotificationPolicy.RehearsalState(id: h.id, kind: h.kind?.rawValue ?? "other", eventDate: h.eventDate, allStagesDone: false, practisedToday: false)
        } + state.actives.map { entry in
            NotificationPolicy.RehearsalState(
                id: entry.id,
                // An event kind this build does not know reads as the generic one: its copy exists in every language.
                kind: entry.rehearsal.kind?.rawValue ?? RehearsalEventKind.other.rawValue,
                eventDate: entry.rehearsal.eventDate,
                allStagesDone: (entry.progress?.doneCount ?? 0) >= RehearsalStage.allCases.count,
                practisedToday: entry.runs.contains { localDay(ofISO: $0.finishedAt, timeZone: timeZone) == today })
        }
    }

    /// The local calendar day (yyyy-MM-dd) of an ISO 8601 instant, or nil when the text is not one.
    public static func localDay(ofISO text: String, timeZone: TimeZone) -> String? {
        let plain = ISO8601DateFormatter()
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let date = plain.date(from: text) ?? fractional.date(from: text) else { return nil }
        return localDay(of: date, timeZone: timeZone)
    }

    public static func localDay(of date: Date, timeZone: TimeZone) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        func pad(_ n: Int, _ width: Int) -> String {
            let s = String(n)
            return String(repeating: "0", count: max(0, width - s.count)) + s
        }
        return "\(pad(c.year ?? 1970, 4))-\(pad(c.month ?? 1, 2))-\(pad(c.day ?? 1, 2))"
    }

    /// The path's rest day for the planner: 0 (Sunday) to 6, nil for "no rest day" or when no path is known.
    public static func restDay(fromPath restDay: Int?) -> Int? {
        guard let restDay, (0...6).contains(restDay) else { return nil }
        return restDay
    }
}

/// What the planner does with the rehearsal reminders already waiting, given what is known right now. Pure, so the three
/// states that used to blur together are tested apart:
/// - OFF is an answer: Rehearsals are switched off (kill switch or app config), so there are no rehearsals and the pending
///   reminders are cancelled.
/// - UNKNOWN is not an answer: the feature check has not come back, or the course's rehearsals / path have not loaded, or a
///   read failed. The pending reminders stay (a failed read must never cancel a valid reminder) ...
/// - ... but only for a bounded time since the last time everything WAS known, so a read that keeps failing cannot keep a
///   reminder for an event that was closed from another device forever.
public enum RehearsalReminderHold {
    /// How long the reminders already pending are kept while the rehearsals stay unknown.
    public static let maxHold: TimeInterval = 24 * 60 * 60

    public enum Decision: Equatable, Sendable {
        /// Everything is known and the feature is on: plan from the loaded rehearsals.
        case plan
        /// Unknown: plan nothing for rehearsals, keep the pending reminders, let no other kind take their day.
        case hold
        /// Known-empty (the feature is off) or unknown for too long: plan no rehearsals and drop the pending reminders.
        case cancel
    }

    /// - Parameters:
    ///   - featureOn: the app config's answer, nil until it has answered. A failed ask is nil too, never "off".
    ///   - known: this course's rehearsals AND its rest day are both loaded.
    ///   - lastKnown: the last moment the feature was answered off or the rehearsals were known.
    public static func decide(featureOn: Bool?, known: Bool, lastKnown: Date, now: Date) -> Decision {
        if featureOn == false { return .cancel }
        if featureOn == true, known { return .plan }
        return now.timeIntervalSince(lastKnown) < maxHold ? .hold : .cancel
    }
}

/// The reviewed reminder words (Resources/rehearsal-reminder-copy.json, a byte-for-byte copy of
/// tests/fixtures/rehearsal-reminder-copy.json): one title and a body per event kind and moment, per language, written
/// by hand so the gender and the grammar are right in French and Spanish. A rehearsal reminder is worded from this table
/// rather than from the generic key table, which fills one `{kind}` slot into one sentence.
public struct RehearsalReminderCopy: Sendable {
    private let titles: [String: String]
    private let bodies: [String: [String: [String: String]]]

    public init?(json: Data) {
        guard let root = try? JSONSerialization.jsonObject(with: json) as? [String: Any],
              let titles = root["title"] as? [String: String],
              let rawBodies = root["bodies"] as? [String: [String: [String: String]]],
              titles["en"] != nil, rawBodies["en"] != nil else { return nil }
        self.titles = titles
        self.bodies = rawBodies
    }

    public static let bundled: RehearsalReminderCopy? = {
        guard let url = Bundle.module.url(forResource: "rehearsal-reminder-copy", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return RehearsalReminderCopy(json: data)
    }()

    /// The title in a language (English when the language has none). The tutor is labelled as an AI in every language.
    public func title(language: String) -> String? {
        titles[language] ?? titles["en"]
    }

    /// The body for an event kind and a moment ("days", "tomorrow" or "today") with `{days}` filled in. An unknown kind
    /// reads as "other"; nil when the moment is unknown, so nothing empty is ever scheduled.
    public func body(kind: String, moment: String, days: Int?, language: String) -> String? {
        let table = bodies[language] ?? bodies["en"]
        guard let table, let perKind = table[kind] ?? table["other"], var text = perKind[moment] else { return nil }
        if moment == "days" {
            guard let days else { return nil }
            text = text.replacingOccurrences(of: "{days}", with: String(days))
        }
        return text
    }

    /// The words for a planned rehearsal notification. nil for any other type, or when the table has no words for it
    /// (the caller then falls back to the generic table).
    public func text(for planned: NotificationPolicy.PlannedNotification, language: String) -> (title: String, body: String)? {
        guard planned.type == .rehearsal, let kind = planned.params["kind"] else { return nil }
        let prefix = "rehearsal.body."
        guard planned.bodyKey.hasPrefix(prefix) else { return nil }
        let moment = String(planned.bodyKey.dropFirst(prefix.count))
        guard let title = title(language: language),
              let body = body(kind: kind, moment: moment, days: planned.params["days"].flatMap { Int($0) }, language: language)
        else { return nil }
        return (title, body)
    }
}

extension NotificationPolicy.PlannedNotification {
    /// The rehearsal a planned reminder is about (its deep link is `rehearsal:<id>`); nil for any other kind.
    public var rehearsalID: String? {
        guard type == .rehearsal, deepLink.hasPrefix("rehearsal:") else { return nil }
        let id = String(deepLink.dropFirst("rehearsal:".count))
        return id.isEmpty ? nil : id
    }
}

public enum RehearsalReminderCard {
    /// The moment the plan screen's reminder card belongs to: the rehearsal has an event date that is today or ahead. An
    /// undated rehearsal never reminds, and one that is over has nothing to remind about. The Rehearse list never shows
    /// the card, and nothing asks at launch.
    public static func isDue(eventDate: String?, today: String) -> Bool {
        guard let eventDate else { return false }
        return eventDate >= today
    }
}

/// Where a tap on a rehearsal reminder goes, once the rehearsal state is known.
public enum RehearsalReminderTap: Equatable, Sendable {
    /// That rehearsal's plan: pinned by its id, so a list that reorders meanwhile never swaps it for another.
    case plan(id: String)
    /// The Rehearse list: the reminder named no rehearsal, or its rehearsal is no longer active. Never another
    /// rehearsal's plan.
    case list

    /// - Parameter id: the rehearsal the reminder was about, nil for a plain `rehearsals` tap.
    /// - Parameter state: the loaded state (the caller reads it first; an unloaded state is not asked about here).
    public static func resolve(id: String?, state: RehearsalState) -> RehearsalReminderTap {
        guard let id, !id.isEmpty, state.entry(id: id) != nil else { return .list }
        return .plan(id: id)
    }
}

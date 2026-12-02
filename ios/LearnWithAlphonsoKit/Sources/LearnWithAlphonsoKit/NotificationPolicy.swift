import Foundation

/// The notification policy, ported from `src/lib/notification-policy.ts` (the reference): the ONE place that decides what
/// the phone schedules. Pure and I/O-free: no clock, no network, no storage, everything arrives as an argument, so
/// the same fixtures (Fixtures/notification-policy-cases.json, notification-tap-cases.json, byte-for-byte copies guarded
/// by src/lib/rehearsal-native-fixtures.test.ts) pin the Swift and the TypeScript to one behaviour.
///
/// The rules `plan` applies, in order: switched-off types and a missing OS permission drop everything; ONE study slot a
/// local day (streak, rehearsal and practice compete by rank, the rest are dropped for that day); hearts at the refill
/// instant; quiet hours 21:30-08:00 move anything but a study slot to 08:00; the weekly recap on Monday 10:00; at most
/// 2 a local day; streak and practice only today and tomorrow, rehearsal 7 days (today to today + 6), about the nearest event each day.
public enum NotificationPolicy {
    /// Quiet hours start 21:30 local, in minutes after midnight.
    public static let quietStart = 21 * 60 + 30
    /// Quiet hours end 08:00 local.
    public static let quietEnd = 8 * 60
    /// At most this many notifications a learner-local day.
    public static let dailyCap = 2

    /// A minute after midnight as a 12-hour clock ("9:30 pm", "8 am"): the words Settings shows for the quiet hours.
    public static func clockText(minute: Int) -> String {
        let hour = minute / 60, mins = minute % 60
        let hour12 = hour % 12 == 0 ? 12 : hour % 12
        let time = mins == 0 ? "\(hour12)" : "\(hour12):\(mins < 10 ? "0" : "")\(mins)"
        return "\(time) \(hour < 12 ? "am" : "pm")"
    }

    /// The line under the reminder settings, built from the rules themselves so it cannot drift from them.
    public static var quietHoursLine: String {
        "Quiet hours: \(clockText(minute: quietStart)) to \(clockText(minute: quietEnd)). No reminders then. At most \(dailyCap) a day."
    }
    /// The study picker's range (08:00 to 21:00) and its default (18:00).
    public static let studyMin = 8 * 60
    public static let studyMax = 21 * 60
    public static let studyStep = 15
    public static let defaultStudyMinute = 18 * 60
    /// A streak reminder needs a streak of at least this many days.
    public static let streakMin = 3
    /// Rehearsal reminders are planned for this many local days, today included (today to today + 6).
    public static let rehearsalWindowDays = 7
    /// A reminder starts at most this many days before the event.
    public static let rehearsalLeadDays = 7
    public static let secondsPerReview = 30
    public static let minPracticeMinutes = 2
    public static let recapWeekday = 1
    public static let recapMinute = 10 * 60

    /// Study-slot ranks: lower wins the day's one slot.
    enum Rank {
        static let rehearsalNear = 1
        static let streak = 2
        static let rehearsalFar = 3
        static let practice = 4
    }

    // MARK: - Types

    public enum Permission: String, Equatable, Sendable {
        case granted, denied, notDetermined
    }

    public enum PlannedType: String, Equatable, Sendable {
        case streak, practice, rehearsal, hearts, recap
    }

    public struct RehearsalState: Equatable, Sendable {
        public let id: String
        /// One of the seven fixed kind words, never the learner's text.
        public let kind: String
        /// The event's calendar day (yyyy-MM-dd), or nil when undated.
        public let eventDate: String?
        public let allStagesDone: Bool
        public let practisedToday: Bool

        public init(id: String, kind: String, eventDate: String?, allStagesDone: Bool, practisedToday: Bool) {
            self.id = id
            self.kind = kind
            self.eventDate = eventDate
            self.allStagesDone = allStagesDone
            self.practisedToday = practisedToday
        }
    }

    public struct PlanState: Equatable, Sendable {
        /// The learner's last active local day (yyyy-MM-dd), or nil.
        public var lastActiveDay: String?
        public var streak: Int
        public var freezes: Int
        public var hearts: Int
        /// The instant the next heart arrives, or nil.
        public var heartsRefillAt: Date?
        public var isPro: Bool
        /// False while the entitlement has not been read: a Pro learner has unlimited hearts, so no "a heart is back"
        /// is planned until it is known.
        public var isProKnown: Bool
        public var dueReviewCount: Int
        /// One open weakness category id from the fixed taxonomy, or nil.
        public var weakCategory: String?
        public var rehearsals: [RehearsalState]
        /// 0 (Sunday) to 6, or nil for no rest day.
        public var restDay: Int?

        public init(
            lastActiveDay: String?, streak: Int, freezes: Int, hearts: Int, heartsRefillAt: Date?, isPro: Bool,
            dueReviewCount: Int, weakCategory: String?, rehearsals: [RehearsalState], restDay: Int?,
            isProKnown: Bool = true
        ) {
            self.lastActiveDay = lastActiveDay
            self.streak = streak
            self.freezes = freezes
            self.hearts = hearts
            self.heartsRefillAt = heartsRefillAt
            self.isPro = isPro
            self.isProKnown = isProKnown
            self.dueReviewCount = dueReviewCount
            self.weakCategory = weakCategory
            self.rehearsals = rehearsals
            self.restDay = restDay
        }
    }

    public struct PlanInput: Equatable, Sendable {
        public let now: Date
        /// IANA zone identifier of the device.
        public let timeZone: String
        public let prefs: NotificationPrefs
        public let permission: Permission
        public let state: PlanState

        public init(now: Date, timeZone: String, prefs: NotificationPrefs, permission: Permission, state: PlanState) {
            self.now = now
            self.timeZone = timeZone
            self.prefs = prefs
            self.permission = permission
            self.state = state
        }
    }

    public struct PlannedNotification: Equatable, Sendable {
        /// Always starts with `np-`: the scheduler cancels everything with that prefix and schedules exactly this list.
        public let id: String
        public let type: PlannedType
        /// Local wall-clock time `yyyy-MM-ddTHH:mm` in the device zone.
        public let fireAt: String
        public let titleKey: String
        public let bodyKey: String
        /// Every value as text (a number is its decimal form), the shape the copy resolver substitutes.
        public let params: [String: String]
        /// A destination name (see `tapDestination`).
        public let deepLink: String

        public init(id: String, type: PlannedType, fireAt: String, titleKey: String, bodyKey: String, params: [String: String], deepLink: String) {
            self.id = id
            self.type = type
            self.fireAt = fireAt
            self.titleKey = titleKey
            self.bodyKey = bodyKey
            self.params = params
            self.deepLink = deepLink
        }
    }

    /// The identifier prefix every planned notification carries.
    public static let idPrefix = "np-"

    // MARK: - Calendar helpers (exact integer arithmetic on days, Foundation only for the zone's offset)

    private struct Parts {
        var y: Int, m: Int, d: Int, h: Int, mi: Int
    }

    private static func calendar(_ zone: String) -> Calendar {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: zone) ?? TimeZone(identifier: "UTC") ?? .current
        return cal
    }

    private static func localParts(_ ms: Int64, _ cal: Calendar) -> Parts {
        let date = Date(timeIntervalSince1970: Double(ms) / 1000)
        let c = cal.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        return Parts(y: c.year ?? 1970, m: c.month ?? 1, d: c.day ?? 1, h: c.hour ?? 0, mi: c.minute ?? 0)
    }

    private static func pad(_ n: Int) -> String { n < 10 ? "0\(n)" : "\(n)" }

    private static func dayString(_ y: Int, _ m: Int, _ d: Int) -> String {
        let year = String(y)
        return "\(String(repeating: "0", count: max(0, 4 - year.count)))\(year)-\(pad(m))-\(pad(d))"
    }

    /// Days since 1970-01-01 for a civil date (Howard Hinnant's algorithm).
    private static func daysFromCivil(_ y: Int, _ m: Int, _ d: Int) -> Int {
        let yy = m <= 2 ? y - 1 : y
        let era = (yy >= 0 ? yy : yy - 399) / 400
        let yoe = yy - era * 400
        let doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146_097 + doe - 719_468
    }

    private static func civilFromDays(_ z0: Int) -> (y: Int, m: Int, d: Int) {
        let z = z0 + 719_468
        let era = (z >= 0 ? z : z - 146_096) / 146_097
        let doe = z - era * 146_097
        let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365
        let y = yoe + era * 400
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        let mp = (5 * doy + 2) / 153
        let d = doy - (153 * mp + 2) / 5 + 1
        let m = mp + (mp < 10 ? 3 : -9)
        return (m <= 2 ? y + 1 : y, m, d)
    }

    /// Day number of a `yyyy-MM-dd` string; nil when it is not one.
    private static func dayNumber(_ day: String) -> Int? {
        let pieces = day.split(separator: "-", omittingEmptySubsequences: false)
        guard pieces.count == 3, let y = Int(pieces[0]), let m = Int(pieces[1]), let d = Int(pieces[2]),
              (1...12).contains(m), (1...31).contains(d) else { return nil }
        return daysFromCivil(y, m, d)
    }

    private static func dayString(fromNumber n: Int) -> String {
        let c = civilFromDays(n)
        return dayString(c.y, c.m, c.d)
    }

    /// The learner's calendar day at an instant.
    static func localDay(_ ms: Int64, _ cal: Calendar) -> String {
        let p = localParts(ms, cal)
        return dayString(p.y, p.m, p.d)
    }

    static func localMinute(_ ms: Int64, _ cal: Calendar) -> Int {
        let p = localParts(ms, cal)
        return p.h * 60 + p.mi
    }

    static func addDays(_ day: String, _ n: Int) -> String {
        guard let number = dayNumber(day) else { return day }
        return dayString(fromNumber: number + n)
    }

    /// Whole calendar days from `a` to `b` (b - a).
    static func daysBetween(_ a: String, _ b: String) -> Int {
        guard let x = dayNumber(a), let y = dayNumber(b) else { return 0 }
        return y - x
    }

    /// 0 (Sunday) to 6.
    static func weekday(of day: String) -> Int {
        guard let n = dayNumber(day) else { return 0 }
        let r = (n + 4) % 7  // 1970-01-01 was a Thursday
        return r < 0 ? r + 7 : r
    }

    private static func civilMs(_ p: Parts) -> Int64 {
        Int64(daysFromCivil(p.y, p.m, p.d)) * 86_400_000 + Int64(p.h) * 3_600_000 + Int64(p.mi) * 60_000
    }

    /// The instant at which the wall clock in the zone reads `day` at `minute`. Iterates on the zone's offset so a DST
    /// change between the guess and the answer is corrected; a time that does not exist (the skipped hour) lands just
    /// after it. The same loop as the TypeScript reference.
    static func wallToInstant(_ day: String, _ minute: Int, _ cal: Calendar) -> Int64 {
        let dayMs = Int64(dayNumber(day) ?? 0) * 86_400_000
        let wallAsUtc = dayMs + Int64(minute) * 60_000
        var guess = wallAsUtc
        for _ in 0..<3 {
            let shown = civilMs(localParts(guess, cal))
            let next = guess + (wallAsUtc - shown)
            if next == guess { break }
            guess = next
        }
        return guess
    }

    private static func fireAtString(_ day: String, _ minute: Int) -> String {
        "\(day)T\(pad(minute / 60)):\(pad(minute % 60))"
    }

    static func inQuietHours(_ minute: Int) -> Bool {
        minute >= quietStart || minute < quietEnd
    }

    /// The study minute as the planner uses it: a whole number inside the picker's range.
    public static func clampStudyMinute(_ raw: Int) -> Int {
        min(studyMax, max(studyMin, raw))
    }

    /// Estimated minutes of practice for N due reviews (rounded half up, never below the minimum).
    public static func practiceMinutes(_ n: Int) -> Int {
        let exact = Double(n * secondsPerReview) / 60
        return max(minPracticeMinutes, Int(exact.rounded(.toNearestOrAwayFromZero)))
    }

    private static func ms(_ date: Date) -> Int64 {
        Int64((date.timeIntervalSince1970 * 1000).rounded())
    }

    // MARK: - plan(): what the phone schedules

    private struct Body {
        let type: PlannedType
        let titleKey: String
        let bodyKey: String
        let params: [String: String]
        let deepLink: String
    }

    private struct Candidate {
        let rank: Int
        let body: Body
    }

    private enum KeepOrder: Int {
        case hearts = 0, study = 1, recap = 2
    }

    private struct Kept {
        let order: KeepOrder
        let item: PlannedNotification
    }

    public static func plan(_ input: PlanInput) -> [PlannedNotification] {
        guard input.permission == .granted else { return [] }
        let prefs = input.prefs
        let state = input.state
        let cal = calendar(input.timeZone)
        let nowMs = ms(input.now)
        let today = localDay(nowMs, cal)
        let studyMinute = clampStudyMinute(prefs.studyMinute)

        var kept: [Kept] = []

        // Study slot, one per day.
        for offset in 0..<rehearsalWindowDays {
            let day = addDays(today, offset)
            if wallToInstant(day, studyMinute, cal) <= nowMs { continue }
            var candidates: [Candidate] = []

            if offset <= 1 {
                if prefs.streak && state.streak >= streakMin && state.lastActiveDay == addDays(day, -1) {
                    let freezes = max(0, state.freezes)
                    let bodyKey = freezes == 0 ? "streak.body.noFreeze" : (freezes == 1 ? "streak.body.oneFreeze" : "streak.body.freezes")
                    var params = ["streak": String(state.streak)]
                    if freezes > 0 { params["freezes"] = String(freezes) }
                    candidates.append(Candidate(rank: Rank.streak, body: Body(
                        type: .streak, titleKey: "streak.title", bodyKey: bodyKey, params: params, deepLink: "today")))
                }
                let studiedToday = offset == 0 && state.lastActiveDay == today
                if prefs.practice && !studiedToday && (state.dueReviewCount > 0 || state.weakCategory != nil) {
                    let due = state.dueReviewCount
                    if due > 0 {
                        candidates.append(Candidate(rank: Rank.practice, body: Body(
                            type: .practice, titleKey: "practice.title",
                            bodyKey: due == 1 ? "practice.body.reviewsOne" : "practice.body.reviews",
                            params: ["n": String(due), "minutes": String(practiceMinutes(due))], deepLink: "practice")))
                    } else if let category = state.weakCategory {
                        candidates.append(Candidate(rank: Rank.practice, body: Body(
                            type: .practice, titleKey: "practice.title", bodyKey: "practice.body.weak",
                            params: ["category": category], deepLink: "practice")))
                    }
                }
            }

            if prefs.rehearsal {
                // The nearest dated event as of THIS day (not as of today): once its day has passed the next event
                // takes over. Chosen by date, the first in the list among equal dates, whatever the list's order.
                // A finished event only qualifies on its own day (its warm-up); otherwise the next unfinished event takes
                // the day. On the same date an unfinished event beats a finished one, then the first in the list.
                var nearest: RehearsalState?
                for a in state.rehearsals {
                    guard let date = a.eventDate, date >= day else { continue }
                    if a.allStagesDone && date != day { continue }
                    if let current = nearest, let currentDate = current.eventDate {
                        if date < currentDate || (date == currentDate && current.allStagesDone && !a.allStagesDone) { nearest = a }
                    } else {
                        nearest = a
                    }
                }
                if let r = nearest, let eventDate = r.eventDate {
                    let days = daysBetween(day, eventDate)
                    let eventDay = days == 0
                    // The rest day does not apply to the event day itself (the warm-up is not a study-day item).
                    let resting = !eventDay && state.restDay != nil && weekday(of: day) == state.restDay
                    let practised = offset == 0 && r.practisedToday
                    if days <= rehearsalLeadDays && !resting && !practised {
                        let bodyKey = days == 0 ? "rehearsal.body.today" : (days == 1 ? "rehearsal.body.tomorrow" : "rehearsal.body.days")
                        var params = ["kind": r.kind]
                        if days >= 2 { params["days"] = String(days) }
                        candidates.append(Candidate(
                            rank: days <= 1 ? Rank.rehearsalNear : Rank.rehearsalFar,
                            body: Body(type: .rehearsal, titleKey: "rehearsal.title", bodyKey: bodyKey, params: params, deepLink: "rehearsal:\(r.id)")))
                    }
                }
            }

            // The lowest rank wins; on a tie the first one added stays (the reference's reduce keeps `a` unless b < a).
            var best: Candidate?
            for c in candidates {
                if let current = best {
                    if c.rank < current.rank { best = c }
                } else {
                    best = c
                }
            }
            guard let chosen = best else { continue }
            kept.append(Kept(order: .study, item: PlannedNotification(
                id: "\(idPrefix)study-\(day)", type: chosen.body.type, fireAt: fireAtString(day, studyMinute),
                titleKey: chosen.body.titleKey, bodyKey: chosen.body.bodyKey, params: chosen.body.params,
                deepLink: chosen.body.deepLink)))
        }

        // Hearts: one notification at the refill.
        if prefs.hearts, state.hearts == 0, state.isProKnown, !state.isPro, let refill = state.heartsRefillAt, ms(refill) > nowMs {
            // Round UP to the minute so the notification is never earlier than the heart.
            let rawMs = ms(refill)
            let refillMs = (rawMs + 59_999) / 60_000 * 60_000
            var day = localDay(refillMs, cal)
            var minute = localMinute(refillMs, cal)
            if inQuietHours(minute) {
                // 21:30-23:59 moves to the next morning; 00:00-07:59 to the same morning.
                if minute >= quietStart { day = addDays(day, 1) }
                minute = quietEnd
            }
            kept.append(Kept(order: .hearts, item: PlannedNotification(
                id: "\(idPrefix)hearts", type: .hearts, fireAt: fireAtString(day, minute), titleKey: "hearts.title",
                bodyKey: "hearts.body", params: [:], deepLink: "learn")))
        }

        // Weekly recap: the next Monday 10:00 that is still ahead.
        if prefs.recap {
            for offset in 0...7 {
                let day = addDays(today, offset)
                if weekday(of: day) != recapWeekday { continue }
                if wallToInstant(day, recapMinute, cal) <= nowMs { continue }
                kept.append(Kept(order: .recap, item: PlannedNotification(
                    id: "\(idPrefix)recap-\(day)", type: .recap, fireAt: fireAtString(day, recapMinute),
                    titleKey: "recap.title", bodyKey: "recap.body.neutral", params: [:], deepLink: "leaderboard")))
                break
            }
        }

        // The daily cap: at most 2 a local day, keeping hearts, then the study slot, then the recap.
        var perDay: [String: [(index: Int, kept: Kept)]] = [:]
        for (index, k) in kept.enumerated() {
            perDay[String(k.item.fireAt.prefix(10)), default: []].append((index: index, kept: k))
        }
        var result: [PlannedNotification] = []
        for (_, group) in perDay {
            let ordered = group.sorted { a, b in
                a.kept.order.rawValue == b.kept.order.rawValue ? a.index < b.index : a.kept.order.rawValue < b.kept.order.rawValue
            }
            for entry in ordered.prefix(dailyCap) { result.append(entry.kept.item) }
        }
        return result.sorted { a, b in
            a.fireAt == b.fireAt ? a.id < b.id : a.fireAt < b.fireAt
        }
    }

    // MARK: - tapDestination(): where a tap goes (old builds only know "support")

    public enum Build: String, Sendable {
        case old, new
    }

    /// `build: .old` is a build from before the foundation: it routes only support replies. `.new` routes everything
    /// below. An unknown type, or a friends push with an unknown kind, returns nil: the tap just opens the app.
    public static func tapDestination(type: String?, kind: String? = nil, id: String? = nil, build: Build) -> String? {
        if type == "support" { return "help" }
        if build == .old { return nil }
        guard let type else { return nil }
        switch type {
        case "streak", "nudge":
            return "today"
        case "practice":
            return "practice"
        case "hearts":
            return "learn"
        case "recap", "overtake":
            return "leaderboard"
        case "rehearsal":
            if let id, !id.isEmpty { return "rehearsal:\(id)" }
            return "rehearsals"
        case "friends":
            guard let kind else { return nil }
            switch kind {
            case "gift": return "friends"
            case "duel":
                if let id, !id.isEmpty { return "duel:\(id)" }
                return "friends"
            case "nudge": return "today"
            case "overtake": return "leaderboard"
            default: return nil
            }
        default:
            return nil
        }
    }
}

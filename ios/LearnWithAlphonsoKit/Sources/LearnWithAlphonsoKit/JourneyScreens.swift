import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
#if canImport(Combine)
import Combine
#endif

// The logic behind the Journey screens (Rehearsals v4, task C2). Everything a screen decides lives here, in the Kit,
// so CI's ios-swift-tests runs it: whether anything shows at all, what each state looks like, which step a tap opens,
// which words are used. The SwiftUI file only lays these answers out. It mirrors the web's JourneyScreen,
// JourneyHome, journey-access and journey-voice (src/components/journey, src/lib).
//
// Rules the shapes below exist to keep (the "bug classes" of the v4 plan):
//  - LIVE SAFETY: nothing is fetched and nothing is drawn unless app-config says `features.journeys` is true. An
//    unknown or failed answer is the same as off, and is never an error row.
//  - Unknown Pro is not free: `pro == nil` shows no chip, no lock and no paywall, and Start is never blocked here.
//  - A failed read is an error with a retry, never "start a journey". A 401 is its own answer (`.signIn`).
//  - A step opens the rehearsal filed under its own id; there is no "first active" anywhere in this file.

// MARK: - The voice

/// The voice a journey step speaks with: port of `journeyVoice` in src/lib/journey-voice.ts. The learner's own allowed
/// choice for this character and course wins; else the journey's default voice, for Alphonso only (Hector's voice is a
/// Pro feature a journey never picks for anyone) and only when it is a real voice of this course; else the character's
/// default. A missing or unknown journey voice is never silence and never an error.
public enum JourneyVoice {
    public static func voice(prefs: VoicePrefs, character: VoiceCharacter, course: String, defaultVoice: String?) -> String {
        if let chosen = prefs.choices[character]?[course], VoiceCatalog.isAllowed(chosen, course: course) { return chosen }
        if character == .alphonso, let journeyVoice = defaultVoice, VoiceCatalog.isAllowed(journeyVoice, course: course) {
            return journeyVoice
        }
        return VoiceCatalog.defaultVoice(character, course: course)
    }
}

// MARK: - The switch

/// Whether journeys are on for this account, as app-config said it. Only `.on` lets anything fetch or draw.
public enum JourneyFlag: Equatable, Sendable {
    /// Not asked yet.
    case checking
    case on
    /// The server said so.
    case off
    /// The ask failed (offline, a timeout, a body that could not be read). Treated exactly like off: nothing shows.
    case unknown
}

/// `features.journeys` from `GET /api/app-config`, read WITH the learner's token: the server works the switch out for the
/// signed-in caller (the preview list and the rehearsals switch both feed it), so a read with no token is always off.
/// Only a body that says exactly `true` is `.on`; no token, a failure, a bad body or a non-200 is `.unknown`, which no
/// screen treats as on. This is the one probe for every journey surface (the Learn card uses the same one).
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

public extension JourneyFlag {
    /// A probe's answer as the screens hold it. A look that was cut short says nothing, so it is unknown.
    init(_ probe: RehearsalFeature.Probe) {
        switch probe {
        case .on: self = .on
        case .off: self = .off
        case .unknown, .cancelled: self = .unknown
        }
    }
}

/// What the switch said last, per account, so opening the Rehearse list over and over does not ask again each time. An
/// answer holds for ten minutes (the same wait as the rehearsals switch); a failed ask holds for thirty seconds so a
/// down server is not hammered. Keyed by account, so one learner's answer is never another's.
public final class JourneyFlagCache: @unchecked Sendable {
    public static let shared = JourneyFlagCache()
    public static let answerSeconds: TimeInterval = 600
    public static let failureSeconds: TimeInterval = 30

    private let lock = NSLock()
    private var entries: [String: (flag: JourneyFlag, at: Date)] = [:]

    public init() {}

    public func get(key: String, now: Date) -> JourneyFlag? {
        lock.lock(); defer { lock.unlock() }
        guard let entry = entries[key] else { return nil }
        let hold = entry.flag == .unknown ? Self.failureSeconds : Self.answerSeconds
        return now.timeIntervalSince(entry.at) < hold ? entry.flag : nil
    }

    public func set(_ flag: JourneyFlag, key: String, now: Date) {
        guard flag != .checking else { return }
        lock.lock(); defer { lock.unlock() }
        entries[key] = (flag, now)
    }
}

// MARK: - Words

/// Every key of journey-copy.json the screens use. A test checks each one exists in the bundled table.
public enum JourneyKey: String, CaseIterable, Sendable {
    case aiLabel = "ai_label"
    case pickTitle = "pick_title"
    case pickBlurb = "pick_blurb"
    case pickStepsCount = "pick_steps_count"
    case pickSomethingElse = "pick_something_else"
    case pickSomethingElseHint = "pick_something_else_hint"
    case pickFreeLine = "pick_free_line"
    case varietyFrCa = "variety_fr_ca"
    case varietyEsEs = "variety_es_es"
    case pickNotNow = "pick_not_now"
    case cardOffer = "card_offer"
    case cardOtherCourse = "card_other_course"
    case dateTitle = "date_title"
    case dateIntro = "date_intro"
    case dateHave = "date_have"
    case dateNotSure = "date_not_sure"
    case dateDaysFromNow = "date_days_from_now"
    case dateOneDayFromNow = "date_one_day_from_now"
    case dateToday = "date_today"
    case datePassed = "date_passed"
    case dateNotSureNote = "date_not_sure_note"
    case dateCompressed = "date_compressed"
    case datePlanButton = "date_plan_button"
    case dateChangeLater = "date_change_later"
    case dateNotSet = "date_not_set"
    case dateAdd = "date_add"
    case dateChange = "date_change"
    case dateChangeJourney = "date_change_journey"
    case dateFromJourney = "date_from_journey"
    case bannerStep = "banner_step"
    case bannerBack = "banner_back"
    case bannerFooter = "banner_footer"
    case homeNextToday = "home_next_today"
    case homeStageLine = "home_stage_line"
    case homeContinue = "home_continue"
    case homeNothingDue = "home_nothing_due"
    case homeNotDue = "home_not_due"
    case homeStartEarly = "home_start_early"
    case homeCompleteTitle = "home_complete_title"
    case homeCompleteBody = "home_complete_body"
    case homeProgress = "home_progress"
    case homeStepsHeading = "home_steps_heading"
    case homeNoAdvice = "home_no_advice"
    case homeFooterNoScores = "home_footer_no_scores"
    case statusDone = "status_done"
    case statusStages = "status_stages"
    case statusFrom = "status_from"
    case statusNoDate = "status_no_date"
    case statusSkipped = "status_skipped"
    case statusRealThing = "status_real_thing"
    case chipFree = "chip_free"
    case chipPro = "chip_pro"
    case tagRehearsal = "tag_rehearsal"
    case tagLesson = "tag_lesson"
    case stepSkip = "step_skip"
    case stepUndo = "step_undo"
    case stepStart = "step_start"
    case stepTalkingTo = "step_talking_to"
    case stepOpenLesson = "step_open_lesson"
    case stepLessonsHeading = "step_lessons_heading"
    case stepLessonsProgress = "step_lessons_progress"
    case endAction = "end_action"
    case endConfirm = "end_confirm"
    case endAndStart = "end_and_start"
    case deleteAction = "delete_action"
    case rehearseSection = "rehearse_section"
    case rehearseTag = "rehearse_tag"
    case rehearseSeeAll = "rehearse_see_all"
    case paywallJourneyProTitle = "paywall_journey_pro_title"
    case paywallJourneyProBullet1 = "paywall_journey_pro_bullet_1"
    case paywallJourneyProBullet2 = "paywall_journey_pro_bullet_2"
    case paywallJourneyProBullet3 = "paywall_journey_pro_bullet_3"
    case paywallJourneyFreeUsedTitle = "paywall_journey_free_used_title"
    case paywallSeePro = "paywall_see_pro"
    case errorJourneyExists = "error_journey_exists"
    case errorInvalidDate = "error_invalid_date"
    case errorUnknownTemplate = "error_unknown_template"
    case errorStepNotNext = "error_step_not_next"
    case errorStepAlreadyOpen = "error_step_already_open"
    case errorUnfinishedStep = "error_unfinished_step"
    case errorRetry = "error_retry"
    case errorSignin = "error_signin"
    case errorNotFound = "error_not_found"
    case errorLoad = "error_load"
    case errorOff = "error_off"
    case retry = "retry"
    case commonClose = "common_close"
    case commonLoading = "common_loading"
    // The share sheet (words shared with the web's ShareSheet).
    case homeShare = "home_share"
    case shareTitle = "share_title"
    case shareIntro = "share_intro"
    case shareChoose = "share_choose"
    case shareLabelTitle = "share_label_title"
    case shareLabelHint = "share_label_hint"
    case shareDefaultLabel = "share_default_label"
    case shareIncludeStages = "share_include_stages"
    case shareIncludePhrases = "share_include_phrases"
    case shareIncludeDates = "share_include_dates"
    case sharePhrasesNote = "share_phrases_note"
    case shareNeverIncluded = "share_never_included"
    case shareAnyone = "share_anyone"
    case shareLapse = "share_lapse"
    case shareStop = "share_stop"
    case shareStopNote = "share_stop_note"
    case shareStopConfirm = "share_stop_confirm"
    case shareCreate = "share_create"
    case shareCopy = "share_copy"
    case shareOnce = "share_once"
    case shareViewWorkingOn = "share_view_working_on"
    case shareViewTotal = "share_view_total"
    case sharePreviewHeading = "share_preview_heading"
    case shareSend = "share_send"
    case shareNewLink = "share_new_link"
    case shareCopied = "share_copied"
    case shareActive = "share_active"
    case sharePhrasesHeading = "share_phrases_heading"
    case shareViewDate = "share_view_date"
    case shareViewStageCount = "share_view_stage_count"
    case errorInvalidLabel = "error_invalid_label"
    case errorBlockedText = "error_blocked_text"
}

/// The words of the journey screens. Only journey-copy.json (the shared, reviewed table) is read, never a literal here.
/// A key the table lacks reads as "" (a test fails first), never as invented words.
public enum JourneyText {
    public static func text(_ key: JourneyKey, _ values: [String: String] = [:]) -> String {
        JourneyCopy.bundled?.text(key.rawValue, values) ?? ""
    }

    /// True when the reviewed words are in the build. A build without them draws no journey screen at all.
    public static var isAvailable: Bool { JourneyCopy.bundled != nil }

    /// The words for a failed journey call, as the web's `errorText` says them. `.auth` is a sign-in matter, handled by
    /// `signIn`, so it reads as a retry here, as on the web.
    public static func error(_ e: JourneyError) -> String {
        switch e {
        case .auth: return text(.errorRetry)
        case .invalidDate: return text(.errorInvalidDate)
        case .invalidLabel: return text(.errorInvalidLabel)
        case .blockedText: return text(.errorBlockedText)
        case .invalid, .retry, .failed, .paywallJourneyPro, .paywallJourneyFreeUsed: return text(.errorRetry)
        case .unknownTemplate: return text(.errorUnknownTemplate)
        case .notFound: return text(.errorNotFound)
        case .notEnabled: return text(.errorOff)
        case .journeyExists: return text(.errorJourneyExists)
        case .stepNotNext: return text(.errorStepNotNext)
        case .stepAlreadyOpen: return text(.errorStepAlreadyOpen)
        case .unfinishedStep: return text(.errorUnfinishedStep)
        }
    }

    /// The session is gone (a 401), so the answer is to sign in again, not to retry. From the shared table.
    public static var signIn: String { text(.errorSignin) }

    /// "French" for a course's wire code, for the "Your journey is in French" line.
    public static func courseLabel(_ code: String) -> String { RehearsalSpeaking.languageName(courseCode: code) }

    /// "Practise from Thu 3 Dec", or "No date yet".
    public static func fromLine(_ from: String?) -> String {
        if let from, let day = RehearsalDates.short(from) { return text(.statusFrom, ["date": day]) }
        return text(.statusNoDate)
    }

    /// What a step says about where it stands, in words (a tick or a dot is never the only signal).
    public static func statusLine(_ step: JourneyStepOut) -> String {
        switch step.status {
        case .done: return text(.statusDone)
        case .skipped: return text(.statusSkipped)
        default: break
        }
        if step.kind == "lesson", let lessons = step.lessons, lessons.done > 0 {
            return text(.stepLessonsProgress, ["n": String(lessons.done)])
        }
        if step.kind == "rehearsal", step.stagesDone > 0 { return text(.statusStages, ["n": String(step.stagesDone)]) }
        return fromLine(step.from)
    }

    /// The words for the course variety a template is practised in; an unknown variety
    /// says nothing rather than guess.
    public static func varietyLabel(_ variety: String?) -> String? {
        switch variety {
        case "fr-CA": return text(.varietyFrCa)
        case "es-ES": return text(.varietyEsEs)
        default: return nil
        }
    }
}

// MARK: - Dates

public enum JourneyDates {
    /// The furthest date a journey may be set for, in days from the learner's today (the server's own limit).
    public static let maxDays = 540

    private static var utc: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar
    }

    /// `day` (YYYY-MM-DD) plus `n` calendar days, in plain Gregorian arithmetic (no time zone, no clock). nil when `day`
    /// is not a real day.
    public static func addDays(_ day: String, _ n: Int) -> String? {
        guard RehearsalDates.isCalendarDate(day) else { return nil }
        let bits = day.split(separator: "-").compactMap { Int($0) }
        guard bits.count == 3,
              let base = utc.date(from: DateComponents(year: bits[0], month: bits[1], day: bits[2], hour: 12)),
              let moved = utc.date(byAdding: .day, value: n, to: base) else { return nil }
        let c = utc.dateComponents([.year, .month, .day], from: moved)
        return String(format: "%04d-%02d-%02d", c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }
}

/// The "When is the real thing?" sheet's state: "I have a date" / "Not sure yet", the date, and what it says about it.
/// `today` is the learner's today AS THE SERVER GAVE IT (the journey's `today`): every "N days from now" starts there,
/// never at the phone's clock, so the sum matches the plan. Before a journey exists the server has no day to give, so
/// the screen passes the device's calendar day.
public struct JourneyDateEntry: Equatable, Sendable {
    public var hasDate = true
    public var date: String?
    public let today: String

    public init(today: String, initialDate: String?) {
        self.today = today
        self.date = initialDate
    }

    public var days: Int? {
        guard hasDate, let date else { return nil }
        return RehearsalDates.daysToGo(eventDate: date, today: today)
    }

    public var passed: Bool { (days ?? 0) < 0 }
    public var tooFar: Bool { (days ?? 0) > JourneyDates.maxDays }

    /// "Plan my journey" works for "Not sure yet", and for a real date that is today or later and within the limit.
    public var usable: Bool { !hasDate || (days != nil && !passed && !tooFar) }

    /// What is sent: the date, or nil for "Not sure yet".
    public var anchorDate: String? { hasDate ? date : nil }

    public var earliest: String { today }
    public var latest: String { JourneyDates.addDays(today, JourneyDates.maxDays) ?? today }

    /// "That is 12 days from now", or the calm refusal for a past date; nothing when there is no date or it is too far
    /// (the picker does not offer it).
    public var daysLine: String? {
        guard let days, !tooFar else { return nil }
        if days < 0 { return JourneyText.text(.datePassed) }
        if days == 0 { return JourneyText.text(.dateToday) }
        if days == 1 { return JourneyText.text(.dateOneDayFromNow) }
        return JourneyText.text(.dateDaysFromNow, ["n": String(days)])
    }
}

// MARK: - What each screen is

/// How one read of the journey state turns into a screen (the web's `JourneyScreen`). Exactly one of these.
public enum JourneyContent: Equatable, Sendable {
    /// Journeys are off, or not known to be on, or off for this account: nothing at all, not an error row.
    case hidden
    /// A skeleton: never the pick list.
    case loading
    /// The session is gone (a 401): ask to sign in, not to retry.
    case signIn
    /// The read failed: an error with a retry. Never "no journey", never the pick list.
    case error(JourneyError)
    case home(JourneyOut)
    /// The learner's journey is in another course.
    case otherCourse(course: String, title: String)
    /// Journeys are on but none is on offer for this course (all drafts, or no template): no dead pick screen.
    case nothingAvailable
    case pick([JourneyOffer])

    public static func make(flag: JourneyFlag, load: JourneyLoad, course: String) -> JourneyContent {
        switch flag {
        case .off, .unknown: return .hidden
        case .checking: return .loading
        case .on: break
        }
        switch load {
        case .idle, .loading:
            return .loading
        case .failed(let e):
            return e == .auth ? .signIn : .error(e)
        case .loaded(let state):
            guard state.enabled else { return .hidden }
            if let journey = state.journey, journey.course == course { return .home(journey) }
            if let other = state.otherCourseJourney {
                return .otherCourse(course: other.course, title: other.title)
            }
            if let journey = state.journey { return .otherCourse(course: journey.course, title: journey.title) }
            if state.available.isEmpty { return .nothingAvailable }
            return .pick(state.available)
        }
    }
}

/// One read of `/api/journey`, as the model holds it.
public enum JourneyLoad: Equatable, Sendable {
    case idle
    case loading
    case loaded(JourneyState)
    case failed(JourneyError)
}

/// Why a journey step could not start: the two reasons the server answers a 402 with. It opens ONLY from that answer,
/// never from the phone's own read of Pro, which can be unknown.
public enum JourneyPaywallReason: String, Equatable, Sendable, Identifiable {
    case journeyPro = "journey_pro"
    case journeyFreeUsed = "journey_free_used"
    public var id: String { rawValue }
}

/// The rehearsal a step opened (its own id, from the step or from the server's answer to Start).
public struct JourneyOpened: Equatable, Sendable, Identifiable {
    public let rehearsalId: String
    public let stepKey: String
    public var id: String { rehearsalId }
}

// MARK: - Steps

/// One row of "Your steps, in order".
public struct JourneyStepRowModel: Equatable, Sendable, Identifiable {
    public let id: String
    public let position: Int
    public let title: String
    public let statusLine: String
    /// "The real thing around Thu 24 Dec", or nil without a date.
    public let realThingLine: String?
    /// "Rehearsal" or "Lesson".
    public let tag: String
    /// "Free" or "Pro", only when the server said the learner is not Pro. Never while Pro is unknown.
    public let chip: String?
    public let isDone: Bool
    public let isCurrent: Bool
    /// What VoiceOver says for the whole row.
    public let spoken: String

    public static func make(step: JourneyStepOut, pro: Bool?) -> JourneyStepRowModel {
        let status = JourneyText.statusLine(step)
        let real = step.around.flatMap(RehearsalDates.short).map { JourneyText.text(.statusRealThing, ["date": $0]) }
        let tag = JourneyText.text(step.kind == "lesson" ? .tagLesson : .tagRehearsal)
        let chip: String?
        switch JourneyAccess.resolve(pro: pro, step: step) {
        case .locked: chip = JourneyText.text(.chipPro)
        case .free: chip = JourneyText.text(.chipFree)
        case .open: chip = nil
        }
        let spoken = [step.title, status, real, tag, chip].compactMap { $0 }.joined(separator: ". ")
        return JourneyStepRowModel(
            id: step.key, position: step.position, title: step.title, statusLine: status, realThingLine: real, tag: tag,
            chip: chip, isDone: step.status == .done, isCurrent: step.status == .current, spoken: spoken)
    }
}

/// The one thing a step offers. Start is never withheld by the phone's own read of Pro: the request goes and the server
/// answers 402 or 200.
public enum JourneyStepAction: Equatable, Sendable {
    case none
    case openLesson(lessonId: String)
    /// Its rehearsal is open: continue THAT rehearsal, by its own id.
    case continueRehearsal(rehearsalId: String)
    case start(stepKey: String, early: Bool)

    /// `early` forces "Start early" (the Next today card when nothing is due); otherwise it is "Start early" when the
    /// step is not due yet and has no rehearsal.
    public static func make(step: JourneyStepOut, early: Bool? = nil) -> JourneyStepAction {
        switch step.status {
        case .done, .skipped: return .none
        default: break
        }
        if step.kind == "lesson" {
            guard let id = step.lessons?.nextLessonId else { return .none }
            return .openLesson(lessonId: id)
        }
        if let rehearsalId = step.rehearsalId { return .continueRehearsal(rehearsalId: rehearsalId) }
        return .start(stepKey: step.key, early: early ?? !step.due)
    }

    public var label: String? {
        switch self {
        case .none: return nil
        case .openLesson: return JourneyText.text(.stepOpenLesson)
        case .continueRehearsal: return JourneyText.text(.homeContinue)
        case .start(_, let early): return JourneyText.text(early ? .homeStartEarly : .stepStart)
        }
    }
}

/// What an un-started step shows: the note, who it is with, the three stage goals and the first phrases.
public struct JourneyStepDetail: Equatable, Sendable {
    public let note: String
    public let talkingTo: String
    public let goals: [String]
    public let phrases: [JourneyPhrase]

    public static func make(step: JourneyStepOut) -> JourneyStepDetail? {
        guard let preview = step.preview else { return nil }
        let role = preview.counterpart
        return JourneyStepDetail(
            note: preview.note, talkingTo: role.isEmpty ? "" : JourneyText.text(.stepTalkingTo, ["role": role]),
            goals: preview.stageGoals, phrases: preview.phrases)
    }
}

// MARK: - "Next today"

/// The Next today card. It names the step the SERVER says is next, found by key; when that key is not in the list it
/// draws nothing, never "the first step that is not done".
public enum JourneyNextToday: Equatable, Sendable {
    case complete(title: String, body: String)
    case nothing
    /// "Nothing due today" (never "Rest day"), with the next step named and an offer to start early.
    case notDue(title: String, line: String, step: JourneyStepOut)
    case due(kicker: String, title: String, line: String, step: JourneyStepOut)

    public static func make(journey: JourneyOut) -> JourneyNextToday {
        if journey.next.state == "complete" {
            return .complete(title: JourneyText.text(.homeCompleteTitle), body: JourneyText.text(.homeCompleteBody))
        }
        guard let step = journey.step(key: journey.next.stepKey) else { return .nothing }
        // A step the learner already opened is always "due": Continue, never "start early".
        let started = step.rehearsalId != nil || step.stagesDone > 0
        if journey.next.state != "due" && !started {
            let line: String
            if let from = step.from, let day = RehearsalDates.short(from) {
                line = JourneyText.text(.homeNotDue, ["step": step.title, "date": day])
            } else {
                line = step.title
            }
            return .notDue(title: JourneyText.text(.homeNothingDue), line: line, step: step)
        }
        let line: String
        if step.kind == "lesson" {
            line = JourneyText.text(.stepLessonsProgress, ["n": String(step.lessons?.done ?? 0)])
        } else {
            let index = min(step.stagesDone, RehearsalStage.allCases.count - 1)
            line = JourneyText.text(
                .homeStageLine, ["n": String(index + 1), "stage": RehearsalStage.allCases[index].label])
        }
        return .due(kicker: JourneyText.text(.homeNextToday), title: step.title, line: line, step: step)
    }
}

/// The home screen's header lines.
public enum JourneyHeader {
    /// "Move date: Thursday 24 December · That is 23 days from now", or "Move date: not set".
    public static func dateLine(journey: JourneyOut) -> String {
        guard let anchor = journey.anchorDate, let long = RehearsalDates.long(anchor) else {
            return JourneyText.text(.dateNotSet, ["label": journey.dateLabel])
        }
        var line = "\(journey.dateLabel): \(long)"
        if let days = RehearsalDates.daysToGo(eventDate: anchor, today: journey.today), days >= 0 {
            switch days {
            case 0: line += " \u{00B7} " + JourneyText.text(.dateToday)
            case 1: line += " \u{00B7} " + JourneyText.text(.dateOneDayFromNow)
            default: line += " \u{00B7} " + JourneyText.text(.dateDaysFromNow, ["n": String(days)])
            }
        }
        return line
    }

    /// "Change" when there is a date, "Add a date" when there is not.
    public static func dateButton(journey: JourneyOut) -> String {
        JourneyText.text(journey.anchorDate == nil ? .dateAdd : .dateChange)
    }

    public static func progress(journey: JourneyOut) -> String {
        JourneyText.text(.homeProgress, ["done": String(journey.progress.done), "total": String(journey.progress.total)])
    }
}

// MARK: - The Rehearse list

/// What the Rehearse list shows about journeys: nothing unless journeys are known to be on; a "Your journey" section
/// with at most two steps and "See all steps"; or one offer row when the learner has none. A failed read draws nothing
/// here (the journey screen is where an error and its retry live).
public enum JourneyListEntry: Equatable, Sendable {
    public struct Row: Equatable, Sendable, Identifiable {
        public let id: String
        public let tag: String
        public let title: String
        public let line: String
        public let spoken: String
    }

    case hidden
    /// The learner has no journey and one is on offer: "Got a big conversation coming up? Plan it.".
    case offer(text: String)
    case section(heading: String, rows: [Row], seeAll: String)

    /// At most two rows, the step the server named as next and the waiting step after it. Journey steps are listed here
    /// and never among the learner's own rehearsals.
    public static let maxRows = 2

    public static func make(flag: JourneyFlag, load: JourneyLoad, course: String) -> JourneyListEntry {
        guard flag == .on, JourneyText.isAvailable, case .loaded(let state) = load, state.enabled else { return .hidden }
        guard let journey = state.journey else {
            return state.available.isEmpty ? .hidden : .offer(text: JourneyText.text(.cardOffer))
        }
        guard journey.course == course else { return .hidden }
        let waiting = journey.steps.filter { $0.status == .current || $0.status == .later }
        var picked: [JourneyStepOut] = []
        if let next = journey.nextStep { picked.append(next) }
        if let next = journey.nextStep, let at = waiting.firstIndex(where: { $0.key == next.key }), at + 1 < waiting.count {
            picked.append(waiting[at + 1])
        }
        let rows = picked.prefix(maxRows).map { step -> Row in
            let tag = JourneyText.text(
                .rehearseTag,
                ["title": journey.title, "n": String(step.position), "total": String(journey.progress.total)])
            let line = JourneyText.statusLine(step)
            return Row(id: step.key, tag: tag, title: step.title, line: line, spoken: "\(step.title). \(line). \(tag)")
        }
        return .section(heading: JourneyText.text(.rehearseSection), rows: rows, seeAll: JourneyText.text(.rehearseSeeAll))
    }
}

/// The banner on the plan of a rehearsal that is a journey step: "Moving to Québec · step 2 of 6", "Back to journey" and
/// the footer. nil for an ordinary rehearsal.
public struct JourneyBanner: Equatable, Sendable {
    public let title: String
    public let back: String
    public let footer: String
    public let dateNote: String
    public let changeDate: String

    public static func make(for journey: RehearsalJourney?) -> JourneyBanner? {
        guard let journey else { return nil }
        var line = JourneyText.text(
            .bannerStep, ["title": journey.title, "n": String(journey.position), "total": String(journey.total)])
        // A retired template has no title: drop the empty lead rather than start the line with a separator.
        if line.hasPrefix(" \u{00B7} ") { line = String(line.dropFirst(3)) }
        return JourneyBanner(
            title: line, back: JourneyText.text(.bannerBack), footer: JourneyText.text(.bannerFooter),
            dateNote: JourneyText.text(.dateFromJourney), changeDate: JourneyText.text(.dateChangeJourney))
    }
}

// MARK: - The model

/// One course's journey state as the screens hold it, and the actions that change it. Nothing is read from
/// `/api/journey` until app-config has said journeys are on (`start()` asks first), and an action only runs while that
/// is so. Not `@Published`: Kit tests run without Combine; where Combine exists this is an `ObservableObject`.
@MainActor
public final class JourneyModel {
    public typealias ClientProvider = @MainActor () async -> JourneyClient?
    public typealias FlagProbe = @MainActor () async -> JourneyFlag

    public let course: String
    private let clientProvider: ClientProvider
    private let flagProbe: FlagProbe

    public private(set) var flag: JourneyFlag = .checking { willSet { notifyWillChange() } }
    public private(set) var load: JourneyLoad = .idle { willSet { notifyWillChange() } }
    public private(set) var busy = false { willSet { notifyWillChange() } }
    /// A line to show under the header after a failed action (a failed skip, a refresh that could not reach the server).
    public private(set) var note: String? { willSet { notifyWillChange() } }
    /// The Pro sheet, opened only by the server's 402.
    public private(set) var paywall: JourneyPaywallReason? { willSet { notifyWillChange() } }
    /// The rehearsal a step opened: the screen presents its plan, pinned to this id.
    public private(set) var opened: JourneyOpened? { willSet { notifyWillChange() } }
    /// A 401 on an action (the read's own 401 is `load == .failed(.auth)`).
    public private(set) var authLost = false { willSet { notifyWillChange() } }
    /// The app's own entitlement read, when it says Pro. Only ever raises "unknown" to "Pro".
    public var storeIsPro: Bool? { willSet { notifyWillChange() } }
    /// A checkout just finished: a server "not Pro" is stale and reads as unknown.
    public var justPaid = false { willSet { notifyWillChange() } }

    private let flagKey: String
    private let flagCache: JourneyFlagCache
    private let now: () -> Date

    /// `flagKey` names the account the switch answer belongs to (its answer is kept ten minutes, so opening a list over
    /// and over does not ask again). An empty key is never cached.
    public init(
        course: String, flagKey: String = "", flagCache: JourneyFlagCache = .shared, now: @escaping () -> Date = Date.init,
        clientProvider: @escaping ClientProvider, flagProbe: @escaping FlagProbe
    ) {
        self.course = course
        self.flagKey = flagKey
        self.flagCache = flagCache
        self.now = now
        self.clientProvider = clientProvider
        self.flagProbe = flagProbe
    }

    public var state: JourneyState? {
        if case .loaded(let value) = load { return value }
        return nil
    }

    public var content: JourneyContent {
        guard JourneyText.isAvailable else { return .hidden }
        if authLost { return .signIn }
        return JourneyContent.make(flag: flag, load: load, course: course)
    }

    /// The Pro state for the journey screens: the server's answer wins, the store counts only when it says Pro, and a
    /// just-paid "not Pro" is unknown. nil is unknown, never free.
    public var pro: Bool? {
        JourneyAccess.resolvePro(serverPro: state?.pro, storeIsPro: storeIsPro, justPaid: justPaid)
    }

    public var listEntry: JourneyListEntry { JourneyListEntry.make(flag: flag, load: load, course: course) }

    // MARK: Loading

    /// Asks whether journeys are on, and only then reads the state. Off, unknown or failed: nothing else happens.
    public func start() async {
        if flag != .on {
            if !flagKey.isEmpty, let known = flagCache.get(key: flagKey, now: now()) {
                flag = known
            } else {
                flag = await flagProbe()
                if !flagKey.isEmpty { flagCache.set(flag, key: flagKey, now: now()) }
            }
        }
        guard flag == .on else { return }
        await refresh()
    }

    /// Reads the state again. Does nothing while journeys are not known to be on. A failed read keeps what is on screen
    /// (with a note) or, with nothing on screen, becomes the error state: never an empty journey.
    public func refresh() async {
        guard flag == .on else { return }
        if state == nil { load = .loading }
        guard let client = await clientProvider() else { fail(.auth); return }
        switch await client.state(course: course) {
        case .success(let value):
            load = .loaded(value)
            note = nil
            authLost = false
        case .failure(let e):
            fail(e)
        }
    }

    private func fail(_ e: JourneyError) {
        if state != nil {
            // Something is already on screen: keep it, and say the refresh did not work.
            if e == .auth { authLost = true } else { note = JourneyText.error(e) }
        } else {
            load = .failed(e)
        }
    }

    // MARK: Actions

    /// Runs one change that answers a state. nil on success, else the words to show beside the control that was used.
    private func perform(_ run: (JourneyClient) async -> Result<JourneyState, JourneyError>) async -> String? {
        guard flag == .on, !busy else { return JourneyText.error(.retry) }
        busy = true
        note = nil
        let result: Result<JourneyState, JourneyError>
        if let client = await clientProvider() { result = await run(client) } else { result = .failure(.auth) }
        busy = false
        switch result {
        case .success(let value):
            load = .loaded(value)
            authLost = false
            return nil
        case .failure(let e):
            if e == .auth { authLost = true; return JourneyText.signIn }
            return JourneyText.error(e)
        }
    }

    public func startJourney(templateId: String, anchorDate: String?) async -> String? {
        await perform { await $0.start(templateId: templateId, anchorDate: anchorDate) }
    }

    public func setDate(_ anchorDate: String?) async -> String? {
        guard let id = state?.journey?.id else { return JourneyText.error(.notFound) }
        return await perform { await $0.setDate(id: id, anchorDate: anchorDate) }
    }

    public func end() async -> String? {
        guard let id = state?.journey?.id else { return JourneyText.error(.notFound) }
        return await perform { await $0.end(id: id) }
    }

    public func deleteJourney() async -> String? {
        guard let id = state?.journey?.id else { return JourneyText.error(.notFound) }
        return await perform { await $0.delete(id: id) }
    }

    /// "I don't need this" and its undo, for the step with this key.
    public func setSkipped(_ skipped: Bool, stepKey: String) async {
        guard let id = state?.journey?.id, state?.journey?.step(key: stepKey) != nil else { return }
        let failure = await perform { (client: JourneyClient) async -> Result<JourneyState, JourneyError> in
            if skipped { return await client.skip(id: id, stepKey: stepKey) }
            return await client.unskip(id: id, stepKey: stepKey)
        }
        if let failure { note = failure }
    }

    /// Opens a step's rehearsal. A step that already has one opens THAT rehearsal, by its own id, with no request. A
    /// step without one is started; the server answers with the rehearsal, or 402 (the Pro sheet, by the server's own
    /// reason) or a refusal in words. Pro unknown never stops the request: the server decides.
    public func openStep(key: String) async {
        guard flag == .on, !busy, let journey = state?.journey, let step = journey.step(key: key) else { return }
        if let rehearsalId = step.rehearsalId {
            opened = JourneyOpened(rehearsalId: rehearsalId, stepKey: key)
            return
        }
        busy = true
        note = nil
        let result: Result<Rehearsal, JourneyError>
        if let client = await clientProvider() {
            result = await client.startStep(id: journey.id, stepKey: key)
        } else {
            result = .failure(.auth)
        }
        busy = false
        switch result {
        case .success(let made):
            opened = JourneyOpened(rehearsalId: made.id, stepKey: key)
        case .failure(let e):
            switch e {
            case .paywallJourneyPro: paywall = .journeyPro
            case .paywallJourneyFreeUsed: paywall = .journeyFreeUsed
            case .auth: authLost = true
            case .stepAlreadyOpen:
                // Another device opened it: say so, read the state again, and open it if it is there now.
                note = JourneyText.error(e)
                await refresh()
                if let rehearsalId = state?.journey?.step(key: key)?.rehearsalId {
                    opened = JourneyOpened(rehearsalId: rehearsalId, stepKey: key)
                }
            default: note = JourneyText.error(e)
            }
        }
    }

    public func dismissPaywall() { paywall = nil }

    /// A share sheet's model for this journey, wired to the same session and server. Its actions run only while journeys
    /// are on; each time the sheet opens it gets a new one, so a link never outlives the sheet it was shown in.
    public func makeShareModel(journey: JourneyOut) -> JourneyShareModel {
        JourneyShareModel(
            journeyID: journey.id, existing: journey.share, clientProvider: clientProvider,
            isOn: { [weak self] in self?.flag == .on }, refresh: { [weak self] in await self?.refresh() })
    }

    /// Back from a step's plan: the stages it finished tick the journey, so read it again.
    public func closeOpened() async {
        opened = nil
        await refresh()
    }

    public func clearNote() { note = nil }

    private func notifyWillChange() {
        #if canImport(Combine)
        objectWillChange.send()
        #endif
    }
}

#if canImport(Combine)
extension JourneyModel: ObservableObject {}
#endif

import Foundation
import UserNotifications
import LearnWithAlphonsoKit

/// The phone's local notifications: ONE plan, re-made whenever something that can move it changes.
///
/// The decisions are the Kit's `NotificationPolicy.plan` (a port of src/lib/notification-policy.ts, pinned to the same
/// fixtures): which types are on, the one study slot a day, quiet hours 21:30-08:00, at most 2 a day. This class only
/// gathers the inputs (preferences, the OS permission, the last known progress, the practice facts), then makes the
/// pending requests with the `np-` prefix match the plan exactly: it cancels every `np-` request that is not in the
/// plan and adds the ones that are. Nothing else in the app touches UNUserNotificationCenter for local reminders.
///
/// The four fixed-id kinds of earlier builds (streak-reminder, due-review-nudge, weekly-recap, weakness-practice-nudge)
/// are cancelled once at the first run of this build and never used again; the streak moves to the study slot, and the
/// due-review and weak-spot nudges are now one "practice ready" notification.
@Observable
@MainActor
final class NotificationScheduler {
    private let center: UNUserNotificationCenter

    /// The last known progress of the signed-in account (streak, hearts, last active day), or nil when signed out.
    /// Set by RootView, which owns the sync queue.
    @ObservationIgnored var progressProvider: (@MainActor () -> LessonCompletionProgress?)?
    /// Whether the learner has Pro (hearts are unlimited then, so no "a heart is back" reminder).
    @ObservationIgnored var isProProvider: (@MainActor () -> Bool?)?
    /// Tells the server how many notifications are planned for today and tomorrow (best effort; set by RootView).
    @ObservationIgnored var planReporter: (@MainActor ([(day: String, planned: Int)]) async -> Bool)?

    private let prefsCache = NotificationPrefsCache()
    private let practiceCache = NotificationPracticeCache()
    @ObservationIgnored private var isReplanning = false
    @ObservationIgnored private var replanQueued = false
    @ObservationIgnored private var lastReported: [String] = []
    /// Bumped by cancelAll (sign-out): a plan that started before it must not add anything afterwards.
    @ObservationIgnored private var generation = 0
    @ObservationIgnored private var timeZoneObserver: NSObjectProtocol?

    private static let legacyIdentifiers = ["streak-reminder", "due-review-nudge", "weekly-recap", "weakness-practice-nudge"]
    private static let legacyCancelledKey = "np.legacyIdentifiersCancelled.v1"

    init(center: UNUserNotificationCenter = .current()) {
        self.center = center
        // A new time zone moves every wall-clock time: plan again.
        timeZoneObserver = NotificationCenter.default.addObserver(
            forName: .NSSystemTimeZoneDidChange, object: nil, queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.replan() }
        }
    }

    func requestAuthorization() async -> Bool {
        (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    func currentAuthorizationStatus() async -> UNAuthorizationStatus {
        await center.notificationSettings().authorizationStatus
    }

    /// Sign-out and account deletion (AuthAccountCleanup): the previous account's reminders must not fire for whoever
    /// signs in next; delivered banners and the badge go too.
    func cancelAll() async {
        center.removeAllPendingNotificationRequests()
        center.removeAllDeliveredNotifications()
        try? await center.setBadgeCount(0)
        lastReported = []
        generation += 1
    }

    // MARK: - What the screens tell the planner

    /// The review queue loaded: how many items are due on or before today (UTC dates, as the server counts them).
    func updateDueReviews(_ due: [ReviewItem], now: Date = Date()) {
        practiceCache.setDueReviewCount(dueReviewCount(from: due, today: utcDateString(now)))
        replan(now: now)
    }

    /// The weakness trend loaded: the categories still open, most relevant first.
    func updateOpenWeaknesses(_ categories: [String]) {
        practiceCache.setOpenCategories(categories)
        replan()
    }

    // MARK: - The plan

    /// Plans again. Safe to call from anywhere, as often as needed: calls made while a plan is running are folded
    /// into one more run after it.
    func replan(now: Date = Date()) {
        if isReplanning {
            replanQueued = true
            return
        }
        isReplanning = true
        Task { [self] in
            var runNow = now
            repeat {
                replanQueued = false
                await applyPlan(now: runNow)
                runNow = Date()  // a queued run happens later: plan from the clock then
            } while replanQueued
            isReplanning = false
        }
    }

    private func permission() async -> NotificationPolicy.Permission {
        switch await currentAuthorizationStatus() {
        case .notDetermined: return .notDetermined
        case .denied: return .denied
        case .authorized, .provisional, .ephemeral: return .granted
        @unknown default: return .denied
        }
    }

    private func applyPlan(now: Date) async {
        let startedIn = generation
        // Until RootView has handed over the providers there is nothing to plan from (and nothing to cancel).
        guard let progressProvider else { return }
        cancelLegacyOnce()
        guard let progress = progressProvider() else {
            // Signed out (or nothing known yet): nothing of ours should be waiting.
            await removePlanned(keeping: [])
            return
        }
        let facts = practiceCache.load()
        // nil while the entitlement is loading: hearts are then not planned (a Pro learner has unlimited hearts).
        let knownPro: Bool? = isProProvider?() ?? nil
        let state = NotificationPolicy.PlanState(
            lastActiveDay: progress.lastActiveDate.isEmpty ? nil : progress.lastActiveDate,
            streak: progress.streak,
            freezes: progress.streakFreezes,
            hearts: progress.hearts,
            heartsRefillAt: progress.heartsRefillAt.map { Date(timeIntervalSince1970: $0 / 1000) },
            isPro: knownPro ?? false,
            dueReviewCount: facts.dueReviewCount,
            weakCategory: facts.weakCategory,
            rehearsals: [],  // the rehearsal reminder is a later slice
            restDay: nil,
            isProKnown: knownPro != nil)
        let zone = TimeZone.current.identifier
        let osPermission = await permission()
        guard generation == startedIn else { return }
        let planned = NotificationPolicy.plan(NotificationPolicy.PlanInput(
            now: now, timeZone: zone, prefs: prefsCache.load(), permission: osPermission, state: state))

        guard let copy = NotificationCopy.bundled else {
            await removePlanned(keeping: [])
            return
        }
        let language = NotificationCopy.language(preferred: Locale.preferredLanguages)
        var scheduled: [NotificationPolicy.PlannedNotification] = []
        for item in planned {
            guard generation == startedIn else { await removePlanned(keeping: []); return }
            guard let title = copy.title(for: item, language: language),
                  let body = copy.body(for: item, language: language),
                  let components = Self.triggerComponents(item.fireAt) else { continue }
            await add(item, title: title, body: body, components: components)
            scheduled.append(item)
        }
        await removePlanned(keeping: Set(scheduled.map(\.id)))
        guard generation == startedIn else { await removePlanned(keeping: []); return }
        await report(scheduled, now: now, zone: zone, startedIn: startedIn)
    }

    /// The plan's `yyyy-MM-ddTHH:mm` wall-clock time, as the calendar components of a one-shot trigger in the device zone.
    nonisolated static func triggerComponents(_ fireAt: String) -> DateComponents? {
        let parts = fireAt.split(whereSeparator: { $0 == "-" || $0 == "T" || $0 == ":" }).compactMap { Int($0) }
        guard parts.count == 5 else { return nil }
        return DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: parts[3], minute: parts[4])
    }

    private func add(_ item: NotificationPolicy.PlannedNotification, title: String, body: String, components: DateComponents) async {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        // `type` rides in the payload like a server push's, so tap routing can use it later; nothing personal.
        content.userInfo = ["type": item.type.rawValue, "deepLink": item.deepLink]
        let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
        // The same identifier replaces a pending request, so an unchanged plan is a no-op.
        try? await center.add(UNNotificationRequest(identifier: item.id, content: content, trigger: trigger))
    }

    /// Cancels every pending `np-` request except the ones named.
    private func removePlanned(keeping keep: Set<String>) async {
        let pending = await center.pendingNotificationRequests()
        let stale = pending.map(\.identifier).filter { $0.hasPrefix(NotificationPolicy.idPrefix) && !keep.contains($0) }
        if !stale.isEmpty { center.removePendingNotificationRequests(withIdentifiers: stale) }
    }

    private func cancelLegacyOnce() {
        let defaults = UserDefaults.standard
        guard !defaults.bool(forKey: Self.legacyCancelledKey) else { return }
        center.removePendingNotificationRequests(withIdentifiers: Self.legacyIdentifiers)
        defaults.set(true, forKey: Self.legacyCancelledKey)
    }

    /// After a plan: how many are planned for the learner's today and tomorrow, so the server's daily cap counts them.
    /// Only when the numbers changed since the last successful report; a failure is ignored (best effort).
    private func report(_ scheduled: [NotificationPolicy.PlannedNotification], now: Date, zone: String, startedIn: Int) async {
        guard let planReporter else { return }
        let tz = TimeZone(identifier: zone) ?? .current
        let today = localDateString(now, timeZone: tz)
        let tomorrow = localDateString(now.addingTimeInterval(86_400), timeZone: tz)
        var days: [(day: String, planned: Int)] = []
        for day in [today, tomorrow] {
            days.append((day: day, planned: min(NotificationPolicy.dailyCap, scheduled.filter { $0.fireAt.hasPrefix(day) }.count)))
        }
        let stamp = days.map { "\($0.day):\($0.planned)" }
        guard stamp != lastReported else { return }
        // Remembered only once the server took it, so a failed report is tried again at the next plan.
        if await planReporter(days), generation == startedIn { lastReported = stamp }
    }
}

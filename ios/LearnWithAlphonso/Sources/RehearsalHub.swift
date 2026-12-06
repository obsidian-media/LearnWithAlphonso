import LearnWithAlphonsoKit
import SwiftUI

/// The always-on half of Rehearsals and the learner's path: the server's "Rehearsals are on" answer, the course's
/// rehearsal state, the path (its rest day, its pinned item, its goal), and the feed that keeps the pending rehearsal
/// reminders right. RootView owns one, so none of it depends on the learner opening a particular tab: the reminder planner
/// would otherwise let `RehearsalReminderHold` cancel the pending reminders after its hold runs out. Learn reads the path
/// from it (the one-time "Your path is ready" sheet, the review chip's Fix lessons); Practice reads all of it for "Your
/// rehearsal". Opening a rehearsal and tapped-reminder routing stay in Practice.
@MainActor
@Observable
final class RehearsalHub {
    private(set) var rehearsalsOn = false
    private(set) var model: RehearsalModel?
    private(set) var path: PathModel?

    @ObservationIgnored private var featureRetry = RehearsalFeatureRetry()
    @ObservationIgnored private var session: Session?
    @ObservationIgnored private var course: Course?
    @ObservationIgnored private var scheduler: NotificationScheduler?
    @ObservationIgnored private var builtFor: String?
    @ObservationIgnored private var lastRefresh: Date?

    /// Reads everything for this account and course: the feature answer, the rehearsal state and the path, then feeds the
    /// planner. Safe to call on launch, on a course or account change, on returning to the foreground and after a lesson.
    func refresh(session: Session, course: Course, scheduler: NotificationScheduler) async {
        self.session = session
        self.course = course
        self.scheduler = scheduler
        lastRefresh = Date()
        await checkFeature()
        rebuildIfNeeded()
        await reload()
    }

    /// The same read with what the hub already knows. `force: false` skips it when one just ran (a lesson finishing and a
    /// sync ending both ask).
    func refreshCurrent(force: Bool = true) async {
        guard let session, let course, let scheduler else { return }
        if !force, let last = lastRefresh, Date().timeIntervalSince(last) < 20 { return }
        await refresh(session: session, course: course, scheduler: scheduler)
    }

    /// Re-reads the rehearsal state and the path (after the flow closed, a goal was saved or the planner was used), then
    /// feeds the planner. The path is read for every learner; the rehearsal state only while Rehearsals are on.
    func reload() async {
        await model?.refresh()
        await path?.load()
        feed()
    }

    /// While the answer is still unknown or off: ask again on the retry policy's schedule, so a card that failed to appear
    /// shows up by itself.
    func retryUntilOn() async {
        while !rehearsalsOn {
            guard let wait = featureRetry.secondsUntilNextCheck(now: Date()) else { return }
            try? await Task.sleep(for: .seconds(max(1, wait)))
            if Task.isCancelled { return }
            await refreshCurrent()
        }
    }

    private func checkFeature() async {
        guard featureRetry.shouldCheck(now: Date()) else { return }
        featureRetry.begin(now: Date())
        let result = await RehearsalFeature.probe(baseURL: AppConfig.apiBaseURL)
        featureRetry.record(result, now: Date())
        // A failure to ask never turns an answered "on" back off.
        if result == .on { rehearsalsOn = true } else if result == .off { rehearsalsOn = false }
        // Off is an answer (the pending rehearsal reminders go); a failed ask tells the planner nothing.
        if result == .on { scheduler?.setRehearsalsFeature(on: true) }
        if result == .off { scheduler?.setRehearsalsFeature(on: false) }
    }

    /// New models when the course, the account or the feature answer changed. Another course (or the feature off) is NOT
    /// "no rehearsals": what the planner last knew of the old one stops counting, and the reminders already pending stay
    /// until this course's state has loaded.
    private func rebuildIfNeeded() {
        guard let session, let course else { return }
        let key = "\(course.wireCode)-\(rehearsalsOn)-\(session.userID ?? "")"
        guard key != builtFor else { return }
        builtFor = key
        scheduler?.forgetRehearsals()
        model = rehearsalsOn ? RehearsalModel(session: session, courseCode: course.wireCode) : nil
        path = PathModel(session: session, courseCode: course.translationCourseCode)
    }

    /// Hands the loaded rehearsals and the path's rest day to the reminder planner, once BOTH are known for the course on
    /// screen. Nothing before that: the planner then keeps the reminders that are pending (bounded, see
    /// RehearsalReminderHold) instead of reading "none", so a reminder never lands on a rest day because the path had not
    /// loaded, and never uses the previous course's rest day after a course switch.
    func feed() {
        guard rehearsalsOn, let model, let course, let scheduler, model.courseCode == course.wireCode,
              let state = model.state, let path, path.courseCode == course.translationCourseCode else { return }
        let restDay: Int?
        switch path.phase {
        case .ready(let loaded): restDay = RehearsalReminderFeed.restDay(fromPath: loaded.restDayValue)
        case .none: restDay = nil  // loaded, and the learner has no plan: no rest day
        case .loading, .failed: return
        }
        scheduler.updateRehearsals(state, restDay: restDay)
    }
}

/// Keeps the always-on state fresh from the one place that is always on screen (the tab bar): the rehearsal hub and the
/// weekly numbers (Profile's dot). On launch and on a course or account change, on returning to the foreground, and after
/// a lesson finishes (the sync queue's revision moves). Every change to the rehearsals or the path's rest day or goal
/// re-plans the reminders.
struct LearnSideStateKeeper: ViewModifier {
    let hub: RehearsalHub
    let weekly: WeeklyHubModel
    let session: Session
    let course: Course
    let scheduler: NotificationScheduler
    /// `SyncQueueStore.queueRevision`: changes when something is queued and when a sync pass ends.
    let queueRevision: Int

    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        content
            .task(id: "\(course.wireCode)-\(session.userID ?? "")") {
                await hub.refresh(session: session, course: course, scheduler: scheduler)
                await weekly.loadAll(session: session, course: course)
            }
            .task(id: hub.rehearsalsOn) { await hub.retryUntilOn() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { Task { await refreshAll(force: false) } }
            }
            .onChange(of: queueRevision) { _, _ in
                Task { await refreshAll(force: false) }
            }
            .onChange(of: hub.model?.state) { _, _ in hub.feed() }
            .onChange(of: hub.path?.path?.restDay) { _, _ in hub.feed() }
            .onChange(of: hub.path?.hasNoPath) { _, _ in hub.feed() }
            .onChange(of: hub.path?.courseCode) { _, _ in hub.feed() }
    }

    @MainActor
    private func refreshAll(force: Bool) async {
        await hub.refreshCurrent(force: force)
        await weekly.loadAll(session: session, course: course)
    }
}

extension View {
    func learnSideStateKeeper(
        hub: RehearsalHub, weekly: WeeklyHubModel, session: Session, course: Course,
        scheduler: NotificationScheduler, queueRevision: Int
    ) -> some View {
        modifier(LearnSideStateKeeper(
            hub: hub, weekly: weekly, session: session, course: course, scheduler: scheduler, queueRevision: queueRevision))
    }
}

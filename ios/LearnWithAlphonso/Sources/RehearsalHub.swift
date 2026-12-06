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
    /// The account and course the models belong to; another one empties them before anything is awaited.
    @ObservationIgnored private var identity: String?
    /// When the last refresh COMPLETED (a refresh that is still running has not made anything fresher yet).
    @ObservationIgnored private var lastRefresh: Date?
    /// Overlapping `refreshCurrent` calls (returning to the foreground while a lesson's sync lands) run one at a time.
    @ObservationIgnored private var coalescer = RefreshCoalescer()

    /// Reads everything for this account and course: the feature answer, the rehearsal state and the path, then feeds the
    /// planner. Safe to call on launch, on a course or account change, on returning to the foreground and after a lesson.
    func refresh(session: Session, course: Course, scheduler: NotificationScheduler) async {
        self.session = session
        self.course = course
        self.scheduler = scheduler
        // Before any await: after a sign-out and sign-in nothing of the previous account or course stays on screen.
        adoptIdentity()
        await checkFeature()
        ensureModel()
        await reload()
        lastRefresh = Date()
    }

    /// The same read with what the hub already knows. `force: false` skips it when one completed a moment ago (returning to
    /// the foreground); a lesson's own signals are never throttled, so the sync that ends after the lesson is always read.
    func refreshCurrent(force: Bool = true) async {
        guard let session, let course, let scheduler else { return }
        guard RefreshThrottle.shouldRun(lastCompleted: lastRefresh, now: Date(), force: force) else { return }
        // One at a time: a request during a running refresh is dropped, except a forced one, which runs once after it.
        guard coalescer.request(force: force) else { return }
        repeat {
            await refresh(session: session, course: course, scheduler: scheduler)
        } while coalescer.finish()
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

    /// Empties the models when the account or the course changed (synchronously, so a stale path or rehearsal is never
    /// shown for another learner). Another course is NOT "no rehearsals": what the planner last knew of the old one stops
    /// counting, and the reminders already pending stay until this course's state has loaded.
    private func adoptIdentity() {
        guard let session, let course else { return }
        let key = "\(course.wireCode)-\(session.userID ?? "")"
        guard key != identity else { return }
        identity = key
        scheduler?.forgetRehearsals()
        model = nil
        path = PathModel(session: session, courseCode: course.translationCourseCode)
    }

    /// The rehearsal model exists while Rehearsals are on. One that already exists is kept (it may be running an open flow);
    /// it is dropped only when the feature goes off.
    private func ensureModel() {
        guard let session, let course else { return }
        if !rehearsalsOn {
            model = nil
        } else if model == nil {
            model = RehearsalModel(session: session, courseCode: course.wireCode)
        }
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
                // A lesson was queued, or its sync ended: always read, never throttled.
                Task { await refreshAll(force: true) }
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

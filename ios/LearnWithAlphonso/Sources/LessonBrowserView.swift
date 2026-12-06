import SwiftUI
import LearnWithAlphonsoKit

/// V1's lesson browser: pick a course, see every unit and its lessons.
/// Reads entirely from the bundled ContentStore (see that type's doc
/// comment) -- no network call, works offline. Tapping a lesson opens
/// LessonPlayerView, which does hit the network on finish.
struct LessonBrowserView: View {
    @Environment(\.alphonsoDS) private var ds
    /// A lesson another tab asked for (a video's "practice this"); the path screen opens its own lessons directly.
    @Environment(PathDeepLink.self) private var deepLink
    let contentStore: ContentStore
    let session: Session
    let notificationScheduler: NotificationScheduler
    let networkMonitor: NetworkMonitor
    let syncQueueStore: SyncQueueStore
    /// False until RootView has finished deciding whether to show the name prompt and placement. The placement
    /// banner stays hidden until then: tapping it earlier would put up a cover that stops RootView's own
    /// onboarding cover from presenting.
    let onboardingSettled: Bool
    /// TestFlight feedback (2026-09-29, with a screenshot): a lesson's
    /// "Begin lesson"/"Check"/"Continue" button could land exactly where
    /// the podcast mini-bar sits. `.podcastMiniBar()` on this view's own
    /// root (RootView.swift) only reserves space for THIS view's own
    /// content -- a NavigationStack's pushed destination (LessonPlayerView)
    /// replaces that content rather than being nested inside its safe-area
    /// context, so it needs the exact same reservation applied again,
    /// directly to itself. Threaded through here only to reach that one
    /// pushed screen, not used by this view's own body otherwise.
    let podcastPlayer: PodcastAudioPlayer
    let podcastDownloadManager: PodcastDownloadManager
    /// The path (for the one-time "Your path is ready" sheet and the review chip's Fix lessons) and Rehearsals' state;
    /// RootView owns it and keeps it fresh.
    let rehearsalHub: RehearsalHub

    /// Shared with Practice and Hector, so the course picked here is the course
    /// every conversation speaks. Persisted across launches.
    @Bindable var activeCourse: ActiveCourseModel
    /// For the lesson-complete screen's "Practice with Hector" button.
    var hectorAccess: HectorAccess? = nil
    private var course: Course { activeCourse.course }
    @State private var showingSettings = false
    @State private var showingReview = false
    @State private var isCheckingPlacement = true
    @State private var placementTaken = false
    /// What the placement state above was last checked for (course and onboarding state), so re-appearing
    /// does not flash the banner. Finishing onboarding changes it, which re-checks placement.
    @State private var placementCheckedKey: String?
    @State private var showingPlacementTest = false
    /// Which CEFR band is currently showing. Defaults to A1 until
    /// `loadLevel()` resolves the real value (or a placement test hasn't
    /// been taken yet, in which case A1 is also the right default) --
    /// mirrors web's `learn.tsx` `level` state exactly, so the two clients
    /// group lessons by level the same way and don't drift.
    @State private var selectedLevel: String = LessonBrowserView.levels[0].id
    /// The level the server holds for each course (by course code), as last read or saved; missing until known.
    /// start-lesson-session opens lessons from it, so the picker never stays on a level that did not save (`saveLevel`).
    @State private var savedLevels: [String: String] = [:]
    @State private var levelSaveTask: Task<Void, Never>?
    /// The course of the pick still saving, if any, and a count of picks so only the newest one acts on its result.
    @State private var levelSavingCourse: String?
    @State private var levelPickNumber = 0
    /// Set when a pick could not be saved and the picker went back; cleared by the next pick.
    @State private var levelSaveMessage: String?
    /// A level the app set itself (read from the server, or a failed pick put back): its change is not a pick to save.
    /// A value, not a flag: if that change never reaches onChange, the next real pick (another level) still saves.
    @State private var levelSetByApp: String?
    /// TestFlight feedback (2026-09-29): "there is a circle with color
    /// beside each lesson but they need to change color as the user
    /// successfully completes that lesson." Populated by `loadLevel()`;
    /// empty (not yet loaded, or a fresh account) shows every row as
    /// not-yet-completed, same as before this fix.
    @State private var completedLessonIDs: Set<String> = []
    /// The most recently completed lesson's id, used only to scroll to
    /// "where you left off" on first appearance -- see
    /// `continueLessonID`. Also TestFlight feedback (2026-09-29): "there
    /// should be a sign that a user can know which unit was she studying
    /// ... right now endless scrolling."
    @State private var mostRecentlyCompletedLessonID: String?
    /// Round 6.1: which folded rows the learner opened, and whether the current unit is on screen (for Jump to current).
    @State private var expandedFolds: Set<String> = []
    @State private var showAllUnits = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    /// Set by tapping the current node on the path map; pushes the same lesson screen a list row does.
    /// A wrapper type, not a bare String: a String destination is already registered for the NavigationLinks.
    @State private var openedLesson: OpenedLesson?
    /// "Build my path" (the learning path's goal, level, date and type switches).
    @State private var showingPathBuild = false
    /// The streak-freeze shop row (and the zero-freezes line), shown from the streak pill on the slim status row.
    @State private var showingFreezeShop = false
    /// The local day a streak freeze saved the streak, while that day is still unacknowledged (nil: no toast).
    @State private var freezeSavedDay: String?
    /// The path (the hub keeps it fresh): the one-time "Your path is ready" sheet and the review chip's Fix lessons.
    private var railPath: PathModel? { rehearsalHub.path }
    /// The path as it was when the sheet went up, so a reload underneath cannot blank the open sheet.
    @State private var pathReadySnapshot: LearningPath?
    /// Whose snapshot it is ("user|course"): it is shown and recorded only for that learner and course.
    @State private var pathReadyOwner: String?
    /// The sheet really came on screen (it is recorded as seen only then, and put away if it never does).
    @State private var pathReadyAppeared = false
    @State private var pathReadyTask: Task<Void, Never>?
    /// How far the list has scrolled, read only by the hero (it compresses a little as Learn scrolls).
    @State private var heroScroll = LearnHeroScroll()
    /// Learn's own list is on screen (it is covered by a pushed lesson or another tab). Starts true: the list is what the
    /// learner first sees. The climbing map's return animation waits on it.
    @State private var learnVisible = true
    /// The one-time "Your path is ready" sheet.
    @State private var showingPathReady = false
    @State private var pathReadyWantsBuild = false
    /// My path (the road), pushed from the hero's kicker. A wrapper, like OpenedLesson, so the destination is its own type.
    @State private var openedPath: OpenedPath?

    private struct OpenedLesson: Hashable { let id: String }

    private struct OpenedPath: Hashable { let route: PathRoute }

    /// Ordered CEFR bands -- mirrors web's `src/data/levels.ts` LEVELS
    /// exactly (same ids, same order, same names) so iOS and web group
    /// lessons into identical bands rather than each deriving its own.
    static let levels: [(id: String, name: String)] = [
        ("A1", "Beginner"),
        ("A2", "Elementary"),
        ("B1", "Intermediate"),
        ("B2", "Upper Int."),
        ("C1", "Advanced"),
    ]

    /// Due reviews from the offline cache -- no network call, same posture
    /// as StatusHeaderView above. See ReviewBadge's doc comment for why a
    /// stale cache under-reports rather than over-reports.
    private var dueReviewCount: Int {
        syncQueueStore.dueReviewCount
    }

    private var reviewSubtitle: String {
        switch dueReviewCount {
        case 0: return "Nothing due right now"
        case 1: return "1 item ready to review"
        default: return "\(dueReviewCount) items ready to review"
        }
    }

    /// Only this course's units at the selected band -- the fix for the
    /// regression this whole feature closes: every unit across every
    /// level used to render in one continuous list, so reaching your
    /// actual level meant scrolling past everything below it first.
    // Fully qualified: Foundation exports its own `Unit` (Measurement's
    // base class), so a bare `Unit` here is ambiguous and the app target
    // fails to compile -- while LearnWithAlphonsoKit's own tests pass,
    // since the kit never sees Foundation's. Same convention as
    // LessonPlayerView.swift:59, which hit this first.
    private var unitsForSelectedLevel: [LearnWithAlphonsoKit.Unit] {
        contentStore.bundle(for: course).units.filter { $0.level == selectedLevel }
    }

    /// TestFlight feedback (2026-09-29): "there should be a sign that a
    /// user can know which unit was she studying ... right now endless
    /// scrolling." The lesson right after the most recently completed one,
    /// in this band's own flattened order -- the natural "continue where
    /// you left off" target. Nil (no scroll) when nothing's loaded yet,
    /// the last-completed lesson isn't in this band (it was completed at
    /// a different CEFR level than the one currently showing), or every
    /// lesson in this band is already done.
    private var continueLessonID: String? {
        let flattened = unitsForSelectedLevel.flatMap(\.lessons)
        guard let mostRecentlyCompletedLessonID,
              let idx = flattened.firstIndex(where: { $0.id == mostRecentlyCompletedLessonID }) else {
            return nil
        }
        return flattened[(idx + 1)...].first(where: { !completedLessonIDs.contains($0.id) })?.id
    }

    private var levelLessonCount: Int { unitsForSelectedLevel.reduce(0) { $0 + $1.lessons.count } }
    private var levelDoneCount: Int {
        unitsForSelectedLevel.reduce(0) { $0 + $1.lessons.filter { completedLessonIDs.contains($0.id) }.count }
    }

    /// The first lesson in this band not yet completed, and its unit (web: learn.tsx's firstUndone).
    private var nextLesson: (unit: LearnWithAlphonsoKit.Unit, lesson: Lesson)? {
        for unit in unitsForSelectedLevel {
            if let lesson = unit.lessons.first(where: { !completedLessonIDs.contains($0.id) }) {
                return (unit, lesson)
            }
        }
        return nil
    }

    /// The learner's place in the whole course: the first lesson not done, across every level, in LEARNING order (band
    /// by band, as the web's foldUnits): the curriculum interleaves bands, and the server opens lessons only in this
    /// order. The map is one band's climb, so its sheet says "Continue lesson" only when its next lesson is this one
    /// (web: continueLessonId).
    private var courseContinueLessonID: String? {
        for unit in LearnFold.inLearningOrder(contentStore.bundle(for: course).units, level: \.level) {
            if let lesson = unit.lessons.first(where: { !completedLessonIDs.contains($0.id) }) { return lesson.id }
        }
        return nil
    }

    /// The climbing map's data, built by the shared model (`LearnMap.climb`) from this band's units in curriculum order.
    /// nil (no map) while the timing table is missing. Only the first lesson not done is counted for words: it is the
    /// lesson the sheet is about, and counting every lesson of the band on each render would be wasted work.
    private var climbMap: LearnMap.Climb? {
        guard let timing = LessonData.timing else { return nil }
        let nextID = nextLesson?.lesson.id
        let units: [LearnMap.Unit] = unitsForSelectedLevel.map { unit in
            LearnMap.Unit(
                id: unit.id,
                title: unit.title,
                lessons: unit.lessons.map { lesson in
                    LearnMap.Lesson(
                        id: lesson.id,
                        title: lesson.title,
                        subtitle: lesson.subtitle,
                        questionTypes: lesson.questions.map(\.typeKey),
                        wordCount: lesson.id == nextID ? deriveVocab(lesson: lesson, images: contentStore.vocabImages).count : 0
                    )
                }
            )
        }
        return LearnMap.climb(units: units, completed: completedLessonIDs, timing: timing)
    }

    // MARK: Round 6.1 fold

    private var foldRows: [FoldRow] {
        LearnFold.limitAhead(allFoldRows, showAll: showAllUnits).rows
    }

    private var hiddenFoldRooms: Int { LearnFold.limitAhead(allFoldRows, showAll: showAllUnits).hidden }

    private var allFoldRows: [FoldRow] {
        LearnFold.foldLearn(
            unitsForSelectedLevel.map { FoldUnit(id: $0.id, eyebrow: $0.eyebrow, title: $0.title, lessonIDs: $0.lessons.map(\.id)) },
            completed: completedLessonIDs
        )
    }

    private var currentUnit: LearnFold.CurrentUnit? {
        LearnFold.currentUnitOf(
            unitsForSelectedLevel.map { FoldUnit(id: $0.id, eyebrow: $0.eyebrow, title: $0.title, lessonIDs: $0.lessons.map(\.id)) },
            completed: completedLessonIDs
        )
    }

    /// The painted room behind a unit: the bundled unit -> room map first, then the fixed rotation by place in the band.
    private func roomID(for unit: LearnWithAlphonsoKit.Unit) -> String {
        if let mapped = LessonData.roomMap?.roomID(forUnit: unit.id) { return mapped }
        let index0 = contentStore.bundle(for: course).units.firstIndex(where: { $0.id == unit.id }) ?? 0
        return LearnFold.roomArtFor(index0)
    }

    /// A unit's place among the units of its own level, the same count the web hero and Android show ("Unit 1 of 28").
    private func coursePlace(of unit: LearnWithAlphonsoKit.Unit) -> (index: Int, count: Int) {
        let all = contentStore.bundle(for: course).units.filter { $0.level == unit.level }
        return ((all.firstIndex { $0.id == unit.id } ?? 0) + 1, max(all.count, 1))
    }

    private func toggleFold(_ key: String) {
        withAnimation(learnFoldAnimation(reduceMotion: reduceMotion)) {
            if expandedFolds.contains(key) { expandedFolds.remove(key) } else { expandedFolds.insert(key) }
        }
    }

    /// A unit's banner and its lesson tiles, as plain List rows.
    @ViewBuilder
    private func unitContent(_ unit: LearnWithAlphonsoKit.Unit) -> some View {
        unitBanner(unit)
        ForEach(Array(unit.lessons.enumerated()), id: \.element.id) { index, lesson in
            // A chunky tile with a status medallion: done (completed), next (the band's next lesson), or
            // its number. The link sits invisibly behind it, so List adds no disclosure chevron.
            LessonPathRow(
                number: index + 1,
                title: lesson.title,
                subtitle: lesson.subtitle,
                status: completedLessonIDs.contains(lesson.id)
                    ? .done
                    : (nextLesson?.lesson.id == lesson.id ? .next : .open)
            )
            .background(NavigationLink(value: lesson.id) { EmptyView() }.opacity(0))
            .accessibilityAddTraits(.isButton)
            // Lazy List rows fire onAppear as they scroll into view, so the first screenful cascades in.
            .springEntrance(delay: Double(index % 8) * 0.04)
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
        }
    }

    /// A glass banner over the scene: the unit's number small, its title large, and how many lessons are done.
    private func unitBanner(_ unit: LearnWithAlphonsoKit.Unit) -> some View {
        // At accessibility sizes the count drops under the title, so neither word is cut mid-letter.
        let layout = dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: AlphonsoSpacing.xs))
            : AnyLayout(HStackLayout(alignment: .center, spacing: AlphonsoSpacing.sm))
        return layout {
            VStack(alignment: .leading, spacing: 2) {
                Text(unit.eyebrow.uppercased())
                    .dsText(.caption)
                    .foregroundStyle(ds.flame)
                Text(unit.title)
                    .dsText(.headline)
                    .foregroundStyle(ds.ink)
            }
            Spacer(minLength: 0)
            Text("\(unit.lessons.filter { completedLessonIDs.contains($0.id) }.count)/\(unit.lessons.count) done")
                .dsText(.caption)
                .monospacedDigit()
                .foregroundStyle(ds.inkSoft)
        }
        .padding(.horizontal, AlphonsoSpacing.md)
        .padding(.vertical, AlphonsoSpacing.sm)
        .frame(maxWidth: .infinity, alignment: .leading)
        .alphonsoGlass(radius: AlphonsoRadius.xl)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
    }

    /// Reads the day the server says a freeze last saved the streak and shows the card when the learner has not
    /// dismissed that day. Any failure shows nothing; the client never infers a spend.
    private func loadFreezeSaved() async {
        guard let userID = session.userID,
              let accessToken = await session.freshAccessToken() else { return }
        let client = ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: accessToken)
        guard let savedOn = try? await client.fetchFreezeSavedOn() else { return }
        let seenOn = UserDefaults.standard.string(forKey: StreakFreezeCopy.seenKey(userID: userID))
        freezeSavedDay = StreakFreezeCopy.shouldShowSaved(savedOn: savedOn, seenOn: seenOn) ? savedOn : nil
    }

    private func dismissFreezeSaved(_ day: String) {
        if let userID = session.userID {
            UserDefaults.standard.set(day, forKey: StreakFreezeCopy.seenKey(userID: userID))
        }
        withAnimation(learnFoldAnimation(reduceMotion: reduceMotion)) { freezeSavedDay = nil }
    }

    /// One block of the top of Learn. Each is its own List row (or a few), the hero directly on the map.
    @ViewBuilder
    private func topRow(_ section: LearnSection, climb: LearnMap.Climb?) -> some View {
        switch section {
        case .status:
            statusRows
        case .hero:
            if let climb { heroRow(climb) }
        case .map:
            if let climb {
                LearnClimbMap(
                    climb: climb,
                    continueLessonID: courseContinueLessonID,
                    userID: session.userID,
                    covered: !learnVisible || openedLesson != nil,
                    onOpenLesson: { openedLesson = OpenedLesson(id: $0) }
                )
                .listRowInsets(EdgeInsets())
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)
            }
        case .notices:
            // Finished lessons the server permanently rejected. Hidden when none.
            DeadLetterNoticeSection(syncQueueStore: syncQueueStore)

            // Finished work still waiting to reach the server. Hidden when the queue is empty.
            PendingSyncSection(syncQueueStore: syncQueueStore, session: session, isConnected: networkMonitor.isConnected)
        }
    }

    /// The slim status row, and under it (from the streak pill) the zero-freezes line and the freeze shop.
    @ViewBuilder
    private var statusRows: some View {
        StatusHeaderView(progress: syncQueueStore.lastKnownProgress(),
            onStreakTap: {
                withAnimation(learnFoldAnimation(reduceMotion: reduceMotion)) { showingFreezeShop.toggle() }
            },
            freezeShopOpen: showingFreezeShop,
            freezeSaved: freezeSavedDay != nil,
            course: $activeCourse.course)
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)

        if showingFreezeShop, let progress = syncQueueStore.lastKnownProgress() {
            // No freezes: say how to earn the next one (shown when the streak pill is tapped).
            if progress.streakFreezes == 0 {
                Text(StreakFreezeCopy.zeroFreezesLine(streak: StatusHeaderView.shownStreak(progress)))
                    .dsText(.footnote)
                    .foregroundStyle(ds.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, AlphonsoDS.Space.gutter)
                    .listRowInsets(EdgeInsets())
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            }
            // Only the freeze count goes back into the shared cache: its XP is whichever course updated last.
            StreakFreezeRow(
                cachedFreezes: progress.streakFreezes, course: course, session: session,
                isOnline: networkMonitor.isConnected,
                onFreezesChanged: { freezes in
                    // Read the cache again now: the render-time copy may be older than a sync that landed since.
                    guard let latest = syncQueueStore.lastKnownProgress() else { return }
                    syncQueueStore.updateLastKnownProgress(StreakFreezeShop.cachedProgress(freezes: freezes, from: latest), synced: false)
                }
            )
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
        }
    }

    /// The Fix card's lessons (weak spots that are lessons): part of the review chip, once each.
    private var fixLessonIDs: [String] { LearnHeroCopy.fixLessonIDs(rehearsalHub.path?.path?.fix?.items ?? []) }

    /// The level the learner's own next lesson is in, when it is not the level on screen ("Back to your level").
    private var homeLevel: String? {
        guard let id = courseContinueLessonID,
              let unit = contentStore.bundle(for: course).units.first(where: { $0.lessons.contains { $0.id == id } }),
              unit.level != selectedLevel else { return nil }
        return unit.level
    }

    private func openReviewChip() {
        switch LearnHeroCopy.reviewTap(dueCount: dueReviewCount, fixLessonIDs: fixLessonIDs) {
        case .review: showingReview = true
        case .lesson(let id): openedLesson = OpenedLesson(id: id)
        case .nothing: break
        }
    }

    /// The Up next hero for the climb on screen.
    private func heroRow(_ climb: LearnMap.Climb) -> some View {
        LearnUpNextHero(
                    kicker: climb.next == nil
                        ? "Unit \(climb.strip.number) of \(climb.strip.count) \u{00B7} \(climb.strip.name)"
                        : LearnHeroCopy.kicker(unitNumber: climb.strip.number, unitTitle: climb.strip.name),
                    title: climb.next?.title ?? "You reached the top",
                    subtitle: climb.next?.coverage ?? "Every lesson in this level is done. Nice climbing!",
                    roomID: unitsForSelectedLevel.first(where: { $0.id == climb.unitID }).map { roomID(for: $0) } ?? LearnFold.roomArtFor(0),
                    dueCount: LearnHeroCopy.reviewTotal(dueCount: dueReviewCount, fixLessonIDs: fixLessonIDs),
                    finished: climb.next == nil,
                    backToLevel: homeLevel,
                    onBackToLevel: { if let level = homeLevel { setLevelByApp(level) } },
                    onStart: {
                        if let next = climb.next { openedLesson = OpenedLesson(id: next.lessonID) }
                    },
                    onReview: { openReviewChip() },
                    onPath: {
                        // No goal yet: straight to the planner (the road has nothing to show). With one: the road.
                        if railPath?.hasNoPath == true { showingPathBuild = true } else { openedPath = OpenedPath(route: .road) }
                    })
                    .modifier(LearnHeroCompressModifier(scroll: heroScroll))
                    .listRowInsets(EdgeInsets())
                    .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }

    /// Nothing else is up: a sheet over a sheet, a lesson or the planner would be swallowed or would interrupt.
    private var canPresentPathReady: Bool {
        onboardingSettled && !showingPlacementTest && !showingSettings && !showingReview && !showingPathBuild
            && openedLesson == nil && openedPath == nil && !showingPathReady
    }

    /// Changes whenever something that decides the one-time sheet changes, so it is tried again then.
    private var pathReadyKey: String {
        "\(onboardingSettled)-\(showingPlacementTest)-\(showingSettings)-\(showingReview)-\(showingPathBuild)-"
            + "\(openedLesson != nil)-\(openedPath != nil)-\(completedLessonIDs.isEmpty)-"
            + "\(rehearsalHub.path?.path?.goalIsSuggested == true)"
    }

    /// "Your path is ready" as a one-time sheet: when the goal is only a suggestion, the learner has finished a lesson and
    /// has not met the sheet for this course. It waits a moment after onboarding settles, goes up only with nothing else
    /// presented, is recorded as seen only when it really appears, and is put away if it never does.
    private var pathReadyCurrentOwner: String? {
        session.userID.map { "\($0)|\(course.translationCourseCode)" }
    }

    private func presentPathReadyIfNew() {
        pathReadyTask?.cancel()
        pathReadyTask = Task { @MainActor in
            try? await Task.sleep(for: .seconds(1.5))
            guard !Task.isCancelled, canPresentPathReady, let userID = session.userID, let hubPath = railPath,
                  hubPath.courseCode == course.translationCourseCode, let path = hubPath.path else { return }
            let seen = UserDefaults.standard.bool(forKey: PathReadySheet.seenKey(userID: userID, course: course.translationCourseCode))
            guard PathReadySheet.shouldShow(
                goalIsSuggested: path.goalIsSuggested, alreadySeen: seen, hasCompletedLesson: !completedLessonIDs.isEmpty) else { return }
            pathReadySnapshot = path
            pathReadyOwner = pathReadyCurrentOwner
            pathReadyAppeared = false
            showingPathReady = true
            // A sheet that is only slow to rise must not be taken down under the learner: look again a few times, and put
            // it away only when it has still not appeared after the whole wait (presentation provably failed).
            for _ in 0..<PathReadySheet.watchdogChecks {
                try? await Task.sleep(for: .seconds(PathReadySheet.watchdogCheckSeconds))
                if Task.isCancelled || pathReadyAppeared { return }
            }
            showingPathReady = false
        }
    }

    /// Recorded when the sheet is actually on screen, never before.
    private func markPathReadySeen() {
        guard let userID = session.userID else { return }
        UserDefaults.standard.set(true, forKey: PathReadySheet.seenKey(userID: userID, course: course.translationCourseCode))
    }

    var body: some View {
        NavigationStack {
            ScrollViewReader { _ in
            List {
                // Lessons first: the status row, the Up next hero, the climbing map, then only slim notices. The order
                // is LearnLayout in the Kit (tested: nothing sits between the hero and the map).
                let climb = climbMap
                ForEach(LearnLayout.top(hasClimb: climb != nil), id: \.self) { section in
                    topRow(section, climb: climb)
                }

                // Fallback for anyone RootView's post-sign-in placement
                // gate didn't reach (skipped it, or it fires for the
                // account's default course only) -- mirrors learn.tsx's
                // own persistent "Take the placement test" banner
                // exactly. See PlacementView.swift's doc comment.
                LearnUnitsHeader(
                    selectedLevel: $selectedLevel, done: levelDoneCount, total: levelLessonCount,
                    showsPlacement: LearnLayout.showsPlacementLink(
                        placementTaken: placementTaken, checking: isCheckingPlacement, onboardingSettled: onboardingSettled),
                    onPlacement: { showingPlacementTest = true })
                    .listRowInsets(EdgeInsets(top: 0, leading: 0, bottom: 8, trailing: 0))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                    .onChange(of: selectedLevel) { oldLevel, newLevel in
                        let ours = levelSetByApp
                        levelSetByApp = nil
                        if newLevel == ours { return }
                        saveLevel(newLevel, previous: oldLevel)
                    }

                if let levelSaveMessage {
                    Text(levelSaveMessage)
                        .dsText(.footnote)
                        .foregroundStyle(ds.wrongInk)
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                }

                // Filtered, not the whole bundle: showing every unit at
                // every level in one list is the regression the CEFR
                // bands exist to close. The placement banner above and
                // the band picker are complementary -- placement chooses
                // your level, the picker lets you move off it.
                // Round 6.1 (option A): finished units fold into one row per run, the current unit stays open,
                // and units ahead fold to their name. The rules are LearnFold in the Kit. Filtered by the selected
                // band as before: the placement banner chooses your level, the picker lets you move off it.
                ForEach(foldRows, id: \.key) { row in
                    switch row {
                    case .doneRun(let key, let unitIDs, let first, let last, let done, let total):
                        Section {
                            LearnFoldRow(
                                title: LearnFold.runLabel(first: first, last: last),
                                detail: "\(done) / \(total)",
                                isExpanded: expandedFolds.contains(key),
                                spokenDetail: "\(done) of \(total) lessons done"
                            ) { toggleFold(key) }
                            .foldRowStyle()
                            if expandedFolds.contains(key) {
                                ForEach(unitsForSelectedLevel.filter { unitIDs.contains($0.id) }) { unit in
                                    unitContent(unit)
                                }
                            }
                        }
                    case .unit(let key, let unitID, let state, _, _):
                        // The current unit is the map above (its lessons are the nodes); only the units ahead fold here.
                        // Without a climb (the timing table is missing) the current unit keeps its lesson rows.
                        if state != .current || climb == nil, let unit = unitsForSelectedLevel.first(where: { $0.id == unitID }) {
                            Section {
                                LearnFoldRow(
                                    title: "\(unit.eyebrow) · \(unit.title)",
                                    detail: "",
                                    isExpanded: expandedFolds.contains(key),
                                    spokenDetail: ""
                                ) { toggleFold(key) }
                                .foldRowStyle()
                                if expandedFolds.contains(key) {
                                    unitContent(unit)
                                }
                            }
                        }
                    }
                }
                if hiddenFoldRooms > 0 {
                    Button("Show all units in \(selectedLevel) (\(hiddenFoldRooms) more)") { showAllUnits = true }
                        .dsText(.footnote)
                        .foregroundStyle(ds.ink)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .listRowBackground(Color.clear)
                }
            }
            .scrollContentBackground(.hidden)
            .modifier(LearnHeroScrollReader(scroll: heroScroll))
            .onAppear { learnVisible = true }
            .onDisappear { learnVisible = false }
            // The freeze-saved notice is a toast over the top of the list, once per saved day.
            .overlay(alignment: .top) {
                if let savedDay = freezeSavedDay {
                    let progress = syncQueueStore.lastKnownProgress()
                    FreezeSavedToast(
                        message: StreakFreezeCopy.savedBody(
                            savedToday: savedDay == localDateString(Date()),
                            streak: StatusHeaderView.shownStreak(progress),
                            freezes: progress?.streakFreezes ?? 0),
                        onDismiss: { dismissFreezeSaved(savedDay) })
                        .transition(.move(edge: .top).combined(with: .opacity))
                        .task(id: savedDay) {
                            try? await Task.sleep(for: .seconds(6))
                            if !Task.isCancelled { dismissFreezeSaved(savedDay) }
                        }
                }
            }
            // Learn sits on the flat cream surface (the hero card brings its own room); no full-screen clip.
            .background(ds.surface)
            // Re-fetches on every course switch too, since CEFR level is
            // tracked per-language server-side (language_progress), not
            // once per account -- the level that was right for English
            // isn't necessarily right for French. Keyed by `course.code`
            // (a String) rather than `course` itself -- Course declares
            // only Sendable, not Equatable, which .task(id:) requires.
            // Also re-run when onboarding settles and when a placement test is finished: both can change the
            // saved level while this screen is already on screen, and it used to keep showing A1 until relaunch.
            .task(id: "\(course.code)-\(onboardingSettled)-\(placementTaken)") { await loadLevel() }
            // On every appearance of the tab, so a freeze a lesson just spent shows when the learner comes back.
            .task { await loadFreezeSaved() }
            .task(id: pathReadyKey) { presentPathReadyIfNew() }
            .task(id: "\(course.code)-\(onboardingSettled)") { await checkPlacement() }
            .fullScreenCover(isPresented: $showingPlacementTest) {
                PlacementView(contentStore: contentStore, session: session, course: course, onExit: {
                    // Walking away is not taking the test: the offer stays.
                    showingPlacementTest = false
                }) {
                    showingPlacementTest = false
                    placementTaken = true
                }
            }
            .navigationTitle("Learn with Alphonso")
            // Inline, so the hero starts right under the bar.
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showingSettings = true
                    } label: {
                        Image(systemName: "gearshape.fill")
                    }
                    .tint(ds.choice)
                    .accessibilityLabel("Settings")
                }
            }
            .navigationDestination(for: String.self) { lessonId in
                lessonDestination(lessonId)
            }
            .navigationDestination(item: $openedLesson) { opened in
                lessonDestination(opened.id)
            }
            .task(id: deepLink.pending) {
                if case .review? = deepLink.pending {
                    deepLink.pending = nil
                    showingReview = true
                    return
                }
                guard case let .lesson(id)? = deepLink.pending else { return }
                deepLink.pending = nil
                openedLesson = OpenedLesson(id: id)
            }
            .navigationDestination(for: PathRoute.self) { route in
                PathScreen(route: route, session: session, course: course) { lessonID in
                    openedLesson = OpenedLesson(id: lessonID)
                }
            }
            .navigationDestination(item: $openedPath) { opened in
                PathScreen(route: opened.route, session: session, course: course) { lessonID in
                    openedLesson = OpenedLesson(id: lessonID)
                }
            }
            .sheet(isPresented: $showingPathBuild, onDismiss: {
                // The goal may have been built, changed or removed: the hub reads the path again and re-plans the reminders.
                Task { await rehearsalHub.reload() }
            }) {
                PathBuildView(session: session, course: course) { lessonID in
                    openedLesson = OpenedLesson(id: lessonID)
                }
            }
            .sheet(isPresented: $showingPathReady, onDismiss: {
                pathReadyAppeared = false
                // The planner opens once this sheet has finished closing, so the second sheet is not lost to the first.
                if pathReadyWantsBuild {
                    pathReadyWantsBuild = false
                    showingPathBuild = true
                }
            }) {
                if let path = pathReadySnapshot, pathReadyOwner == pathReadyCurrentOwner {
                    PathReadySheetView(
                        onShown: {
                            pathReadyAppeared = true
                            markPathReadySeen()
                        },
                        path: path, session: session, course: course,
                        onSaved: { Task { await rehearsalHub.reload() } },
                        onChangeTarget: {
                            pathReadyWantsBuild = true
                            showingPathReady = false
                        },
                        onClose: { showingPathReady = false })
                }
            }
            .sheet(isPresented: $showingSettings) {
                SettingsView(session: session, syncQueueStore: syncQueueStore, notificationScheduler: notificationScheduler)
            }
            .sheet(isPresented: $showingReview) {
                ReviewQueueView(
                    contentStore: contentStore,
                    session: session,
                    notificationScheduler: notificationScheduler,
                    networkMonitor: networkMonitor,
                    syncQueueStore: syncQueueStore
                )
            }
            // No scroll to "continue" on first show: the status row and the hero are the top of the screen, and
            // Jump to current is the way down.
            }
        }
        .tint(ds.choice)
    }

    /// The lesson screen, shared by the list rows, the Up next card and the path map's current node.
    @ViewBuilder
    private func lessonDestination(_ lessonId: String) -> some View {
        if let found = contentStore.findLesson(id: lessonId, course: course) {
            LessonPlayerView(lesson: found.lesson, course: course, session: session, notificationScheduler: notificationScheduler, contentStore: contentStore, networkMonitor: networkMonitor, syncQueueStore: syncQueueStore, hectorAccess: hectorAccess)
                .podcastMiniBar(player: podcastPlayer, session: session, downloads: podcastDownloadManager, networkMonitor: networkMonitor)
        } else {
            Text("Lesson not found")
        }
    }

    /// Mirrors web's `learn.tsx` on load: reads the server's saved CEFR
    /// level for this course and lands there directly, rather than always
    /// opening on A1 -- "a way to land on your current level instead of
    /// scrolling" is the whole point of this fetch. Best-effort: a failed
    /// fetch or no saved level yet (never placed) just keeps the A1
    /// default, same posture as this file's other best-effort network calls.
    private func loadLevel() async {
        guard let accessToken = session.accessToken else { return }
        let client = ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: accessToken)
        // The course this fetch is for. A slow fetch landing after the learner
        // switched course must not apply (or, via saveLevel, persist) its level
        // to the wrong course.
        let fetchedCourseCode = course.code
        // A pick made while this read was out is newer than whatever it returns.
        let picksBefore = levelPickNumber
        // A failed read keeps what is known; only an answer (a level, or none saved) replaces it.
        var answered = false
        var fetchedLevel: String?
        do {
            fetchedLevel = try await client.fetchCefrLevel(course: fetchedCourseCode)
            answered = true
        } catch {}
        guard !Task.isCancelled, course.code == fetchedCourseCode else { return }
        if answered, levelPickNumber == picksBefore, levelSavingCourse != fetchedCourseCode {
            if let level = fetchedLevel, !level.isEmpty {
                savedLevels[fetchedCourseCode] = level
                if selectedLevel != level { setLevelByApp(level) }
            } else {
                savedLevels[fetchedCourseCode] = nil
            }
        }
        // Most-recent-first: element 0 is "the last lesson completed,"
        // which is exactly what continueLessonID needs to find where to
        // scroll to next.
        let ids = (try? await client.fetchCompletedLessonIds(course: fetchedCourseCode)) ?? []
        guard !Task.isCancelled, course.code == fetchedCourseCode else { return }
        completedLessonIDs = Set(ids)
        mostRecentlyCompletedLessonID = ids.first
    }

    /// The band switch is instant (web's `pick()`), but the save is not fire-and-forget: the saved level is what
    /// start-lesson-session opens lessons from, so a lost save would leave the map offering lessons the server
    /// refuses. It is retried (LevelSave), and if it still fails the picker goes back to the level the server holds,
    /// with a line saying so. A newer pick replaces one still saving.
    private func saveLevel(_ level: String, previous: String) {
        guard session.accessToken != nil else { return }
        let savingCourse = course.code
        if levelSavingCourse == savingCourse { levelSaveTask?.cancel() }
        levelPickNumber += 1
        let pick = levelPickNumber
        levelSavingCourse = savingCourse
        levelSaveMessage = nil
        levelSaveTask = Task {
            // The token is fetched inside the retried closure, so a token that expired mid-retry is refreshed.
            let saved = await LevelSave.run {
                guard let accessToken = await session.freshAccessToken() else { throw URLError(.userAuthenticationRequired) }
                let client = ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: accessToken)
                try await client.setCefrLevel(course: savingCourse, level: level)
            }
            // A save that landed is recorded per course even when a newer pick superseded it: the server holds it.
            if saved, pick != levelPickNumber { savedLevels[savingCourse] = level }
            // A newer pick took over (and cancelled this one if it was for the same course).
            guard pick == levelPickNumber else { return }
            levelSaveTask = nil
            levelSavingCourse = nil
            if saved { savedLevels[savingCourse] = level }
            guard course.code == savingCourse else { return }
            if saved {
                // Back on this course after leaving it mid-save: the load skipped the level, so show the saved one.
                if selectedLevel != level { setLevelByApp(level) }
            } else if selectedLevel == level {
                let back = savedLevels[savingCourse] ?? previous
                guard back != level else { return }
                setLevelByApp(back)
                levelSaveMessage = LevelSave.failedMessage
            }
        }
    }

    private func setLevelByApp(_ level: String) {
        levelSetByApp = level
        selectedLevel = level
    }

    /// Placement is per-course, so this re-runs when the course changes. A failed check leaves the banner
    /// hidden rather than showing it on a network hiccup.
    private func checkPlacement() async {
        let key = "\(course.code)-\(onboardingSettled)"
        if placementCheckedKey != key { isCheckingPlacement = true }
        guard let accessToken = await session.freshAccessToken() else {
            // No token: fail hidden, like a failed check.
            placementTaken = true
            isCheckingPlacement = false
            return
        }
        let client = ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: accessToken)
        let fetchedCourseCode = course.code
        let taken: Bool
        do {
            taken = try await client.fetchPlacementTakenAt(course: fetchedCourseCode) != nil
        } catch {
            taken = true
        }
        guard !Task.isCancelled, course.code == fetchedCourseCode else { return }
        placementTaken = taken
        placementCheckedKey = key
        isCheckingPlacement = false
    }
}

private extension Course {
    var code: String {
        switch self {
        case .english: return "en"
        case .french: return "fr"
        case .spanish: return "es"
        }
    }
}

/// The units header: the band's name and how far through it the learner is, with the level picker as a compact menu
/// (web: the select beside the same heading). A menu, not a row of capsules: five bands at once was the clutter.
private struct LearnUnitsHeader: View {
    @Environment(\.alphonsoDS) private var ds
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Binding var selectedLevel: String
    let done: Int
    let total: Int
    /// "Take placement" under the title, only while placement is still offered.
    let showsPlacement: Bool
    let onPlacement: () -> Void

    private var name: String {
        LessonBrowserView.levels.first { $0.id == selectedLevel }?.name ?? ""
    }

    private var percent: Int { total > 0 ? Int((Double(done) / Double(total) * 100).rounded()) : 0 }

    var body: some View {
        // At accessibility sizes the menu drops under the title, so neither is cut off.
        let layout = dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: AlphonsoSpacing.xs))
            : AnyLayout(HStackLayout(alignment: .center, spacing: AlphonsoSpacing.sm))
        VStack(alignment: .leading, spacing: 0) {
        layout {
            VStack(alignment: .leading, spacing: 2) {
                Text("Next units")
                    .dsText(.headline)
                    .foregroundStyle(ds.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text("\(selectedLevel) \u{00B7} \(name) \u{00B7} \(percent)% complete")
                    .dsText(.caption)
                    .monospacedDigit()
                    .foregroundStyle(ds.inkSoft)
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            Menu {
                Picker("Level", selection: $selectedLevel) {
                    ForEach(LessonBrowserView.levels, id: \.id) { level in
                        Text("\(level.id) \u{00B7} \(level.name)").tag(level.id)
                    }
                }
            } label: {
                HStack(spacing: AlphonsoSpacing.xs) {
                    Text(selectedLevel).dsText(.footnote)
                    Image(systemName: "chevron.down").font(.caption2.weight(.bold))
                }
                .foregroundStyle(ds.ink)
                .padding(.horizontal, AlphonsoSpacing.sm + 2)
                .frame(minHeight: AlphonsoSpacing.minTouchTarget)
                .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card.opacity(0.94)))
                .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 2))
            }
            .accessibilityLabel("Level: \(selectedLevel), \(name)")
            .accessibilityHint("Double tap to change level")
        }
            // The quiet placement link, only while placement is still offered. Its own element (never merged into the
            // heading above), so VoiceOver can act on it.
            if showsPlacement {
                Button(action: onPlacement) {
                    Text("Take placement \u{203A}")
                        .dsText(.footnote)
                        .foregroundStyle(ds.choice)
                        .frame(minHeight: AlphonsoSpacing.minTouchTarget, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Take the placement test")
                .accessibilityIdentifier("learnTakePlacement")
            }
        }
        .padding(.horizontal, AlphonsoSpacing.md)
    }
}

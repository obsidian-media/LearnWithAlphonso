import LearnWithAlphonsoKit
import SwiftUI

/// "Your rehearsal" and "Your journey" at the top of Practice (they used to be cards between the Learn hero and the
/// lessons; Learn is lessons-first now). One compact section: a rehearsal row (and the event-day warm-up when there is
/// one), the pinned rehearsal item and the "+N more" link, then the journey strip and card. Which rows show, and when, is
/// `PracticePlan` in the Kit: the same conditions Learn used. All the machinery moved here with them: the feature check,
/// the rehearsal state, the full-screen flow, the Pro sheet, the reminder feed and the tapped-reminder route, and the
/// journey read and its sheet. Nothing is drawn while Rehearsals are off and no journey is known.
///
/// The view is a plain VStack (never an empty container), so the tasks hanging off it always run.
struct PracticePlanSection: View {
    let session: Session
    let course: Course
    let entitlementStore: EntitlementStore
    let notificationScheduler: NotificationScheduler

    @Environment(\.alphonsoDS) private var ds
    @Environment(\.scenePhase) private var scenePhase
    /// A journey's "Open lesson" goes through the Learn tab, the same hand-off a path stop uses.
    @Environment(PathDeepLink.self) private var deepLink

    /// Rehearsals: off unless the server's app-config says so.
    @State private var rehearsalsOn = false
    @State private var rehearsalModel: RehearsalModel?
    @State private var rehearsalLaunch: RehearsalLaunch?
    @State private var showRehearsalPaywall = false
    @State private var rehearsalNotice: String?
    @State private var featureRetry = RehearsalFeatureRetry()
    /// The path, for the pinned rehearsal item and the rest day the reminder planner needs.
    @State private var railPath: PathModel?

    /// Journeys: gated on the learner's own features.journeys read (JourneyLearnModel); while that is unknown or off
    /// nothing is fetched or drawn.
    @State private var journeyModel = JourneyLearnModel()
    @State private var journeyRoute: JourneyLearnRoute?
    /// Offer keys the learner tapped "Not now" on in this visit (the stored dismissal is the long memory).
    @State private var journeyDismissedKeys: Set<String> = []

    private struct RehearsalLaunch: Identifiable {
        let id = UUID()
        let start: RehearsalStart
    }

    // MARK: What is shown

    private var heroItem: PathPinned? { rehearsalsOn ? railPath?.path?.heroPinned : nil }

    /// The rehearsal's item for today. On the event day the hero carries it, so it is not repeated.
    private var pinnedItem: PathPinned? {
        guard rehearsalsOn, let item = railPath?.path?.pinnedItem, !item.hero else { return nil }
        return item
    }

    /// "+1 more rehearsal" under the pinned item; "Your rehearsals (2)" when nothing is pinned.
    private var moreLinkText: String? {
        guard rehearsalsOn, let path = railPath?.path else { return nil }
        return path.pinnedItem != nil
            ? RehearsalLearnEntry.moreLink(count: path.moreRehearsals)
            : RehearsalLearnEntry.standaloneLink(count: path.moreRehearsals)
    }

    private var journeyCardShown: JourneyLearnCard? {
        guard let copy = JourneyCopy.bundled else { return nil }
        let card = JourneyLearnLogic.card(
            load: journeyModel.load, course: course.wireCode, userID: journeyModel.userID, copy: copy,
            store: UserDefaultsJourneyDismissalStore(), dismissedThisVisit: journeyDismissedKeys)
        return card == .none ? nil : card
    }

    private var journeyStripShown: JourneyStrip? {
        guard let copy = JourneyCopy.bundled else { return nil }
        return JourneyLearnLogic.strip(load: journeyModel.load, course: course.wireCode, copy: copy)
    }

    private var rows: [PracticePlanRow] {
        PracticePlan.rows(PracticePlan.Inputs(
            rehearsalsOn: rehearsalsOn, heroPinned: heroItem != nil, pinned: pinnedItem != nil,
            moreLink: moreLinkText != nil, journeyStrip: journeyStripShown != nil, journeyCard: journeyCardShown != nil))
    }

    // MARK: Body

    var body: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            let shown = rows
            if shown.contains(where: { $0 == .rehearsalHero || $0 == .rehearsalEntry || $0 == .rehearsalPinned || $0 == .rehearsalMore }) {
                Text("Your rehearsal").dsText(.overline).foregroundStyle(ds.actionText).accessibilityAddTraits(.isHeader)
            }
            ForEach(shown, id: \.self) { row in
                rowView(row)
            }
            if let rehearsalNotice {
                Text(rehearsalNotice).dsText(.footnote).foregroundStyle(ds.wrongInk)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .task { await checkRehearsalFeature() }
        // While the learner stays here: the same backoff, so a card that failed to appear shows up by itself.
        .task(id: rehearsalsOn) {
            while !rehearsalsOn {
                guard let wait = featureRetry.secondsUntilNextCheck(now: Date()) else { return }
                try? await Task.sleep(for: .seconds(max(1, wait)))
                if Task.isCancelled { return }
                await checkRehearsalFeature()
            }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                Task { await checkRehearsalFeature() }
                journeyModel.refreshInBackground(session: session, course: course)
            }
        }
        .task(id: "\(course.translationCourseCode)-\(rehearsalsOn)") {
            guard rehearsalsOn else { railPath = nil; return }
            let made = PathModel(session: session, courseCode: course.translationCourseCode)
            railPath = made
            await made.load()
        }
        // Journeys: the account's own switch first, then (only if on) the course's journey.
        .task(id: "\(course.wireCode)-\(session.userID ?? "")") {
            await journeyModel.refresh(session: session, course: course)
        }
        .task(id: "\(course.wireCode)-\(rehearsalsOn)") {
            // Another course (or the feature off) is NOT "no rehearsals": what the planner last knew of the old one
            // stops counting, and the reminders already pending stay until this course's state has loaded.
            notificationScheduler.forgetRehearsals()
            guard rehearsalsOn else { rehearsalModel = nil; return }
            let made = RehearsalModel(session: session, courseCode: course.wireCode)
            rehearsalModel = made
            await made.refresh()
            feedRehearsalReminders()
        }
        // Every change to the rehearsals and the path's rest day re-plan the reminder. A state that has not loaded feeds nothing.
        .onChange(of: rehearsalModel?.state) { _, _ in feedRehearsalReminders() }
        .onChange(of: railPath?.path?.restDay) { _, _ in feedRehearsalReminders() }
        .onChange(of: railPath?.hasNoPath) { _, _ in feedRehearsalReminders() }
        .onChange(of: railPath?.courseCode) { _, _ in feedRehearsalReminders() }
        // A tapped rehearsal reminder (PushTapRouter) opens its plan once the feature check and the state can answer.
        .task(id: rehearsalTapKey) { await consumeRehearsalTap() }
        .sheet(item: $journeyRoute, onDismiss: {
            Task { await journeyModel.refresh(session: session, course: course) }
        }, content: { route in
            JourneyLearnDestination(
                route: route, course: course, session: session, entitlementStore: entitlementStore,
                notificationScheduler: notificationScheduler,
                onOpenLesson: { id in
                    journeyRoute = nil
                    deepLink.open(.lesson(id))
                },
                onSomethingElse: {
                    journeyRoute = nil
                    Task { await openRehearsal(.list) }
                },
                onClose: { journeyRoute = nil })
        })
        .fullScreenCover(item: $rehearsalLaunch, onDismiss: {
            // The plan, the stage ticks and today's pinned item may all have changed.
            Task {
                await rehearsalModel?.refresh()
                await railPath?.load()
            }
        }, content: { launch in
            if let model = rehearsalModel {
                RehearsalFlowView(
                    model: model, course: course, session: session,
                    entitlementStore: entitlementStore, notificationScheduler: notificationScheduler,
                    start: launch.start,
                    onClose: { rehearsalLaunch = nil })
            }
        })
        .sheet(isPresented: $showRehearsalPaywall) {
            // Reached only with the free rehearsal finished and nothing going: say what the learner already did.
            RehearsalPaywallSheet(
                copy: RehearsalPaywallCopy.make(history: rehearsalModel?.state?.history ?? []),
                entitlementStore: entitlementStore,
                onClose: { showRehearsalPaywall = false })
        }
    }

    @ViewBuilder
    private func rowView(_ row: PracticePlanRow) -> some View {
        switch row {
        case .rehearsalHero:
            if let hero = heroItem {
                // The card brings its own gutter; this section already sits inside Practice's.
                RehearsalHeroCard(item: hero) { openPinned(hero) }
                    .padding(.horizontal, -AlphonsoDS.Space.gutter)
            }
        case .rehearsalEntry:
            RehearsalEntryRow(state: rehearsalModel?.state) { Task { await openRehearsal(.auto) } }
        case .rehearsalPinned:
            if let item = pinnedItem { RehearsalPinnedRow(item: item) { openPinned(item) } }
        case .rehearsalMore:
            if let text = moreLinkText {
                Button { Task { await openRehearsal(.list) } } label: {
                    Text(text).dsText(.footnote).foregroundStyle(ds.actionText)
                        .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(text)
            }
        case .journeyStrip:
            journeyStripRow
        case .journeyCard:
            journeyCardRow
        }
    }

    @ViewBuilder
    private var journeyStripRow: some View {
        if let strip = journeyStripShown {
            JourneySituationsStripView(strip: strip) { journeyRoute = JourneyLearnRoute(stepKey: $0) }
                .padding(.horizontal, -AlphonsoDS.Space.gutter)
        }
    }

    @ViewBuilder
    private var journeyCardRow: some View {
        if let card = journeyCardShown {
            JourneyLearnCardView(
                card: card,
                onOpen: { journeyRoute = JourneyLearnRoute(stepKey: $0) },
                onRetry: { Task { await journeyModel.refresh(session: session, course: course) } },
                onNotNow: { dismissJourneyOffer() })
                .padding(.horizontal, -AlphonsoDS.Space.gutter)
        }
    }

    // MARK: Rehearsal machinery (moved from the Learn tab, unchanged)

    /// Asks the server whether Rehearsals are on, when the retry policy says a look is due.
    private func checkRehearsalFeature() async {
        guard featureRetry.shouldCheck(now: Date()) else { return }
        featureRetry.begin(now: Date())
        let result = await RehearsalFeature.probe(baseURL: AppConfig.apiBaseURL)
        featureRetry.record(result, now: Date())
        // A failure to ask never turns an answered "on" back off.
        if result == .on { rehearsalsOn = true } else if result == .off { rehearsalsOn = false }
        // Off is an answer (the pending rehearsal reminders go); a failed ask tells the planner nothing.
        if result == .on { notificationScheduler.setRehearsalsFeature(on: true) }
        if result == .off { notificationScheduler.setRehearsalsFeature(on: false) }
    }

    /// Reads the state first, so the Pro sheet is decided on what the server says now: a learner who is not Pro with the
    /// free rehearsal used and nothing going meets the sheet; everyone else opens the flow (the server still decides).
    private func openRehearsal(_ start: RehearsalStart) async {
        guard let model = rehearsalModel else { return }
        rehearsalNotice = nil
        await model.refresh()
        guard let state = model.state else {
            rehearsalNotice = (model.error ?? .failed).userMessage
            return
        }
        // Pro comes from the app's one entitlement store (the one Hector and the paywall read). With none, it is unknown.
        let pro = RehearsalProStatus.resolve(
            hectorAvailable: state.hectorAvailable, storeIsPro: entitlementStore.isProIfKnown)
        switch RehearsalEntry.decide(state: state, pro: pro) {
        case .unavailable: rehearsalNotice = RehearsalError.retry.userMessage
        case .paywall: showRehearsalPaywall = true
        case .intake, .plan: rehearsalLaunch = RehearsalLaunch(start: start)
        }
    }

    /// Hands the loaded rehearsals and the path's rest day to the reminder planner, once BOTH are known for the course on
    /// screen. Nothing before that: the planner then keeps the reminders that are pending (bounded, see
    /// RehearsalReminderHold) instead of reading "none", so a reminder never lands on a rest day because the path had not
    /// loaded, and never uses the previous course's rest day after a course switch.
    private func feedRehearsalReminders() {
        guard rehearsalsOn, let model = rehearsalModel, model.courseCode == course.wireCode, let state = model.state,
              let path = railPath, path.courseCode == course.translationCourseCode else { return }
        let restDay: Int?
        switch path.phase {
        case .ready(let loaded): restDay = RehearsalReminderFeed.restDay(fromPath: loaded.restDayValue)
        case .none: restDay = nil  // loaded, and the learner has no plan: no rest day
        case .loading, .failed: return
        }
        notificationScheduler.updateRehearsals(state, restDay: restDay)
    }

    /// Changes whenever a pending rehearsal tap, the feature answer or the model's existence changes.
    private var rehearsalTapKey: String {
        "\(PushTapRouter.shared.pendingIfFresh?.id ?? "")-\(rehearsalsOn)-\(rehearsalModel != nil)"
    }

    /// A tapped reminder: that rehearsal's plan, or the list for a plain tap. Waits (the tap stays pending, and expires on
    /// its own) while Rehearsals are not known to be on; the flow resolves the id against the loaded state, so a
    /// rehearsal that is no longer active opens the list, never another plan.
    private func consumeRehearsalTap() async {
        let router = PushTapRouter.shared
        let start: RehearsalStart
        switch router.pendingIfFresh {
        case .rehearsal(let id)?: start = .plan(id: id)
        case .rehearsals?: start = .list
        default: return
        }
        guard rehearsalsOn, rehearsalModel != nil else { return }
        router.pending = nil
        await openRehearsal(start)
    }

    /// A pinned item opens its stage's call, or "How did it go?" for the follow-up.
    private func openPinned(_ item: PathPinned) {
        let start: RehearsalStart
        if item.isFollowUp {
            start = .outcome
        } else if let stage = item.rehearsalStage {
            start = .run(stage)
        } else {
            start = .auto
        }
        Task { await openRehearsal(start) }
    }

    private func dismissJourneyOffer() {
        let key = JourneyOfferDismissal.key(userID: journeyModel.userID ?? "unknown", course: course.wireCode)
        JourneyOfferDismissal.dismiss(key: key, store: UserDefaultsJourneyDismissalStore(), now: Date())
        journeyDismissedKeys.insert(key)
    }
}

/// The rehearsal row: "Rehearse / a real talk", or the rehearsal going with its date; a "2 going" chip for several.
private struct RehearsalEntryRow: View {
    let state: RehearsalState?
    let onOpen: () -> Void
    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        let card = RehearsalLearnEntry.card(state: state)
        let chip = RehearsalLearnEntry.chip(state: state)
        Button(action: onOpen) {
            HStack(spacing: AlphonsoDS.Space.s3) {
                Icon3DView(emoji: "\u{1F4AC}", size: AlphonsoDS.Space.s8)
                VStack(alignment: .leading, spacing: 0) {
                    Text(card.title).dsText(.headline).foregroundStyle(ds.ink)
                    Text(card.value).dsText(.caption).foregroundStyle(ds.inkSoft)
                }
                Spacer(minLength: 0)
                if let chip {
                    Text(chip).dsText(.caption).foregroundStyle(ds.onAction)
                        .padding(.horizontal, AlphonsoDS.Space.s2)
                        .background(Capsule().fill(ds.action))
                }
                Image(systemName: "chevron.right").font(.caption.weight(.bold)).foregroundStyle(ds.inkFaint)
                    .accessibilityHidden(true)
            }
            .padding(AlphonsoDS.Space.s3)
            .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card.opacity(0.94)))
            .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.edge, lineWidth: 2))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel([card.title, card.value, chip].compactMap { $0 }.joined(separator: ", "))
    }
}

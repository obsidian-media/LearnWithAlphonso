import LearnWithAlphonsoKit
import SwiftUI

/// "Your rehearsal" and "Your journey" at the top of Practice (they used to be cards between the Learn hero and the
/// lessons; Learn is lessons-first now). One compact section: a rehearsal row (and the event-day warm-up when there is
/// one), the pinned rehearsal item and the "+N more" link, then the journey strip and card. Which rows show, and when, is
/// `PracticePlan` in the Kit: the same conditions Learn used. All the machinery moved here with them: the feature check,
/// the rehearsal state, the full-screen flow, the Pro sheet, the reminder feed and the tapped-reminder route, and the
/// journey read and its sheet. Nothing is drawn while Rehearsals are off and no journey is known.
///
/// The view always has a (zero-height) child, so the tasks hanging off it run even while no row is shown. The feature
/// check, the rehearsal state, the path and the reminder feed live in RehearsalHub (owned by RootView), so they do not
/// depend on this tab being opened; opening a rehearsal and tapped-reminder routing stay here.
struct PracticePlanSection: View {
    let session: Session
    let course: Course
    let entitlementStore: EntitlementStore
    let notificationScheduler: NotificationScheduler
    let hub: RehearsalHub

    @Environment(\.alphonsoDS) private var ds
    @Environment(\.scenePhase) private var scenePhase
    /// A journey's "Open lesson" goes through the Learn tab, the same hand-off a path stop uses.
    @Environment(PathDeepLink.self) private var deepLink

    @State private var rehearsalLaunch: RehearsalLaunch?
    @State private var showRehearsalPaywall = false
    @State private var rehearsalNotice: String?

    /// Rehearsals are off unless the server's app-config says so; the state and the path are the hub's.
    private var rehearsalsOn: Bool { hub.rehearsalsOn }
    private var rehearsalModel: RehearsalModel? { hub.model }
    private var railPath: PathModel? { hub.path }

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
        ZStack(alignment: .topLeading) {
            // Never an empty container: modifiers on an empty stack may never fire.
            Color.clear.frame(height: 0).accessibilityHidden(true)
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
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { journeyModel.refreshInBackground(session: session, course: course) }
        }
        // Journeys: the account's own switch first, then (only if on) the course's journey.
        .task(id: "\(course.wireCode)-\(session.userID ?? "")") {
            await journeyModel.refresh(session: session, course: course)
        }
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
            Task { await hub.reload() }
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

import SwiftUI
import LearnWithAlphonsoKit

// Journeys on iPhone (Rehearsals v4, task C2): the journey home, the pick list, the date sheet, a step's preview and the
// Pro sheet, plus the "Your journey" part of the Rehearse list. Every decision lives in the Kit (JourneyScreens.swift,
// tested against the shared fixtures); this file lays it out with the existing design tokens and buttons. Every word
// comes from journey-copy.json through JourneyText. The tutors are always labelled AI. Nothing here animates, so
// Reduce Motion needs nothing; text scales with Dynamic Type and rows wrap rather than truncate.
//
// Three rules the shapes below keep (the standing SwiftUI lessons):
//  - Nothing is drawn, and nothing is fetched, unless app-config says journeys are on (the Kit model asks first).
//  - Sheets and covers are item-driven: what a presentation shows travels in its item, never in a `@State` it reads.
//  - A `.task` sits on a view that is always there (a zero-height anchor), never on a container that may be empty.
// Compiled by CI's ios-app-build; not run on a device by the change that added it.

// MARK: - The live model

extension JourneyModel {
    /// A model wired to this app's session and server. Reads nothing until `start()` has asked app-config.
    @MainActor
    static func live(session: Session, course: Course) -> JourneyModel {
        JourneyModel(
            course: course.wireCode,
            clientProvider: {
                guard let token = await session.freshAccessToken() else { return nil }
                return JourneyClient(
                    baseURL: AppConfig.apiBaseURL, accessToken: { token },
                    refreshAccessToken: { await session.freshAccessToken(forceRefresh: true) })
            },
            flagProbe: { await JourneyFeature.probe(baseURL: AppConfig.apiBaseURL) })
    }
}

/// What opens the journey screens: a step to pin (a KEY, never "the first one"), or none for the home.
struct JourneyLaunch: Identifiable {
    let id = UUID()
    let stepKey: String?
}

// MARK: - Small shared pieces

private struct JourneyCard<Content: View>: View {
    @ViewBuilder var content: Content
    @Environment(\.alphonsoDS) private var ds
    var body: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) { content }
            .padding(AlphonsoDS.Space.s3)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
            .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
    }
}

private struct JourneyHero<Content: View>: View {
    @ViewBuilder var content: Content
    @Environment(\.alphonsoDS) private var ds
    var body: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1) { content }
            .padding(AlphonsoDS.Space.s4)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.bubble, style: .continuous).fill(ds.hero))
            .accessibilityElement(children: .contain)
    }
}

/// A row that stacks at accessibility text sizes, so chips and labels never squeeze or truncate.
private struct JourneyAdaptiveRow<Content: View>: View {
    var spacing: CGFloat = AlphonsoDS.Space.s2
    @ViewBuilder var content: Content
    @Environment(\.dynamicTypeSize) private var size
    var body: some View {
        if size.isAccessibilitySize {
            VStack(alignment: .leading, spacing: spacing) { content }
        } else {
            HStack(spacing: spacing) { content }
        }
    }
}

private struct JourneyChip: View {
    let text: String
    var tint: Color
    var ink: Color
    var body: some View {
        Text(text).dsText(.caption).foregroundStyle(ink)
            .padding(.horizontal, 10).padding(.vertical, 3)
            .background(Capsule().fill(tint))
    }
}

private struct JourneyNotice: View {
    let text: String
    @Environment(\.alphonsoDS) private var ds
    var body: some View {
        Text(text).dsText(.footnote).foregroundStyle(ds.inkSoft)
            .padding(.horizontal, AlphonsoDS.Space.s3).padding(.vertical, AlphonsoDS.Space.s2)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.sunk))
    }
}

// MARK: - The Rehearse list: the journey part

/// The journey part of the Rehearse list. It reads nothing and draws nothing unless journeys are known to be on; then it
/// is a "Your journey" section (at most two steps and "See all steps"), or one offer row when there is no journey. A
/// failed read draws nothing here: the journey screen is where an error and its retry live.
struct JourneyListSlot: View {
    let session: Session
    let course: Course
    let entitlementStore: EntitlementStore?
    let notificationScheduler: NotificationScheduler
    let onOpenLesson: (String) -> Void
    let onSomethingElse: () -> Void

    @StateObject private var model: JourneyModel
    @State private var launch: JourneyLaunch?
    @Environment(\.alphonsoDS) private var ds

    init(
        session: Session, course: Course, entitlementStore: EntitlementStore?, notificationScheduler: NotificationScheduler,
        onOpenLesson: @escaping (String) -> Void, onSomethingElse: @escaping () -> Void
    ) {
        self.session = session
        self.course = course
        self.entitlementStore = entitlementStore
        self.notificationScheduler = notificationScheduler
        self.onOpenLesson = onOpenLesson
        self.onSomethingElse = onSomethingElse
        _model = StateObject(wrappedValue: JourneyModel.live(session: session, course: course))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            // Always there, so the `.task` fires even while the list below it is empty.
            Color.clear.frame(height: 0).accessibilityHidden(true)
                .task { await model.start() }
            switch model.listEntry {
            case .hidden:
                EmptyView()
            case .offer(let text):
                Button { launch = JourneyLaunch(stepKey: nil) } label: {
                    HStack {
                        Text(text).dsText(.headline).foregroundStyle(ds.actionText).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").foregroundStyle(ds.inkSoft).accessibilityHidden(true)
                    }
                    .padding(AlphonsoDS.Space.s3)
                    .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
                    .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(text)
            case .section(let heading, let rows, let seeAll):
                HStack(spacing: AlphonsoDS.Space.s2) {
                    Text(heading).dsText(.headline).foregroundStyle(ds.ink).accessibilityAddTraits(.isHeader)
                    AILabelView()
                }
                ForEach(rows) { row in
                    Button { launch = JourneyLaunch(stepKey: row.id) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(row.tag).dsText(.caption).foregroundStyle(ds.inkSoft)
                            Text(row.title).dsText(.headline).foregroundStyle(ds.ink)
                            Text(row.line).dsText(.footnote).foregroundStyle(ds.inkSoft)
                        }
                        .multilineTextAlignment(.leading)
                        .padding(AlphonsoDS.Space.s3)
                        .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
                        .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(row.spoken)
                }
                Button(seeAll) { launch = JourneyLaunch(stepKey: nil) }
                    .buttonStyle(.alphonsoSecondary)
            }
        }
        .sheet(item: $launch, onDismiss: { Task { await model.refresh() } }) { item in
            JourneyFlowView(
                model: model, course: course, session: session, entitlementStore: entitlementStore,
                notificationScheduler: notificationScheduler, pinnedStepKey: item.stepKey,
                onOpenLesson: { id in launch = nil; onOpenLesson(id) },
                onSomethingElse: { launch = nil; onSomethingElse() },
                onClose: { launch = nil })
        }
    }
}

// MARK: - The flow

/// Which sheet is open on the home. Item-driven: each case carries what its sheet shows.
private enum JourneySheet: Identifiable {
    case date(JourneyOut)
    case end
    case delete

    var id: String {
        switch self {
        case .date: return "date"
        case .end: return "end"
        case .delete: return "delete"
        }
    }
}

/// The journey screens: exactly one of a skeleton, an error with a retry, the sign-in line, the home, a note to switch
/// course, or the pick list (the Kit's `JourneyContent`). Presented as a sheet; the plan of a started step is a cover.
struct JourneyFlowView: View {
    @ObservedObject var model: JourneyModel
    let course: Course
    let session: Session
    let entitlementStore: EntitlementStore?
    let notificationScheduler: NotificationScheduler
    /// A step KEY to open on the home (from a row that was tapped); a key that is not in the journey opens the home only.
    let pinnedStepKey: String?
    let onOpenLesson: (String) -> Void
    let onSomethingElse: () -> Void
    let onClose: () -> Void

    @State private var sheet: JourneySheet?
    @Environment(\.alphonsoDS) private var ds
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        NavigationStack {
            ScrollView {
                content
                    .padding(.bottom, AlphonsoDS.Space.s6)
            }
            .background(ds.surface)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Close") { onClose() }.tint(ds.choice)
                }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
        .tint(ds.choice)
        .task {
            model.storeIsPro = entitlementStore?.isProIfKnown
            await model.start()
        }
        .onChange(of: entitlementStore?.isProIfKnown) { _, value in model.storeIsPro = value }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { Task { await model.refresh() } }
        }
        // Journeys went off while this was open: nothing is shown, so close.
        .onChange(of: model.content == .hidden) { _, hidden in
            if hidden { onClose() }
        }
        .sheet(item: $sheet) { item in sheetBody(item) }
        .sheet(item: paywallBinding) { reason in
            JourneyPaywallSheet(
                reason: reason, title: model.state?.journey?.title ?? "", entitlementStore: entitlementStore,
                onClose: { model.dismissPaywall() })
        }
        .fullScreenCover(item: openedBinding) { opened in
            JourneyStepPlanHost(
                opened: opened, course: course, session: session, entitlementStore: entitlementStore,
                notificationScheduler: notificationScheduler,
                onBack: { Task { await model.closeOpened() } })
        }
    }

    private var paywallBinding: Binding<JourneyPaywallReason?> {
        Binding(get: { model.paywall }, set: { if $0 == nil { model.dismissPaywall() } })
    }

    private var openedBinding: Binding<JourneyOpened?> {
        Binding(get: { model.opened }, set: { if $0 == nil { Task { await model.closeOpened() } } })
    }

    @ViewBuilder
    private var content: some View {
        switch model.content {
        case .hidden:
            Color.clear.frame(height: 1)
        case .loading:
            VStack(spacing: AlphonsoDS.Space.s3) {
                ForEach(0..<4, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous)
                        .fill(ds.sunk).frame(height: 72)
                }
            }
            .padding(AlphonsoDS.Space.gutter)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Loading")
        case .signIn:
            // The session is gone: say so. Not a retry (it would fail the same way) and never the pick list.
            Text(JourneyText.signIn).dsText(.footnote).foregroundStyle(ds.wrongInk)
                .padding(AlphonsoDS.Space.gutter)
                .accessibilityAddTraits(.updatesFrequently)
        case .error:
            // A failed read is an error with a retry. Never "no journey", never the pick list.
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
                Text(JourneyText.text(.errorLoad)).dsText(.footnote).foregroundStyle(ds.wrongInk)
                    .accessibilityAddTraits(.updatesFrequently)
                Button(JourneyText.text(.retry)) { Task { await model.refresh() } }
                    .buttonStyle(.alphonsoSecondary)
            }
            .padding(AlphonsoDS.Space.gutter)
            .accessibilityElement(children: .contain)
        case .home(let journey):
            JourneyHomeView(
                model: model, journey: journey, pinnedStepKey: pinnedStepKey,
                onChangeDate: { sheet = .date(journey) }, onEnd: { sheet = .end }, onDelete: { sheet = .delete },
                onOpenLesson: onOpenLesson)
        case .otherCourse(let other, _):
            Text(JourneyText.text(.cardOtherCourse, ["course": JourneyText.courseLabel(other)]))
                .dsText(.footnote).foregroundStyle(ds.ink)
                .padding(AlphonsoDS.Space.gutter)
        case .nothingAvailable:
            Text(JourneyText.text(.errorUnknownTemplate)).dsText(.footnote).foregroundStyle(ds.ink)
                .padding(AlphonsoDS.Space.gutter)
        case .pick(let offers):
            JourneyPickView(model: model, offers: offers, onSomethingElse: onSomethingElse)
        }
    }

    @ViewBuilder
    private func sheetBody(_ item: JourneySheet) -> some View {
        switch item {
        case .date(let journey):
            JourneyDateSheet(
                title: JourneyText.text(.dateChangeJourney), dateLabel: journey.dateLabel, today: journey.today,
                initialDate: journey.anchorDate, compressed: journey.compressed,
                submitLabel: JourneyText.text(.dateChange),
                onSubmit: { date in
                    let failure = await model.setDate(date)
                    if failure == nil { sheet = nil }
                    return failure
                },
                onClose: { sheet = nil })
        case .end:
            JourneyConfirmSheet(
                title: JourneyText.text(.endAction), message: JourneyText.text(.endConfirm),
                confirmLabel: JourneyText.text(.endAndStart),
                onConfirm: {
                    let failure = await model.end()
                    if failure == nil { sheet = nil }
                    return failure
                },
                onClose: { sheet = nil })
        case .delete:
            JourneyConfirmSheet(
                title: JourneyText.text(.deleteAction), message: nil,
                confirmLabel: JourneyText.text(.deleteAction),
                onConfirm: {
                    let failure = await model.deleteJourney()
                    if failure == nil { sheet = nil }
                    return failure
                },
                onClose: { sheet = nil })
        }
    }
}

// MARK: - A started step: its plan

/// The plan of a journey step: the Rehearsals plan screen for THAT rehearsal id, read with `?v=4` so the step is in the
/// state, with the journey banner on top. If the rehearsal is gone it goes back to the journey, never to another plan.
private struct JourneyStepPlanHost: View {
    let opened: JourneyOpened
    let course: Course
    let session: Session
    let entitlementStore: EntitlementStore?
    let notificationScheduler: NotificationScheduler
    let onBack: () -> Void

    @State private var rehearsalModel: RehearsalModel

    init(
        opened: JourneyOpened, course: Course, session: Session, entitlementStore: EntitlementStore?,
        notificationScheduler: NotificationScheduler, onBack: @escaping () -> Void
    ) {
        self.opened = opened
        self.course = course
        self.session = session
        self.entitlementStore = entitlementStore
        self.notificationScheduler = notificationScheduler
        self.onBack = onBack
        _rehearsalModel = State(initialValue: RehearsalModel(session: session, courseCode: course.wireCode, journeyAware: true))
    }

    var body: some View {
        RehearsalFlowView(
            model: rehearsalModel, course: course, session: session, entitlementStore: entitlementStore,
            notificationScheduler: notificationScheduler, start: .plan(id: opened.rehearsalId),
            onClose: onBack, journeyReturn: onBack)
    }
}

// MARK: - The home

private struct JourneyHomeView: View {
    @ObservedObject var model: JourneyModel
    let journey: JourneyOut
    let onChangeDate: () -> Void
    let onEnd: () -> Void
    let onDelete: () -> Void
    let onOpenLesson: (String) -> Void

    /// The step whose panel is open. Starts at the pinned KEY when the journey has it; a key that is not there opens
    /// the home and nothing else.
    @State private var selected: String?
    @Environment(\.alphonsoDS) private var ds

    init(
        model: JourneyModel, journey: JourneyOut, pinnedStepKey: String?, onChangeDate: @escaping () -> Void,
        onEnd: @escaping () -> Void, onDelete: @escaping () -> Void, onOpenLesson: @escaping (String) -> Void
    ) {
        self.model = model
        self.journey = journey
        self.onChangeDate = onChangeDate
        self.onEnd = onEnd
        self.onDelete = onDelete
        self.onOpenLesson = onOpenLesson
        let pinned = pinnedStepKey.flatMap { journey.step(key: $0) }?.key
        _selected = State(initialValue: pinned)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
            header
            if let note = model.note {
                Text(note).dsText(.footnote).foregroundStyle(ds.wrongInk).accessibilityAddTraits(.updatesFrequently)
            }
            nextToday
            progressCard
            stepsSection
            Text(JourneyText.text(.homeNoAdvice)).dsText(.footnote).foregroundStyle(ds.inkSoft)
            Text(JourneyText.text(.homeFooterNoScores)).dsText(.footnote).foregroundStyle(ds.inkSoft)
            Divider()
            Button(JourneyText.text(.endAction)) { onEnd() }
                .dsText(.footnote).foregroundStyle(ds.actionText)
                .frame(minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
            Button(JourneyText.text(.deleteAction)) { onDelete() }
                .dsText(.footnote).foregroundStyle(ds.actionText)
                .frame(minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
        }
        .padding(AlphonsoDS.Space.gutter)
    }

    // MARK: Header

    private var header: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            Text(journey.title).dsText(.title).foregroundStyle(ds.ink).accessibilityAddTraits(.isHeader)
            JourneyAdaptiveRow {
                if let variety = JourneyText.varietyLabel(journey.variety) {
                    JourneyChip(text: variety, tint: ds.choiceTint, ink: ds.choice)
                }
                AILabelView()
                Text(JourneyText.text(.aiLabel)).dsText(.caption).foregroundStyle(ds.inkSoft)
            }
            Text(JourneyHeader.dateLine(journey: journey)).dsText(.footnote).foregroundStyle(ds.inkSoft)
            Button(JourneyHeader.dateButton(journey: journey)) { onChangeDate() }
                .buttonStyle(.alphonsoSecondary)
            if journey.compressed { JourneyNotice(text: JourneyText.text(.dateCompressed)) }
        }
    }

    // MARK: Next today

    @ViewBuilder
    private var nextToday: some View {
        switch JourneyNextToday.make(journey: journey) {
        case .nothing:
            EmptyView()
        case .complete(let title, let line):
            JourneyHero {
                Text(title).dsText(.title).foregroundStyle(ds.onHero).accessibilityAddTraits(.isHeader)
                Text(line).dsText(.footnote).foregroundStyle(ds.onHeroSoft)
            }
        case .notDue(let title, let line, let step):
            JourneyHero {
                Text(title).dsText(.title).foregroundStyle(ds.onHero).accessibilityAddTraits(.isHeader)
                Text(line).dsText(.footnote).foregroundStyle(ds.onHeroSoft)
                actionButton(step, early: true, primary: true).padding(.top, AlphonsoDS.Space.s2)
            }
        case .due(let kicker, let title, let line, let step):
            JourneyHero {
                Text(kicker).dsText(.overline).foregroundStyle(ds.onHeroKick)
                Text(title).dsText(.title).foregroundStyle(ds.onHero).accessibilityAddTraits(.isHeader)
                Text(line).dsText(.footnote).foregroundStyle(ds.onHeroSoft)
                AILabelView()
                actionButton(step, early: nil, primary: true).padding(.top, AlphonsoDS.Space.s2)
            }
        }
    }

    // MARK: Progress

    private var progressCard: some View {
        let words = JourneyHeader.progress(journey: journey)
        return JourneyCard {
            HStack(spacing: 4) {
                ForEach(journey.steps) { step in
                    Capsule()
                        .fill(step.status == .done ? ds.right : (step.stagesDone > 0 || (step.lessons?.done ?? 0) > 0 ? ds.action : ds.line))
                        .frame(height: 8)
                        .frame(maxWidth: .infinity)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(words)
            Text(words).dsText(.footnote).foregroundStyle(ds.ink)
        }
    }

    // MARK: Steps

    private var stepsSection: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            Text(JourneyText.text(.homeStepsHeading)).dsText(.headline).foregroundStyle(ds.ink)
                .accessibilityAddTraits(.isHeader)
            ForEach(journey.steps) { step in stepRow(step) }
        }
        .accessibilityElement(children: .contain)
    }

    private func stepRow(_ step: JourneyStepOut) -> some View {
        let row = JourneyStepRowModel.make(step: step, pro: model.pro)
        let open = selected == step.key
        return VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            Button { selected = open ? nil : step.key } label: {
                HStack(alignment: .top, spacing: AlphonsoDS.Space.s3) {
                    ZStack {
                        Circle().fill(row.isDone ? ds.rightTint : (row.isCurrent ? ds.choiceTint : ds.sunk)).frame(width: 32, height: 32)
                        if row.isDone {
                            Image(systemName: "checkmark").foregroundStyle(ds.rightInk)
                        } else {
                            Text("\(row.position)").dsText(.footnote).foregroundStyle(row.isCurrent ? ds.choice : ds.inkSoft)
                        }
                    }
                    .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(row.title).dsText(.headline).foregroundStyle(ds.ink)
                        Text(row.statusLine).dsText(.caption).foregroundStyle(row.isDone ? ds.rightInk : ds.inkSoft)
                        if let real = row.realThingLine {
                            Text(real).dsText(.caption).foregroundStyle(ds.inkSoft)
                        }
                        JourneyAdaptiveRow(spacing: 6) {
                            JourneyChip(text: row.tag, tint: ds.choiceTint, ink: ds.choice)
                            if let chip = row.chip {
                                // Pro / Free, only when the server said the learner is not Pro (never while unknown).
                                let locked = JourneyAccess.resolve(pro: model.pro, step: step) == .locked
                                JourneyChip(
                                    text: chip, tint: locked ? ds.actionTint : ds.rightTint,
                                    ink: locked ? ds.actionText : ds.rightInk)
                            }
                        }
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                }
                .padding(AlphonsoDS.Space.s3)
                .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
                .overlay(
                    RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous)
                        .strokeBorder(open || row.isCurrent ? ds.choice : ds.line, lineWidth: open || row.isCurrent ? 2 : 1))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(row.spoken)
            .accessibilityAddTraits(open ? [.isButton, .isSelected] : [.isButton])
            if open { stepPanel(step) }
        }
    }

    /// What a tapped step shows: its preview when it has not started, the lessons when it is a lesson, and the one thing
    /// it offers, with "I don't need this" (or its undo).
    private func stepPanel(_ step: JourneyStepOut) -> some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            if let detail = JourneyStepDetail.make(step: step), step.rehearsalId == nil {
                Text(detail.note).dsText(.footnote).foregroundStyle(ds.ink)
                if !detail.talkingTo.isEmpty {
                    Text(detail.talkingTo).dsText(.headline).foregroundStyle(ds.ink)
                }
                ForEach(Array(detail.goals.enumerated()), id: \.offset) { index, goal in
                    Text("\(index + 1). \(goal)").dsText(.footnote).foregroundStyle(ds.inkSoft)
                }
                ForEach(Array(detail.phrases.prefix(3).enumerated()), id: \.offset) { _, phrase in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(phrase.text).dsText(.headline).foregroundStyle(ds.ink)
                        Text(phrase.meaning).dsText(.caption).foregroundStyle(ds.inkSoft)
                    }
                    .accessibilityElement(children: .combine)
                }
                if let variety = JourneyText.varietyLabel(journey.variety) {
                    Text(JourneyText.text(.pickVarietyLine, ["variety": variety]))
                        .dsText(.caption).foregroundStyle(ds.inkSoft)
                }
            }
            if step.kind == "lesson", step.status != .done, step.status != .skipped {
                Text(JourneyText.text(.stepLessonsHeading)).dsText(.headline).foregroundStyle(ds.ink)
                Text(JourneyText.text(.stepLessonsProgress, ["n": String(step.lessons?.done ?? 0)]))
                    .dsText(.footnote).foregroundStyle(ds.inkSoft)
            }
            if step.rehearsalId == nil, step.kind != "lesson", step.status != .done, step.status != .skipped {
                AILabelView()
            }
            actionButton(step, early: nil, primary: false)
            if step.status != .done {
                Button(JourneyText.text(step.status == .skipped ? .stepUndo : .stepSkip)) {
                    Task { await model.setSkipped(step.status != .skipped, stepKey: step.key) }
                }
                .dsText(.footnote).foregroundStyle(ds.actionText)
                .frame(minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
                .disabled(model.busy)
            }
        }
        .padding(.leading, AlphonsoDS.Space.s1)
    }

    // MARK: The one thing a step offers

    @ViewBuilder
    private func actionButton(_ step: JourneyStepOut, early: Bool?, primary: Bool) -> some View {
        let action = JourneyStepAction.make(step: step, early: early)
        if let label = action.label {
            if primary {
                Button(label) { run(action, step) }.buttonStyle(.alphonsoPrimary).disabled(model.busy)
            } else {
                Button(label) { run(action, step) }.buttonStyle(.alphonsoSecondary).disabled(model.busy)
            }
        }
    }

    /// Start is never withheld by the phone's own read of Pro: the request goes, and the server answers 200 or 402.
    private func run(_ action: JourneyStepAction, _ step: JourneyStepOut) {
        switch action {
        case .none:
            break
        case .openLesson(let lessonId):
            onOpenLesson(lessonId)
        case .continueRehearsal, .start:
            Task { await model.openStep(key: step.key) }
        }
    }
}

// MARK: - Pick

private struct JourneyPickView: View {
    @ObservedObject var model: JourneyModel
    let offers: [JourneyOffer]
    let onSomethingElse: () -> Void

    @State private var picked: JourneyOffer?
    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
            JourneyHero {
                Text(JourneyText.text(.pickTitle)).dsText(.title).foregroundStyle(ds.onHero).accessibilityAddTraits(.isHeader)
                Text(JourneyText.text(.pickBlurb)).dsText(.footnote).foregroundStyle(ds.onHeroSoft)
                JourneyAdaptiveRow {
                    AILabelView()
                    Text(JourneyText.text(.aiLabel)).dsText(.caption).foregroundStyle(ds.onHeroSoft)
                }
            }
            ForEach(offers) { offer in
                Button { picked = offer } label: {
                    VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1) {
                        Text(offer.title).dsText(.headline).foregroundStyle(ds.ink)
                        Text(offer.blurb).dsText(.footnote).foregroundStyle(ds.inkSoft)
                        JourneyAdaptiveRow(spacing: 6) {
                            JourneyChip(
                                text: JourneyText.text(.pickStepsCount, ["n": String(offer.steps)]),
                                tint: ds.choiceTint, ink: ds.choice)
                            if let variety = JourneyText.varietyLabel(offer.variety) {
                                JourneyChip(
                                    text: JourneyText.text(.pickVarietyLine, ["variety": variety]),
                                    tint: ds.choiceTint, ink: ds.choice)
                            }
                        }
                    }
                    .multilineTextAlignment(.leading)
                    .padding(AlphonsoDS.Space.s3)
                    .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
                    .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .combine)
            }
            Button { onSomethingElse() } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(JourneyText.text(.pickSomethingElse)).dsText(.headline).foregroundStyle(ds.actionText)
                    Text(JourneyText.text(.pickSomethingElseHint)).dsText(.footnote).foregroundStyle(ds.inkSoft)
                }
                .multilineTextAlignment(.leading)
                .padding(AlphonsoDS.Space.s3)
                .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
                .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .combine)
            // The free-step line shows only when the learner is KNOWN not to be Pro: unknown is never free.
            if model.pro == false, offers.contains(where: { $0.firstStepFree == true }) {
                Text(JourneyText.text(.pickFreeLine)).dsText(.footnote).foregroundStyle(ds.inkSoft)
            }
            Text(JourneyText.text(.homeNoAdvice)).dsText(.footnote).foregroundStyle(ds.inkSoft)
        }
        .padding(AlphonsoDS.Space.gutter)
        .sheet(item: $picked) { offer in
            JourneyDateSheet(
                title: offer.title, dateLabel: offer.dateLabel, today: RehearsalDates.string(from: Date()),
                initialDate: nil, compressed: false, submitLabel: JourneyText.text(.datePlanButton),
                onSubmit: { date in
                    let failure = await model.startJourney(templateId: offer.id, anchorDate: date)
                    if failure == nil { picked = nil }
                    return failure
                },
                onClose: { picked = nil })
        }
    }
}

// MARK: - The date sheet

/// "When is the real thing?" One sheet starts a journey and changes its date. `today` is the learner's today (the
/// journey's own, once one exists), and every "N days from now" starts there, never at the phone's clock.
struct JourneyDateSheet: View {
    let title: String
    let dateLabel: String
    let compressed: Bool
    let submitLabel: String
    /// Answers the words to show when it did not work, or nil once it did.
    let onSubmit: (String?) async -> String?
    let onClose: () -> Void

    @State private var entry: JourneyDateEntry
    @State private var pickedDate: Date
    @State private var busy = false
    @State private var error: String?
    private let range: ClosedRange<Date>
    @Environment(\.alphonsoDS) private var ds

    init(
        title: String, dateLabel: String, today: String, initialDate: String?, compressed: Bool, submitLabel: String,
        onSubmit: @escaping (String?) async -> String?, onClose: @escaping () -> Void
    ) {
        self.title = title
        self.dateLabel = dateLabel
        self.compressed = compressed
        self.submitLabel = submitLabel
        self.onSubmit = onSubmit
        self.onClose = onClose
        let low = RehearsalDates.noon(of: today) ?? Date()
        let high = max(RehearsalDates.noon(of: JourneyDates.addDays(today, JourneyDates.maxDays) ?? today) ?? low, low)
        range = low...high
        let start = initialDate ?? today
        _entry = State(initialValue: JourneyDateEntry(today: today, initialDate: start))
        _pickedDate = State(initialValue: RehearsalDates.noon(of: start) ?? low)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
                Text(title).dsText(.title).foregroundStyle(ds.ink).accessibilityAddTraits(.isHeader)
                Text(JourneyText.text(.dateIntro)).dsText(.footnote).foregroundStyle(ds.inkSoft)
                JourneyAdaptiveRow(spacing: AlphonsoDS.Space.s2) {
                    segment(JourneyText.text(.dateHave), hasDate: true)
                    segment(JourneyText.text(.dateNotSure), hasDate: false)
                }
                .accessibilityElement(children: .contain)
                if entry.hasDate {
                    Text(dateLabel).dsText(.headline).foregroundStyle(ds.ink)
                    DatePicker(dateLabel, selection: dateBinding, in: range, displayedComponents: .date)
                        .datePickerStyle(.graphical)
                        .labelsHidden()
                        .tint(ds.action)
                    if let line = entry.daysLine {
                        Text(line).dsText(.footnote).foregroundStyle(entry.passed ? ds.wrongInk : ds.inkSoft)
                    }
                    if compressed { JourneyNotice(text: JourneyText.text(.dateCompressed)) }
                } else {
                    JourneyNotice(text: JourneyText.text(.dateNotSureNote))
                }
                if let error {
                    Text(error).dsText(.footnote).foregroundStyle(ds.wrongInk).accessibilityAddTraits(.updatesFrequently)
                }
                Button(submitLabel) { Task { await submit() } }
                    .buttonStyle(.alphonsoPrimary(fullWidth: true))
                    .disabled(busy || !entry.usable)
                Button(JourneyText.text(.pickNotNow)) { onClose() }
                    .buttonStyle(.alphonsoSecondary(fullWidth: true))
                Text(JourneyText.text(.dateChangeLater)).dsText(.caption).foregroundStyle(ds.inkSoft)
            }
            .padding(AlphonsoDS.Space.gutter)
        }
        .background(ds.surface)
    }

    private var dateBinding: Binding<Date> {
        Binding(
            get: { pickedDate },
            set: { new in
                pickedDate = new
                entry.date = RehearsalDates.string(from: new)
                error = nil
            })
    }

    private func segment(_ label: String, hasDate: Bool) -> some View {
        let on = entry.hasDate == hasDate
        return Button {
            entry.hasDate = hasDate
            error = nil
        } label: {
            Text(label).dsText(.footnote).foregroundStyle(on ? ds.choice : ds.inkSoft)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch)
                .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(on ? ds.card : ds.sunk))
                .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(on ? ds.choice : ds.line, lineWidth: on ? 2 : 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : [.isButton])
    }

    private func submit() async {
        guard !busy, entry.usable else { return }
        busy = true
        error = nil
        let failure = await onSubmit(entry.anchorDate)
        busy = false
        if let failure { error = failure }
    }
}

// MARK: - Confirm and Pro sheets

/// A plain confirm for the two things that end a journey.
struct JourneyConfirmSheet: View {
    let title: String
    let message: String?
    let confirmLabel: String
    let onConfirm: () async -> String?
    let onClose: () -> Void

    @State private var busy = false
    @State private var error: String?
    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
                Text(title).dsText(.title).foregroundStyle(ds.ink).accessibilityAddTraits(.isHeader)
                if let message { Text(message).dsText(.footnote).foregroundStyle(ds.inkSoft) }
                if let error {
                    Text(error).dsText(.footnote).foregroundStyle(ds.wrongInk).accessibilityAddTraits(.updatesFrequently)
                }
                Button(confirmLabel) {
                    Task {
                        guard !busy else { return }
                        busy = true
                        error = nil
                        let failure = await onConfirm()
                        busy = false
                        if let failure { error = failure }
                    }
                }
                .buttonStyle(.alphonsoPrimary(fullWidth: true))
                .disabled(busy)
                Button(JourneyText.text(.pickNotNow)) { onClose() }
                    .buttonStyle(.alphonsoSecondary(fullWidth: true))
            }
            .padding(AlphonsoDS.Space.gutter)
        }
        .background(ds.surface)
    }
}

/// The sheet in front of a journey step the learner may not start. It opens ONLY because the server answered 402, never
/// from the phone's own read of Pro, which can be unknown. "See Pro" opens the existing Pro paywall. No countdown, no
/// "limited": the first step stays theirs.
struct JourneyPaywallSheet: View {
    let reason: JourneyPaywallReason
    /// The journey's title, named in "The rest of {title} is part of Pro".
    let title: String
    let entitlementStore: EntitlementStore?
    let onClose: () -> Void

    @State private var showingPro = false
    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        if showingPro, let entitlementStore {
            PaywallView(entitlementStore: entitlementStore, source: .rehearsalEntry, onClose: { onClose() })
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
                    Text(reason == .journeyPro
                         ? JourneyText.text(.paywallJourneyProTitle, ["title": title])
                         : JourneyText.text(.paywallJourneyFreeUsedTitle))
                        .dsText(.title).foregroundStyle(ds.ink).accessibilityAddTraits(.isHeader)
                    if reason == .journeyPro {
                        ForEach(
                            [JourneyText.text(.paywallJourneyProBullet1), JourneyText.text(.paywallJourneyProBullet2),
                             JourneyText.text(.paywallJourneyProBullet3)], id: \.self
                        ) { bullet in
                            HStack(alignment: .firstTextBaseline, spacing: AlphonsoDS.Space.s2) {
                                Text("\u{2022}").accessibilityHidden(true)
                                Text(bullet)
                            }
                            .dsText(.footnote).foregroundStyle(ds.ink)
                        }
                    }
                    if entitlementStore != nil {
                        Button(JourneyText.text(.paywallSeePro)) { showingPro = true }
                            .buttonStyle(.alphonsoPrimary(fullWidth: true))
                    }
                    Button(JourneyText.text(.pickNotNow)) { onClose() }
                        .buttonStyle(.alphonsoSecondary(fullWidth: true))
                }
                .padding(AlphonsoDS.Space.gutter)
            }
            .background(ds.surface)
        }
    }
}

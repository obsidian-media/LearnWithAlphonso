import SwiftUI
import LearnWithAlphonsoKit

// Journeys on Learn: the "Your journey" card, the "My situations" strip and the "Helps with" chip. Every decision is in
// the Kit (JourneyLearn.swift); this file reads the learner's journey for the course on screen and draws the answers.
// See that file for the live-safety rules: nothing is fetched or shown unless the learner's own features.journeys read
// is known to be true.

/// The learner's journey state for the course on Learn, read only while the per-account switch is known on.
@MainActor
@Observable
final class JourneyLearnModel {
    /// nil while the first read for this account and course is in flight; the previous answer for the same course is
    /// kept during a refresh, so nothing flickers.
    private(set) var load: JourneyLearnLoad?
    private(set) var userID: String?

    private var flag: RehearsalFeature.Probe = .unknown
    private var retry = RehearsalFeatureRetry()
    /// The course the latest request asked for. An older request that finishes its flag look later reads the journey for
    /// THIS course, so the newest course always gets its read even when the older call owned the single flag look.
    private var wantedCourse: String?
    private var generation = 0
    private var foreground: Task<Void, Never>?
    /// A newer request found the one flag look already in flight and left it to finish; if that look is cut short, the
    /// newest course is read by a fresh call, so it never goes without.
    private var rerunWanted = false

    /// A foreground refresh that replaces any earlier one still running.
    func refreshInBackground(session: Session, course: Course) {
        foreground?.cancel()
        foreground = Task { await refresh(session: session, course: course) }
    }

    /// Reads the switch (when its retry policy says a look is due) and then, only when it is on, the journey. Safe to call
    /// on every appearance, foreground and course change.
    func refresh(session: Session, course: Course) async {
        guard let user = session.userID else { return }
        if user != userID {
            userID = user
            flag = .unknown
            retry = RehearsalFeatureRetry()
            load = nil
            wantedCourse = nil
        }
        if wantedCourse != course.wireCode {
            // Another course is not "no journey": drop what belonged to the old one.
            load = nil
            wantedCourse = course.wireCode
        }
        // The account's last answer, shared with the Rehearse screens (kept ten minutes; a failed ask thirty seconds).
        if flag != .on, JourneyFlagCache.shared.get(key: user, now: Date()) == .on { flag = .on }
        if flag != .on {
            guard retry.shouldCheck(now: Date()) else { rerunWanted = true; return }
            retry.begin(now: Date())
            let result = await JourneysFeature.probe(
                baseURL: AppConfig.apiBaseURL, accessToken: { await session.freshAccessToken() })
            retry.record(result, now: Date())
            if result == .cancelled || Task.isCancelled {
                if rerunWanted, let wanted = wantedCourse.flatMap(Course.init(wireCode:)) {
                    rerunWanted = false
                    Task { await refresh(session: session, course: wanted) }
                }
                return
            }
            rerunWanted = false
            guard user == session.userID else { return }
            JourneyFlagCache.shared.set(JourneyFlag(result), key: user, now: Date())
            // A failure to ask never turns an answered "on" back off, and an unknown or off answer shows nothing.
            if result == .on { flag = .on } else { flag = result }
        }
        // The course wanted NOW, not the one this call started with.
        guard let code = wantedCourse else { return }
        generation += 1
        let mine = generation
        let result = await JourneyLearnLoader.load(flag: flag, course: code) { code in
            guard let token = await session.freshAccessToken() else { return .failure(.failed) }
            let client = JourneyClient(
                baseURL: AppConfig.apiBaseURL, accessToken: { token },
                refreshAccessToken: { await session.freshAccessToken(forceRefresh: true) })
            return await client.state(course: code)
        }
        // A cancelled read is not a failure: it must never show the retry row.
        guard !Task.isCancelled, mine == generation, wantedCourse == code, user == session.userID else { return }
        load = result
    }
}

/// Where a Learn journey surface opens: the journey home (no step) or one step by its key.
struct JourneyLearnRoute: Identifiable, Hashable {
    let id = UUID()
    let stepKey: String?
}

/// The "Your journey" slot under the rehearsal rail card.
struct JourneyLearnCardView: View {
    let card: JourneyLearnCard
    let onOpen: (String?) -> Void
    let onRetry: () -> Void
    let onNotNow: () -> Void
    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        switch card {
        case .none:
            EmptyView()
        case .retry(let message, let button):
            HStack(spacing: AlphonsoDS.Space.s2) {
                Text(message).dsText(.footnote).foregroundStyle(ds.inkSoft)
                Button(button, action: onRetry)
                    .dsText(.footnote)
                    .foregroundStyle(ds.actionText)
                    .frame(minHeight: AlphonsoDS.Space.minTouch)
            }
            .padding(.horizontal, AlphonsoDS.Space.gutter)
        case .otherCourse(let line):
            box { Text(line).dsText(.footnote).foregroundStyle(ds.ink) }
        case .active(let a):
            box {
                HStack(alignment: .firstTextBaseline, spacing: AlphonsoDS.Space.s2) {
                    Text(a.title).dsText(.headline).foregroundStyle(ds.ink)
                        .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    if let chip = a.draftChip {
                        Text(chip).dsText(.caption).foregroundStyle(ds.inkSoft)
                            .padding(.horizontal, AlphonsoDS.Space.s2)
                            .background(Capsule().fill(ds.sunk))
                    }
                }
                Text(a.body).dsText(.footnote).foregroundStyle(ds.inkSoft)
                HStack(spacing: AlphonsoDS.Space.s3) {
                    Button { onOpen(a.stepKey) } label: {
                        Text(a.linkLabel).dsText(.footnote).foregroundStyle(ds.onAction)
                            .padding(.horizontal, AlphonsoDS.Space.s3)
                            .frame(minHeight: AlphonsoDS.Space.minTouch)
                            .background(Capsule().fill(ds.action))
                    }
                    .buttonStyle(.plain)
                    Text(a.aiLabel).dsText(.footnote).foregroundStyle(ds.inkSoft)
                }
            }
            .accessibilityLabel(a.label)
        case .offer(let o):
            box {
                Button { onOpen(nil) } label: {
                    Text(o.title).dsText(.headline).foregroundStyle(ds.ink)
                        .multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, minHeight: AlphonsoDS.Space.minTouch, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                Text(o.line).dsText(.footnote).foregroundStyle(ds.inkSoft)
                HStack(spacing: AlphonsoDS.Space.s3) {
                    Button { onOpen(nil) } label: {
                        Text(o.action).dsText(.footnote).foregroundStyle(ds.onAction)
                            .padding(.horizontal, AlphonsoDS.Space.s3)
                            .frame(minHeight: AlphonsoDS.Space.minTouch)
                            .background(Capsule().fill(ds.action))
                    }
                    .buttonStyle(.plain)
                    Button(o.notNow, action: onNotNow)
                        .dsText(.footnote)
                        .foregroundStyle(ds.inkSoft)
                        .frame(minHeight: AlphonsoDS.Space.minTouch)
                }
            }
            .accessibilityLabel(o.label)
        }
    }

    private func box<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1, content: content)
            .padding(AlphonsoDS.Space.s3)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card.opacity(0.94)))
            .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 2))
            .padding(.horizontal, AlphonsoDS.Space.gutter)
            .padding(.vertical, AlphonsoDS.Space.s2)
            .accessibilityElement(children: .contain)
    }
}

/// "My situations": up to three chips above the Learn map. The map itself is untouched.
struct JourneySituationsStripView: View {
    let strip: JourneyStrip
    let onOpen: (String?) -> Void
    @Environment(\.alphonsoDS) private var ds
    @ScaledMetric(relativeTo: .body) private var chipWidth: CGFloat = 156

    var body: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            HStack {
                Text(strip.title).dsText(.headline).foregroundStyle(ds.ink)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                Button { onOpen(nil) } label: {
                    Text(strip.allSteps).dsText(.footnote).foregroundStyle(ds.actionText)
                        .frame(minHeight: AlphonsoDS.Space.minTouch)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, AlphonsoDS.Space.gutter)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: AlphonsoDS.Space.s2) {
                    ForEach(strip.chips, id: \.stepKey) { chip in
                        Button { onOpen(chip.stepKey) } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(chip.title).dsText(.footnote).foregroundStyle(ds.ink)
                                    .fixedSize(horizontal: false, vertical: true)
                                Text(chip.fromLine).dsText(.caption).foregroundStyle(ds.inkSoft)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            .padding(AlphonsoDS.Space.s3)
                            .frame(width: chipWidth, alignment: .leading)
                            .frame(minHeight: AlphonsoDS.Space.minTouch, alignment: .topLeading)
                            .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card.opacity(0.94)))
                            .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("\(chip.title), \(chip.fromLine)")
                    }
                }
                .padding(.horizontal, AlphonsoDS.Space.gutter)
            }
        }
        .padding(.vertical, AlphonsoDS.Space.s2)
    }
}

/// "Helps with: Bank account" under a unit's banner. Only adds a chip; the unit list and its order are untouched.
struct JourneyHelpsWithChipView: View {
    let chip: JourneyHelpsWithChip
    let onOpen: (String?) -> Void
    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        Button { onOpen(chip.stepKey) } label: {
            Text(chip.text).dsText(.footnote).foregroundStyle(ds.actionText)
                .multilineTextAlignment(.leading)
                .padding(.horizontal, AlphonsoDS.Space.s3)
                .frame(minHeight: AlphonsoDS.Space.minTouch)
                .background(Capsule().fill(ds.actionTint))
        }
        .buttonStyle(.plain)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, AlphonsoDS.Space.gutter)
        .accessibilityLabel(chip.text)
    }
}

/// What a Learn journey link opens: the journey screens, on the home or pinned to the step by its key. Learn presents it
/// with `.sheet(item:)`; it owns its own model so closing it leaves nothing behind, and Learn re-reads on dismiss.
struct JourneyLearnDestination: View {
    let route: JourneyLearnRoute
    let course: Course
    let session: Session
    let entitlementStore: EntitlementStore?
    let notificationScheduler: NotificationScheduler
    let onOpenLesson: (String) -> Void
    let onSomethingElse: () -> Void
    let onClose: () -> Void
    @StateObject private var model: JourneyModel

    init(
        route: JourneyLearnRoute, course: Course, session: Session, entitlementStore: EntitlementStore?,
        notificationScheduler: NotificationScheduler, onOpenLesson: @escaping (String) -> Void,
        onSomethingElse: @escaping () -> Void, onClose: @escaping () -> Void
    ) {
        self.route = route
        self.course = course
        self.session = session
        self.entitlementStore = entitlementStore
        self.notificationScheduler = notificationScheduler
        self.onOpenLesson = onOpenLesson
        self.onSomethingElse = onSomethingElse
        self.onClose = onClose
        _model = StateObject(wrappedValue: JourneyModel.live(session: session, course: course))
    }

    var body: some View {
        JourneyFlowView(
            model: model, course: course, session: session, entitlementStore: entitlementStore,
            notificationScheduler: notificationScheduler, pinnedStepKey: route.stepKey,
            onOpenLesson: onOpenLesson, onSomethingElse: onSomethingElse, onClose: onClose)
    }
}

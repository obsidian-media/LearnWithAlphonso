import SwiftUI
import UserNotifications
import LearnWithAlphonsoKit

/// The one-time notification explanation screen, shown once right after sign-up and onboarding finish (RootView's
/// onboarding sequence, last step). Owner decision, quoted so a later review does not undo it: "we should do allow
/// notification in a way that when user start the app for the first time it should ask them not when they open a
/// specific feature". This REVERSES PR #349's in-context-only ask; the in-context cards remain only as a quiet fallback
/// for people who tap "Not now" here.
///
/// "Allow notifications" shows the system dialog (only while the permission is still undetermined), registers for push
/// and turns on the three switches the benefits stand for. "Not now" records the answer and goes straight on. Either
/// way the answer is stored per account, so this never shows again.
struct FirstLaunchNotificationView: View {
    let session: Session
    let scheduler: NotificationScheduler
    let onFinish: () -> Void

    @ObservedObject private var store = NotificationPrefsStore.shared
    @Environment(\.alphonsoDS) private var ds
    @Environment(\.colorScheme) private var colorScheme
    @State private var busy = false
    /// The learner has answered (either button): a save that is still running must not finish the screen a second time.
    @State private var answered = false
    /// The running "Allow" work, so "Not now" can stop it before it records or schedules anything.
    @State private var allowTask: Task<Void, Never>?

    /// Royal night only (Meadow has no night): Alphonso gets the same faint rim light as in the lesson and first run.
    private var night: Bool { AlphonsoThemeManager.shared.paletteID.usesNight(deviceDark: colorScheme == .dark) }

    var body: some View {
        ScrollView {
            VStack(spacing: AlphonsoDS.Space.s3) {
                if let art = Self.art {
                    Image(uiImage: art).resizable().scaledToFit()
                        .frame(height: AlphonsoDS.Space.s12 * 3)
                        .shadow(color: night ? ds.choice.opacity(0.38) : .clear, radius: 10)
                        .accessibilityHidden(true)
                }
                Text(FirstLaunchNotificationCopy.title)
                    .dsText(.display)
                    .foregroundStyle(ds.brand)
                    .multilineTextAlignment(.center)
                    .accessibilityAddTraits(.isHeader)
                Text(FirstLaunchNotificationCopy.subtitle)
                    .dsText(.body)
                    .foregroundStyle(ds.inkSoft)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                DSCard {
                    ForEach(FirstLaunchNotificationCopy.benefits, id: \.id) { benefit in
                        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1) {
                            Text(benefit.title).dsText(.headline).foregroundStyle(ds.ink)
                            Text(benefit.note).dsText(.footnote).foregroundStyle(ds.inkSoft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            .padding(AlphonsoDS.Space.s4)
        }
        // The two buttons stay on screen at any text size; the benefits above scroll under them.
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: AlphonsoDS.Space.s2) {
                Button {
                    allow()
                } label: {
                    if busy { ProgressView() } else { Text(FirstLaunchNotificationCopy.allow) }
                }
                .buttonStyle(.dsButton(.primary))
                .disabled(busy)
                .accessibilityIdentifier("firstLaunchNotificationAllow")
                // Never disabled: a save that hangs must not trap the learner on this screen.
                Button(FirstLaunchNotificationCopy.notNow) { notNow() }
                    .buttonStyle(.dsButton(.secondary))
                    .accessibilityIdentifier("firstLaunchNotificationNotNow")
                Text(FirstLaunchNotificationCopy.footer)
                    .dsText(.caption)
                    .foregroundStyle(ds.inkSoft)
                    .multilineTextAlignment(.center)
            }
            .padding(.horizontal, AlphonsoDS.Space.s4)
            .padding(.top, AlphonsoDS.Space.s2)
            .background(ds.surface)
        }
        .background(ds.surface.ignoresSafeArea())
        .interactiveDismissDisabled()
    }

    /// Alphonso, from the art the Practice call already ships (the `AlphonsoAvatar` folder reference).
    private static let art: UIImage? = UIImage(contentsOfFile: Bundle.main.bundlePath + "/AlphonsoAvatar/base.webp")

    private func allow() {
        guard !busy, !answered else { return }
        busy = true
        allowTask = Task {
            await FirstLaunchNotificationFlow.allow(session: session, scheduler: scheduler, store: store)
            busy = false
            // "Not now" may have been tapped while this ran: that already finished the screen.
            guard !Task.isCancelled, !answered else { return }
            answered = true
            onFinish()
        }
    }

    private func notNow() {
        guard !answered else { return }
        answered = true
        // A decline wins over an Allow still in flight: it stops before it records or schedules anything.
        allowTask?.cancel()
        busy = false
        if let userID = session.userID { FirstLaunchAskStore(userID: userID).record(.notNow) }
        onFinish()
    }
}

/// What "Allow notifications" does, shared by this screen and Settings > Notifications so both behave the same: the system
/// dialog (only while the permission is still undetermined), push registration, the answer recorded, the three switches
/// on, and the reminders planned again.
@MainActor
enum FirstLaunchNotificationFlow {
    static func allow(session: Session, scheduler: NotificationScheduler, store: NotificationPrefsStore) async {
        await store.refreshAuthorization()
        guard !Task.isCancelled else { return }
        // iOS shows the system dialog once ever, so it is asked only while still undetermined.
        if store.authorization == .notDetermined {
            if await scheduler.requestAuthorization() {
                UIApplication.shared.registerForRemoteNotifications()
            }
            await store.refreshAuthorization()
        }
        // Declined while the dialog or a read was open: nothing is recorded or scheduled.
        guard !Task.isCancelled else { return }
        if let userID = session.userID { FirstLaunchAskStore(userID: userID).record(.allowed) }
        await store.update(FirstLaunchNotificationAsk.patch, session: session)
        guard !Task.isCancelled else {
            // Declined while the switches were being saved: put them back, and answer "Not now".
            if let userID = session.userID { FirstLaunchAskStore(userID: userID).record(.notNow) }
            await store.update(NotificationPrefsPatch(streak: false, rehearsal: false, friends: false), session: session)
            return
        }
        scheduler.replan()
    }
}

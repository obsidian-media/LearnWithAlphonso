import SwiftUI
import UserNotifications
import LearnWithAlphonsoKit

/// Settings > Notifications: one switch per kind of reminder, the time of the daily study reminder, and the quiet
/// hours (a fixed rule, shown). The switches are the learner's wish; the operating system's permission is the gate, so
/// with it off every row is disabled and a button opens the system Settings. The permission is asked on the
/// first-launch screen; here a learner who said "Not now" can still tap "Allow notifications" themselves.
struct NotificationSettingsSection: View {
    let session: Session

    @ObservedObject private var store = NotificationPrefsStore.shared
    @Environment(\.alphonsoDS) private var ds
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.openURL) private var openURL

    private var isDenied: Bool { store.authorization == .denied }

    private var studyTime: Binding<Int> {
        Binding(
            get: { store.prefs.studyMinute },
            set: { minute in
                guard minute != store.prefs.studyMinute else { return }
                Task { await store.update(NotificationPrefsPatch(studyMinute: minute), session: session) }
            })
    }

    var body: some View {
        DSCard {
            if isDenied {
                deniedBanner
                SettingsDivider()
            } else if store.authorization == .notDetermined {
                // Said "Not now" on the first-launch screen (or never reached it): the way back is here, one tap.
                Text("Notifications are not on yet. Allow them to get any of these reminders.")
                    .dsText(.caption)
                    .foregroundStyle(ds.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
                Button(FirstLaunchNotificationCopy.allow) { Task { await allowFromSettings() } }
                    .buttonStyle(.dsButton(.secondary, compact: true, fullWidth: false))
                    .accessibilityIdentifier("notificationAllowFromSettings")
                SettingsDivider()
            }

            switchRow(
                id: "streak", title: "Streak reminder",
                subtitle: "A note on a day your streak is still open, at your study time.",
                isOn: store.prefs.streak) { NotificationPrefsPatch(streak: $0) }
            SettingsDivider()
            switchRow(
                id: "practice", title: "Practice ready",
                subtitle: "Reviews or a quick practice are waiting, at your study time.",
                isOn: store.prefs.practice) { NotificationPrefsPatch(practice: $0) }
            SettingsDivider()
            switchRow(
                id: "rehearsal", title: "Rehearsal reminders",
                subtitle: "One a day at most, about your nearest event, until it is over. Your tutor is an AI.",
                isOn: store.prefs.rehearsal) { NotificationPrefsPatch(rehearsal: $0) }
            SettingsDivider()
            switchRow(
                id: "hearts", title: "Hearts are back",
                subtitle: "When a heart comes back and you can play again.",
                isOn: store.prefs.hearts) { NotificationPrefsPatch(hearts: $0) }
            SettingsDivider()
            switchRow(
                id: "recap", title: "Weekly recap",
                subtitle: "Monday morning, once a week.",
                isOn: store.prefs.recap) { NotificationPrefsPatch(recap: $0) }
            SettingsDivider()
            switchRow(
                id: "friends", title: "Friends",
                subtitle: "When a friend sends you something or passes you.",
                isOn: store.prefs.friends) { NotificationPrefsPatch(friends: $0) }
            SettingsDivider()

            Picker(selection: studyTime) {
                ForEach(NotificationPrefs.studyMinuteOptions(), id: \.self) { minute in
                    Text(Self.timeLabel(minute)).tag(minute)
                }
            } label: {
                Text("Study reminder time").dsText(.headline).foregroundStyle(ds.ink)
            }
            .tint(ds.choice)
            .frame(minHeight: AlphonsoDS.Space.minTouch)
            .disabled(isDenied)
            .accessibilityIdentifier("notificationStudyTime")

            Text("Quiet hours: 9:30 pm to 8 am. No reminders then. At most 2 a day.")
                .dsText(.caption)
                .foregroundStyle(ds.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
            Text("Replies from support are always sent.")
                .dsText(.caption)
                .foregroundStyle(ds.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
        }
        .task {
            await store.refreshAuthorization()
            await store.refresh(session: session)
        }
        .onChange(of: scenePhase) { _, phase in
            // Back from the system Settings: the permission may have changed.
            if phase == .active { Task { await store.refreshAuthorization() } }
        }
    }

    /// The learner's own tap on "Allow notifications" here: the system dialog (still undetermined), then push registration.
    private func allowFromSettings() async {
        if (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) == true {
            UIApplication.shared.registerForRemoteNotifications()
        }
        await store.refreshAuthorization()
    }

    private var deniedBanner: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            Text("Notifications are off for this app").dsText(.headline).foregroundStyle(ds.ink)
            Text("Turn them on in the system Settings to get any of these reminders.")
                .dsText(.caption)
                .foregroundStyle(ds.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
            Button("Open Settings") {
                if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
            }
            .buttonStyle(.dsButton(.secondary, compact: true, fullWidth: false))
            .accessibilityIdentifier("notificationOpenSettings")
        }
    }

    private func switchRow(
        id: String, title: String, subtitle: String, isOn: Bool, patch: @escaping (Bool) -> NotificationPrefsPatch
    ) -> some View {
        Toggle(isOn: Binding(
            get: { isOn },
            set: { wantsOn in Task { await store.update(patch(wantsOn), session: session) } })
        ) {
            SettingsToggleLabel(title: title, subtitle: subtitle)
        }
        .tint(ds.choice)
        .disabled(isDenied)
        .accessibilityIdentifier("notificationToggle-\(id)")
    }

    /// "6:00 PM" in the learner's own clock style.
    private static func timeLabel(_ minute: Int) -> String {
        var parts = DateComponents()
        parts.hour = minute / 60
        parts.minute = minute % 60
        guard let date = Calendar.current.date(from: parts) else { return "\(minute / 60):\(minute % 60)" }
        return date.formatted(date: .omitted, time: .shortened)
    }
}

import SwiftUI
import LearnWithAlphonsoKit

/// "Your path is ready", as a one-time sheet on Learn (it used to be a card that stayed above the lessons while the goal
/// was only a suggestion). Shown once per learner and course (`PathReadySheet` in the Kit decides, and records that it was
/// shown). "Looks good" saves the suggested goal as the learner's own; "Change target" opens the planner. Every word comes
/// from the server's path, as the card's did.
struct PathReadySheetView: View {
    /// Called when the sheet appears, so "seen" is recorded only for a sheet the learner actually met.
    let onShown: () -> Void
    let path: LearningPath
    let session: Session
    let course: Course
    /// After a save landed: the host reads the path again.
    let onSaved: () -> Void
    let onChangeTarget: () -> Void
    let onClose: () -> Void

    @State private var saving = false
    @State private var saveFailed = false
    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
                Text("Your path is ready").dsText(.overline).foregroundStyle(ds.rightInk)
                    .accessibilityAddTraits(.isHeader)
                Text(path.goalLabel).dsText(.title).foregroundStyle(ds.ink)
                    .fixedSize(horizontal: false, vertical: true)
                if let built = path.goal?.built {
                    Text(built).dsText(.footnote).foregroundStyle(ds.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }
                HStack(spacing: AlphonsoDS.Space.s2) {
                    Button("Looks good") { Task { await accept() } }
                        .buttonStyle(.dsButton()).disabled(saving)
                    Button("Change target") { onChangeTarget() }
                        .buttonStyle(.dsButton(.secondary))
                        .disabled(saving)
                }
                .padding(.top, AlphonsoDS.Space.s2)
                if saveFailed {
                    Text("Couldn't save that. Try again.").dsText(.footnote).foregroundStyle(ds.wrongInk)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(AlphonsoDS.Space.s5)
        }
        .background(ds.surface.ignoresSafeArea())
        .interactiveDismissDisabled(saving)
        .onAppear { onShown() }
        .presentationDetents([.medium])
        .presentationDragIndicator(.visible)
        .presentationBackground(ds.surface)
    }

    private func accept() async {
        saving = true
        saveFailed = false
        defer { saving = false }
        guard let token = await session.freshAccessToken() else { saveFailed = true; return }
        let goals = LearningGoalClient(
            baseURL: AppConfig.apiBaseURL, accessToken: { token },
            refreshAccessToken: { await session.freshAccessToken(forceRefresh: true) })
        do {
            _ = try await goals.save(
                course: course.translationCourseCode, targetLevel: path.progress.targetLevel,
                targetDate: path.progress.targetDate)
            onSaved()
            onClose()
        } catch {
            saveFailed = true
        }
    }
}

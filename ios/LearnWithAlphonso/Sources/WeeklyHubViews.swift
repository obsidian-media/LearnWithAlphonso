import LearnWithAlphonsoKit
import SwiftUI

// The team mission and the weekly challenges and quests, on Profile (they used to be the "For you" rail's detail on the
// Learn tab; Learn is lessons first now). The model is owned by RootView so the Profile tab can show a dot while a quest
// reward is waiting to be claimed, before the learner has opened the tab. What shows, and when, is `WeeklyHub` in the Kit.

/// This week's team mission, challenges and quests for the course on screen, and the claim action.
@MainActor
@Observable
final class WeeklyHubModel {
    private(set) var mission: TeamMission?
    private(set) var challenges: [WeeklyChallenge] = []
    /// This week's weekly_quests (claimable XP rewards); not the challenges, which pay themselves.
    private(set) var quests: [WeeklyQuest] = []
    /// The last read of the weekly challenges or quests failed: the section says so with Try again and keeps what it had.
    private(set) var challengesReadFailed = false
    private(set) var questsReadFailed = false
    var questNotice: String?
    private(set) var claimingQuestID: String?
    /// The course `quests` belongs to, so a refresh of the same course keeps its list and a switch clears it.
    private var questsCourse: String?

    var readFailed: Bool { challengesReadFailed || questsReadFailed }

    /// A finished quest that is not yet claimed is a reward waiting to be claimed (challenges pay themselves).
    var claimableCount: Int { quests.filter(\.claimable).count }

    var sections: [WeeklyHubSection] {
        WeeklyHub.sections(
            missionPresent: mission != nil, challengeCount: challenges.count, questCount: quests.count, readFailed: readFailed)
    }

    /// The account the numbers on screen belong to; another account's numbers are dropped before any read.
    private var owner: String?

    func loadAll(session: Session, course: Course) async {
        if owner != session.userID {
            owner = session.userID
            mission = nil
            challenges = []
            quests = []
            questsCourse = nil
            challengesReadFailed = false
            questsReadFailed = false
            questNotice = nil
        }
        await loadMission(session: session)
        await loadChallenges(session: session)
        await loadQuests(session: session, course: course)
    }

    private func loadMission(session: Session) async {
        guard let accessToken = await session.freshAccessToken() else { return }
        let client = ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: accessToken)
        // A real failure shows nothing rather than a fabricated empty mission; a CANCELLED load leaves the card as it was.
        let result = try? await client.getTeamMission()
        guard !Task.isCancelled else { return }
        mission = result
    }

    /// A failed read keeps the last good list (never "nothing this week") and raises the retry. A cancelled load
    /// leaves the section as it was.
    private func loadChallenges(session: Session) async {
        guard let accessToken = await session.freshAccessToken() else {
            challengesReadFailed = true
            return
        }
        let client = ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: accessToken)
        do {
            let result = try await client.getWeeklyChallenges()
            guard !Task.isCancelled else { return }
            challenges = result
            challengesReadFailed = false
        } catch {
            guard !Task.isCancelled else { return }
            challengesReadFailed = true
        }
    }

    /// Quests are per course (the lessons quest counts this course's lessons). A failed read keeps this course's last
    /// good list and raises the retry; switching course starts from an empty list.
    private func loadQuests(session: Session, course: Course) async {
        let loadingCourse = course.wireCode
        // The old course's quests go before anything is awaited, so they never show under the new course.
        if questsCourse != loadingCourse {
            quests = []
            questsCourse = loadingCourse
        }
        questNotice = nil
        guard let accessToken = await session.freshAccessToken() else {
            guard !Task.isCancelled, questsCourse == loadingCourse else { return }
            questsReadFailed = true
            return
        }
        let client = ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: accessToken)
        do {
            let result = try await client.getWeeklyQuests(course: loadingCourse, weekStart: WeeklyQuests.weekStart())
            guard !Task.isCancelled, questsCourse == loadingCourse else { return }
            quests = result
            questsReadFailed = false
        } catch {
            guard !Task.isCancelled, questsCourse == loadingCourse else { return }
            questsReadFailed = true
        }
    }

    /// Claims a finished quest with its weekly_quests id (never a challenge template id). The server enforces one
    /// claim per quest per week; a refusal is shown with its own reason, not as a connection problem.
    func claim(_ quest: WeeklyQuest, session: Session, course: Course, syncQueueStore: SyncQueueStore) async {
        guard claimingQuestID == nil, quest.claimable else { return }
        claimingQuestID = quest.id
        defer { claimingQuestID = nil }
        let claimCourse = course.wireCode
        guard let accessToken = await session.freshAccessToken() else {
            questNotice = "Check your connection and try again."
            return
        }
        let client = ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: accessToken)
        do {
            let result = try await client.claimWeeklyQuest(questID: quest.id, course: claimCourse, weekStart: WeeklyQuests.weekStart())
            if result.ok {
                questNotice = "+\(quest.xpReward) XP claimed!"
                if let latest = try? await client.fetchProgress(course: claimCourse), questsCourse == claimCourse {
                    syncQueueStore.updateLastKnownProgress(latest)
                }
            } else {
                questNotice = WeeklyQuests.claimMessage(reason: result.reason)
            }
            // Re-read either way: a refusal usually means the list on screen was stale.
            if questsCourse == claimCourse {
                quests = (try? await client.getWeeklyQuests(course: claimCourse, weekStart: WeeklyQuests.weekStart())) ?? quests
            }
        } catch {
            questNotice = "Check your connection and try again."
        }
    }
}

/// The Profile overview's "This week" blocks: the team mission, then the challenges and quests (each only when there is
/// something to show, as they always did). They are `Section`s, so they sit in Profile's list like its other cards.
struct ProfileWeeklySection: View {
    let model: WeeklyHubModel
    let session: Session
    let course: Course
    let syncQueueStore: SyncQueueStore

    var body: some View {
        TeamMissionSection(mission: model.mission, plainInsets: true)
        if model.readFailed {
            WeeklyLoadFailedSection {
                Task { await model.loadAll(session: session, course: course) }
            }
        }
        WeeklyChallengesSection(challenges: model.challenges)
        WeeklyQuestsSection(quests: model.quests, notice: model.questNotice, claimingID: model.claimingQuestID) { quest in
            Task { await model.claim(quest, session: session, course: course, syncQueueStore: syncQueueStore) }
        }
    }
}

/// Same shape as web's WeeklyChallengesCard -- renders nothing until the model has loaded challenges.
struct WeeklyChallengesSection: View {
    @Environment(\.alphonsoDS) private var ds
    let challenges: [WeeklyChallenge]

    var body: some View {
        if !challenges.isEmpty {
            Section {
                ForEach(challenges) { c in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(c.title)
                            .dsText(.footnote)
                            .strikethrough(c.completed)
                            .foregroundStyle(c.completed ? ds.inkSoft : ds.ink)
                        AlphonsoProgressBar(progress: Double(min(c.progress, c.threshold)) / Double(max(c.threshold, 1)))
                        Text("\(min(c.progress, c.threshold))/\(c.threshold)")
                            .dsText(.caption)
                            .foregroundStyle(ds.inkSoft)
                    }
                    .padding(.vertical, 2)
                }
            } header: {
                Text("This week's challenges")
                    .dsText(.caption)
                    .foregroundStyle(ds.flame)
            }
            .listRowBackground(ds.choiceTint)
        }
    }
}

/// A read of the weekly section failed: say so and offer Try again, as the web does; what loaded before stays below it.
struct WeeklyLoadFailedSection: View {
    @Environment(\.alphonsoDS) private var ds
    let onRetry: () -> Void

    var body: some View {
        Section {
            VStack(alignment: .leading, spacing: 8) {
                Text("Couldn't load this week's challenges and quests.")
                    .dsText(.footnote)
                    .foregroundStyle(ds.inkSoft)
                Button("Try again", action: onRetry)
                    .buttonStyle(.borderedProminent)
            }
            .padding(.vertical, 2)
        }
        .listRowBackground(ds.choiceTint)
    }
}

/// This week's quests (weekly_quests): the challenges' look, plus a Claim button on a finished, unclaimed one.
struct WeeklyQuestsSection: View {
    @Environment(\.alphonsoDS) private var ds
    let quests: [WeeklyQuest]
    let notice: String?
    let claimingID: String?
    let onClaim: (WeeklyQuest) -> Void

    var body: some View {
        if !quests.isEmpty {
            Section {
                ForEach(quests) { q in
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(q.title) (+\(q.xpReward) XP)")
                            .dsText(.footnote)
                            .strikethrough(q.claimed)
                            .foregroundStyle(q.claimed ? ds.inkSoft : ds.ink)
                        AlphonsoProgressBar(progress: Double(min(q.progress, q.target)) / Double(max(q.target, 1)))
                        HStack {
                            Text("\(min(q.progress, q.target))/\(q.target)")
                                .dsText(.caption)
                                .foregroundStyle(ds.inkSoft)
                            Spacer()
                            if q.claimable {
                                Button(claimingID == q.id ? "Claiming…" : "Claim") { onClaim(q) }
                                    .disabled(claimingID != nil)
                                    .buttonStyle(.borderedProminent)
                                    .accessibilityLabel("Claim \(q.title), \(q.xpReward) XP")
                            } else if q.claimed {
                                Text("Claimed")
                                    .dsText(.footnote)
                                    .foregroundStyle(ds.action)
                            }
                        }
                    }
                    .padding(.vertical, 2)
                }
                if let notice {
                    Text(notice)
                        .dsText(.footnote)
                        .foregroundStyle(ds.ink)
                        .accessibilityAddTraits(.updatesFrequently)
                }
            } header: {
                Text("This week's quests")
                    .dsText(.caption)
                    .foregroundStyle(ds.flame)
            }
            .listRowBackground(ds.choiceTint)
        }
    }
}

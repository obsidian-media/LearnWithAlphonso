import SwiftUI
import LearnWithAlphonsoKit

/// Learn screen row: streak freezes owned, the ACTIVE course's XP, and "Buy a freeze". Same RPC as web and Android
/// (`buy_streak_freeze_with_xp`, charged to one course); the numbers and copy live in the Kit's StreakFreezeShop.
///
/// The XP shown and checked is read for `course` (`fetchStreakFreezeStatus`), not taken from the header cache, which
/// holds whichever course was updated last. The cache is only given the freeze count after the server confirms.
struct StreakFreezeRow: View {
    /// The account-wide freeze count from the cache, shown until the server status loads.
    let cachedFreezes: Int
    let course: Course
    let session: Session
    let isOnline: Bool
    /// Called with the server-confirmed freeze count so the caller can cache it.
    let onFreezesChanged: (Int) -> Void

    @State private var buying = false
    @State private var notice: String?
    @State private var status: StreakFreezeStatus?
    @State private var showingExplainer = false

    private var freezes: Int { status?.streakFreezes ?? cachedFreezes }
    private var disabledReason: String? {
        StreakFreezeShop.disabledReason(isOnline: isOnline, xp: status?.xp, buying: buying)
    }

    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        // A DS card on the Learn scene (the same card the other rows use), the buy button a DS secondary button.
        DSCard(padding: AlphonsoDS.Space.s3, spacing: AlphonsoDS.Space.s1) {
            // Wraps under large Dynamic Type instead of truncating.
            ViewThatFits(in: .horizontal) {
                HStack(spacing: AlphonsoDS.Space.s2) { summary; Spacer(minLength: 0); buyButton }
                VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1) { summary; buyButton }
            }
            if let reason = disabledReason, !buying {
                Text(reason)
                    .dsText(.caption)
                    .foregroundStyle(ds.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let notice {
                Text(notice)
                    .dsText(.footnote)
                    .foregroundStyle(ds.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, AlphonsoDS.Space.gutter)
        .padding(.top, AlphonsoDS.Space.s1)
        .padding(.bottom, AlphonsoDS.Space.s2)
        .sheet(isPresented: $showingExplainer) {
            StreakFreezeSheet(freezes: freezes, onClose: { showingExplainer = false })
        }
        // Another course has another balance: forget the old one at once, then read the new one.
        .task(id: "\(course.wireCode)-\(isOnline)") {
            status = nil
            notice = nil
            guard isOnline, let client = await client() else { return }
            if let loaded = try? await client.fetchStreakFreezeStatus(course: course.wireCode) {
                status = loaded
                if loaded.streakFreezes != cachedFreezes { onFreezesChanged(loaded.streakFreezes) }
            }
        }
    }

    private var summary: some View {
        let text = status.map { "\(StreakFreezeShop.ownedText($0.streakFreezes)) \u{00B7} \($0.xp) XP" }
            ?? StreakFreezeShop.ownedText(freezes)
        // A button: tapping the count opens "What are streak freezes?".
        return Button(action: { showingExplainer = true }) {
            Label {
                Text(text)
                    .dsText(.footnote)
                    .foregroundStyle(ds.ink)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
            } icon: {
                Image(systemName: "snowflake").foregroundStyle(ds.choice)
            }
            .padding(.vertical, AlphonsoDS.Space.s2)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(StreakFreezeShop.accessibilityLabel(freezes: freezes, xp: status?.xp))
        .accessibilityHint("Double tap to learn how streak freezes work")
        .accessibilityAddTraits(.isButton)
    }

    private var buyButton: some View {
        Button {
            // Set before the Task starts: two quick taps would otherwise both pass the check and charge twice.
            guard !buying else { return }
            buying = true
            Task { await buy() }
        } label: {
            if buying { ProgressView() } else { Text(StreakFreezeShop.buyTitle).fixedSize(horizontal: false, vertical: true) }
        }
        .buttonStyle(.dsButton(.secondary, compact: true, fullWidth: false))
        .disabled(disabledReason != nil)
        .accessibilityHint(disabledReason ?? "Spends \(StreakFreezeShop.xpCost) XP")
    }

    private func client() async -> ProgressSyncClient? {
        guard let token = await session.freshAccessToken() else { return nil }
        return ProgressSyncClient(supabaseURL: AppConfig.supabaseURL, anonKey: AppConfig.supabasePublishableKey, accessToken: token)
    }

    /// Shows a message and says it aloud: every path ends with one VoiceOver announcement.
    private func say(_ message: String) {
        notice = message
        UIAccessibility.post(notification: .announcement, argument: message)
    }

    private func buy() async {
        notice = nil
        defer { buying = false }
        guard let client = await client() else {
            say(Copy.connectionFailure)
            return
        }
        let before = freezes
        do {
            let result = try await client.buyStreakFreezeWithXp(course: course.wireCode)
            if let current = status { status = StreakFreezeShop.status(after: result, from: current) }
            if StreakFreezeShop.isSuccess(result), let confirmed = status { onFreezesChanged(confirmed.streakFreezes) }
            say(StreakFreezeShop.message(for: result))
        } catch {
            // No answer: the purchase may still have committed. Re-read the server rather than invite a second tap.
            let reread = try? await client.fetchStreakFreezeStatus(course: course.wireCode)
            if let reread {
                status = reread
                onFreezesChanged(reread.streakFreezes)
            }
            say(StreakFreezeShop.recoveryMessage(before: before, after: reread))
        }
    }
}

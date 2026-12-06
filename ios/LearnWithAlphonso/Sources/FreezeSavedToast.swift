import SwiftUI
import LearnWithAlphonsoKit

/// A freeze covered a missed day: a toast at the top of Learn, once per saved day (it used to be a card between the status
/// row and the lessons). The server says it happened (`user_progress.freeze_saved_on`); nothing here infers a spend. The
/// words are the Kit's StreakFreezeCopy, and "seen" is recorded under the same key as before, so a day already
/// acknowledged stays acknowledged. It goes away by itself after a few seconds, or when tapped.
struct FreezeSavedToast: View {
    let message: String
    let onDismiss: () -> Void

    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        Button(action: onDismiss) {
            HStack(spacing: AlphonsoDS.Space.s3) {
                Icon3DView(emoji: "\u{2744}\u{FE0F}", size: AlphonsoDS.Space.s8)
                VStack(alignment: .leading, spacing: 2) {
                    Text(StreakFreezeCopy.savedTitle)
                        .dsText(.headline)
                        .foregroundStyle(ds.brand)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(message)
                        .dsText(.footnote)
                        .foregroundStyle(ds.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, AlphonsoDS.Space.s4)
            .padding(.vertical, AlphonsoDS.Space.s3)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control + 2, style: .continuous).fill(ds.card))
            .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control + 2, style: .continuous).strokeBorder(ds.choice, lineWidth: 2))
            .dsElevation(AlphonsoDS.Elevation.floating, line: ds.line)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.horizontal, AlphonsoDS.Space.gutter)
        .padding(.top, AlphonsoDS.Space.s2)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(StreakFreezeCopy.savedTitle)
        .accessibilityValue(message)
        .accessibilityHint("Double tap to dismiss")
        .accessibilityAddTraits(.isButton)
        // Said aloud when it appears, so VoiceOver users hear the notice that used to be a card in the list.
        .onAppear { AccessibilityNotification.Announcement("\(StreakFreezeCopy.savedTitle). \(message)").post() }
    }
}

import SwiftUI
import LearnWithAlphonsoKit

/// Top of the Learn tab, shown once per saved day: a streak freeze covered a missed day. The server says it happened
/// (`user_progress.freeze_saved_on`); nothing here infers a spend. The words are the Kit's StreakFreezeCopy.
struct FreezeSavedCard: View {
    let message: String
    let onDismiss: () -> Void

    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        DSHeroCard(spacing: AlphonsoDS.Space.s2) {
            HStack(alignment: .center, spacing: AlphonsoDS.Space.s3) {
                VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
                    VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1) {
                        Text(StreakFreezeCopy.savedKicker)
                            .dsText(.overline)
                            .foregroundStyle(ds.onHeroKick)
                            .fixedSize(horizontal: false, vertical: true)
                        Text(StreakFreezeCopy.savedTitle)
                            .dsText(.headline)
                            .foregroundStyle(ds.onHero)
                            .fixedSize(horizontal: false, vertical: true)
                        Text(message)
                            .dsText(.footnote)
                            .foregroundStyle(ds.onHeroSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    // One VoiceOver region for the words: the title as the label, the sentence as the value.
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(StreakFreezeCopy.savedTitle)
                    .accessibilityValue(message)

                    Button(action: onDismiss) {
                        Text(StreakFreezeCopy.savedDone).fixedSize(horizontal: false, vertical: true)
                    }
                    .buttonStyle(.dsButton(.secondary, compact: true, fullWidth: false))
                }
                Spacer(minLength: 0)
                // Decorative: Alphonso cheering.
                Image("Alphonso-levelup-cheer")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 96, height: 96)
                    .accessibilityHidden(true)
            }
        }
        .padding(.horizontal, AlphonsoDS.Space.gutter)
        .padding(.top, AlphonsoDS.Space.s1)
        .padding(.bottom, AlphonsoDS.Space.s2)
    }
}

import SwiftUI
import LearnWithAlphonsoKit

/// "What are streak freezes?": opened from the freeze summary in StreakFreezeRow. A tinted block with the count, then
/// the four facts. The words are the Kit's StreakFreezeCopy (shared with web and Android through one fixture).
struct StreakFreezeSheet: View {
    let freezes: Int
    let onClose: () -> Void

    @Environment(\.alphonsoDS) private var ds

    /// One SF Symbol per fact, in the order of StreakFreezeCopy.facts.
    private static let factIcons = ["shield.fill", "calendar.badge.plus", "calendar.badge.exclamationmark", "gift.fill"]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s4) {
                countBlock

                Text(StreakFreezeCopy.sheetTitle)
                    .dsText(.title)
                    .foregroundStyle(ds.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)

                VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
                    ForEach(Array(StreakFreezeCopy.facts.enumerated()), id: \.offset) { index, fact in
                        factRow(icon: Self.factIcons[index % Self.factIcons.count], fact: fact)
                    }
                }

                Button(action: onClose) {
                    Text(StreakFreezeCopy.sheetDone).fixedSize(horizontal: false, vertical: true)
                }
                .buttonStyle(.dsButton(.primary))
            }
            .padding(AlphonsoDS.Space.gutter)
        }
        .background(ds.surface.ignoresSafeArea())
        .presentationDetents([.medium, .large])
    }

    private var countBlock: some View {
        HStack(spacing: AlphonsoDS.Space.s3) {
            Image(systemName: "shield.fill")
                .imageScale(.large)
                .dsText(.title)
                .foregroundStyle(ds.choice)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1) {
                Text(StreakFreezeCopy.countText(freezes))
                    .dsText(.headline)
                    .foregroundStyle(ds.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text(StreakFreezeCopy.sheetSubtitle)
                    .dsText(.footnote)
                    .foregroundStyle(ds.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(AlphonsoDS.Space.s3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            RoundedRectangle(cornerRadius: AlphonsoDS.Radius.bubble, style: .continuous).fill(ds.choiceTint))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(StreakFreezeCopy.countText(freezes)). \(StreakFreezeCopy.sheetSubtitle)")
    }

    private func factRow(icon: String, fact: StreakFreezeCopy.Fact) -> some View {
        HStack(alignment: .top, spacing: AlphonsoDS.Space.s3) {
            Image(systemName: icon)
                .dsText(.footnote)
                .foregroundStyle(ds.choice)
                .frame(width: 36, height: 36)
                .background(Circle().fill(ds.choiceTint))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1) {
                Text(fact.title)
                    .dsText(.headline)
                    .foregroundStyle(ds.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text(fact.body)
                    .dsText(.footnote)
                    .foregroundStyle(ds.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(fact.title) \(fact.body)")
    }
}

import LearnWithAlphonsoKit
import SwiftUI

/// Learn's one hero (Option A, "lessons first"): the next lesson, the unit's painted room behind it, Alphonso on the right,
/// one big gold Start button, and a small "+ N to review" chip that shows only while something is due. It stands directly
/// on the climbing map: nothing is drawn between the two (LearnLayout in the Kit). It merges what used to be the Today,
/// Path-ready and Fix cards: Start opens the next lesson through the same door the map's start sheet uses, the chip opens
/// the review queue, and the kicker opens My path.
///
/// Motion (all off under Reduce Motion): the card rises in, Alphonso breathes, the Start button shines now and then and
/// presses down, and the review count pops in.
struct LearnUpNextHero: View {
    /// "Up next · Unit 2 · The Daily Routine".
    let kicker: String
    let title: String
    let subtitle: String
    /// The unit's room painting (an AlphonsoScenes id).
    let roomID: String
    /// Items due for review; the chip is absent at zero.
    let dueCount: Int
    /// True when the level has no lesson left: the hero says so instead of offering Start.
    let finished: Bool
    /// The learner's own level when the hero shows another one: a small "Back to your level" link.
    var backToLevel: String? = nil
    var onBackToLevel: () -> Void = {}
    let onStart: () -> Void
    let onReview: () -> Void
    /// Opens My path (the kicker line).
    let onPath: () -> Void

    @Environment(\.alphonsoDS) private var ds
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Alphonso's figure and the card's least height grow with the text size.
    @ScaledMetric(relativeTo: .body) private var figureWidth: CGFloat = 112
    @ScaledMetric(relativeTo: .body) private var figureHeight: CGFloat = 190
    @ScaledMetric(relativeTo: .body) private var minCardHeight: CGFloat = 232
    @State private var breathing = false
    @State private var badgePopped = false
    @State private var shineOffset: CGFloat = -120

    private var showsAlphonso: Bool { !dynamicTypeSize.isAccessibilitySize }
    private var figureColumn: CGFloat { showsAlphonso ? 104 : 0 }

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            scene
            if showsAlphonso { figure }
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
                kickerButton
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .dsText(.title)
                        .foregroundStyle(ds.onHero)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    if !subtitle.isEmpty {
                        Text(subtitle)
                            .dsText(.footnote)
                            .foregroundStyle(ds.onHeroSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                if !finished { startButton }
                if let count = LearnHeroCopy.reviewChipCount(dueCount: dueCount) { reviewChip(count: count) }
                if let backToLevel { quietLink("Back to your level (\(backToLevel)) \u{203A}", action: onBackToLevel) }
                if finished { quietLink("My path \u{203A}", action: onPath) }
            }
            .padding(.trailing, figureColumn)
            .padding(AlphonsoDS.Space.s4)
            .frame(maxWidth: .infinity, alignment: .topLeading)
        }
        .frame(maxWidth: .infinity, minHeight: minCardHeight, alignment: .topLeading)
        .clipShape(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.sheet - 2, style: .continuous))
        .dsElevation(AlphonsoDS.Elevation.floating, line: ds.line)
        .padding(.horizontal, AlphonsoDS.Space.gutter)
        .padding(.vertical, AlphonsoDS.Space.s2)
        .springEntrance(response: 0.7, dampingFraction: 0.8, delay: 0.05, minScale: 0.94)
        .task(id: reduceMotion) {
            guard !reduceMotion else {
                breathing = false
                badgePopped = true
                return
            }
            breathing = true
            withAnimation(.spring(response: 0.45, dampingFraction: 0.5).delay(0.7)) { badgePopped = true }
            // The shine sweeps across Start every few seconds.
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 3_200_000_000)
                if Task.isCancelled { return }
                var jump = Transaction()
                jump.disablesAnimations = true
                withTransaction(jump) { shineOffset = -120 }
                withAnimation(.easeInOut(duration: 0.9)) { shineOffset = 360 }
                try? await Task.sleep(nanoseconds: 1_200_000_000)
            }
        }
    }

    // MARK: Pieces

    /// The unit's room, then the hero-a to hero-b scrim that keeps the text readable.
    @MainActor
    private var scene: some View {
        ZStack {
            ds.heroB
            if let art = LessonArt.room(roomID) {
                Image(uiImage: art)
                    .resizable()
                    .scaledToFill()
                    .frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity)
                    .clipped()
            }
            LinearGradient(
                stops: [
                    .init(color: ds.heroA.opacity(0.94), location: 0),
                    .init(color: ds.heroA.opacity(0.8), location: 0.48),
                    .init(color: ds.heroB.opacity(0.62), location: 1),
                ],
                startPoint: .leading, endPoint: .trailing)
            LinearGradient(
                stops: [.init(color: Color.clear, location: 0.45), .init(color: ds.heroB.opacity(0.7), location: 1)],
                startPoint: .top, endPoint: .bottom)
        }
        .accessibilityHidden(true)
    }

    /// Alphonso waving, or cheering once the level is done. He breathes, a little.
    private var figure: some View {
        Image(finished ? "Alphonso-levelup-cheer" : "Alphonso-waving")
            .resizable()
            .scaledToFit()
            .frame(width: figureWidth, height: figureHeight, alignment: .bottom)
            .offset(y: breathing ? -3 : 0)
            .scaleEffect(x: 1, y: breathing ? 1.018 : 1, anchor: .bottom)
            .animation(breathing ? .easeInOut(duration: 1.9).repeatForever(autoreverses: true) : nil, value: breathing)
            .padding(.trailing, AlphonsoDS.Space.s1)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }

    private var kickerButton: some View {
        Button(action: onPath) {
            HStack(alignment: .firstTextBaseline, spacing: AlphonsoDS.Space.s1) {
                Text(kicker)
                    .dsText(.overline)
                    .foregroundStyle(ds.onHeroKick)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                Image(systemName: "chevron.right")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(ds.onHeroKick)
                    .accessibilityHidden(true)
            }
            .frame(minHeight: 28, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(kicker)
        .accessibilityHint("Opens your path")
        .accessibilityAddTraits(.isButton)
    }

    private var startButton: some View {
        Button(action: onStart) {
            HStack(spacing: AlphonsoDS.Space.s2) {
                DSIconView(icon: .play, size: 20)
                Text("Start").dsText(.headline)
            }
            .foregroundStyle(ds.onAction)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control + 2, style: .continuous).fill(ds.action))
            .overlay {
                // The idle shine: a soft diagonal band that sweeps across now and then.
                LinearGradient(
                    colors: [Color.clear, Color.white.opacity(0.5), Color.clear],
                    startPoint: .leading, endPoint: .trailing)
                    .frame(width: 70)
                    .rotationEffect(.degrees(18))
                    .offset(x: shineOffset)
                    .opacity(reduceMotion ? 0 : 1)
                    .allowsHitTesting(false)
            }
            .clipShape(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control + 2, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(HeroStartPressStyle(edge: ds.actionEdge, reduceMotion: reduceMotion))
        // The UI tests tap "the first lesson" by this id; Start is that door now.
        .accessibilityIdentifier("firstLessonRow")
        .accessibilityLabel("Start \(title)")
    }

    /// A quiet text link in the hero's column.
    private func quietLink(_ text: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(text)
                .dsText(.footnote)
                .foregroundStyle(ds.onHeroSoft)
                .frame(minHeight: AlphonsoDS.Space.minTouch - 8, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(text)
    }

    private func reviewChip(count: String) -> some View {
        Button(action: onReview) {
            HStack(spacing: AlphonsoDS.Space.s1 + 2) {
                Text("+").dsText(.footnote)
                Text(count)
                    .dsText(.caption)
                    .monospacedDigit()
                    .foregroundStyle(ds.onAction)
                    .padding(.horizontal, 6)
                    .frame(minWidth: 20, minHeight: 20)
                    .background(Capsule().fill(ds.action))
                    .scaleEffect(badgePopped ? 1 : 0.01)
                Text("to review").dsText(.footnote)
                Image(systemName: "chevron.right")
                    .font(.caption2.weight(.bold))
                    .opacity(0.8)
                    .accessibilityHidden(true)
            }
            .foregroundStyle(ds.onHero)
            .padding(.leading, AlphonsoDS.Space.s3)
            .padding(.trailing, AlphonsoDS.Space.s2 + 2)
            .frame(minHeight: AlphonsoDS.Space.minTouch - 8)
            .background(Capsule().fill(ds.onHero.opacity(0.14)))
            .overlay(Capsule().strokeBorder(ds.onHero.opacity(0.34), lineWidth: 2))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(LearnHeroCopy.reviewChipSpoken(dueCount: dueCount) ?? "Review")
        .accessibilityHint("Opens your review queue")
    }
}

/// The gold button's press-down: the face drops onto its edge, like the app's other keys. No movement under Reduce Motion.
private struct HeroStartPressStyle: ButtonStyle {
    let edge: Color
    let reduceMotion: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(
                RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control + 2, style: .continuous)
                    .fill(edge)
                    .offset(y: 5)
            )
            .offset(y: configuration.isPressed && !reduceMotion ? 4 : 0)
            .padding(.bottom, 5)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.08), value: configuration.isPressed)
    }
}

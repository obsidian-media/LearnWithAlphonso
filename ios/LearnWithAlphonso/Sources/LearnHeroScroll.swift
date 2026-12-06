import SwiftUI
import LearnWithAlphonsoKit

/// How far Learn's list has scrolled, held in its own object so a scroll tick re-renders only the hero (the one view that
/// reads `offset`) and never the whole Learn screen. The curve is `LearnHeroCompress` in the Kit.
@MainActor
@Observable
final class LearnHeroScroll {
    /// Points scrolled down from the top (0 at rest and while pulled down).
    private(set) var offset: CGFloat = 0

    /// Keeps only 0 to `LearnHeroCompress.distance` (the hero looks the same beyond it) and writes only a changed value,
    /// so the hero stops re-evaluating once the learner has scrolled past the window.
    func set(_ raw: CGFloat) {
        let clamped = CGFloat(LearnHeroCompress.clamped(offset: Double(raw)))
        if clamped != offset { offset = clamped }
    }
}

/// Put on Learn's List: reads the list's own scroll offset (iOS 18 and later). Earlier systems have no such API, so the
/// hero carries a `LearnHeroScrollFallback` probe instead.
struct LearnHeroScrollReader: ViewModifier {
    let scroll: LearnHeroScroll

    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content.onScrollGeometryChange(for: CGFloat.self) { geometry in
                CGFloat(LearnHeroCompress.clamped(offset: Double(geometry.contentOffset.y + geometry.contentInsets.top)))
            } action: { _, y in
                scroll.set(y)
            }
        } else {
            content
        }
    }
}

/// The hero's slight scale, translate and fade as Learn scrolls. Nothing at all under Reduce Motion. The transforms come
/// first and the iOS 17 probe last, so the probe measures the row where it sits, not where the transform moved it.
struct LearnHeroCompressModifier: ViewModifier {
    let scroll: LearnHeroScroll
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        let v = LearnHeroCompress.values(offset: Double(scroll.offset), reduceMotion: reduceMotion)
        content
            .scaleEffect(CGFloat(v.scale), anchor: .top)
            .offset(y: CGFloat(v.offsetY))
            .opacity(v.opacity)
            .background {
                if #available(iOS 18.0, *) {
                    EmptyView()
                } else if !reduceMotion {
                    LearnHeroScrollFallback(scroll: scroll)
                }
            }
    }
}

private struct LearnHeroTopKey: PreferenceKey {
    static var defaultValue: CGFloat? { nil }
    static func reduce(value: inout CGFloat?, nextValue: () -> CGFloat?) { value = value ?? nextValue() }
}

/// iOS 17: the hero row's own top edge, against where it first sat. It is the first row on Learn, so it is not recycled
/// until the learner has scrolled far past it, and by then the hero is fully compressed anyway.
private struct LearnHeroScrollFallback: View {
    let scroll: LearnHeroScroll
    @State private var baseline: CGFloat?

    var body: some View {
        GeometryReader { proxy in
            Color.clear.preference(key: LearnHeroTopKey.self, value: proxy.frame(in: .global).minY)
        }
        .accessibilityHidden(true)
        .onPreferenceChange(LearnHeroTopKey.self) { minY in
            guard let minY else { return }
            if baseline == nil { baseline = minY }
            // Pulled down (minY above baseline) is 0; scrolled up grows.
            scroll.set((baseline ?? minY) - minY)
        }
    }
}

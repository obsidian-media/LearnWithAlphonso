import Foundation

/// How Learn's Up next hero compresses as the list scrolls (a slight scale, a small translate and a fade; transform and
/// opacity only). The same constants as the web hero (src/components/learn/LearnHero.tsx).
public enum LearnHeroCompress {
    /// The scroll distance, in points, over which the hero reaches its fully compressed look.
    public static let distance: Double = 220
    public static let maxScaleLoss: Double = 0.08
    public static let maxTranslate: Double = 16
    public static let maxFade: Double = 0.35

    public struct Values: Equatable, Sendable {
        public let scale: Double
        public let offsetY: Double
        public let opacity: Double
    }

    /// The hero at rest: what Reduce Motion always shows.
    public static let rest = Values(scale: 1, offsetY: 0, opacity: 1)

    /// 0 at the top of the list (and while it is pulled down), 1 from `distance` on.
    public static func progress(offset: Double) -> Double {
        guard offset.isFinite else { return 0 }
        return min(1, max(0, offset / distance))
    }

    /// The offset worth keeping: 0 to `distance`. Outside that window the hero looks the same, so nothing past it needs to
    /// be written to the observable that re-renders the hero.
    public static func clamped(offset: Double) -> Double {
        guard offset.isFinite else { return 0 }
        return min(distance, max(0, offset))
    }

    public static func values(offset: Double, reduceMotion: Bool) -> Values {
        if reduceMotion { return rest }
        let p = progress(offset: offset)
        return Values(scale: 1 - maxScaleLoss * p, offsetY: maxTranslate * p, opacity: 1 - maxFade * p)
    }
}

/// What Learn's climbing map last drew, per account and unit, so that coming back to Learn after a lesson can play the difference:
/// the finished node's check pops, the gold trail grows to the next node and that node lights up. A pure value: the app
/// keeps one for the life of the process (web keeps a module-level map, src/lib/learn-map-memory.ts). A first visit has
/// nothing remembered and so nothing to play. Remembered per ACCOUNT as well as per unit: another learner signing in on the
/// same device never gets a celebration built from the previous learner's count.
public struct LearnMapMemory: Equatable, Sendable {
    private var drawn: [String: Int] = [:]

    public init() {}

    private static func key(_ userID: String?, _ unitID: String) -> String { "\(userID ?? "")|\(unitID)" }

    /// The finished-lesson count the map should START from: what it last drew when that is behind `done`; otherwise
    /// `done` itself (a first visit, another account, or a count that went down, such as a reset).
    public func startCount(userID: String?, unitID: String, done: Int) -> Int {
        if let before = drawn[Self.key(userID, unitID)], before < done { return before }
        return done
    }

    /// The node indexes (bottom of the climb first) that finished since the map was last drawn.
    public func newlyFinished(userID: String?, unitID: String, done: Int) -> Range<Int> {
        startCount(userID: userID, unitID: unitID, done: done)..<done
    }

    public mutating func record(userID: String?, unitID: String, done: Int) {
        drawn[Self.key(userID, unitID)] = done
    }

    public mutating func reset() {
        drawn.removeAll()
    }

    /// How far along a trail (0 to 1, by length) its first `pointIndex + 1` points reach. `segmentLengths[i]` is the
    /// distance from point i to point i + 1. An index past the end is the whole trail; a trail with no length is 0.
    public static func trailFraction(segmentLengths: [Double], pointIndex: Int) -> Double {
        let total = segmentLengths.reduce(0, +)
        guard total > 0, pointIndex > 0 else { return 0 }
        let walked = segmentLengths.prefix(pointIndex).reduce(0, +)
        return min(1, max(0, walked / total))
    }
}

/// Runs one refresh at a time. A request that arrives while one is running is dropped, unless it is forced (a lesson's
/// own signal): that one is remembered and runs once, right after the running one ends, so a sync that finished in the
/// middle of a refresh is never missed.
public struct RefreshCoalescer: Equatable, Sendable {
    public private(set) var inFlight = false
    public private(set) var rerunQueued = false

    public init() {}

    /// true: the caller starts a refresh now. false: dropped, or queued behind the running one.
    public mutating func request(force: Bool) -> Bool {
        if !inFlight {
            inFlight = true
            return true
        }
        if force { rerunQueued = true }
        return false
    }

    /// Called when a refresh ends. true: a forced request arrived meanwhile, so the caller refreshes once more.
    public mutating func finish() -> Bool {
        if rerunQueued {
            rerunQueued = false
            return true
        }
        inFlight = false
        return false
    }
}

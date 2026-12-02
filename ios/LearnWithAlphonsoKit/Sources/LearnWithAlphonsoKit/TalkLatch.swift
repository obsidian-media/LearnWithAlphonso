import Foundation

/// The hold-or-tap rule of the talk button as a small value, so it can be tested without a screen (the Android twin is
/// `TalkLatch.kt`, the web's is in `PracticeCall.tsx`). A press released within `SayItRight.latchSeconds` is a tap: it
/// leaves the recording on, and the next tap, or a long hold's release, sends it.
public struct TalkLatch: Equatable, Sendable {
    /// When the press in progress began; nil when none is.
    public private(set) var pressStartedAt: Date?
    private var wasRecording = false

    public init() {}

    /// A press began. True when it should start a recording (one is not already running), which is false for the second
    /// tap of a tap-to-start, tap-to-stop pair.
    @discardableResult
    public mutating func press(recording: Bool, now: Date) -> Bool {
        pressStartedAt = now
        wasRecording = recording
        return !recording
    }

    /// The press ended. True when the recording should be sent: after a real hold, on the second tap, or when the gesture
    /// did not complete (a cancelled press always ends the turn). A quick first tap returns false and keeps recording.
    public mutating func release(now: Date, completed: Bool) -> Bool {
        defer { pressStartedAt = nil }
        guard let start = pressStartedAt else { return false }
        guard completed else { return true }
        return SayItRight.releaseStops(heldSeconds: now.timeIntervalSince(start), wasRecording: wasRecording)
    }

    /// Forgets the press in progress (a cancelled gesture, or an activation that handled the turn itself).
    public mutating func reset() { pressStartedAt = nil }
}

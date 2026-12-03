import Foundation

/// The talk button's words and its recording cap, the same on iOS, Android and the web (`src/lib/talk-input.ts`,
/// `core/logic/TalkInput.kt`; a source guard keeps the three identical).
///
/// Owner decision 2026-12-02, answering whether to add a tap alternative to hold-to-talk: "yes and also we should add
/// hands free option too , no ?". Every talk button is hold-to-talk OR tap to start and tap to stop, so nobody who
/// cannot hold a press (Switch Control, a motor impairment, a tired thumb) is shut out. Hands-free is the other half.
public enum TalkInput {
    /// The button's spoken name. Kept as the one name the screens had before the tap option, so the labels do not move.
    public static let label = "Hold to talk"
    /// Spoken after the label by VoiceOver, TalkBack and other screen readers.
    public static let hint = "Hold, speak, then let go to send. Or tap once to start and tap again to stop."
    public static let stateRecording = "Recording"
    public static let stateReady = "Ready"
    /// The visible line under or near the button while it is idle.
    public static let idleLine = "Hold to talk, or tap to start and tap to stop."
    /// The visible line while it records.
    public static let recordingLine = "Listening. Let go or tap to send."
    /// Shown when a turn had no words and hands-free is off.
    public static let didntCatch = "Didn't catch that. Hold the button, or tap it, while you speak."
    /// A recording a learner started with a tap and forgot stops and sends itself after this long.
    public static let maxRecordSeconds = 60.0
}

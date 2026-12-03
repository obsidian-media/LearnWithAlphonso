import Foundation

/// The words of hands-free on the one-shot exercises (Say it right, Say the picture, the lesson speaking card, the
/// phrasebook), the same on the web and Android (`tests/fixtures/one-shot-hands-free-copy.json`; a guard keeps them
/// identical). The paused lines are calls' own (`HandsFreeCopy`).
public enum OneShotHandsFreeCopy {
    public static func firstUseBody(partner: String) -> String {
        "\(partner) listens after each word and checks it when you pause, while this screen stays open. It pauses after 8 seconds of quiet and after background noise, and anything it hears is sent for transcription like a held recording. Don't use it while driving or anywhere you need your full attention. Best with earbuds or a quiet room."
    }
    public static let subtitleOff = "Talks back and listens for you"
    public static let subtitleOn = "On"
    public static let subtitlePaused = "On, paused"
    public static let waiting = "Your turn in a moment"
    public static let listening = "Listening. Just say it."
    public static let checking = "Checking"
    public static func nextIn(_ seconds: Int) -> String { "Next word in \(seconds)\u{2026}" }
    public static let nextNow = "Next now"
    public static let loopBack = "Back to the first phrase"

    /// The line under a one-shot exercise's mic while hands-free is on (nil when there is nothing to say).
    public static func statusLine(_ status: HandsFreeLoop.Status) -> String? {
        switch status {
        case .off: return nil
        case .waiting: return waiting
        case .listening: return listening
        default: return HandsFreeCopy.statusLine(status)
        }
    }

    /// The switch's own second line.
    public static func subtitle(_ status: HandsFreeLoop.Status) -> String {
        if status == .off { return subtitleOff }
        if case .paused = status { return subtitlePaused }
        return subtitleOn
    }
}

/// The one-shot exercises share ONE hands-free setting, separate from calls'. Owner decision 2026-12-02: "to keep it
/// simple, all one-shot screens share ONE hands-free setting ... turning it on in one place turns it on everywhere,
/// remembered per device, with the same once-per-device safety note. Separate from calls' hands-free."
public struct OneShotHandsFreePreference {
    public static let key = "handsFree.oneShot.v1"
    private let defaults: UserDefaults
    public init(defaults: UserDefaults = .standard) { self.defaults = defaults }
    public var isOn: Bool { defaults.bool(forKey: Self.key) }
    public func remember(_ on: Bool) { defaults.set(on, forKey: Self.key) }
    /// On, and the once-per-device safety note was already confirmed (so the note can never be skipped).
    public var shouldStartOn: Bool { isOn && defaults.bool(forKey: HandsFreeCopy.noteSeenKey) }
}

/// What a one-shot screen asks of the voice controller, as a pure rule so it can be tested: hands-free listens only
/// while the learner has it on, the screen is waiting for an answer, and the word is not being played (half-duplex).
public enum OneShotHandsFreeRule {
    public static func shouldListen(switchOn: Bool, waitingForAnswer: Bool, modelPlaying: Bool) -> Bool {
        switchOn && waitingForAnswer && !modelPlaying
    }

    /// The word is being said to the learner: asked for but not yet started, being fetched, or playing. A clip that is
    /// merely "playing" is not enough (it is set only after the TTS fetch), so the mic would open under the prompt.
    public static func wordBeingSaid(awaitingFirstWord: Bool, preparing: Bool, playing: Bool) -> Bool {
        awaitingFirstWord || preparing || playing
    }

    /// Hands-free says the word itself when a new one arrives; until that has been asked for, the screen is not yet
    /// waiting for an answer (the gap between the switch going on and the word starting).
    public static func awaitingFirstWord(switchOn: Bool, isAsk: Bool, saidRound: Int?, round: Int) -> Bool {
        switchOn && isAsk && saidRound != round
    }

    /// The next word comes by itself this long after a result (Reduce Motion waits for Next instead).
    public static let autoAdvanceSeconds = 2.0

    /// The phrasebook row after `from`, and whether that loops back to the first (which it says out loud).
    public static func nextLoopRow(from: Int, count: Int) -> (row: Int, loopedBack: Bool) {
        let row = (from + 1) % max(count, 1)
        return (row, row == 0 && count > 1)
    }
}

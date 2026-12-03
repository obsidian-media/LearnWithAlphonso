import XCTest
@testable import LearnWithAlphonsoKit

final class OneShotHandsFreeTests: XCTestCase {
    func testItListensOnlyWhileWaitingForAnAnswerAndNotUnderTheWord() {
        XCTAssertTrue(OneShotHandsFreeRule.shouldListen(switchOn: true, waitingForAnswer: true, modelPlaying: false))
        XCTAssertFalse(OneShotHandsFreeRule.shouldListen(switchOn: false, waitingForAnswer: true, modelPlaying: false))
        XCTAssertFalse(OneShotHandsFreeRule.shouldListen(switchOn: true, waitingForAnswer: false, modelPlaying: false))
        XCTAssertFalse(OneShotHandsFreeRule.shouldListen(switchOn: true, waitingForAnswer: true, modelPlaying: true))
    }

    /// The review's blocker as behaviour: drive the real loop the way a screen does, and the mic opens only at the end.
    func testTheMicNeverOpensWhileThePromptIsAskedForFetchedOrSpoken() {
        var loop = HandsFreeLoop(tuning: .hector)
        var effects: [HandsFreeLoop.Effect] = []
        // What the screen decides on each state, exactly as PronunciationView does.
        func sync(awaiting: Bool, preparing: Bool, playing: Bool) {
            let said = OneShotHandsFreeRule.wordBeingSaid(awaitingFirstWord: awaiting, preparing: preparing, playing: playing)
            let listen = OneShotHandsFreeRule.shouldListen(switchOn: true, waitingForAnswer: true, modelPlaying: said)
            effects += loop.handle(listen ? .enable : .disable)
        }
        // The switch has just gone on: the word has not been asked for yet.
        sync(awaiting: OneShotHandsFreeRule.awaitingFirstWord(switchOn: true, isAsk: true, saidRound: nil, round: 0), preparing: false, playing: false)
        // Asked for and being fetched: no clip is playing yet.
        sync(awaiting: false, preparing: true, playing: false)
        // The clip is playing.
        sync(awaiting: false, preparing: false, playing: true)
        XCTAssertEqual(effects, [], "the mic opened under or before the word")
        // The word has finished.
        sync(awaiting: false, preparing: false, playing: false)
        XCTAssertEqual(effects, [.beginTurn])
    }

    func testTheNextRoundWaitsForItsOwnWord() {
        XCTAssertTrue(OneShotHandsFreeRule.awaitingFirstWord(switchOn: true, isAsk: true, saidRound: 0, round: 1))
        XCTAssertFalse(OneShotHandsFreeRule.awaitingFirstWord(switchOn: true, isAsk: true, saidRound: 1, round: 1))
        XCTAssertFalse(OneShotHandsFreeRule.awaitingFirstWord(switchOn: false, isAsk: true, saidRound: nil, round: 1))
    }

    func testTheNextWordComesAfterTwoSeconds() {
        XCTAssertEqual(OneShotHandsFreeRule.autoAdvanceSeconds, 2.0)
    }

    func testThePhrasebookLoopsBackToTheFirstAndSaysSo() {
        XCTAssertEqual(OneShotHandsFreeRule.nextLoopRow(from: 0, count: 4).row, 1)
        XCTAssertFalse(OneShotHandsFreeRule.nextLoopRow(from: 2, count: 4).loopedBack)
        let wrap = OneShotHandsFreeRule.nextLoopRow(from: 3, count: 4)
        XCTAssertEqual(wrap.row, 0)
        XCTAssertTrue(wrap.loopedBack)
        XCTAssertFalse(OneShotHandsFreeRule.nextLoopRow(from: 0, count: 1).loopedBack)
    }

    func testTheSettingIsSeparateFromCallsAndNeedsTheNote() {
        let defaults = UserDefaults(suiteName: "oneshot-\(UUID().uuidString)")!
        let pref = OneShotHandsFreePreference(defaults: defaults)
        pref.remember(true)
        XCTAssertTrue(pref.isOn)
        XCTAssertFalse(pref.shouldStartOn, "the safety note has not been confirmed")
        defaults.set(true, forKey: HandsFreeCopy.noteSeenKey)
        XCTAssertTrue(pref.shouldStartOn)
        XCTAssertFalse(HandsFreePreference(defaults: defaults).isPreferred, "calls' choice is untouched")
    }

    func testTheLines() {
        XCTAssertEqual(OneShotHandsFreeCopy.nextIn(2), "Next word in 2\u{2026}")
        XCTAssertEqual(OneShotHandsFreeCopy.statusLine(.waiting), "Your turn in a moment")
        XCTAssertEqual(OneShotHandsFreeCopy.statusLine(.listening), "Listening. Just say it.")
        XCTAssertNil(OneShotHandsFreeCopy.statusLine(.off))
        XCTAssertEqual(OneShotHandsFreeCopy.subtitle(.off), "Talks back and listens for you")
        XCTAssertEqual(OneShotHandsFreeCopy.subtitle(.paused(.byLearner)), "On, paused")
    }
}

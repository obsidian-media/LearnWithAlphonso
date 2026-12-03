import XCTest
@testable import LearnWithAlphonsoKit

final class OneShotHandsFreeTests: XCTestCase {
    func testItListensOnlyWhileWaitingForAnAnswerAndNotUnderTheWord() {
        XCTAssertTrue(OneShotHandsFreeRule.shouldListen(switchOn: true, waitingForAnswer: true, modelPlaying: false))
        XCTAssertFalse(OneShotHandsFreeRule.shouldListen(switchOn: false, waitingForAnswer: true, modelPlaying: false))
        XCTAssertFalse(OneShotHandsFreeRule.shouldListen(switchOn: true, waitingForAnswer: false, modelPlaying: false))
        XCTAssertFalse(OneShotHandsFreeRule.shouldListen(switchOn: true, waitingForAnswer: true, modelPlaying: true))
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

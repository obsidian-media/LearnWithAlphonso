import XCTest
@testable import LearnWithAlphonsoKit

/// Hold to talk, or tap to start and tap to stop: the behaviour, not the source text.
final class TalkLatchTests: XCTestCase {
    private let t0 = Date(timeIntervalSince1970: 1_000)

    func testARealHoldStartsAndItsReleaseSends() {
        var latch = TalkLatch()
        XCTAssertTrue(latch.press(recording: false, now: t0))
        XCTAssertTrue(latch.release(now: t0.addingTimeInterval(0.6), completed: true))
    }

    func testAQuickTapStartsAndKeepsRecording() {
        var latch = TalkLatch()
        XCTAssertTrue(latch.press(recording: false, now: t0))
        XCTAssertFalse(latch.release(now: t0.addingTimeInterval(0.08), completed: true))
    }

    func testTheSecondTapSendsAndDoesNotStartAnother() {
        var latch = TalkLatch()
        XCTAssertFalse(latch.press(recording: true, now: t0))
        XCTAssertTrue(latch.release(now: t0.addingTimeInterval(0.05), completed: true))
    }

    func testACancelledPressAlwaysEndsTheTurn() {
        var latch = TalkLatch()
        _ = latch.press(recording: false, now: t0)
        XCTAssertTrue(latch.release(now: t0.addingTimeInterval(0.05), completed: false))
    }

    func testAResetForgetsTheStalePressSoTheNextTapIsATap() {
        var latch = TalkLatch()
        _ = latch.press(recording: false, now: t0)
        latch.reset()
        XCTAssertNil(latch.pressStartedAt)
        // A new quick tap a minute later is still a tap, not a "long hold" measured from the stale start.
        let later = t0.addingTimeInterval(60)
        XCTAssertTrue(latch.press(recording: false, now: later))
        XCTAssertFalse(latch.release(now: later.addingTimeInterval(0.1), completed: true))
    }

    func testACancelledGestureEndsTheTurnSoNoRecordingRunsToTheCap() {
        var latch = TalkLatch()
        _ = latch.press(recording: false, now: t0)
        let id = latch.pressID
        // No onEnded ever came: the check for that press ends the turn.
        XCTAssertTrue(latch.cancel(ifPressID: id, now: t0.addingTimeInterval(0.08)))
        XCTAssertNil(latch.pressStartedAt)
    }

    func testACancelCheckNeverTouchesANewerPress() {
        var latch = TalkLatch()
        _ = latch.press(recording: false, now: t0)
        let stale = latch.pressID
        // A new press begins inside the check's delay.
        _ = latch.press(recording: false, now: t0.addingTimeInterval(0.04))
        XCTAssertFalse(latch.cancel(ifPressID: stale, now: t0.addingTimeInterval(0.08)))
        XCTAssertNotNil(latch.pressStartedAt)
        // The newer press still behaves: a quick release is a tap that keeps recording.
        XCTAssertFalse(latch.release(now: t0.addingTimeInterval(0.1), completed: true))
    }

    func testACancelCheckAfterANormalEndDoesNothing() {
        var latch = TalkLatch()
        _ = latch.press(recording: false, now: t0)
        let id = latch.pressID
        _ = latch.release(now: t0.addingTimeInterval(0.6), completed: true)
        XCTAssertFalse(latch.cancel(ifPressID: id, now: t0.addingTimeInterval(0.7)))
    }

    func testAReleaseWithNoPressDoesNothing() {
        var latch = TalkLatch()
        XCTAssertFalse(latch.release(now: t0, completed: true))
    }
}

import XCTest
@testable import LearnWithAlphonsoKit

final class LearnFollowUpsTests: XCTestCase {
    // MARK: Hero compress-on-scroll curve

    func testHeroIsAtRestAtTheTopAndWhilePulledDown() {
        XCTAssertEqual(LearnHeroCompress.values(offset: 0, reduceMotion: false), LearnHeroCompress.rest)
        XCTAssertEqual(LearnHeroCompress.values(offset: -80, reduceMotion: false), LearnHeroCompress.rest)
        XCTAssertEqual(LearnHeroCompress.values(offset: .nan, reduceMotion: false), LearnHeroCompress.rest)
    }

    func testHeroCompressesSlightlyAndStopsAtTheLimit() {
        let half = LearnHeroCompress.values(offset: LearnHeroCompress.distance / 2, reduceMotion: false)
        XCTAssertEqual(half.scale, 1 - LearnHeroCompress.maxScaleLoss / 2, accuracy: 1e-9)
        XCTAssertEqual(half.offsetY, LearnHeroCompress.maxTranslate / 2, accuracy: 1e-9)
        XCTAssertEqual(half.opacity, 1 - LearnHeroCompress.maxFade / 2, accuracy: 1e-9)
        let far = LearnHeroCompress.values(offset: 5000, reduceMotion: false)
        XCTAssertEqual(far.scale, 0.92, accuracy: 1e-9)
        XCTAssertEqual(far.offsetY, 16, accuracy: 1e-9)
        XCTAssertEqual(far.opacity, 0.65, accuracy: 1e-9)
        // Never fades out, never shrinks to nothing: it is a slight effect.
        XCTAssertGreaterThan(far.opacity, 0.5)
        XCTAssertGreaterThan(far.scale, 0.9)
    }

    func testHeroCurveIsMonotonic() {
        var last = LearnHeroCompress.values(offset: 0, reduceMotion: false)
        for offset in stride(from: 10.0, through: 300.0, by: 10.0) {
            let now = LearnHeroCompress.values(offset: offset, reduceMotion: false)
            XCTAssertLessThanOrEqual(now.scale, last.scale)
            XCTAssertGreaterThanOrEqual(now.offsetY, last.offsetY)
            XCTAssertLessThanOrEqual(now.opacity, last.opacity)
            last = now
        }
    }

    func testScrollOffsetIsClampedToTheCompressWindow() {
        XCTAssertEqual(LearnHeroCompress.clamped(offset: -50), 0)
        XCTAssertEqual(LearnHeroCompress.clamped(offset: 100), 100)
        XCTAssertEqual(LearnHeroCompress.clamped(offset: 9000), LearnHeroCompress.distance)
        XCTAssertEqual(LearnHeroCompress.clamped(offset: .infinity), 0)
        // Clamping never changes how the hero looks.
        for offset in [-10.0, 0, 120, 220, 800] {
            XCTAssertEqual(
                LearnHeroCompress.values(offset: LearnHeroCompress.clamped(offset: offset), reduceMotion: false),
                LearnHeroCompress.values(offset: offset, reduceMotion: false))
        }
    }

    func testReduceMotionNeverCompressesTheHero() {
        XCTAssertEqual(LearnHeroCompress.values(offset: 400, reduceMotion: true), LearnHeroCompress.rest)
    }

    // MARK: Map memory (what the return animation plays)

    func testFirstVisitPlaysNothing() {
        let memory = LearnMapMemory()
        XCTAssertEqual(memory.startCount(userID: "a", unitID: "u1", done: 3), 3)
        XCTAssertTrue(memory.newlyFinished(userID: "a", unitID: "u1", done: 3).isEmpty)
    }

    func testReturningAfterALessonPlaysTheNewlyFinishedNode() {
        var memory = LearnMapMemory()
        memory.record(userID: "a", unitID: "u1", done: 2)
        // One lesson finished meanwhile: it starts drawn at 2 and the node at index 2 is the one that pops.
        XCTAssertEqual(memory.startCount(userID: "a", unitID: "u1", done: 3), 2)
        XCTAssertEqual(Array(memory.newlyFinished(userID: "a", unitID: "u1", done: 3)), [2])
        // Several at once (offline lessons that synced together).
        XCTAssertEqual(Array(memory.newlyFinished(userID: "a", unitID: "u1", done: 5)), [2, 3, 4])
    }

    func testMemoryIsPerUnitAndNothingPlaysWhenTheCountHasNotMoved() {
        var memory = LearnMapMemory()
        memory.record(userID: "a", unitID: "u1", done: 2)
        XCTAssertTrue(memory.newlyFinished(userID: "a", unitID: "u1", done: 2).isEmpty)
        XCTAssertTrue(memory.newlyFinished(userID: "a", unitID: "u2", done: 4).isEmpty)
    }

    func testACountThatWentDownPlaysNothing() {
        var memory = LearnMapMemory()
        memory.record(userID: "a", unitID: "u1", done: 5)
        XCTAssertEqual(memory.startCount(userID: "a", unitID: "u1", done: 1), 1)
        XCTAssertTrue(memory.newlyFinished(userID: "a", unitID: "u1", done: 1).isEmpty)
    }

    func testAnotherAccountOnTheSameUnitPlaysNothing() {
        var memory = LearnMapMemory()
        memory.record(userID: "a", unitID: "u1", done: 2)
        // Account B signs in on this device and has 5 done in the same unit: nothing is "just finished" for B.
        XCTAssertEqual(memory.startCount(userID: "b", unitID: "u1", done: 5), 5)
        XCTAssertTrue(memory.newlyFinished(userID: "b", unitID: "u1", done: 5).isEmpty)
        XCTAssertTrue(memory.newlyFinished(userID: nil, unitID: "u1", done: 5).isEmpty)
        // And A still gets its own replay.
        XCTAssertEqual(Array(memory.newlyFinished(userID: "a", unitID: "u1", done: 3)), [2])
    }

    func testResetForgetsEverything() {
        var memory = LearnMapMemory()
        memory.record(userID: "a", unitID: "u1", done: 1)
        memory.reset()
        XCTAssertEqual(memory.startCount(userID: "a", unitID: "u1", done: 4), 4)
    }

    func testTrailFractionIsByLength() {
        // Three segments of 10, 30 and 60: the whole trail is 100 long.
        let lengths = [10.0, 30.0, 60.0]
        XCTAssertEqual(LearnMapMemory.trailFraction(segmentLengths: lengths, pointIndex: 0), 0)
        XCTAssertEqual(LearnMapMemory.trailFraction(segmentLengths: lengths, pointIndex: 1), 0.1, accuracy: 1e-9)
        XCTAssertEqual(LearnMapMemory.trailFraction(segmentLengths: lengths, pointIndex: 2), 0.4, accuracy: 1e-9)
        XCTAssertEqual(LearnMapMemory.trailFraction(segmentLengths: lengths, pointIndex: 3), 1, accuracy: 1e-9)
        XCTAssertEqual(LearnMapMemory.trailFraction(segmentLengths: lengths, pointIndex: 99), 1, accuracy: 1e-9)
        XCTAssertEqual(LearnMapMemory.trailFraction(segmentLengths: [], pointIndex: 2), 0)
    }

    // MARK: Refresh coalescing

    func testASecondRequestDuringARunIsDropped() {
        var c = RefreshCoalescer()
        XCTAssertTrue(c.request(force: false))
        XCTAssertFalse(c.request(force: false))
        XCTAssertFalse(c.finish(), "a dropped foreground refresh queues nothing")
        XCTAssertFalse(c.inFlight)
    }

    func testAForcedRequestDuringARunRunsOnceAfterIt() {
        var c = RefreshCoalescer()
        XCTAssertTrue(c.request(force: false))
        XCTAssertFalse(c.request(force: true))
        XCTAssertFalse(c.request(force: true), "two forced requests still queue one re-run")
        XCTAssertTrue(c.finish(), "the forced one runs after the one in flight")
        XCTAssertTrue(c.inFlight)
        XCTAssertFalse(c.finish(), "and only once")
        XCTAssertFalse(c.inFlight)
    }

    func testARequestAfterTheRunEndsStartsAFreshOne() {
        var c = RefreshCoalescer()
        XCTAssertTrue(c.request(force: true))
        XCTAssertFalse(c.finish())
        XCTAssertTrue(c.request(force: false))
    }

    // MARK: Path-ready watchdog

    func testPathReadyWatchdogWaitsLongerThanTheOldTwoSeconds() {
        XCTAssertGreaterThan(Double(PathReadySheet.watchdogChecks) * PathReadySheet.watchdogCheckSeconds, 2)
        XCTAssertGreaterThanOrEqual(PathReadySheet.watchdogChecks, 2, "it looks again before putting the sheet away")
    }
}

import Foundation
import XCTest
@testable import LearnWithAlphonsoKit

/// The iPhone leg of the shared streak freeze copy (tests/fixtures/streak-freeze-copy.json). Fixtures/streak-freeze-copy.json
/// here is a byte-for-byte copy; the web vitest guard fails when they differ. Every assertion reads the fixture's
/// value, never the Kit's own constant, so a changed word in either place turns this red.
final class StreakFreezeCopyTests: XCTestCase {
    private struct Fact: Decodable { let title: String; let body: String }
    private struct CountCase: Decodable { let freezes: Int; let text: String }
    private struct ZeroCase: Decodable { let streak: Int; let line: String }
    private struct SavedCase: Decodable { let savedToday: Bool; let streak: Int; let freezes: Int; let body: String }
    private struct Fixture: Decodable {
        let sheetTitle: String
        let sheetSubtitle: String
        let sheetDone: String
        let facts: [Fact]
        let savedKicker: String
        let savedTitle: String
        let savedDone: String
        let countCases: [CountCase]
        let zeroLineCases: [ZeroCase]
        let savedBodyCases: [SavedCase]
    }

    private func loadFixture() throws -> Fixture {
        let url = try XCTUnwrap(
            Bundle.module.url(forResource: "streak-freeze-copy", withExtension: "json", subdirectory: "Fixtures"))
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }

    func testTheFixedStringsMatchTheFixture() throws {
        let f = try loadFixture()
        XCTAssertEqual(StreakFreezeCopy.sheetTitle, f.sheetTitle)
        XCTAssertEqual(StreakFreezeCopy.sheetSubtitle, f.sheetSubtitle)
        XCTAssertEqual(StreakFreezeCopy.sheetDone, f.sheetDone)
        XCTAssertEqual(StreakFreezeCopy.savedKicker, f.savedKicker)
        XCTAssertEqual(StreakFreezeCopy.savedTitle, f.savedTitle)
        XCTAssertEqual(StreakFreezeCopy.savedDone, f.savedDone)
    }

    func testTheFourFactsMatchTheFixtureInOrder() throws {
        let f = try loadFixture()
        XCTAssertEqual(f.facts.count, 4)
        XCTAssertEqual(StreakFreezeCopy.facts.count, f.facts.count)
        for (kit, fixture) in zip(StreakFreezeCopy.facts, f.facts) {
            XCTAssertEqual(kit.title, fixture.title)
            XCTAssertEqual(kit.body, fixture.body)
        }
    }

    func testCountTextMatchesEveryFixtureCase() throws {
        let f = try loadFixture()
        XCTAssertFalse(f.countCases.isEmpty)
        for c in f.countCases { XCTAssertEqual(StreakFreezeCopy.countText(c.freezes), c.text) }
    }

    func testZeroFreezesLineMatchesEveryFixtureCase() throws {
        let f = try loadFixture()
        XCTAssertFalse(f.zeroLineCases.isEmpty)
        for c in f.zeroLineCases { XCTAssertEqual(StreakFreezeCopy.zeroFreezesLine(streak: c.streak), c.line) }
    }

    func testSavedBodyMatchesEveryFixtureCase() throws {
        let f = try loadFixture()
        XCTAssertFalse(f.savedBodyCases.isEmpty)
        for c in f.savedBodyCases {
            XCTAssertEqual(
                StreakFreezeCopy.savedBody(savedToday: c.savedToday, streak: c.streak, freezes: c.freezes), c.body)
        }
    }

    func testNextMilestoneIsStrictlyAboveTheStreak() {
        XCTAssertEqual(StreakFreezeCopy.nextMilestone(streak: 0), 10)
        XCTAssertEqual(StreakFreezeCopy.nextMilestone(streak: 9), 10)
        XCTAssertEqual(StreakFreezeCopy.nextMilestone(streak: 10), 20)
        XCTAssertEqual(StreakFreezeCopy.nextMilestone(streak: 99), 100)
    }

    func testShouldShowSaved() {
        XCTAssertFalse(StreakFreezeCopy.shouldShowSaved(savedOn: nil, seenOn: nil))
        XCTAssertFalse(StreakFreezeCopy.shouldShowSaved(savedOn: nil, seenOn: "2026-12-01"))
        XCTAssertTrue(StreakFreezeCopy.shouldShowSaved(savedOn: "2026-12-01", seenOn: nil))
        XCTAssertFalse(StreakFreezeCopy.shouldShowSaved(savedOn: "2026-12-01", seenOn: "2026-12-01"))
        XCTAssertTrue(StreakFreezeCopy.shouldShowSaved(savedOn: "2026-12-11", seenOn: "2026-12-01"))
    }

    func testSeenKeyIsPerAccount() {
        XCTAssertNotEqual(StreakFreezeCopy.seenKey(userID: "a"), StreakFreezeCopy.seenKey(userID: "b"))
        XCTAssertEqual(StreakFreezeCopy.seenKey(userID: "u1"), "lwa.freezeSavedSeen.v1.u1")
    }
}

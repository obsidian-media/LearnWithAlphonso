import Foundation
import XCTest
@testable import LearnWithAlphonsoKit

/// The iPhone leg of the shared leave-confirmation copy (tests/fixtures/lesson-leave-copy.json). Fixtures/lesson-leave-copy.json
/// is a byte-for-byte copy; the web vitest guard fails when they differ. Every assertion reads the fixture's value,
/// never the Kit's own constant, so a changed word in either place turns this red.
final class LessonLeaveCopyTests: XCTestCase {
    private struct Confirmation: Decodable { let title: String; let body: String; let stay: String; let leave: String }
    private struct Fixture: Decodable {
        let lessonLeave: Confirmation
        let placementLeave: Confirmation
        let outOfHeartsNotNow: String
    }

    private func loadFixture() throws -> Fixture {
        let url = try XCTUnwrap(
            Bundle.module.url(forResource: "lesson-leave-copy", withExtension: "json", subdirectory: "Fixtures"))
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }

    func testTheWordsMatchTheFixture() throws {
        let f = try loadFixture()
        XCTAssertEqual(LessonLeaveCopy.lesson.title, f.lessonLeave.title)
        XCTAssertEqual(LessonLeaveCopy.lesson.body, f.lessonLeave.body)
        XCTAssertEqual(LessonLeaveCopy.lesson.stay, f.lessonLeave.stay)
        XCTAssertEqual(LessonLeaveCopy.lesson.leave, f.lessonLeave.leave)
        XCTAssertEqual(LessonLeaveCopy.placement.title, f.placementLeave.title)
        XCTAssertEqual(LessonLeaveCopy.placement.body, f.placementLeave.body)
        XCTAssertEqual(LessonLeaveCopy.placement.stay, f.placementLeave.stay)
        XCTAssertEqual(LessonLeaveCopy.placement.leave, f.placementLeave.leave)
        XCTAssertEqual(LessonLeaveCopy.outOfHeartsNotNow, f.outOfHeartsNotNow)
    }

    func testOnlyAnAnsweredRunNeedsTheQuestion() {
        XCTAssertFalse(LessonLeaveCopy.needsConfirmation(answered: 0))
        XCTAssertTrue(LessonLeaveCopy.needsConfirmation(answered: 1))
    }
}

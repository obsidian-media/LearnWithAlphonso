import XCTest
@testable import LearnWithAlphonsoKit

final class LessonTopicIconTests: XCTestCase {
    func testKnownLessonsGetTheirTopic() {
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Morning Habits"), "hot_beverage")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "At Work"), "briefcase")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Free Time"), "headphone")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Evening & Sleep"), "star")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Saying Hello"), "waving_hand")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "At a Caf\u{00E9}"), "hot_beverage")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Asking for Directions"), "compass")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Travel Trouble"), "airplane")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Body & Health 3"), "stethoscope")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Speaking: Everyday Phrases 2"), "studio_microphone")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Listening: Everyday Sentences 1"), "headphone")
    }

    func testUnknownTitlesFallBackToBooks() {
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "Animals 4"), "books")
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: ""), "books")
    }

    func testMatchingIsCaseInsensitive() {
        XCTAssertEqual(LessonTopicIcon.slug(forTitle: "AT WORK"), "briefcase")
    }

    func testAssetNameIsNamespaced() {
        XCTAssertEqual(LessonTopicIcon.assetName(forTitle: "At Work"), "Icon3D/briefcase")
    }

    func testEverySlugExistsInTheSharedIconSet() {
        let shipped = Set(Icon3DCatalog.mapping.values)
        for slug in LessonTopicIcon.allSlugs {
            XCTAssertTrue(shipped.contains(slug), "\(slug) is not in the 3D icon set")
        }
    }
}

import XCTest
@testable import LearnWithAlphonsoKit

final class LearnOptionATests: XCTestCase {
    // MARK: Nothing between the hero and the map

    func testMapSitsDirectlyUnderTheHero() {
        let order = LearnLayout.top(hasClimb: true)
        let hero = order.firstIndex(of: .hero)
        let map = order.firstIndex(of: .map)
        XCTAssertNotNil(hero)
        XCTAssertNotNil(map)
        XCTAssertEqual(map, hero.map { $0 + 1 }, "no card may sit between the Up next hero and the map")
    }

    func testStatusIsFirstAndNoticesComeAfterTheMap() {
        XCTAssertEqual(LearnLayout.top(hasClimb: true), [.status, .hero, .map, .notices])
    }

    func testWithoutAClimbThereIsNoHeroAndNoMap() {
        XCTAssertEqual(LearnLayout.top(hasClimb: false), [.status, .notices])
    }

    // MARK: Review chip

    func testReviewChipIsHiddenAtZeroAndShowsTheCountOtherwise() {
        XCTAssertNil(LearnHeroCopy.reviewChipCount(dueCount: 0))
        XCTAssertNil(LearnHeroCopy.reviewChipSpoken(dueCount: 0))
        XCTAssertNil(LearnHeroCopy.reviewChipCount(dueCount: -3))
        XCTAssertEqual(LearnHeroCopy.reviewChipCount(dueCount: 6), "6")
        XCTAssertEqual(LearnHeroCopy.reviewChipCount(dueCount: 250), "99+")
        XCTAssertEqual(LearnHeroCopy.reviewChipSpoken(dueCount: 1), "1 item to review")
        XCTAssertEqual(LearnHeroCopy.reviewChipSpoken(dueCount: 6), "6 items to review")
    }

    // MARK: Unit numbering matches the map strip

    func testHeroKickerUsesTheMapStripNumberForAUnitAboveOne() throws {
        let timing = try LessonTiming.bundled()
        let units = (1...5).map { n in
            LearnMap.Unit(
                id: "u\(n)", title: "T\(n)",
                lessons: [LearnMap.Lesson(id: "u\(n)l1", title: "L\(n)", subtitle: "s", questionTypes: [], wordCount: 0)])
        }
        let climb = try XCTUnwrap(LearnMap.climb(units: units, completed: ["u1l1", "u2l1"], timing: timing))
        XCTAssertEqual(climb.strip.number, 3)
        XCTAssertEqual(climb.strip.count, 5)
        XCTAssertEqual(
            LearnHeroCopy.kicker(unitNumber: climb.strip.number, unitTitle: climb.strip.name),
            "Up next \u{00B7} Unit 3 \u{00B7} T3")
    }

    // MARK: Review chip: due plus Fix lessons, once each

    private func fixItems(_ json: String) throws -> [PathItem] {
        try JSONDecoder().decode([PathItem].self, from: Data(json.utf8))
    }

    func testFixLessonsAreCountedOnceAndReviewItemsAreNotCountedTwice() throws {
        let items = try fixItems(
            """
            [
              {"type":"lesson","id":"a","title":"A","subtitle":"","minutes":5,"state":"todo","ref":{"kind":"lesson","id":"u1l1"}},
              {"type":"lesson","id":"b","title":"B","subtitle":"","minutes":5,"state":"todo","ref":{"kind":"lesson","id":"u1l1"}},
              {"type":"lesson","id":"c","title":"C","subtitle":"","minutes":5,"state":"done","ref":{"kind":"lesson","id":"u1l2"}},
              {"type":"review","id":"d","title":"D","subtitle":"","minutes":5,"state":"todo","ref":{"kind":"review","id":"r"}},
              {"type":"lesson","id":"e","title":"E","subtitle":"","minutes":5,"state":"todo","ref":{"kind":"lesson","id":"u2l1"}}
            ]
            """)
        let ids = LearnHeroCopy.fixLessonIDs(items)
        XCTAssertEqual(ids, ["u1l1", "u2l1"])
        XCTAssertEqual(LearnHeroCopy.reviewTotal(dueCount: 4, fixLessonIDs: ids), 6)
        XCTAssertEqual(LearnHeroCopy.reviewTotal(dueCount: 0, fixLessonIDs: []), 0)
    }

    func testReviewChipTapOpensReviewWhenDueElseTheFirstFixLesson() {
        XCTAssertEqual(LearnHeroCopy.reviewTap(dueCount: 3, fixLessonIDs: ["x"]), .review)
        XCTAssertEqual(LearnHeroCopy.reviewTap(dueCount: 0, fixLessonIDs: ["x", "y"]), .lesson("x"))
        XCTAssertEqual(LearnHeroCopy.reviewTap(dueCount: 0, fixLessonIDs: []), .nothing)
    }

    func testKicker() {
        XCTAssertEqual(
            LearnHeroCopy.kicker(unitNumber: 2, unitTitle: "The Daily Routine"),
            "Up next \u{00B7} Unit 2 \u{00B7} The Daily Routine")
    }

    // MARK: Placement link

    func testPlacementLinkOnlyWhileTheOfferIsLive() {
        XCTAssertTrue(LearnLayout.showsPlacementLink(placementTaken: false, checking: false, onboardingSettled: true))
        XCTAssertFalse(LearnLayout.showsPlacementLink(placementTaken: true, checking: false, onboardingSettled: true))
        XCTAssertFalse(LearnLayout.showsPlacementLink(placementTaken: false, checking: true, onboardingSettled: true))
        XCTAssertFalse(LearnLayout.showsPlacementLink(placementTaken: false, checking: false, onboardingSettled: false))
    }

    // MARK: Your path is ready, once

    func testPathReadySheetShowsOnceForASuggestedGoal() {
        XCTAssertTrue(PathReadySheet.shouldShow(goalIsSuggested: true, alreadySeen: false, hasCompletedLesson: true))
        XCTAssertFalse(PathReadySheet.shouldShow(goalIsSuggested: true, alreadySeen: true, hasCompletedLesson: true))
        XCTAssertFalse(PathReadySheet.shouldShow(goalIsSuggested: false, alreadySeen: false, hasCompletedLesson: true))
        // Not before the first lesson is done (the web rule).
        XCTAssertFalse(PathReadySheet.shouldShow(goalIsSuggested: true, alreadySeen: false, hasCompletedLesson: false))
    }

    func testPathReadySeenKeyIsPerLearnerAndCourse() {
        XCTAssertNotEqual(PathReadySheet.seenKey(userID: "a", course: "en"), PathReadySheet.seenKey(userID: "b", course: "en"))
        XCTAssertNotEqual(PathReadySheet.seenKey(userID: "a", course: "en"), PathReadySheet.seenKey(userID: "a", course: "fr"))
    }

    // MARK: Rehearsals and Journeys on Practice

    func testNothingRehearsalOnPracticeWhileTheFeatureIsOff() {
        XCTAssertEqual(
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn: false, heroPinned: true, pinned: true, moreLink: true, journeyStrip: false, journeyCard: false)),
            [])
    }

    func testRehearsalRowsFollowTheOldLearnConditions() {
        XCTAssertEqual(
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn: true, heroPinned: false, pinned: false, moreLink: false, journeyStrip: false, journeyCard: false)),
            [.rehearsalEntry])
        XCTAssertEqual(
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn: true, heroPinned: false, pinned: true, moreLink: true, journeyStrip: false, journeyCard: false)),
            [.rehearsalEntry, .rehearsalPinned, .rehearsalMore])
        // Event day: the hero carries the pinned item, so the pinned row is not repeated.
        XCTAssertEqual(
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn: true, heroPinned: true, pinned: true, moreLink: false, journeyStrip: false, journeyCard: false)),
            [.rehearsalHero, .rehearsalEntry])
    }

    func testJourneyRowsDependOnlyOnTheJourneyRead() {
        XCTAssertEqual(
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn: false, heroPinned: false, pinned: false, moreLink: false, journeyStrip: true, journeyCard: true)),
            [.journeyStrip, .journeyCard])
        XCTAssertEqual(
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn: true, heroPinned: false, pinned: false, moreLink: false, journeyStrip: false, journeyCard: true)),
            [.rehearsalEntry, .journeyCard])
    }

    // MARK: Refresh throttle

    func testForegroundRefreshIsThrottledButALessonSignalNeverIs() {
        let now = Date()
        XCTAssertTrue(RefreshThrottle.shouldRun(lastCompleted: nil, now: now, force: false))
        XCTAssertFalse(RefreshThrottle.shouldRun(lastCompleted: now.addingTimeInterval(-5), now: now, force: false))
        XCTAssertTrue(RefreshThrottle.shouldRun(lastCompleted: now.addingTimeInterval(-21), now: now, force: false))
        // The sync-end signal arrives inside the window of the enqueue signal's refresh: it must still run.
        XCTAssertTrue(RefreshThrottle.shouldRun(lastCompleted: now.addingTimeInterval(-1), now: now, force: true))
    }

    // MARK: Team mission and Weekly on Profile

    func testWeeklyHubSectionsFollowTheOldRailConditions() {
        XCTAssertEqual(WeeklyHub.sections(missionPresent: false, challengeCount: 0, questCount: 0, readFailed: false), [])
        XCTAssertEqual(
            WeeklyHub.sections(missionPresent: true, challengeCount: 2, questCount: 1, readFailed: false),
            [.team, .challenges, .quests])
        XCTAssertEqual(
            WeeklyHub.sections(missionPresent: false, challengeCount: 0, questCount: 0, readFailed: true),
            [.loadFailed])
    }

    func testProfileDotOnlyWhileARewardIsWaiting() {
        XCTAssertFalse(WeeklyHub.showsProfileDot(claimableQuestCount: 0))
        XCTAssertTrue(WeeklyHub.showsProfileDot(claimableQuestCount: 1))
    }
}

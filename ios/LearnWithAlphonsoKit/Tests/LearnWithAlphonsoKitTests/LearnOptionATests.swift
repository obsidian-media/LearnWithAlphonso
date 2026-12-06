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
        XCTAssertTrue(PathReadySheet.shouldShow(goalIsSuggested: true, alreadySeen: false))
        XCTAssertFalse(PathReadySheet.shouldShow(goalIsSuggested: true, alreadySeen: true))
        XCTAssertFalse(PathReadySheet.shouldShow(goalIsSuggested: false, alreadySeen: false))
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

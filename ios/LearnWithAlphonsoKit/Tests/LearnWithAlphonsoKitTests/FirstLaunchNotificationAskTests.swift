import XCTest
@testable import LearnWithAlphonsoKit

final class FirstLaunchNotificationAskTests: XCTestCase {
    private func defaults() -> (UserDefaults, () -> Void) {
        let suite = "FirstLaunchNotificationAskTests-\(UUID().uuidString)"
        let d = UserDefaults(suiteName: suite)!
        return (d, { d.removePersistentDomain(forName: suite) })
    }

    // MARK: when it is due

    func testDueForANewLearnerWhoHasNeverBeenAsked() {
        XCTAssertTrue(FirstLaunchNotificationAsk.isDue(permission: .notDetermined, outcome: nil, askedBefore: false))
    }

    func testNeverDueAgainAfterAllowOrNotNow() {
        for outcome in [FirstLaunchAskOutcome.allowed, .notNow] {
            XCTAssertFalse(FirstLaunchNotificationAsk.isDue(permission: .notDetermined, outcome: outcome, askedBefore: false))
        }
    }

    func testNotDueToSomeoneAlreadyGrantedOrDenied() {
        XCTAssertFalse(FirstLaunchNotificationAsk.isDue(permission: .granted, outcome: nil, askedBefore: false))
        XCTAssertFalse(FirstLaunchNotificationAsk.isDue(permission: .denied, outcome: nil, askedBefore: false))
    }

    func testNotDueToSomeoneAlreadyAskedByAnOlderCard() {
        XCTAssertFalse(FirstLaunchNotificationAsk.isDue(permission: .notDetermined, outcome: nil, askedBefore: true))
    }

    func testUnknownPermissionIsNeverDue() {
        XCTAssertFalse(FirstLaunchNotificationAsk.isDue(permission: nil, outcome: nil, askedBefore: false))
    }

    /// Where the system has no runtime dialog, "granted" is not a decision: the screen is still due once.
    func testWithoutARuntimePromptGrantedStillMeansDue() {
        XCTAssertTrue(FirstLaunchNotificationAsk.isDue(permission: .granted, outcome: nil, askedBefore: false, hasRuntimePrompt: false))
        XCTAssertFalse(FirstLaunchNotificationAsk.isDue(permission: .granted, outcome: .notNow, askedBefore: false, hasRuntimePrompt: false))
    }

    // MARK: the store

    func testStoreShowsOnceThenNeverAgain() {
        let (d, cleanup) = defaults()
        defer { cleanup() }
        let store = FirstLaunchAskStore(userID: "a", defaults: d)
        XCTAssertTrue(store.isDue(permission: .notDetermined))
        store.record(.notNow)
        XCTAssertEqual(store.outcome(), .notNow)
        XCTAssertFalse(store.isDue(permission: .notDetermined))
        // Another account on the same phone has its own turn.
        XCTAssertTrue(FirstLaunchAskStore(userID: "b", defaults: d).isDue(permission: .notDetermined))
    }

    func testAnyOlderNotNowCountsAsAsked() {
        let (d, cleanup) = defaults()
        defer { cleanup() }
        let store = FirstLaunchAskStore(userID: "a", defaults: d)
        XCTAssertFalse(store.askedBefore())
        NotificationCardStore(kind: .friends, userID: "a", defaults: d).recordNotNow()
        XCTAssertTrue(store.askedBefore())
        XCTAssertFalse(store.isDue(permission: .notDetermined))
    }

    func testTheLessonCompleteCardsNotNowCountsAsAsked() {
        let (d, cleanup) = defaults()
        defer { cleanup() }
        ReminderPromptStore(defaults: d).recordNotNow()
        XCTAssertTrue(FirstLaunchAskStore(userID: "a", defaults: d).askedBefore())
    }

    // MARK: what Allow turns on, and the words

    func testAllowTurnsOnExactlyTheThreeBenefits() {
        let turned = NotificationPrefs(streak: false, rehearsal: false, friends: false).applying(FirstLaunchNotificationAsk.patch)
        XCTAssertTrue(turned.streak && turned.rehearsal && turned.friends)
        XCTAssertEqual(FirstLaunchNotificationCopy.benefits.map(\.id), ["streak", "rehearsal", "friends"])
    }

    func testCopyIsTheApprovedMockWithNoDashes() {
        XCTAssertEqual(FirstLaunchNotificationCopy.title, "Want a nudge when it matters?")
        XCTAssertEqual(FirstLaunchNotificationCopy.allow, "Allow notifications")
        XCTAssertEqual(FirstLaunchNotificationCopy.notNow, "Not now")
        XCTAssertEqual(FirstLaunchNotificationCopy.footer, "You can change this any time in Settings.")
        var lines = [FirstLaunchNotificationCopy.title, FirstLaunchNotificationCopy.subtitle]
        for b in FirstLaunchNotificationCopy.benefits { lines += [b.title, b.note] }
        for line in lines { XCTAssertFalse(line.contains("\u{2014}"), line) }
    }

    // MARK: the fallback cards

    private func card(_ permission: ReminderPermission, firstLaunch: FirstLaunchAskOutcome?, state: ReminderPromptState = ReminderPromptState()) -> NotificationCardDecision {
        NotificationCardPolicy.decide(
            kind: .friends, permission: permission, prefs: NotificationPrefs(friends: false), isPro: false, state: state,
            now: Date(timeIntervalSince1970: 1_800_000_000), firstLaunch: firstLaunch)
    }

    func testFallbackCardsNeverShowAfterAllowOrAGrant() {
        XCTAssertEqual(card(.granted, firstLaunch: .allowed), .hidden)
        XCTAssertEqual(card(.granted, firstLaunch: nil), .hidden)
        XCTAssertEqual(card(.notDetermined, firstLaunch: .allowed), .hidden)
    }

    func testFallbackCardsStillOfferThemselvesAfterNotNow() {
        XCTAssertEqual(card(.notDetermined, firstLaunch: .notNow), .turnOn)
        XCTAssertEqual(card(.denied, firstLaunch: .notNow), .openSettings)
    }

    func testFallbackCardsKeepTheirOwnAskedLimits() {
        let twice = ReminderPromptState(dismissals: 2, lastDismissedAt: Date(timeIntervalSince1970: 1_000))
        XCTAssertEqual(card(.notDetermined, firstLaunch: .notNow, state: twice), .hidden)
    }

    // MARK: the lesson-complete card

    func testLessonCompleteCardNeverShowsAfterTheFirstLaunchAnswer() {
        let now = Date(timeIntervalSince1970: 1_800_000_000)
        func show(_ outcome: FirstLaunchAskOutcome?) -> Bool {
            ReminderPromptPolicy.shouldShowCard(
                completedLessons: 5, permission: .notDetermined, state: ReminderPromptState(), now: now, firstLaunch: outcome)
        }
        XCTAssertTrue(show(nil), "no answer yet: the older card is unchanged")
        XCTAssertFalse(show(.notNow), "Not now means no nag")
        XCTAssertFalse(show(.allowed))
    }

    // MARK: in the onboarding sequence

    func testTheNotificationScreenComesLastAndOnlyWhenDue() {
        XCTAssertEqual(OnboardingSequence.next(nameConfirmed: false, placementTaken: false, done: [], notificationsDue: true), .displayName)
        XCTAssertEqual(OnboardingSequence.next(nameConfirmed: true, placementTaken: false, done: [], notificationsDue: true), .placement)
        XCTAssertEqual(OnboardingSequence.next(nameConfirmed: true, placementTaken: true, done: [], notificationsDue: true), .notifications)
        XCTAssertNil(OnboardingSequence.next(nameConfirmed: true, placementTaken: true, done: [.notifications], notificationsDue: true))
        XCTAssertNil(OnboardingSequence.next(nameConfirmed: true, placementTaken: true, done: [], notificationsDue: false))
        XCTAssertNil(OnboardingSequence.next(nameConfirmed: true, placementTaken: true, done: [], notificationsDue: nil))
    }

    func testAdvancePresentsTheNotificationScreen() {
        let advance = OnboardingSequence.advance(
            nameConfirmed: true, placementTaken: true, done: [], nameOnboarding: nil, notificationsDue: true)
        XCTAssertEqual(advance.presentation, .notifications)
    }
}

import XCTest
@testable import LearnWithAlphonsoKit

final class NotificationCardPolicyTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private let day: TimeInterval = 86_400
    private let fresh = ReminderPromptState()

    private func hearts(
        _ permission: ReminderPermission? = .notDetermined, prefs: NotificationPrefs? = NotificationPrefs(),
        isPro: Bool? = false, state: ReminderPromptState? = nil, at: Date? = nil
    ) -> NotificationCardDecision {
        NotificationCardPolicy.decide(
            kind: .hearts, permission: permission, prefs: prefs, isPro: isPro, state: state ?? fresh, now: at ?? now)
    }

    /// Friends defaults to on for a new learner, so the card is exercised with it switched off.
    private func friends(
        _ permission: ReminderPermission? = .notDetermined, prefs: NotificationPrefs? = NotificationPrefs(friends: false),
        isPro: Bool? = false, state: ReminderPromptState? = nil, at: Date? = nil, inContext: Bool = true
    ) -> NotificationCardDecision {
        NotificationCardPolicy.decide(
            kind: .friends, permission: permission, prefs: prefs, isPro: isPro, state: state ?? fresh, now: at ?? now,
            inContext: inContext)
    }

    // MARK: hearts

    func testHeartsCardOffersTurnOnToAFreeLearner() {
        XCTAssertEqual(hearts(.notDetermined), .turnOn)
        // Granted: the first-launch screen was the ask; the card is only a fallback and never shows to someone who granted.
        XCTAssertEqual(hearts(.granted), .hidden)
    }

    func testHeartsCardNeverShowsToProLearners() {
        XCTAssertEqual(hearts(isPro: true), .hidden)
        XCTAssertEqual(hearts(.granted, isPro: true), .hidden)
        XCTAssertEqual(hearts(.denied, isPro: true), .hidden)
    }

    func testHeartsCardWaitsWhileProIsUnknown() {
        XCTAssertEqual(hearts(isPro: nil), .hidden)
    }

    func testHeartsSwitchOnHidesTheCardOnlyWhenGranted() {
        let on = NotificationPrefs(hearts: true)
        XCTAssertEqual(hearts(.granted, prefs: on), .hidden)
        XCTAssertEqual(hearts(.notDetermined, prefs: on), .turnOn)
        XCTAssertEqual(hearts(.denied, prefs: on), .openSettings)
    }

    // MARK: friends

    func testFriendsCardOffersTurnOnAndProDoesNotMatter() {
        XCTAssertEqual(friends(.notDetermined), .turnOn)
        XCTAssertEqual(friends(.granted, isPro: true), .hidden)
        XCTAssertEqual(friends(isPro: nil), .turnOn)
    }

    /// `friends` is on by default, so a new learner has never been asked: the card must still ask.
    func testFriendsSwitchOnByDefaultStillAsksUntilGranted() {
        let defaultOn = NotificationPrefs()
        XCTAssertTrue(defaultOn.friends)
        XCTAssertEqual(friends(.notDetermined, prefs: defaultOn), .turnOn)
        XCTAssertEqual(friends(.denied, prefs: defaultOn), .openSettings)
        XCTAssertEqual(friends(.granted, prefs: defaultOn), .hidden)
    }

    func testFriendsCardWaitsForTheFirstFriendAction() {
        XCTAssertEqual(friends(inContext: false), .hidden)
        XCTAssertEqual(friends(.denied, inContext: false), .hidden)
        XCTAssertEqual(friends(inContext: true), .turnOn)
    }

    func testTheSystemDialogIsRequestedOnlyWhileUndetermined() {
        XCTAssertTrue(NotificationCardPolicy.shouldRequestSystemDialog(permission: .notDetermined))
        XCTAssertFalse(NotificationCardPolicy.shouldRequestSystemDialog(permission: .granted))
        XCTAssertFalse(NotificationCardPolicy.shouldRequestSystemDialog(permission: .denied))
    }

    // MARK: unknowns and the system permission

    func testNothingShowsBeforePermissionOrPrefsAreRead() {
        XCTAssertEqual(hearts(nil), .hidden)
        XCTAssertEqual(friends(nil), .hidden)
        XCTAssertEqual(hearts(prefs: nil), .hidden)
        XCTAssertEqual(friends(prefs: nil), .hidden)
    }

    func testDeniedOffersSettingsNeverAnotherAsk() {
        XCTAssertEqual(hearts(.denied), .openSettings)
        XCTAssertEqual(friends(.denied), .openSettings)
        XCTAssertNotEqual(hearts(.denied), .turnOn)
    }

    // MARK: cool-down

    func testNotNowHidesACardForThreeDays() {
        let after = ReminderPromptPolicy.afterNotNow(fresh, now: now)
        XCTAssertEqual(hearts(state: after, at: now), .hidden)
        XCTAssertEqual(hearts(state: after, at: now.addingTimeInterval(3 * day - 1)), .hidden)
        XCTAssertEqual(hearts(state: after, at: now.addingTimeInterval(3 * day)), .turnOn)
        XCTAssertEqual(friends(state: after, at: now.addingTimeInterval(3 * day - 1)), .hidden)
        XCTAssertEqual(friends(state: after, at: now.addingTimeInterval(3 * day)), .turnOn)
    }

    func testCoolDownAppliesToTheSettingsOfferToo() {
        let after = ReminderPromptPolicy.afterNotNow(fresh, now: now)
        XCTAssertEqual(hearts(.denied, state: after, at: now.addingTimeInterval(day)), .hidden)
        XCTAssertEqual(hearts(.denied, state: after, at: now.addingTimeInterval(3 * day)), .openSettings)
    }

    func testASecondNotNowEndsTheOffersForGood() {
        let once = ReminderPromptPolicy.afterNotNow(fresh, now: now)
        let twice = ReminderPromptPolicy.afterNotNow(once, now: now.addingTimeInterval(4 * day))
        XCTAssertEqual(hearts(state: twice, at: now.addingTimeInterval(400 * day)), .hidden)
        XCTAssertEqual(friends(.denied, state: twice, at: now.addingTimeInterval(400 * day)), .hidden)
    }

    func testAClockSetBackwardsDoesNotReopenACardEarly() {
        let after = ReminderPromptPolicy.afterNotNow(fresh, now: now)
        XCTAssertEqual(hearts(state: after, at: now.addingTimeInterval(-10 * day)), .hidden)
    }

    // MARK: what accepting turns on

    func testAcceptingTurnsOnExactlyThatKind() {
        XCTAssertEqual(NotificationCardPolicy.patch(for: .hearts), NotificationPrefsPatch(hearts: true))
        XCTAssertEqual(NotificationCardPolicy.patch(for: .friends), NotificationPrefsPatch(friends: true))
        XCTAssertEqual(NotificationCardPolicy.streakCardPatch, NotificationPrefsPatch(streak: true, practice: true, recap: true))
        let turned = NotificationPrefs(streak: false, practice: false, recap: false).applying(NotificationCardPolicy.streakCardPatch)
        XCTAssertTrue(turned.streak && turned.practice && turned.recap)
        XCTAssertFalse(turned.hearts)
    }

    // MARK: store

    func testStoreKeepsOneHistoryPerCard() {
        let suite = "NotificationCardPolicyTests-\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let heartsStore = NotificationCardStore(kind: .hearts, userID: "a", defaults: defaults)
        let friendsStore = NotificationCardStore(kind: .friends, userID: "a", defaults: defaults)
        XCTAssertEqual(heartsStore.load(), ReminderPromptState())
        heartsStore.recordNotNow(now: now)
        XCTAssertEqual(heartsStore.load().dismissals, 1)
        XCTAssertEqual(heartsStore.load().lastDismissedAt, now)
        XCTAssertEqual(friendsStore.load(), ReminderPromptState())
        heartsStore.recordNotNow(now: now.addingTimeInterval(4 * day))
        XCTAssertEqual(heartsStore.load().dismissals, 2)
        // Another account on the same phone starts fresh.
        XCTAssertEqual(NotificationCardStore(kind: .hearts, userID: "b", defaults: defaults).load(), ReminderPromptState())
        XCTAssertFalse(friendsStore.isInContext())
        friendsStore.recordInContext()
        XCTAssertTrue(friendsStore.isInContext())
        XCTAssertFalse(NotificationCardStore(kind: .friends, userID: "b", defaults: defaults).isInContext())
        XCTAssertFalse(heartsStore.isInContext())
    }

    // MARK: copy

    func testCopyIsPlainWithNoDashesEmojiOrPaywallWords() {
        var lines = [NotificationCardCopy.decline, NotificationCardCopy.deniedBody, NotificationCardCopy.openSettings]
        for kind in NotificationCardKind.allCases {
            lines += [NotificationCardCopy.title(kind), NotificationCardCopy.body(kind), NotificationCardCopy.accept(kind)]
        }
        for line in lines {
            XCTAssertFalse(line.contains("\u{2014}"))
            XCTAssertFalse(line.unicodeScalars.contains { $0.properties.isEmojiPresentation || ($0.properties.isEmoji && $0.value > 0x7F) }, line)
            for word in ["Pro", "unlimited", "upgrade", "Upgrade", "subscribe"] {
                XCTAssertFalse(line.contains(word), line)
            }
        }
        XCTAssertEqual(NotificationCardCopy.accept(.hearts), "Tell me when a heart is back")
    }
}

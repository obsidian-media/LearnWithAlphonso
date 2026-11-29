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
        isPro: Bool? = false, state: ReminderPromptState? = nil, at: Date? = nil
    ) -> NotificationCardDecision {
        NotificationCardPolicy.decide(
            kind: .friends, permission: permission, prefs: prefs, isPro: isPro, state: state ?? fresh, now: at ?? now)
    }

    // MARK: hearts

    func testHeartsCardOffersTurnOnToAFreeLearner() {
        XCTAssertEqual(hearts(.notDetermined), .turnOn)
        XCTAssertEqual(hearts(.granted), .turnOn)
    }

    func testHeartsCardNeverShowsToProLearners() {
        XCTAssertEqual(hearts(isPro: true), .hidden)
        XCTAssertEqual(hearts(.granted, isPro: true), .hidden)
        XCTAssertEqual(hearts(.denied, isPro: true), .hidden)
    }

    func testHeartsCardWaitsWhileProIsUnknown() {
        XCTAssertEqual(hearts(isPro: nil), .hidden)
    }

    func testHeartsCardHiddenWhenAlreadyOn() {
        XCTAssertEqual(hearts(prefs: NotificationPrefs(hearts: true)), .hidden)
    }

    // MARK: friends

    func testFriendsCardOffersTurnOnAndProDoesNotMatter() {
        XCTAssertEqual(friends(.notDetermined), .turnOn)
        XCTAssertEqual(friends(.granted, isPro: true), .turnOn)
        XCTAssertEqual(friends(isPro: nil), .turnOn)
    }

    func testFriendsCardHiddenWhenAlreadyOn() {
        XCTAssertEqual(friends(prefs: NotificationPrefs(friends: true)), .hidden)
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
        let heartsStore = NotificationCardStore(kind: .hearts, defaults: defaults)
        let friendsStore = NotificationCardStore(kind: .friends, defaults: defaults)
        XCTAssertEqual(heartsStore.load(), ReminderPromptState())
        heartsStore.recordNotNow(now: now)
        XCTAssertEqual(heartsStore.load().dismissals, 1)
        XCTAssertEqual(heartsStore.load().lastDismissedAt, now)
        XCTAssertEqual(friendsStore.load(), ReminderPromptState())
        heartsStore.recordNotNow(now: now.addingTimeInterval(4 * day))
        XCTAssertEqual(heartsStore.load().dismissals, 2)
    }

    // MARK: copy

    func testCopyIsPlainWithNoDashesEmojiOrPaywallWords() {
        var lines = [NotificationCardCopy.decline, NotificationCardCopy.deniedBody, NotificationCardCopy.openSettings]
        for kind in NotificationCardKind.allCases {
            lines += [NotificationCardCopy.title(kind), NotificationCardCopy.body(kind), NotificationCardCopy.accept(kind)]
        }
        for line in lines {
            XCTAssertFalse(line.contains("\u{2014}"))
            XCTAssertTrue(line.unicodeScalars.allSatisfy { $0.value < 0x2600 }, line)
            for word in ["Pro", "unlimited", "upgrade", "Upgrade", "subscribe"] {
                XCTAssertFalse(line.contains(word), line)
            }
        }
        XCTAssertEqual(NotificationCardCopy.accept(.hearts), "Tell me when a heart is back")
    }
}

import XCTest
@testable import LearnWithAlphonsoKit

final class EntitlementControllerTests: XCTestCase {
    private let monthly = PaywallProduct(
        id: "com.obsidianmedia.learnwithalphonso.pro.monthly", localizedTitle: "Alphonso Pro",
        localizedPriceString: "$9.99", price: Decimal(string: "9.99")!, period: BillingPeriod(unit: .month, value: 1),
        eligibleFreeTrial: BillingPeriod(unit: .week, value: 2)
    )
    private let yearly = PaywallProduct(
        id: "com.obsidianmedia.learnwithalphonso.pro.yearly", localizedTitle: "Alphonso Pro",
        localizedPriceString: "$79.99", price: Decimal(string: "79.99")!, period: BillingPeriod(unit: .year, value: 1),
        eligibleFreeTrial: nil
    )
    private let pro = EntitlementSnapshot(isProActive: true)
    private let free = EntitlementSnapshot(isProActive: false)

    @MainActor
    private func loadedController(_ mock: MockPurchases) async -> EntitlementController {
        mock.productsResult = .success([monthly])
        let controller = EntitlementController(provider: mock)
        await controller.loadOffering()
        return controller
    }

    /// A controller that is signed in as user-a and listening, the state every streamed
    /// update is meant for.
    @MainActor
    private func signedInController(_ mock: MockPurchases) async -> EntitlementController {
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        controller.startListening()
        return controller
    }

    // MARK: - Gifted Pro

    func testPromotionalStoreShowsProGiftLabel() {
        var state = EntitlementState()
        state.isPro = true
        state.isGift = EntitlementSnapshot(isProActive: true, isGift: true).isGift
        XCTAssertEqual(state.proLabel, "Pro (gift)")
    }

    func testPurchasedProShowsPlainProLabelAndFreeShowsNone() {
        var state = EntitlementState()
        XCTAssertNil(state.proLabel)
        state.isPro = true
        XCTAssertEqual(state.proLabel, "Pro")
    }

    func testAGiftFlagWithoutActiveProIsIgnored() {
        XCTAssertFalse(EntitlementSnapshot(isProActive: false, isGift: true).isGift)
        var state = EntitlementState()
        state.isGift = true
        XCTAssertNil(state.proLabel)
    }

    @MainActor
    func testStreamedGiftReachesStateAndClearsWhenProEnds() async {
        let mock = MockPurchases()
        let controller = await signedInController(mock)
        mock.emit(EntitlementSnapshot(isProActive: true, isGift: true))
        await waitUntil { controller.state.proLabel == "Pro (gift)" }
        mock.emit(free)
        await waitUntil { controller.state.proLabel == nil }
    }

    // MARK: - Web subscriptions

    func testSnapshotDefaultsToNoWebManagementLink() {
        XCTAssertNil(EntitlementSnapshot(isProActive: true).webManagementURL)
        let url = URL(string: "https://billing.example/portal")!
        XCTAssertNotEqual(
            EntitlementSnapshot(isProActive: true, webManagementURL: url),
            EntitlementSnapshot(isProActive: true)
        )
    }

    @MainActor
    func testAWebSubscriberCarriesTheirManagementLinkAndLosesItOnSignOut() async {
        let url = URL(string: "https://billing.example/portal")!
        let mock = MockPurchases()
        mock.logInResult = .success(EntitlementSnapshot(isProActive: true, webManagementURL: url))
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        XCTAssertTrue(controller.state.isPro)
        XCTAssertEqual(controller.state.webManagementURL, url)
        await controller.reset()
        XCTAssertNil(controller.state.webManagementURL)
    }

    @MainActor
    func testAnAppStoreSubscriberHasNoWebManagementLink() async {
        let mock = MockPurchases()
        mock.logInResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        XCTAssertNil(controller.state.webManagementURL)
    }

    // MARK: - Plans and source

    @MainActor
    func testThePickedPlanIsTheOneBoughtAndTheSourceGoesWithIt() async {
        let mock = MockPurchases()
        mock.productsResult = .success([monthly, yearly])
        let controller = EntitlementController(provider: mock)
        controller.presented(from: .practiceCard)
        await controller.loadOffering()
        XCTAssertEqual(controller.state.presentation.productID, yearly.id, "yearly is the default")
        controller.select(productID: monthly.id)
        XCTAssertEqual(controller.state.presentation.productID, monthly.id)
        await controller.purchase()
        XCTAssertEqual(mock.calls.last, "purchase:\(monthly.id)")
        XCTAssertEqual(mock.purchaseSources, [.practiceCard])
    }

    @MainActor
    func testSignOutForgetsThePickedPlanAndTheSource() async {
        let mock = MockPurchases()
        mock.productsResult = .success([monthly, yearly])
        let controller = EntitlementController(provider: mock)
        controller.presented(from: .hectorTab)
        await controller.loadOffering()
        controller.select(productID: monthly.id)
        await controller.reset()
        XCTAssertNil(controller.state.selectedProductID)
        XCTAssertNil(controller.state.source)
    }

    @MainActor
    func testAPickDuringAPurchaseIsIgnored() async {
        let mock = MockPurchases()
        mock.productsResult = .success([monthly, yearly])
        let gate = Gate()
        mock.purchaseGate = gate
        let controller = EntitlementController(provider: mock)
        await controller.loadOffering()
        let buying = Task { await controller.purchase() }
        while !controller.state.isPurchasing { await Task.yield() }
        controller.select(productID: monthly.id)
        XCTAssertEqual(controller.state.presentation.productID, yearly.id, "the plan being bought stays selected")
        gate.open()
        await buying.value
    }

    func testSourceAttributeValuesNeverChange() {
        XCTAssertEqual(PaywallSource.attributeKey, "paywall_source")
        XCTAssertEqual(PaywallSource.allCases.map(\.rawValue), ["hector_tab", "hector_not_entitled", "practice_hector_card", "lesson_complete", "rehearsal_entry"])
    }

    // MARK: - Offering states

    @MainActor
    func testStartsLoadingSoThePaywallNeverFlashesAFailure() {
        let controller = EntitlementController(provider: MockPurchases())
        XCTAssertEqual(controller.state.load, .loading)
        XCTAssertEqual(controller.state.presentation.state, .loading)
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testAnOfferingFailureOffersRetryAndRetryRecovers() async {
        let mock = MockPurchases()
        mock.productsResult = .failure(MockPurchasesError())
        let controller = EntitlementController(provider: mock)

        await controller.loadOffering()
        XCTAssertEqual(controller.state.presentation.state, .failed(message: PaywallCopy.loadFailed))
        XCTAssertEqual(controller.state.presentation.retryTitle, "Try again")

        mock.productsResult = .success([monthly])
        await controller.loadOffering()
        XCTAssertEqual(controller.state.load, .loaded([monthly]))
        XCTAssertEqual(controller.state.presentation.ctaTitle, "Start free trial")
    }

    @MainActor
    func testAnEmptyOfferingIsARetryableFailureNotABlankPaywall() async {
        let mock = MockPurchases()
        mock.productsResult = .success([])
        let controller = EntitlementController(provider: mock)
        await controller.loadOffering()
        XCTAssertEqual(controller.state.load, .failed)
    }

    @MainActor
    func testWithoutRevenueCatConfiguredTheOfferingFailsAndNothingIsCalled() async {
        let controller = EntitlementController(provider: nil)
        await controller.loadOffering()
        await controller.purchase()
        await controller.restore()
        await controller.refresh()
        XCTAssertEqual(controller.state.load, .failed)
        XCTAssertFalse(controller.state.isPro)
        XCTAssertNil(controller.state.notice)
        // No key: the answer is known and it is "free", never "Checking" forever.
        XCTAssertTrue(controller.state.isProKnown)
    }

    @MainActor
    func testRetryWithoutAKeyResolvesToKnownFree() async {
        let controller = EntitlementController(provider: nil)
        XCTAssertFalse(controller.state.isProKnown)
        await controller.retryIfUnknown()
        XCTAssertTrue(controller.state.isProKnown)
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testARetryRepeatsTheLoginAndNeverReadsTheAnonymousIdentity() async {
        let mock = MockPurchases()
        mock.logInResult = .failure(MockPurchasesError())
        // A bare read of the anonymous identity would say "free"; it must never be what the retry uses.
        mock.customerInfoResult = .success(free)
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        XCTAssertFalse(controller.state.isProKnown)

        mock.logInResult = .success(pro)
        await controller.retryIfUnknown()

        XCTAssertEqual(mock.calls.filter { $0 == "logIn:user-a" }.count, 2)
        XCTAssertFalse(mock.calls.contains("customerInfo"))
        XCTAssertTrue(controller.state.isProKnown)
        XCTAssertTrue(controller.state.isPro)
    }

    @MainActor
    func testARetryNeverStartsALoginBesideOneInFlight() async {
        let mock = MockPurchases()
        let gate = Gate()
        mock.logInGate = gate
        mock.logInResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        let login = Task { await controller.login(userID: "user-a") }
        await waitUntil { mock.calls.contains("logIn:user-a") }
        XCTAssertEqual(controller.loginsInFlight, 1)

        await controller.retryIfUnknown()
        XCTAssertEqual(mock.calls.filter { $0 == "logIn:user-a" }.count, 1, "a second logIn must not run beside the first")

        gate.open()
        await login.value
        XCTAssertTrue(controller.state.isPro)
        XCTAssertEqual(controller.loginsInFlight, 0)
    }

    @MainActor
    func testARetryBailsBeforeCallingRevenueCatWhenASignOutIsUnderway() async {
        let mock = MockPurchases()
        mock.logInResult = .failure(MockPurchasesError())
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        XCTAssertFalse(controller.state.isProKnown)

        let gate = Gate()
        mock.logOutGate = gate
        let reset = Task { await controller.reset() }
        await waitUntil { mock.calls.contains("logOut") }
        mock.logInResult = .success(pro)
        await controller.retryIfUnknown()
        gate.open()
        await reset.value

        XCTAssertEqual(mock.calls.filter { $0 == "logIn:user-a" }.count, 1, "the retry must not even call RevenueCat")
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testARetryNeverSetsTheAccount() async {
        let mock = MockPurchases()
        let controller = EntitlementController(provider: mock)
        await controller.retryIfUnknown()
        XCTAssertEqual(mock.calls, [])
        XCTAssertFalse(controller.canRetry)
    }

    @MainActor
    func testSignOutDuringARetryLeavesTheDeviceSignedOutNeverPro() async {
        let mock = MockPurchases()
        mock.logInResult = .failure(MockPurchasesError())
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        XCTAssertFalse(controller.state.isProKnown)

        let gate = Gate()
        mock.logInGate = gate
        mock.logInResult = .success(pro)
        let retry = Task { await controller.retryIfUnknown() }
        await waitUntil { mock.calls.filter { $0 == "logIn:user-a" }.count == 2 }
        await controller.reset()
        gate.open()
        await retry.value

        XCTAssertFalse(controller.state.isPro)
        XCTAssertFalse(controller.state.isProKnown)
        XCTAssertFalse(controller.canRetry, "the retry must not have re-set the signed-out account")
        // The retry did not leave RevenueCat identified as the old account.
        XCTAssertTrue(mock.appUserID.hasPrefix("$RCAnonymousID:"))
    }

    @MainActor
    func testARetryThatBeganBeforeAnAccountSwitchDropsItsResult() async {
        let mock = MockPurchases()
        mock.logInResult = .failure(MockPurchasesError())
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        let gate = Gate()
        mock.logInGate = gate
        mock.logInResult = .success(pro)
        let retry = Task { await controller.retryIfUnknown() }
        await waitUntil { mock.calls.filter { $0 == "logIn:user-a" }.count == 2 }
        await controller.reset()
        mock.logInGate = nil
        mock.logInResult = .success(free)
        await controller.login(userID: "user-b")
        gate.open()
        await retry.value
        XCTAssertFalse(controller.state.isPro, "user-a's Pro must not land on user-b")
    }

    func testRetryPauseGrowsAndIsCapped() {
        XCTAssertEqual(ProStatusRetry.delayMilliseconds(attempt: 0), 2_000)
        XCTAssertEqual(ProStatusRetry.delayMilliseconds(attempt: 1), 4_000)
        XCTAssertEqual(ProStatusRetry.delayMilliseconds(attempt: 3), 16_000)
        XCTAssertEqual(ProStatusRetry.delayMilliseconds(attempt: 4), 30_000)
        XCTAssertEqual(ProStatusRetry.delayMilliseconds(attempt: 99), 30_000)
    }

    // MARK: - Purchase outcomes

    @MainActor
    func testACompletedPurchaseUnlocksPro() async {
        let mock = MockPurchases()
        let controller = await loadedController(mock)
        mock.purchaseResult = .success(.completed(pro))
        await controller.purchase()
        XCTAssertTrue(controller.state.isPro)
        XCTAssertNil(controller.state.notice)
        XCTAssertFalse(controller.state.isPurchasing)
        XCTAssertEqual(mock.calls.last, "purchase:com.obsidianmedia.learnwithalphonso.pro.monthly")
    }

    @MainActor
    func testACancelledPurchaseIsSilent() async {
        let mock = MockPurchases()
        let controller = await loadedController(mock)
        mock.purchaseResult = .success(.cancelled)
        await controller.purchase()
        XCTAssertNil(controller.state.notice)
        XCTAssertFalse(controller.state.isPro)
        XCTAssertFalse(controller.state.isPurchasing)
    }

    @MainActor
    func testAPendingPurchaseSaysWaitingForApproval() async {
        let mock = MockPurchases()
        let controller = await loadedController(mock)
        mock.purchaseResult = .success(.pending)
        await controller.purchase()
        XCTAssertEqual(controller.state.notice, .info(PaywallCopy.pending))
        XCTAssertTrue(PaywallCopy.pending.hasPrefix("Waiting for approval"))
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testAFailedPurchaseSaysSoInWords() async {
        let mock = MockPurchases()
        let controller = await loadedController(mock)
        mock.purchaseResult = .failure(MockPurchasesError())
        await controller.purchase()
        XCTAssertEqual(controller.state.notice, .error(PaywallCopy.purchaseFailed))
        XCTAssertFalse(controller.state.isPurchasing)
    }

    @MainActor
    func testACompletedPurchaseWithoutTheEntitlementPointsToRestore() async {
        let mock = MockPurchases()
        let controller = await loadedController(mock)
        mock.purchaseResult = .success(.completed(free))
        await controller.purchase()
        XCTAssertEqual(controller.state.notice, .error(PaywallCopy.purchasedNotActive))
    }

    @MainActor
    func testPurchaseBeforeTheOfferingLoadsDoesNothing() async {
        let mock = MockPurchases()
        let controller = EntitlementController(provider: mock)
        await controller.purchase()
        XCTAssertFalse(mock.calls.contains { $0.hasPrefix("purchase:") })
    }

    // MARK: - Restore

    @MainActor
    func testRestoreWithNoEntitlementSaysNoSubscriptionFound() async {
        let mock = MockPurchases()
        mock.restoreResult = .success(free)
        let controller = EntitlementController(provider: mock)
        await controller.restore()
        XCTAssertEqual(controller.state.notice, .info("No active subscription found for this Apple Account."))
        XCTAssertFalse(controller.state.isRestoring)
    }

    @MainActor
    func testRestoreWithAnEntitlementUnlocksPro() async {
        let mock = MockPurchases()
        mock.restoreResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        await controller.restore()
        XCTAssertTrue(controller.state.isPro)
        XCTAssertNil(controller.state.notice)
    }

    @MainActor
    func testRestoreFailureSaysSo() async {
        let mock = MockPurchases()
        mock.restoreResult = .failure(MockPurchasesError())
        let controller = EntitlementController(provider: mock)
        await controller.restore()
        XCTAssertEqual(controller.state.notice, .error(PaywallCopy.restoreFailed))
    }

    // MARK: - Live updates

    @MainActor
    func testAStreamedCustomerInfoUpdateFlipsProWithoutARelaunch() async {
        let mock = MockPurchases()
        let controller = await signedInController(mock)
        XCTAssertFalse(controller.state.isPro)

        mock.emit(pro) // renewal or a purchase on another device
        await waitUntil { controller.state.isPro }

        mock.emit(free) // expiry
        await waitUntil { !controller.state.isPro }
    }

    @MainActor
    func testPendingThenApprovalViaTheStreamUnlocksPro() async {
        let mock = MockPurchases()
        let controller = await loadedController(mock)
        await controller.login(userID: "user-a")
        controller.startListening()
        mock.purchaseResult = .success(.pending)
        await controller.purchase()
        XCTAssertEqual(controller.state.notice, .info(PaywallCopy.pending))

        mock.emit(pro) // Ask to Buy approved while the app was backgrounded

        await waitUntil { controller.state.isPro }
        XCTAssertNil(controller.state.notice)
    }

    @MainActor
    func testOnChangeMirrorsEveryStateChange() async {
        let mock = MockPurchases()
        mock.customerInfoResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        let seen = TestCapture<[EntitlementState]>([])
        controller.onChange = { seen.value.append($0) }
        await controller.refresh()
        XCTAssertEqual(seen.value.last?.isPro, true)
    }

    // MARK: - Pro is "not known" until a read has answered

    @MainActor
    func testProIsUnknownUntilARead_thenKnown_andUnknownAgainWhenFailedClosed() async {
        let mock = MockPurchases()
        mock.logInResult = .success(free)
        let controller = EntitlementController(provider: mock)
        XCTAssertFalse(controller.state.isProKnown, "before any read, not-Pro means unknown")
        await controller.login(userID: "user-a")
        controller.startListening()
        XCTAssertFalse(controller.state.isPro)
        XCTAssertTrue(controller.state.isProKnown, "a successful read of a free account is a real answer")

        // RevenueCat still holds user-a; asking as user-b fails and fails closed: unknown again, not "free".
        mock.logInResult = .failure(MockPurchasesError())
        await controller.login(userID: "user-b")
        XCTAssertFalse(controller.state.isPro)
        XCTAssertFalse(controller.state.isProKnown)
    }

    // MARK: - Identity (login catch, fail closed)

    @MainActor
    func testLoginSetsProFromTheIdentifiedAccount() async {
        let mock = MockPurchases()
        mock.logInResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        XCTAssertTrue(controller.state.isPro)
    }

    @MainActor
    func testLoginFailureForTheSameIdentityRefreshesInsteadOfKeepingAStaleValue() async {
        let mock = MockPurchases()
        mock.appUserID = "user-a"
        mock.logInResult = .failure(MockPurchasesError())
        mock.customerInfoResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        XCTAssertEqual(mock.calls, ["logIn:user-a", "customerInfo"])
        XCTAssertTrue(controller.state.isPro)
    }

    @MainActor
    func testLoginFailureWhileRevenueCatHoldsAnotherIdentityFailsClosed() async {
        let mock = MockPurchases()
        mock.logInResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        await controller.login(userID: "user-a")
        controller.startListening()
        XCTAssertTrue(controller.state.isPro) // the previous account's Pro

        // RevenueCat still holds the previous account (user-a)
        mock.logInResult = .failure(MockPurchasesError())
        await controller.login(userID: "user-b")

        XCTAssertFalse(controller.state.isPro)
        XCTAssertFalse(mock.calls.contains("customerInfo"))
    }

    /// Offline or during a RevenueCat outage a paying learner keeps Pro: a failed read is not an answer, as long
    /// as RevenueCat still holds the account the last value was read for.
    @MainActor
    func testARefreshErrorKeepsTheLastKnownProForTheSameIdentity() async {
        let mock = MockPurchases()
        let controller = await signedInController(mock)
        mock.emit(pro)
        await waitUntil { controller.state.isPro }
        XCTAssertEqual(mock.currentAppUserID(), "user-a")
        mock.customerInfoResult = .failure(MockPurchasesError())
        await controller.refresh()
        XCTAssertTrue(controller.state.isPro)
    }

    /// The same error while RevenueCat holds another identity (or none) still fails closed.
    @MainActor
    func testARefreshErrorForAnotherIdentityFailsClosed() async {
        let mock = MockPurchases()
        let controller = await signedInController(mock)
        mock.emit(pro)
        await waitUntil { controller.state.isPro }
        mock.appUserID = "$RCAnonymousID:other"
        mock.customerInfoResult = .failure(MockPurchasesError())
        await controller.refresh()
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testARefreshErrorBeforeAnyLoginFailsClosed() async {
        let mock = MockPurchases()
        mock.restoreResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        await controller.restore()
        XCTAssertTrue(controller.state.isPro)
        mock.customerInfoResult = .failure(MockPurchasesError())
        await controller.refresh()
        XCTAssertFalse(controller.state.isPro, "no expected account: nothing to keep it for")
    }

    // MARK: - Reset on sign-out

    @MainActor
    func testResetClearsProProductsAndNoticeAndLogsOut() async {
        let mock = MockPurchases()
        let controller = await loadedController(mock)
        mock.purchaseResult = .success(.completed(pro))
        await controller.purchase()
        XCTAssertTrue(controller.state.isPro)

        await controller.reset()

        XCTAssertEqual(controller.state, EntitlementState())
        XCTAssertEqual(controller.state.load, .loading)
        XCTAssertEqual(mock.calls.last, "logOut")
    }

    @MainActor
    func testResetWhenLogOutThrowsStillLeavesProOff() async {
        let mock = MockPurchases()
        mock.logOutResult = .failure(MockPurchasesError()) // anonymous user or offline
        let controller = await signedInController(mock)
        mock.emit(pro)
        await waitUntil { controller.state.isPro }
        await controller.reset()
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testALoginThatResolvesAfterSignOutCannotBringBackPro() async {
        let mock = MockPurchases()
        let gate = Gate()
        mock.logInGate = gate
        mock.logInResult = .success(pro)
        let controller = EntitlementController(provider: mock)

        let login = Task { await controller.login(userID: "user-a") }
        await waitUntil { mock.calls.contains("logIn:user-a") }
        await controller.reset()
        gate.open()
        await login.value

        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testStreamUpdatesDuringResetAreIgnoredAndListeningResumesAfter() async {
        let mock = MockPurchases()
        let gate = Gate()
        let controller = await signedInController(mock)
        mock.logOutGate = gate

        let reset = Task { await controller.reset() }
        await waitUntil { mock.calls.contains("logOut") }
        mock.emit(pro) // the previous account's late update
        await drainMainActor()
        XCTAssertFalse(controller.state.isPro)

        gate.open()
        await reset.value
        await controller.login(userID: "user-b") // the next account signs in
        mock.emit(pro) // the next account's real update
        await waitUntil { controller.state.isPro }
    }

    // MARK: - Identity leftovers (upgrade, interrupted sign-out)

    @MainActor
    func testStreamedUpdatesBeforeAnyLoginAreIgnored() async {
        let mock = MockPurchases()
        let controller = EntitlementController(provider: mock)
        controller.startListening()
        mock.emit(pro)
        await drainMainActor()
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testStreamedUpdatesForAnotherRevenueCatIdentityAreIgnored() async {
        let mock = MockPurchases()
        let controller = await signedInController(mock)
        mock.appUserID = "someone-else"
        mock.emit(pro)
        await drainMainActor()
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testLaunchWithNoSessionLogsOutALeftoverNamedIdentity() async {
        let mock = MockPurchases()
        mock.appUserID = "previous-account"
        let controller = EntitlementController(provider: mock)
        await controller.reconcileSignedOut()
        XCTAssertEqual(mock.calls, ["logOut"])
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testLaunchWithNoSessionLeavesAnAnonymousIdentityAlone() async {
        let mock = MockPurchases()
        let controller = EntitlementController(provider: mock)
        await controller.reconcileSignedOut()
        XCTAssertEqual(mock.calls, [])
    }

    @MainActor
    func testASignOutDuringAnInFlightLoginLeavesRevenueCatAnonymous() async {
        let mock = MockPurchases()
        let gate = Gate()
        mock.logInGate = gate
        mock.logInResult = .success(pro)
        let controller = EntitlementController(provider: mock)

        let login = Task { await controller.login(userID: "user-a") }
        await waitUntil { mock.calls.contains("logIn:user-a") }
        await controller.reset()
        gate.open()
        await login.value

        XCTAssertEqual(mock.calls.filter { $0 == "logOut" }.count, 2) // reset, then the stale login's cleanup
        XCTAssertEqual(mock.currentAppUserID(), "$RCAnonymousID:test")
        XCTAssertFalse(controller.state.isPro)
    }

    @MainActor
    func testResetLogsOutAgainWhenALoginRacedItsLogout() async {
        let mock = MockPurchases()
        let gate = Gate()
        mock.logOutGate = gate
        let controller = EntitlementController(provider: mock)
        let reset = Task { await controller.reset() }
        await waitUntil { mock.calls.contains("logOut") }
        mock.racedIdentity = "user-a" // a login resolved while the logout was in flight
        gate.open()
        await reset.value
        XCTAssertEqual(mock.calls.filter { $0 == "logOut" }.count, 2)
        XCTAssertEqual(mock.currentAppUserID(), "$RCAnonymousID:test")
    }

    /// The controller registered through the real cleanup function is reset by a lifecycle event.
    @MainActor
    func testTheLifecycleResetsTheRealController() async {
        let mock = MockPurchases()
        mock.restoreResult = .success(pro)
        let controller = EntitlementController(provider: mock)
        await controller.restore()
        XCTAssertTrue(controller.state.isPro)
        let lifecycle = SessionLifecycle()
        let suite = "EntitlementControllerTests-" + UUID().uuidString
        AccountDataCleanup.register(on: lifecycle, queue: InMemoryAccountQueue(), retiringUserID: { "user-a" },
                                    caches: AccountLocalCaches(defaults: UserDefaults(suiteName: suite)!),
                                    clearWidget: {}, entitlements: controller)

        await lifecycle.run(.signedOut)

        XCTAssertFalse(controller.state.isPro)
        XCTAssertEqual(mock.calls.last, "logOut")
    }
}

final class ProStatusPolicyTests: XCTestCase {
    func testWelcomeOnlyWhenKnownFreeBecomesPro() {
        XCTAssertTrue(ProWelcomePolicy.shouldWelcome(from: false, to: true))
    }

    func testUnreadThenProIsNotAPurchase() {
        XCTAssertFalse(ProWelcomePolicy.shouldWelcome(from: nil, to: true))
    }

    func testNoWelcomeForFreeOrUnreadOrProLoss() {
        XCTAssertFalse(ProWelcomePolicy.shouldWelcome(from: false, to: false))
        XCTAssertFalse(ProWelcomePolicy.shouldWelcome(from: false, to: nil))
        XCTAssertFalse(ProWelcomePolicy.shouldWelcome(from: true, to: false))
        XCTAssertFalse(ProWelcomePolicy.shouldWelcome(from: true, to: true))
    }

    func testHectorCardIsAbsentWhileProIsUnread() {
        let weak = [ProfileWeakItem(label: "a", display: "ser and estar", lapses: 3, repetitions: 0)]
        let events = [ProfileWeaknessEvent(category: "past-tense", eventType: "detected", createdAt: "2026-11-01")]
        XCTAssertNil(ProfileMath.hectorCard(pro: nil, weakItems: weak, weaknessEvents: events))
    }
}

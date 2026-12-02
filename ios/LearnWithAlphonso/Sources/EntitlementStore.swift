import Foundation
import Observation
import LearnWithAlphonsoKit

/// The app's observable view of `EntitlementController` (Kit), where every rule lives and
/// is tested. Pro-gated views read `isPro`; the paywall reads `state` and `presentation`.
/// Nothing here touches RevenueCat. `RevenueCatPurchases` is the only adapter.
@Observable
@MainActor
final class EntitlementStore: EntitlementResetting {
    private(set) var state = EntitlementState()

    var isPro: Bool { state.isPro }
    /// Pro, or nil while the entitlement has not been read yet (never "free" for a read that has not answered).
    var isProIfKnown: Bool? { state.isProKnown ? state.isPro : nil }
    /// Where a website subscriber manages Pro; nil for App Store subscribers (they use Apple's sheet).
    var webManagementURL: URL? { state.webManagementURL }
    var presentation: PaywallPresentation { state.presentation }
    /// "Pro (gift)" for a promotional entitlement, "Pro" for a purchase, nil when not Pro (Settings).
    var proLabel: String? { state.proLabel }

    @ObservationIgnored private let controller: EntitlementController
    @ObservationIgnored private var hasStarted = false

    /// `provider` is nil when no RevenueCat key resolved this launch (AppConfig.revenueCatAPIKey):
    /// the paywall then shows its retryable failure state and Pro stays off.
    init(provider: (any PurchasesProviding)?) {
        controller = EntitlementController(provider: provider)
        controller.onChange = { [weak self] in self?.state = $0 }
    }

    /// Call once, after `Purchases.configure` (LearnWithAlphonsoApp's root `.task`).
    func start() async {
        guard !hasStarted else { return }
        hasStarted = true
        // Listening only. Pro is set by login(userID:) once a session exists, and the
        // controller ignores streamed updates until then, so a previous account's cached
        // Pro never shows for the next one.
        controller.startListening()
    }

    func reconcileSignedOut() async { await controller.reconcileSignedOut() }

    func refresh() async { await controller.refresh() }
    func login(userID: String) async { await controller.login(userID: userID) }
    func loadOffering() async { await controller.loadOffering() }
    func purchase() async { await controller.purchase() }
    func select(productID: String) { controller.select(productID: productID) }
    func presented(from source: PaywallSource) { controller.presented(from: source) }
    /// Returns the notice THIS restore produced ("No purchases to restore", or the failure), nil on success. The
    /// controller clears the notice when a restore begins, so nothing older can be returned.
    @discardableResult
    func restorePurchases() async -> EntitlementState.Notice? {
        await controller.restore()
        return controller.state.notice
    }

    /// SessionLifecycle handler (AccountDataCleanup.HandlerID.entitlements).
    func reset() async { await controller.reset() }
}

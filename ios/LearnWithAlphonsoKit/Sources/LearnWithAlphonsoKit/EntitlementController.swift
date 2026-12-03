import Foundation

public struct EntitlementSnapshot: Sendable, Equatable {
    public let isProActive: Bool
    /// Set only when the active Pro was bought on the website (RevenueCat Web Billing): where to manage it. Apple's
    /// subscription sheet cannot show a web subscription. Nil for App Store Pro and for no Pro.
    public let webManagementURL: URL?
    /// True when the active Pro is a promotional entitlement (a gift from the team), not a purchase.
    public let isGift: Bool
    public init(isProActive: Bool, webManagementURL: URL? = nil, isGift: Bool = false) {
        self.isProActive = isProActive
        self.isGift = isProActive && isGift
        self.webManagementURL = isProActive && webManagementURL?.scheme?.lowercased() == "https" ? webManagementURL : nil
    }

    /// From RevenueCat's customer info: the management link is kept only for a web-billed Pro (Web Billing or
    /// Stripe), and only when it is https. An App Store subscriber is always sent to Apple's sheet.
    public init(isProActive: Bool, isWebBilled: Bool, managementURL: URL?, isGift: Bool = false) {
        self.init(isProActive: isProActive, webManagementURL: isWebBilled ? managementURL : nil, isGift: isGift)
    }
}

/// Where Manage Subscription goes: a website subscription opens its own management page (it is not in Apple's
/// sheet); everything else opens Apple's sheet. This only routes an existing subscriber, never to a checkout.
public enum ManageSubscriptionRoute: Sendable, Equatable {
    case web(URL)
    case appleSheet

    public init(webManagementURL: URL?) {
        self = webManagementURL.map(ManageSubscriptionRoute.web) ?? .appleSheet
    }
}

public enum PurchaseOutcome: Sendable, Equatable {
    case completed(EntitlementSnapshot)
    case cancelled
    case pending
}

/// The RevenueCat calls the app makes, in Kit types. The app's `RevenueCatPurchases` is the
/// only live conformer; it maps RevenueCat's cancel and pending errors to `PurchaseOutcome`
/// so this layer never sees an SDK error code.
@MainActor
public protocol PurchasesProviding: AnyObject {
    func currentAppUserID() -> String
    func customerInfo() async throws -> EntitlementSnapshot
    func logIn(_ userID: String) async throws -> EntitlementSnapshot
    func logOut() async throws -> EntitlementSnapshot
    func currentOfferingProducts() async throws -> [PaywallProduct]
    /// `source` is why the paywall opened; the adapter records it on the RevenueCat customer.
    func purchase(productID: String, source: PaywallSource?) async throws -> PurchaseOutcome
    func restorePurchases() async throws -> EntitlementSnapshot
    func customerInfoUpdates() -> AsyncStream<EntitlementSnapshot>
}

public struct EntitlementState: Sendable, Equatable {
    public enum Notice: Sendable, Equatable {
        case info(String)
        case error(String)
    }

    public var isPro = false
    /// False until a read of this account's entitlement has succeeded. `isPro == false` while this is false means
    /// "not known yet", not "free": a screen that must never treat a Pro learner as free (the hearts card) waits.
    public var isProKnown = false
    /// The web billing portal for a website subscription; nil otherwise (see `EntitlementSnapshot`).
    public var webManagementURL: URL?
    /// True when the active Pro is a gift (promotional entitlement); see `EntitlementSnapshot.isGift`.
    public var isGift = false
    /// The Pro status line for Settings: nil when not Pro, "Pro (gift)" for a gift, "Pro" otherwise.
    public var proLabel: String? { isPro ? (isGift ? "Pro (gift)" : "Pro") : nil }
    /// Starts `.loading`: the paywall shows its skeleton, never a failure, before the first load.
    public var load: PaywallLoadState = .loading
    public var notice: Notice?
    public var isPurchasing = false
    public var isRestoring = false
    /// The plan the learner picked, or nil for the default (see `PaywallPresentation.make`).
    public var selectedProductID: String?
    /// Why the paywall on screen opened.
    public var source: PaywallSource?

    public init() {}

    public var presentation: PaywallPresentation { .make(load, selectedProductID: selectedProductID) }
}

/// The single source of truth for "is this account Pro" and for everything the paywall
/// shows. Entitlement checks fail closed.
///
/// `generation` goes up on every `reset()` (sign-out, account deletion). Any call that
/// started before a reset drops its result, so a slow `logIn` or `customerInfo` for the
/// previous account can never re-grant Pro to the next one.
@MainActor
public final class EntitlementController: EntitlementResetting {
    public private(set) var state = EntitlementState() {
        didSet {
            if state != oldValue { onChange?(state) }
        }
    }

    public var onChange: (@MainActor (EntitlementState) -> Void)?

    private let provider: (any PurchasesProviding)?
    private var generation = 0
    private var resetsInFlight = 0
    private var listenTask: Task<Void, Never>?
    /// The account this controller is currently identified as. Nil while signed out or
    /// before the first login. Streamed updates only count for this account.
    private var expectedUserID: String?

    private static let anonymousPrefix = "$RCAnonymousID:"

    public init(provider: (any PurchasesProviding)?) {
        self.provider = provider
    }

    /// Starts consuming RevenueCat's customer-info stream: Ask to Buy approvals, renewals,
    /// expiries and purchases made on another device all flip `isPro` with no relaunch.
    public func startListening() {
        guard let provider, listenTask == nil else { return }
        let updates = provider.customerInfoUpdates()
        listenTask = Task { [weak self] in
            for await snapshot in updates {
                guard let self else { return }
                self.applyStreamed(snapshot)
            }
        }
    }

    public func stopListening() {
        listenTask?.cancel()
        listenTask = nil
    }

    private func applyStreamed(_ snapshot: EntitlementSnapshot) {
        // While a reset is logging RevenueCat out, the stream can still deliver the previous
        // account's info. It must not land.
        guard resetsInFlight == 0 else { return }
        // No signed-in account, or RevenueCat still holds a different identity than the one
        // we logged in as: whatever it streams is not this account's entitlement.
        guard let provider, let expected = expectedUserID,
              provider.currentAppUserID() == expected else { return }
        state.isPro = snapshot.isProActive
        state.webManagementURL = snapshot.webManagementURL
        state.isGift = snapshot.isGift
        state.isProKnown = true
        if snapshot.isProActive { state.notice = nil }
    }

    public func refresh() async {
        guard let provider else {
            // No RevenueCat key this launch: nothing can ever make anyone Pro, so the answer is known and it is "free"
            // (as Android's null store). Never "unknown", which would leave Hector on "Checking" forever.
            state.isPro = false
            state.isProKnown = true
            state.webManagementURL = nil
            state.isGift = false
            return
        }
        let started = generation
        do {
            let snapshot = try await provider.customerInfo()
            guard started == generation else { return }
            state.isPro = snapshot.isProActive
            state.webManagementURL = snapshot.webManagementURL
            state.isGift = snapshot.isGift
            state.isProKnown = true
        } catch {
            guard started == generation else { return }
            // A failed read is not an answer. Offline, or during a RevenueCat outage, a paying learner kept losing
            // Hector until the next good read. The last known value stands while RevenueCat still holds the
            // account it was read for; any other identity (or none) fails closed. Sign-out clears it in reset().
            if let expected = expectedUserID, provider.currentAppUserID() == expected { return }
            state.isPro = false
            state.isProKnown = false
            state.webManagementURL = nil
            state.isGift = false
        }
    }

    /// Aliases RevenueCat's identity to the Supabase user id. On failure this never keeps a
    /// value read for a different identity. It refreshes only when RevenueCat already holds
    /// this user; otherwise it fails closed. Only an explicit call here sets the account that retries repeat.
    public func login(userID: String) async {
        guard provider != nil else {
            state.isProKnown = true  // no key: known free, see refresh()
            return
        }
        expectedUserID = userID
        await performLogin(userID, started: generation, onlyIfCurrent: false)
    }

    /// Whether `retryIfUnknown` has anything to do: an account to repeat the login for, or no key (known free at once).
    public var canRetry: Bool { provider == nil || expectedUserID != nil }

    /// Asks again while Pro is still unread (offline at launch, an outage). It repeats the LOGIN for the account this
    /// controller was identified as, never a bare read: a failed login leaves RevenueCat on an anonymous identity, and
    /// reading that would answer "free" for a paying learner. It never sets the account itself, and it drops its
    /// result if a sign-out or an account switch happened since it began (the generation is read BEFORE the call and
    /// the account is checked again before and after RevenueCat answers), so a stale retry cannot put the previous
    /// account's Pro on a signed-out device. Nothing to do once known, or with no account.
    public func retryIfUnknown() async {
        guard !state.isProKnown else { return }
        if provider == nil { await refresh(); return }
        guard let id = expectedUserID, loginsInFlight == 0 else { return }
        await performLogin(id, started: generation, onlyIfCurrent: true)
    }

    /// How many logins are in flight. A retry never starts one beside another, so two logIns never run concurrently.
    public private(set) var loginsInFlight = 0

    private func performLogin(_ userID: String, started: Int, onlyIfCurrent: Bool) async {
        guard let provider else { return }
        loginsInFlight += 1
        defer { loginsInFlight -= 1 }
        // A retry that began before a reset or account switch must not even call RevenueCat.
        if onlyIfCurrent, resetsInFlight > 0 || started != generation || expectedUserID != userID { return }
        do {
            let snapshot = try await provider.logIn(userID)
            guard started == generation, !onlyIfCurrent || expectedUserID == userID else {
                // Signed out (or switched) while this was in flight: RevenueCat may now hold the old account.
                await dropIdentityIfSignedOut(provider)
                return
            }
            state.isPro = snapshot.isProActive
            state.webManagementURL = snapshot.webManagementURL
            state.isGift = snapshot.isGift
            state.isProKnown = true
        } catch {
            guard started == generation, !onlyIfCurrent || expectedUserID == userID else { return }
            if provider.currentAppUserID() == userID {
                await refresh()
            } else {
                state.isPro = false
                state.isProKnown = false
                state.webManagementURL = nil
                state.isGift = false
            }
        }
    }

    /// Launch with no stored session: RevenueCat may still hold a previous account's
    /// identity from before an upgrade or an interrupted sign-out. Clear it, so no stale Pro
    /// can show for whoever signs in next.
    public func reconcileSignedOut() async {
        guard let provider, expectedUserID == nil,
              !provider.currentAppUserID().hasPrefix(Self.anonymousPrefix) else { return }
        await reset()
    }

    private func dropIdentityIfSignedOut(_ provider: any PurchasesProviding) async {
        guard expectedUserID == nil, resetsInFlight == 0,
              !provider.currentAppUserID().hasPrefix(Self.anonymousPrefix) else { return }
        _ = try? await provider.logOut()
    }

    public func loadOffering() async {
        guard let provider else {
            state.load = .failed
            return
        }
        let started = generation
        state.load = .loading
        do {
            let products = try await provider.currentOfferingProducts()
            guard started == generation else { return }
            state.load = products.isEmpty ? .failed : .loaded(products)
        } catch {
            guard started == generation else { return }
            state.load = .failed
        }
    }

    /// The learner picked a plan. Ignored while a purchase is running.
    public func select(productID: String) {
        guard !state.isPurchasing else { return }
        state.selectedProductID = productID
    }

    /// The paywall appeared from `source`.
    public func presented(from source: PaywallSource) {
        state.source = source
    }

    public func purchase() async {
        guard let provider, !state.isPurchasing,
              let productID = state.presentation.productID else { return }
        let started = generation
        state.notice = nil
        state.isPurchasing = true
        defer { state.isPurchasing = false }
        do {
            let outcome = try await provider.purchase(productID: productID, source: state.source)
            guard started == generation else { return }
            switch outcome {
            case .completed(let snapshot):
                state.isPro = snapshot.isProActive
                state.webManagementURL = snapshot.webManagementURL
                state.isGift = snapshot.isGift
                state.isProKnown = true
                if !snapshot.isProActive { state.notice = .error(PaywallCopy.purchasedNotActive) }
            case .cancelled:
                break
            case .pending:
                state.notice = .info(PaywallCopy.pending)
            }
        } catch {
            guard started == generation else { return }
            state.notice = .error(PaywallCopy.purchaseFailed)
        }
    }

    public func restore() async {
        guard let provider, !state.isRestoring else { return }
        let started = generation
        state.notice = nil
        state.isRestoring = true
        defer { state.isRestoring = false }
        do {
            let snapshot = try await provider.restorePurchases()
            guard started == generation else { return }
            state.isPro = snapshot.isProActive
            state.webManagementURL = snapshot.webManagementURL
            state.isGift = snapshot.isGift
            state.isProKnown = true
            if !snapshot.isProActive { state.notice = .info(PaywallCopy.restoreEmpty) }
        } catch {
            guard started == generation else { return }
            state.notice = .error(PaywallCopy.restoreFailed)
        }
    }

    /// Sign-out and account deletion: Pro off, products and trial eligibility dropped, the
    /// paywall back to its loading state, and RevenueCat logged out to a fresh anonymous id.
    public func reset() async {
        generation += 1
        expectedUserID = nil
        resetsInFlight += 1
        defer { resetsInFlight -= 1 }
        state = EntitlementState()
        guard let provider else { return }
        let started = generation
        do {
            let snapshot = try await provider.logOut()
            guard started == generation else { return }
            state.isPro = snapshot.isProActive
            state.webManagementURL = snapshot.webManagementURL
            state.isGift = snapshot.isGift
        } catch {
            // Anonymous already (logOutAnonymousUserError) or offline: Pro stays off.
        }
        // A login that was in flight may have re-identified RevenueCat after the logout.
        if started == generation, !provider.currentAppUserID().hasPrefix(Self.anonymousPrefix) {
            _ = try? await provider.logOut()
        }
    }
}

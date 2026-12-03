package com.obsidianmedia.learnwithalphonso.billing

import android.app.Activity
import android.content.Context
import com.obsidianmedia.learnwithalphonso.core.logic.BillingPeriodUnit
import com.obsidianmedia.learnwithalphonso.core.logic.ProLabel
import com.revenuecat.purchases.Package
import com.revenuecat.purchases.PurchaseParams
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.PurchasesConfiguration
import com.revenuecat.purchases.awaitCustomerInfo
import com.revenuecat.purchases.awaitLogIn
import com.revenuecat.purchases.awaitLogOut
import com.revenuecat.purchases.awaitOfferings
import com.revenuecat.purchases.awaitPurchase
import com.revenuecat.purchases.awaitRestore
import com.revenuecat.purchases.models.Period
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

const val PRO_ENTITLEMENT_ID = "pro"

/**
 * [freeTrialPeriod]: the ISO 8601 length of the free trial Google Play offers THIS account on the package ("P7D"), or
 * null. Play returns only the offers the account is eligible for, so a learner who already had a trial gets none.
 */
data class BillingPackage(
    val id: String, val priceString: String, val periodUnit: BillingPeriodUnit?, val periodValue: Int,
    val freeTrialPeriod: String? = null,
    /** The price in the store's own currency, used only to work out the per-month figure and the saving. Never shown. */
    val priceMicros: Long = 0, val currencyCode: String? = null,
)

/** What EntitlementStore needs from a store SDK; RevenueCatBilling implements it, tests fake it. */
interface BillingPort {
    suspend fun logIn(userId: String): Boolean
    suspend fun isPro(): Boolean
    suspend fun packages(): List<BillingPackage>
    suspend fun purchase(activity: Activity, pkg: BillingPackage): Boolean
    suspend fun restore(): Boolean
    /** True when the active Pro is a promotional entitlement (a gift from the team), not a purchase. */
    suspend fun isGift(): Boolean = false
    /** Where the active Pro was bought, for "Manage Subscription"; null when unknown. */
    suspend fun subscriptionInfo(): SubscriptionInfo? = null
    /** Back to a fresh anonymous store user, so the next account on this device does not inherit this one's Pro. */
    suspend fun logOut() {}
    /** True while the store user is anonymous (nobody logged in to it). */
    fun isAnonymous(): Boolean = true
}

/** RevenueCat store name ("PLAY_STORE", "STRIPE", "RC_BILLING", "PROMOTIONAL"), product id and management link of the active Pro. */
data class SubscriptionInfo(val storeName: String?, val productId: String?, val managementUrl: String?)

/** [known] is false until the store has answered once (and again after a sign-out): "not Pro yet" is then not "free". */
data class EntitlementUiState(val isPro: Boolean = false, val isGift: Boolean = false, val known: Boolean = false, val subscription: SubscriptionInfo? = null, val packages: List<BillingPackage> = emptyList(), val isLoading: Boolean = false, val error: String? = null)

/** Port of EntitlementStore.swift. A null port is "this build has no store key". */
class EntitlementStore(private val port: BillingPort?) {
    private val _state = MutableStateFlow(EntitlementUiState())
    val state: StateFlow<EntitlementUiState> = _state.asStateFlow()
    val isPro: Boolean get() = _state.value.isPro

    /**
     * Pro, or Pro not read yet: the hearts economy treats both as unlimited, so a paying learner is never charged a
     * heart, shown a count or walled by "out of hearts" while the store is still answering or offline. Only a KNOWN
     * free learner has hearts.
     */
    val heartsUnlimited: Boolean get() = _state.value.let { !it.known || it.isPro }

    private val unavailable = "Subscriptions aren't available in this build yet."

    /** Bumped by [reset]: a login that started before a sign-out must not put that account's Pro back. */
    @Volatile private var generation = 0

    /** One store identity change at a time: a logout still on the network must not land after the next account's login. */
    private val identityLock = Mutex()

    /** The account the store was last identified as. ONLY an explicit [login] sets it; retries repeat it, never set it. */
    @Volatile private var loginId: String? = null
    private val _identity = MutableStateFlow<String?>(null)

    /** The signed-in account's id once [login] was called, null again after [reset]: what the retry owner keys on. */
    val identity: StateFlow<String?> = _identity.asStateFlow()

    /** Whether [retryIfUnknown] has anything to do: Pro unread and an account to repeat the login for (or no key at all). */
    fun shouldRetry(): Boolean = !_state.value.known && (port == null || loginId != null)

    /**
     * Asks again while Pro is still unread (offline at cold start, an outage). It repeats the LOGIN, because a failed
     * login leaves the store on an anonymous identity and reading that would answer "free" for a paying learner.
     * The generation is read BEFORE the call, and inside the identity lock the retry checks that nothing was reset
     * and the account is still the one it read; otherwise it drops its result, so a stale retry cannot put the
     * previous account's Pro on a signed-out device. With no store key the answer is known-free at once.
     */
    suspend fun retryIfUnknown() {
        if (_state.value.known) return
        if (port == null) { refresh(); return }
        val id = loginId ?: return
        loginInternal(id, startedGeneration = generation, onlyIfCurrent = true)
    }

    suspend fun login(userId: String) {
        loginId = userId
        _identity.value = userId
        // The generation is read BEFORE queuing for the lock, so a login queued behind another identity change is
        // dropped when a sign-out happens while it waits (it used to read the generation inside the lock, after the reset).
        loginInternal(userId, startedGeneration = generation, onlyIfCurrent = false)
    }

    private suspend fun loginInternal(userId: String, startedGeneration: Int, onlyIfCurrent: Boolean) {
        val p = port ?: return
        identityLock.withLock {
            val started = startedGeneration
            // Dropped before RevenueCat is called at all: a reset happened since [started] was read.
            if (generation != started) return@withLock
            // A retry also bails when the account changed, and when the login that held the lock before it already
            // answered: no second logIn after the first one succeeded.
            if (onlyIfCurrent && (loginId != userId || _state.value.known)) return@withLock
            runCatching { p.logIn(userId) }.getOrNull()?.let { pro ->
                val gift = pro && runCatching { p.isGift() }.getOrDefault(false)
                val info = if (pro) runCatching { p.subscriptionInfo() }.getOrNull() else null
                if (started == generation && (!onlyIfCurrent || loginId == userId)) {
                    _state.update { it.copy(isPro = pro, isGift = gift, subscription = info, known = true) }
                }
            }
        }
    }

    /**
     * Sign-out and account deletion (EntitlementController.reset on iOS): Pro off at once, and the store logged out to
     * a fresh anonymous user, so the next account to sign in on this device starts without this one's Pro. Offline or
     * already anonymous: Pro stays off. A login that was still in flight may have identified the store again after the
     * logout, so it is logged out once more.
     *
     * [isSignedOut] is asked before anything is changed and again before each logout: once another account is signed in
     * (a straight switch, or a quick sign-in while this ran), its own login sets the store user and Pro, and a logout
     * here would take that account's Pro away.
     */
    suspend fun reset(isSignedOut: () -> Boolean = { true }) {
        if (!isSignedOut()) return
        generation++
        val started = generation
        loginId = null
        _identity.value = null
        _state.value = EntitlementUiState()
        val p = port ?: return
        identityLock.withLock {
            if (!isSignedOut()) return@withLock
            runCatching { p.logOut() }
            if (started == generation && isSignedOut() && !p.isAnonymous()) runCatching { p.logOut() }
        }
    }

    suspend fun refresh() {
        val p = port ?: run { _state.update { it.copy(isPro = false, isGift = false, known = true) }; return }
        val answer = runCatching { p.isPro() }
        // A failed read is not an answer: offline or in an outage a Pro learner keeps the last known Pro, and an unknown
        // state stays unknown (never "free"). It used to write isPro = false here, which walled offline Pro learners.
        val pro = answer.getOrNull() ?: return
        val gift = pro && runCatching { p.isGift() }.getOrDefault(false)
        val info = if (pro) runCatching { p.subscriptionInfo() }.getOrNull() else null
        _state.update { it.copy(isPro = pro, isGift = gift, subscription = info, known = true) }
    }

    /**
     * What a purchase or restore that ANSWERED left: (isGift, subscription) for the new Pro state, so a restored website
     * subscriber is routed to the web manage link at once. Null when the call failed (the old values stay); an empty
     * result (not Pro) clears both.
     */
    private suspend fun proDetails(p: BillingPort, pro: Boolean?): Pair<Boolean, SubscriptionInfo?>? = when (pro) {
        null -> null
        false -> false to null
        true -> (runCatching { p.isGift() }.getOrDefault(false)) to runCatching { p.subscriptionInfo() }.getOrNull()
    }

    suspend fun loadOffering() {
        val p = port ?: run { _state.update { it.copy(packages = emptyList(), error = unavailable) }; return }
        _state.update { it.copy(isLoading = true, error = null) }
        val result = runCatching { p.packages() }
        _state.update {
            it.copy(
                isLoading = false,
                packages = result.getOrDefault(emptyList()),
                error = if (result.isFailure) "Subscription options aren't available yet. This unlocks once Google Play finishes reviewing our subscription." else null,
            )
        }
    }

    suspend fun purchase(activity: Activity, pkg: BillingPackage) {
        val p = port ?: run { _state.update { it.copy(error = unavailable) }; return }
        _state.update { it.copy(error = null) }
        val result = runCatching { p.purchase(activity, pkg) }
        val details = proDetails(p, result.getOrNull())
        _state.update {
            it.copy(
                isPro = result.getOrDefault(it.isPro), isGift = details?.first ?: it.isGift, subscription = if (details != null) details.second else it.subscription,
                known = it.known || result.isSuccess, error = if (result.isFailure) "Purchase couldn't be completed. Please try again." else null,
            )
        }
    }

    /** Returns whether the learner is Pro afterwards: false for an empty or failed restore (see ProStatusCopy / the caller's notice). */
    suspend fun restorePurchases(): Boolean {
        val p = port ?: run { _state.update { it.copy(error = unavailable) }; return false }
        _state.update { it.copy(error = null) }
        val result = runCatching { p.restore() }
        val details = proDetails(p, result.getOrNull())
        _state.update {
            it.copy(
                isPro = result.getOrDefault(it.isPro), isGift = details?.first ?: it.isGift, subscription = if (details != null) details.second else it.subscription,
                known = it.known || result.isSuccess, error = if (result.isFailure) "Couldn't restore purchases. Please try again." else null,
            )
        }
        return _state.value.isPro
    }
}

/** The RevenueCat SDK behind BillingPort. Created only when a public key is configured. */
class RevenueCatBilling private constructor() : BillingPort {
    private val purchases get() = Purchases.sharedInstance

    override suspend fun logIn(userId: String): Boolean = purchases.awaitLogIn(userId).customerInfo.entitlements[PRO_ENTITLEMENT_ID]?.isActive == true

    /** RevenueCat refuses to log out an anonymous user (there is nothing to log out), so that case is skipped. */
    override suspend fun logOut() {
        if (!purchases.isAnonymous) purchases.awaitLogOut()
    }

    override fun isAnonymous(): Boolean = purchases.isAnonymous
    override suspend fun isPro(): Boolean = purchases.awaitCustomerInfo().entitlements[PRO_ENTITLEMENT_ID]?.isActive == true

    override suspend fun packages(): List<BillingPackage> {
        val current = purchases.awaitOfferings().current ?: return emptyList()
        return current.availablePackages.map { it.toBillingPackage() }
    }

    override suspend fun purchase(activity: Activity, pkg: BillingPackage): Boolean {
        val rcPackage: Package = purchases.awaitOfferings().current?.availablePackages?.firstOrNull { it.identifier == pkg.id } ?: return false
        val result = purchases.awaitPurchase(PurchaseParams.Builder(activity, rcPackage).build())
        return result.customerInfo.entitlements[PRO_ENTITLEMENT_ID]?.isActive == true
    }

    override suspend fun restore(): Boolean = purchases.awaitRestore().entitlements[PRO_ENTITLEMENT_ID]?.isActive == true

    override suspend fun subscriptionInfo(): SubscriptionInfo? {
        val info = purchases.awaitCustomerInfo()
        val pro = info.entitlements[PRO_ENTITLEMENT_ID]?.takeIf { it.isActive } ?: return null
        return SubscriptionInfo(pro.store.name, pro.productIdentifier, info.managementURL?.toString())
    }

    override suspend fun isGift(): Boolean {
        val pro = purchases.awaitCustomerInfo().entitlements[PRO_ENTITLEMENT_ID] ?: return false
        return pro.isActive && ProLabel.isGiftStore(pro.store.name)
    }

    private fun Package.toBillingPackage(): BillingPackage {
        val period = product.period
        val unit = when (period?.unit) {
            Period.Unit.DAY -> BillingPeriodUnit.DAY
            Period.Unit.WEEK -> BillingPeriodUnit.WEEK
            Period.Unit.MONTH -> BillingPeriodUnit.MONTH
            Period.Unit.YEAR -> BillingPeriodUnit.YEAR
            else -> null
        }
        val trial = product.subscriptionOptions?.freeTrial?.freePhase?.billingPeriod?.iso8601
        return BillingPackage(identifier, product.price.formatted, unit, period?.value ?: 1, trial, product.price.amountMicros, product.price.currencyCode)
    }

    companion object {
        /** Null when the key is empty (no store in this build); configures the SDK once otherwise. */
        fun createIfConfigured(context: Context, publicKey: String): BillingPort? {
            if (publicKey.isBlank()) return null
            if (!Purchases.isConfigured) Purchases.configure(PurchasesConfiguration.Builder(context, publicKey).build())
            return RevenueCatBilling()
        }
    }
}

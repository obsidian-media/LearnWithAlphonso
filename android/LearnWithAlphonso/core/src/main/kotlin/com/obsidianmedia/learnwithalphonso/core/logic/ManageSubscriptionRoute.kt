package com.obsidianmedia.learnwithalphonso.core.logic

/** Where "Manage Subscription" goes. The twin of the iOS Kit's `ManageSubscriptionRoute`, with Android's own store page. */
sealed interface ManageRoute {
    /** A website (Stripe / RevenueCat Web Billing) subscription: its own management page. */
    data class Web(val url: String) : ManageRoute
    /** A Google Play subscription, or nothing known (a free learner, an offline cold start, account hold): the Play page. */
    data class Play(val url: String) : ManageRoute
    /** A promotional entitlement (a gift from the team): there is nothing to manage and no store page to send them to. */
    data object Gift : ManageRoute
}

object ManageSubscription {
    const val GIFT_NOTE = "Your Pro is a gift, nothing to manage"
    private const val PLAY_PAGE = "https://play.google.com/store/account/subscriptions"
    private val WEB_STORES = setOf("stripe", "rc_billing")

    /**
     * [storeName] is RevenueCat's store for the active Pro (null when not known), [managementUrl] its management link.
     * Routing never depends on Pro being known: a subscriber in account hold, billing retry or offline at cold start
     * (everything null) still reaches the Play page.
     */
    fun route(isGift: Boolean, storeName: String?, managementUrl: String?, packageName: String, productId: String?): ManageRoute {
        if (isGift || ProLabel.isGiftStore(storeName)) return ManageRoute.Gift
        if (storeName?.lowercase() in WEB_STORES && managementUrl?.startsWith("https://") == true) return ManageRoute.Web(managementUrl)
        // Play: open this app's own subscription, not the list. A Play product id looks like "subscription:base-plan".
        val sku = productId?.substringBefore(':')?.takeIf { it.isNotBlank() }
        return ManageRoute.Play("$PLAY_PAGE?package=$packageName" + (sku?.let { "&sku=$it" } ?: ""))
    }
}

/** What Settings says after "Restore Purchases": the store's own message for a failure, "No purchases to restore" for nothing, and nothing for a success (the Pro label shows). */
object RestoreNote {
    fun of(error: String?, isPro: Boolean): String? = error ?: if (isPro) null else ProPaywallCopy.RESTORE_EMPTY
}

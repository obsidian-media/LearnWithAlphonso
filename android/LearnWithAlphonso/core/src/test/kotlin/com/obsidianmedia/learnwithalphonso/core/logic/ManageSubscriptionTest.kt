package com.obsidianmedia.learnwithalphonso.core.logic

import org.junit.jupiter.api.Test
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull

class ManageSubscriptionTest {
    private val pkg = "com.obsidianmedia.learnwithalphonso"
    private val play = "https://play.google.com/store/account/subscriptions"

    @Test fun `a gift never opens a store page`() {
        assertEquals(ManageRoute.Gift, ManageSubscription.route(true, "PROMOTIONAL", null, pkg, null))
        assertEquals(ManageRoute.Gift, ManageSubscription.route(false, "promotional", null, pkg, "x"))
    }

    @Test fun `a website subscription opens its own page, only over https`() {
        assertEquals(ManageRoute.Web("https://manage.example/abc"), ManageSubscription.route(false, "STRIPE", "https://manage.example/abc", pkg, null))
        assertEquals(ManageRoute.Web("https://manage.example/abc"), ManageSubscription.route(false, "RC_BILLING", "https://manage.example/abc", pkg, null))
        assertEquals(ManageRoute.Play("$play?package=$pkg"), ManageSubscription.route(false, "STRIPE", "http://insecure", pkg, null))
        assertEquals(ManageRoute.Play("$play?package=$pkg"), ManageSubscription.route(false, "STRIPE", null, pkg, null))
    }

    @Test fun `Play opens this app's subscription with the sku when known`() {
        assertEquals(ManageRoute.Play("$play?package=$pkg&sku=pro_monthly"), ManageSubscription.route(false, "PLAY_STORE", null, pkg, "pro_monthly:base"))
        assertEquals(ManageRoute.Play("$play?package=$pkg"), ManageSubscription.route(false, "PLAY_STORE", null, pkg, null))
    }

    @Test fun `nothing known (account hold, retry, offline cold start) still reaches the Play page`() {
        assertEquals(ManageRoute.Play("$play?package=$pkg"), ManageSubscription.route(false, null, null, pkg, null))
    }

    @Test fun `restore note says nothing found, shows the store error, and is silent on success`() {
        assertEquals("No purchases to restore", RestoreNote.of(null, false))
        assertEquals("Couldn't restore purchases. Please try again.", RestoreNote.of("Couldn't restore purchases. Please try again.", false))
        assertNull(RestoreNote.of(null, true))
    }
}

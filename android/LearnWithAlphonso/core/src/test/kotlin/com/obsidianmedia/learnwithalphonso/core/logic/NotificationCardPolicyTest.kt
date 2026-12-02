package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardDecision.HIDDEN
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardDecision.OPEN_SETTINGS
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardDecision.TURN_ON
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import kotlinx.coroutines.runBlocking
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class NotificationCardPolicyTest {
    private val now = 1_800_000_000_000L
    private val day = 86_400_000L
    private val off = NotificationPrefs(hearts = false, friends = false)
    private val on = NotificationPrefs(hearts = true, friends = true)

    private fun hearts(
        permission: ReminderPermission? = ReminderPermission.UNDETERMINED,
        prefs: NotificationPrefs? = off,
        pro: ProState = ProState.FREE,
        state: ReminderPromptState = ReminderPromptState(),
        at: Long = now,
        inContext: Boolean = true,
    ) = NotificationCardPolicy.decide(NotificationCard.HEARTS, permission, prefs, pro, state, at, inContext)

    private fun friends(
        permission: ReminderPermission? = ReminderPermission.UNDETERMINED,
        prefs: NotificationPrefs? = off,
        pro: ProState = ProState.FREE,
        state: ReminderPromptState = ReminderPromptState(),
        at: Long = now,
        inContext: Boolean = true,
    ) = NotificationCardPolicy.decide(NotificationCard.FRIENDS, permission, prefs, pro, state, at, inContext)

    // ---- the hide rule: hidden only when the switch is on AND the permission is granted ----

    @Test
    fun `switch on and permission granted hides the card`() {
        assertEquals(HIDDEN, hearts(ReminderPermission.GRANTED, on))
        assertEquals(HIDDEN, friends(ReminderPermission.GRANTED, on))
    }

    @Test
    fun `switch on but permission never asked still shows the card, because the card is how it gets asked`() {
        assertEquals(TURN_ON, hearts(ReminderPermission.UNDETERMINED, on))
        assertEquals(TURN_ON, friends(ReminderPermission.UNDETERMINED, on))
    }

    @Test
    fun `switch on but permission denied offers the system settings, never a new ask`() {
        assertEquals(OPEN_SETTINGS, hearts(ReminderPermission.DENIED, on))
        assertEquals(OPEN_SETTINGS, friends(ReminderPermission.DENIED, on))
    }

    @Test
    fun `switch off shows the card in every permission state`() {
        assertEquals(TURN_ON, hearts(ReminderPermission.UNDETERMINED))
        // Granted: the first-launch screen was the ask; a card never shows to someone who granted.
        assertEquals(HIDDEN, hearts(ReminderPermission.GRANTED))
        assertEquals(OPEN_SETTINGS, hearts(ReminderPermission.DENIED))
        assertEquals(HIDDEN, friends(ReminderPermission.GRANTED))
        assertEquals(OPEN_SETTINGS, friends(ReminderPermission.DENIED))
    }

    @Test
    fun `an unknown permission or unknown switches hide the card, never counted as denied`() {
        assertEquals(HIDDEN, hearts(permission = null))
        assertEquals(HIDDEN, hearts(prefs = null))
        assertEquals(HIDDEN, friends(permission = null))
        assertEquals(HIDDEN, friends(prefs = null))
    }

    @Test
    fun `outside its moment a card is hidden`() {
        assertEquals(HIDDEN, hearts(inContext = false))
        assertEquals(HIDDEN, friends(inContext = false))
    }

    // ---- hearts never reach Pro, or a Pro that is still loading ----

    @Test
    fun `the hearts card never shows to Pro`() {
        assertEquals(HIDDEN, hearts(pro = ProState.PRO))
        assertEquals(HIDDEN, hearts(ReminderPermission.DENIED, pro = ProState.PRO))
    }

    @Test
    fun `the hearts card waits while Pro is unknown`() {
        assertEquals(HIDDEN, hearts(pro = ProState.UNKNOWN))
        assertEquals(HIDDEN, hearts(ReminderPermission.DENIED, pro = ProState.UNKNOWN))
        assertEquals(TURN_ON, hearts(pro = ProState.FREE))
    }

    @Test
    fun `the friends card does not depend on Pro`() {
        assertEquals(TURN_ON, friends(pro = ProState.PRO))
        assertEquals(TURN_ON, friends(pro = ProState.UNKNOWN))
    }

    // ---- the cool-down: 3 days, at most 2 "Not now" ----

    @Test
    fun `after a Not now the card is hidden for three days, then comes back`() {
        val s = ReminderPromptState(1, now - 3 * day + 1)
        assertEquals(HIDDEN, hearts(state = s))
        assertEquals(TURN_ON, hearts(state = ReminderPromptState(1, now - 3 * day)))
        assertEquals(HIDDEN, friends(state = s))
        assertEquals(TURN_ON, friends(state = ReminderPromptState(1, now - 3 * day)))
    }

    @Test
    fun `after two Not now the card never comes back`() {
        val s = ReminderPromptState(2, now - 30 * day)
        assertEquals(HIDDEN, hearts(state = s))
        assertEquals(HIDDEN, friends(ReminderPermission.DENIED, state = s))
    }

    @Test
    fun `the settings variant is behind the same cool-down`() {
        assertEquals(HIDDEN, hearts(ReminderPermission.DENIED, state = ReminderPromptState(1, now - day)))
        assertEquals(HIDDEN, hearts(ReminderPermission.DENIED, state = ReminderPromptState(2, now - 30 * day)))
    }

    // ---- the per-account store ----

    private class Memory : NotificationKeyValue {
        val map = HashMap<String, String>()
        override fun get(key: String) = map[key]
        override fun put(key: String, value: String?) { if (value == null) map.remove(key) else map[key] = value }
    }

    @Test
    fun `a Not now is kept per card`() {
        val kv = Memory()
        NotificationCardStore(kv, NotificationCard.HEARTS, "u1").recordNotNow(now)
        assertEquals(ReminderPromptState(1, now), NotificationCardStore(kv, NotificationCard.HEARTS, "u1").load())
        assertEquals(ReminderPromptState(), NotificationCardStore(kv, NotificationCard.FRIENDS, "u1").load())
    }

    @Test
    fun `a Not now is kept per account, so a second account on the phone starts fresh`() {
        val kv = Memory()
        val first = NotificationCardStore(kv, NotificationCard.HEARTS, "u1")
        first.recordNotNow(now)
        first.recordNotNow(now)
        val second = NotificationCardStore(kv, NotificationCard.HEARTS, "u2")
        assertEquals(ReminderPromptState(), second.load())
        assertEquals(TURN_ON, hearts(state = second.load()))
        assertEquals(HIDDEN, hearts(state = first.load()))
        // and back: the first account's history is still there
        assertEquals(2, NotificationCardStore(kv, NotificationCard.HEARTS, "u1").load().dismissals)
    }

    @Test
    fun `the friends moment is remembered per account`() {
        val kv = Memory()
        assertFalse(NotificationCardStore(kv, NotificationCard.FRIENDS, "u1").isInContext())
        NotificationCardStore(kv, NotificationCard.FRIENDS, "u1").recordInContext()
        assertTrue(NotificationCardStore(kv, NotificationCard.FRIENDS, "u1").isInContext())
        assertFalse(NotificationCardStore(kv, NotificationCard.FRIENDS, "u2").isInContext())
    }

    @Test
    fun `a damaged stored value reads as no history`() {
        val kv = Memory()
        kv.put("lwa.notification-card.u1.hearts.dismissals", "x")
        kv.put("lwa.notification-card.u1.hearts.lastDismissedAt", "")
        assertEquals(ReminderPromptState(), NotificationCardStore(kv, NotificationCard.HEARTS, "u1").load())
    }

    // ---- accepting ----

    private suspend fun accept(ask: SystemAsk, log: MutableList<String>): SystemAsk = NotificationCardFlow.accept(
        NotificationCardPolicy.patch(NotificationCard.HEARTS),
        askSystem = { log += "ask"; ask },
        afterGrant = { log += "register" },
        savePrefs = { log += "save:${it.hearts}" },
        replan = { log += "replan" },
        onRefused = { log += "notNow" },
    )

    @Test
    fun `accepting asks first, then writes the switch, then plans again`() = runBlocking {
        val log = ArrayList<String>()
        assertEquals(SystemAsk.GRANTED, accept(SystemAsk.GRANTED, log))
        assertEquals(listOf("ask", "register", "save:true", "replan"), log)
    }

    @Test
    fun `a refused system dialog records one Not now, keeps the wish and does not register for push`() = runBlocking {
        val log = ArrayList<String>()
        assertEquals(SystemAsk.REFUSED, accept(SystemAsk.REFUSED, log))
        assertEquals(listOf("ask", "notNow", "save:true", "replan"), log)
    }

    @Test
    fun `no dialog shown (asked before, or no launcher) is not a refusal and records nothing`() = runBlocking {
        val log = ArrayList<String>()
        assertEquals(SystemAsk.NOT_SHOWN, accept(SystemAsk.NOT_SHOWN, log))
        assertEquals(listOf("ask", "save:true", "replan"), log)
    }

    @Test
    fun `each card turns on only its own switch, the lesson card the three it offers`() {
        assertEquals(NotificationPrefsPatch(hearts = true), NotificationCardPolicy.patch(NotificationCard.HEARTS))
        assertEquals(NotificationPrefsPatch(friends = true), NotificationCardPolicy.patch(NotificationCard.FRIENDS))
        assertEquals(NotificationPrefsPatch(streak = true, practice = true, recap = true), NotificationCardPolicy.STREAK_CARD_PATCH)
    }

    @Test
    fun `the hearts card has no paywall wording`() {
        val words = listOf(NotificationCardCopy.HEARTS_TITLE, NotificationCardCopy.HEARTS_BODY, NotificationCardCopy.HEARTS_ACCEPT, NotificationCardCopy.DENIED_BODY).joinToString(" ").lowercase()
        for (banned in listOf("pro", "unlimited", "upgrade", "subscribe", "premium", "buy")) assertFalse(Regex("\\b$banned\\b").containsMatchIn(words), banned)
    }
}

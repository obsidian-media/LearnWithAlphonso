package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class FirstLaunchNotificationAskTest {
    private val now = 1_800_000_000_000L

    private class Memory : NotificationKeyValue {
        val map = HashMap<String, String>()
        override fun get(key: String) = map[key]
        override fun put(key: String, value: String?) { if (value == null) map.remove(key) else map[key] = value }
    }

    // ---- when it is due ----

    @Test
    fun `due for a new learner who has never been asked`() {
        assertTrue(FirstLaunchNotificationAsk.isDue(ReminderPermission.UNDETERMINED, null, askedBefore = false))
    }

    @Test
    fun `never due again after Allow or Not now`() {
        for (outcome in FirstLaunchAskOutcome.entries) {
            assertFalse(FirstLaunchNotificationAsk.isDue(ReminderPermission.UNDETERMINED, outcome, askedBefore = false))
        }
    }

    @Test
    fun `not due to someone already granted or denied`() {
        assertFalse(FirstLaunchNotificationAsk.isDue(ReminderPermission.GRANTED, null, askedBefore = false))
        assertFalse(FirstLaunchNotificationAsk.isDue(ReminderPermission.DENIED, null, askedBefore = false))
    }

    @Test
    fun `not due to someone already asked by an older card`() {
        assertFalse(FirstLaunchNotificationAsk.isDue(ReminderPermission.UNDETERMINED, null, askedBefore = true))
    }

    @Test
    fun `an unread permission is never due`() {
        assertFalse(FirstLaunchNotificationAsk.isDue(null, null, askedBefore = false))
    }

    @Test
    fun `Android 12 and below follow the same rule, so notifications already enabled are never asked`() {
        // NotificationCards reports enabled notifications as GRANTED and notifications that are actually off as UNDETERMINED
        // (there is no dialog to have refused): the screen is for a new user whose notifications are off, once.
        assertFalse(FirstLaunchNotificationAsk.isDue(ReminderPermission.GRANTED, null, askedBefore = false))
        assertTrue(FirstLaunchNotificationAsk.isDue(ReminderPermission.UNDETERMINED, null, askedBefore = false))
        assertFalse(FirstLaunchNotificationAsk.isDue(ReminderPermission.UNDETERMINED, FirstLaunchAskOutcome.NOT_NOW, askedBefore = false))
    }

    // ---- the store ----

    @Test
    fun `the store shows once then never again, per account`() {
        val kv = Memory()
        val store = FirstLaunchAskStore(kv, "a")
        assertTrue(store.isDue(ReminderPermission.UNDETERMINED))
        assertNull(store.outcome())
        store.record(FirstLaunchAskOutcome.NOT_NOW)
        assertEquals(FirstLaunchAskOutcome.NOT_NOW, FirstLaunchAskStore(kv, "a").outcome())
        assertFalse(FirstLaunchAskStore(kv, "a").isDue(ReminderPermission.UNDETERMINED))
        assertTrue(FirstLaunchAskStore(kv, "b").isDue(ReminderPermission.UNDETERMINED), "another account has its own turn")
    }

    @Test
    fun `any older Not now counts as asked`() {
        val kv = Memory()
        NotificationCardStore(kv, NotificationCard.REHEARSAL, "a").recordNotNow(now)
        assertTrue(FirstLaunchAskStore(kv, "a").askedBefore())
        assertFalse(FirstLaunchAskStore(kv, "a").isDue(ReminderPermission.UNDETERMINED))
        assertFalse(FirstLaunchAskStore(Memory(), "a").askedBefore())
    }

    @Test
    fun `the lesson-complete cards Not now counts as asked`() {
        assertTrue(FirstLaunchAskStore(Memory(), "a", lessonCardDismissals = { 1 }).askedBefore())
        assertFalse(FirstLaunchAskStore(Memory(), "a", lessonCardDismissals = { 0 }).askedBefore())
    }

    // ---- what Allow turns on, and the words ----

    @Test
    fun `Allow turns on exactly the three benefits`() {
        val turned = NotificationPrefs(streak = false, rehearsal = false, friends = false).applying(FirstLaunchNotificationAsk.PATCH)
        assertTrue(turned.streak && turned.rehearsal && turned.friends)
        assertEquals(listOf("streak", "rehearsal", "friends"), FirstLaunchNotificationCopy.BENEFITS.map { it.id })
    }

    @Test
    fun `the copy is the approved mock with no dashes`() {
        assertEquals("Want a nudge when it matters?", FirstLaunchNotificationCopy.TITLE)
        assertEquals("Allow notifications", FirstLaunchNotificationCopy.ALLOW)
        assertEquals("Not now", FirstLaunchNotificationCopy.NOT_NOW)
        assertEquals("You can change this any time in the app's Settings, under Notifications.", FirstLaunchNotificationCopy.FOOTER)
        val lines = listOf(FirstLaunchNotificationCopy.TITLE, FirstLaunchNotificationCopy.SUBTITLE) +
            FirstLaunchNotificationCopy.BENEFITS.flatMap { listOf(it.title, it.note) }
        lines.forEach { assertFalse(it.contains('—'), it) }
    }

    // ---- the fallback cards ----

    private fun card(
        permission: ReminderPermission,
        firstLaunch: FirstLaunchAskOutcome?,
        state: ReminderPromptState = ReminderPromptState(),
        hasRuntimePrompt: Boolean = true,
    ) = NotificationCardPolicy.decide(
        NotificationCard.FRIENDS, permission, NotificationPrefs(friends = false), ProState.FREE, state, now,
        firstLaunch = firstLaunch, hasRuntimePrompt = hasRuntimePrompt,
    )

    @Test
    fun `fallback cards never show after Allow or a grant`() {
        assertEquals(NotificationCardDecision.HIDDEN, card(ReminderPermission.GRANTED, FirstLaunchAskOutcome.ALLOWED))
        assertEquals(NotificationCardDecision.HIDDEN, card(ReminderPermission.GRANTED, null))
        assertEquals(NotificationCardDecision.HIDDEN, card(ReminderPermission.UNDETERMINED, FirstLaunchAskOutcome.ALLOWED))
    }

    @Test
    fun `fallback cards still offer themselves after Not now`() {
        assertEquals(NotificationCardDecision.TURN_ON, card(ReminderPermission.UNDETERMINED, FirstLaunchAskOutcome.NOT_NOW))
        assertEquals(NotificationCardDecision.OPEN_SETTINGS, card(ReminderPermission.DENIED, FirstLaunchAskOutcome.NOT_NOW))
    }

    @Test
    fun `fallback cards keep their own asked limits`() {
        val twice = ReminderPromptState(2, now - 30 * 86_400_000L)
        assertEquals(NotificationCardDecision.HIDDEN, card(ReminderPermission.UNDETERMINED, FirstLaunchAskOutcome.NOT_NOW, twice))
    }

    @Test
    fun `Android 12 held permission is not a grant, so a Not now learner still gets the fallback card but an Allow learner does not`() {
        assertEquals(NotificationCardDecision.TURN_ON, card(ReminderPermission.GRANTED, FirstLaunchAskOutcome.NOT_NOW, hasRuntimePrompt = false))
        assertEquals(NotificationCardDecision.HIDDEN, card(ReminderPermission.GRANTED, FirstLaunchAskOutcome.ALLOWED, hasRuntimePrompt = false))
    }

    // ---- the lesson-complete card ----

    @Test
    fun `the lesson-complete card never shows after the first-launch answer`() {
        fun show(outcome: FirstLaunchAskOutcome?) =
            ReminderPromptPolicy.shouldShowCard(5, ReminderPermission.UNDETERMINED, ReminderPromptState(), now, outcome)
        assertTrue(show(null), "no answer yet: the older card is unchanged")
        assertFalse(show(FirstLaunchAskOutcome.NOT_NOW), "Not now means no nag")
        assertFalse(show(FirstLaunchAskOutcome.ALLOWED))
    }

    // ---- the onboarding order ----

    @Test
    fun `the notification screen comes last and only when due`() {
        val none = emptySet<OnboardingStep>()
        assertEquals(OnboardingStep.DISPLAY_NAME, OnboardingSequence.next(false, false, none, notificationsDue = true))
        assertEquals(OnboardingStep.PLACEMENT, OnboardingSequence.next(true, false, none, notificationsDue = true))
        assertEquals(OnboardingStep.NOTIFICATIONS, OnboardingSequence.next(true, true, none, notificationsDue = true))
        assertNull(OnboardingSequence.next(true, true, setOf(OnboardingStep.NOTIFICATIONS), notificationsDue = true))
        assertNull(OnboardingSequence.next(true, true, none, notificationsDue = false))
        assertNull(OnboardingSequence.next(true, true, none, notificationsDue = null))
    }

    @Test
    fun `the flow puts the screen up once, only when the app is ready, and never again after it is finished`() {
        val flow = OnboardingFlow()
        flow.tryBegin("a")
        flow.record("a", nameConfirmed = true, placementTaken = true, notificationsDue = true)
        assertFalse(flow.presentNotificationsIfNext("a", appIsReady = false), "not while placement or a cover is up")
        assertFalse(flow.notificationsFor("a"))
        assertTrue(flow.presentNotificationsIfNext("a", appIsReady = true))
        assertTrue(flow.notificationsFor("a"))
        assertFalse(flow.notificationsFor("b"), "another account never sees it")
        flow.finish("a", OnboardingStep.NOTIFICATIONS)
        assertFalse(flow.notificationsFor("a"))
        assertFalse(flow.presentNotificationsIfNext("a", appIsReady = true))
        assertNull(flow.next("a"))
    }

    @Test
    fun `placement still comes before the notification screen`() {
        val flow = OnboardingFlow()
        flow.tryBegin("a")
        flow.record("a", nameConfirmed = true, placementTaken = false, notificationsDue = true)
        assertFalse(flow.presentNotificationsIfNext("a", appIsReady = true))
        flow.finish("a", OnboardingStep.PLACEMENT)
        assertTrue(flow.presentNotificationsIfNext("a", appIsReady = true))
    }

    @Test
    fun `signing out drops the screen`() {
        val flow = OnboardingFlow()
        flow.tryBegin("a")
        flow.record("a", nameConfirmed = true, placementTaken = true, notificationsDue = true)
        flow.presentNotificationsIfNext("a", appIsReady = true)
        flow.reset()
        assertFalse(flow.notificationsFor("a"))
    }
}

package com.obsidianmedia.learnwithalphonso.notifications

import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.os.Build
import com.obsidianmedia.learnwithalphonso.core.logic.FirstLaunchAskOutcome
import com.obsidianmedia.learnwithalphonso.core.logic.FirstLaunchAskStore
import com.obsidianmedia.learnwithalphonso.core.logic.FirstLaunchNotificationAsk
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCard
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardFlow
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardStore
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationKeyValue
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsPatch
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsStore
import com.obsidianmedia.learnwithalphonso.core.logic.ReminderPermission
import com.obsidianmedia.learnwithalphonso.core.logic.ReminderPromptState
import com.obsidianmedia.learnwithalphonso.core.logic.SystemAsk
import com.obsidianmedia.learnwithalphonso.push.PushRegistrar
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The app's side of the in-context notification cards (hearts, friends, and the lesson-complete card): the one place that
 * shows the system permission dialog, the per-account history of "Not now", and what accepting does. The decision itself is
 * core's [NotificationCardPolicy] (pure, tested).
 *
 * Android 13 and later: POST_NOTIFICATIONS is requested only from [accept], and only while still undetermined, so the
 * first card accepted spends the one ask and later cards only turn their switch on. Below 13 there is no runtime ask: a
 * card turns its switch on and, when app notifications are off in the system settings, offers those settings.
 */
class NotificationCards(
    private val permission: NotificationPermission,
    private val prefsStore: NotificationPrefsStore,
    private val pushRegistrar: PushRegistrar,
    private val kv: NotificationKeyValue,
    private val userId: () -> String?,
    private val replan: () -> Unit,
    private val now: () -> Long = System::currentTimeMillis,
    /** The lesson-complete card's "Not now" count (its own device-wide store), so the first-launch screen knows who was asked. */
    private val lessonCardDismissals: () -> Int = { 0 },
) {
    private val moments = MutableStateFlow(0)

    /** Bumped whenever a card's moment is recorded, so a screen showing the card can look again. */
    val momentVersion: StateFlow<Int> = moments.asStateFlow()

    /**
     * The first-launch explanation screen's side of the app (owner: "we should do allow notification in a way that when user
     * start the app for the first time it should ask them not when they open a specific feature"). The system dialog still
     * goes through [acceptPatch], the one place that asks.
     */
    private fun firstLaunchStore(): FirstLaunchAskStore? = userId()?.let { FirstLaunchAskStore(kv, it, lessonCardDismissals) }

    /** Android 13 and later have a runtime dialog; 12 and below have none, so "Allow" only turns the switches on. */
    val hasRuntimePrompt: Boolean get() = Build.VERSION.SDK_INT >= 33

    /**
     * The permission as the first-launch screen reads it. Notifications already enabled are granted on every version (never
     * asked). Below 13 there is no dialog to have been refused, so notifications that are actually off count as not yet
     * asked: a new user gets the screen once, and only then.
     */
    private fun permissionForFirstLaunch(): ReminderPermission =
        if (hasRuntimePrompt) permissionNow()
        else if (permission.gate() == NotificationPolicy.Permission.GRANTED) ReminderPermission.GRANTED
        else ReminderPermission.UNDETERMINED

    /** Whether the explanation screen is due for the signed-in account right now. */
    fun firstLaunchDue(): Boolean = firstLaunchStore()?.isDue(permissionForFirstLaunch()) == true

    /** This account's answer to the first-launch screen, for the fallback cards' decision. */
    fun firstLaunchOutcome(): FirstLaunchAskOutcome? = firstLaunchStore()?.outcome()

    /** "Allow notifications" on the first-launch screen: the system dialog (13+, while undetermined), push registration, the three switches. */
    suspend fun acceptFirstLaunch(): SystemAsk {
        val owner = userId()
        val asked = acceptPatch(FirstLaunchNotificationAsk.PATCH)
        // The dialog can outlast a sign-out: the answer is only ever recorded for the account that was asked.
        if (owner != null && userId() == owner) FirstLaunchAskStore(kv, owner, lessonCardDismissals).record(FirstLaunchAskOutcome.ALLOWED)
        return asked
    }

    /** "Not now" on the first-launch screen: recorded so it never shows again; the fallback cards may still offer themselves later. */
    fun declineFirstLaunch() {
        firstLaunchStore()?.record(FirstLaunchAskOutcome.NOT_NOW)
    }

    private fun store(card: NotificationCard): NotificationCardStore? = userId()?.let { NotificationCardStore(kv, card, it) }

    /** This account's "Not now" history for the card; null while signed out (a card is never shown then). */
    fun history(card: NotificationCard): ReminderPromptState? = store(card)?.load()

    fun isInContext(card: NotificationCard): Boolean = when (card) {
        NotificationCard.HEARTS -> true
        NotificationCard.FRIENDS -> store(card)?.isInContext() == true
        // The rehearsal card's moment belongs to the plan screen on show (a dated event ahead); nothing is remembered.
        NotificationCard.REHEARSAL -> false
    }

    /** The learner's first friend action (an accepted invite, a nudge or a gift) makes the friends card due. */
    fun recordFriendAction() {
        val s = store(NotificationCard.FRIENDS) ?: return
        if (s.isInContext()) return
        s.recordInContext()
        moments.value += 1
    }

    /** What the card's permission looks like now: the system's answer, and for "granted" also that app notifications are not switched off. */
    fun permissionNow(): ReminderPermission = when (permission.gate()) {
        NotificationPolicy.Permission.GRANTED -> ReminderPermission.GRANTED
        NotificationPolicy.Permission.DENIED -> ReminderPermission.DENIED
        NotificationPolicy.Permission.NOT_DETERMINED -> ReminderPermission.UNDETERMINED
    }

    fun notNow(card: NotificationCard) {
        store(card)?.recordNotNow(now())
        replan()
    }

    /**
     * "Turn it on" for a hearts or friends card. The system's refusal counts as a "Not now": the card then waits out its
     * cool-down instead of turning straight into the settings variant under the learner's thumb.
     */
    suspend fun accept(card: NotificationCard) {
        val owner = userId()
        acceptPatch(NotificationCardPolicy.patch(card)) {
            // The dialog can outlast a sign-out: a refusal is only ever recorded for the account that was asked.
            if (owner != null && userId() == owner) store(card)?.recordNotNow(now())
        }
    }

    /** The lesson-complete card's "Remind me": streak, practice and recap. */
    suspend fun acceptLessonCard(): Boolean = acceptPatch(NotificationCardPolicy.STREAK_CARD_PATCH) == SystemAsk.GRANTED

    private suspend fun acceptPatch(patch: NotificationPrefsPatch, onRefused: () -> Unit = {}): SystemAsk = NotificationCardFlow.accept(
        patch,
        // The only place in the app that shows the system permission dialog.
        askSystem = { permission.requestIfUndetermined() },
        afterGrant = { pushRegistrar.registerIfAuthorized() },
        savePrefs = { prefsStore.update(it) },
        replan = replan,
        onRefused = onRefused,
    )

    companion object {
        /** The system's per-app notification settings, for the "Open Settings" variant. */
        fun openAppNotificationSettings(context: Context) {
            context.startActivity(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            )
        }
    }
}

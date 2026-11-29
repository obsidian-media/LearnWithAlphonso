package com.obsidianmedia.learnwithalphonso.notifications

import android.content.Context
import android.content.Intent
import android.provider.Settings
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
) {
    private val moments = MutableStateFlow(0)

    /** Bumped whenever a card's moment is recorded, so a screen showing the card can look again. */
    val momentVersion: StateFlow<Int> = moments.asStateFlow()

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

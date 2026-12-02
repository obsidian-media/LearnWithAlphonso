package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** The words of Settings > Notifications. The support line is the web's final wording. */
object NotificationSettingsCopy {
    const val TITLE = "Notifications"
    const val STREAK = "Streak reminder"
    const val STREAK_NOTE = "A note on a day your streak is still open, at your study time."
    const val PRACTICE = "Practice ready"
    const val PRACTICE_NOTE = "Reviews or a quick practice are waiting, at your study time."
    const val REHEARSAL = "Rehearsal reminders"
    const val REHEARSAL_NOTE = "One a day at most, about your nearest event, until it is over. Your tutor is an AI."
    const val HEARTS = "Hearts are back"
    const val HEARTS_NOTE = "When a heart comes back and you can play again."
    const val RECAP = "Weekly recap"
    const val RECAP_NOTE = "Monday morning, once a week."
    const val FRIENDS = "Friends"
    const val FRIENDS_NOTE = "When a friend sends you something or passes you."
    const val STUDY_TIME = "Study reminder time"
    const val QUIET = "Quiet hours: 9:30 pm to 8 am. No reminders then. At most 2 a day."
    const val SUPPORT = "Replies from support are always sent."
    const val DENIED_TITLE = "Notifications are off for this app"
    const val DENIED_BODY = "Turn them on in the system settings to get any of these reminders."
    const val OPEN_SETTINGS = "Open settings"
    const val ASKED_LATER = "Notifications are not on yet. Allow them to get any of these reminders."
    const val ALLOW = "Allow notifications"
}

/**
 * The learner's notification wishes on this phone. The phone's copy ([NotificationPrefsCache]) is what the planner reads,
 * so reminders work offline; a change writes it first, re-plans at once ([onChange]), then tells the server. A write that
 * fails stays owed and is retried at the next [refresh]. Shared by the Settings screen and the planner.
 */
class NotificationPrefsStore(
    private val cache: NotificationPrefsCache,
    /** The server half; null while signed out or on a blocked device (then only the phone's copy changes). */
    private val remote: () -> Remote?,
    private val onChange: () -> Unit = {},
) {
    interface Remote {
        suspend fun fetch(): NotificationPrefs
        suspend fun save(patch: NotificationPrefsPatch): NotificationPrefs
    }

    private val state = MutableStateFlow(cache.load())
    val prefs: StateFlow<NotificationPrefs> get() = state

    /** Bumped by [clear]: a read or write that began under an earlier account must not write anything after it. */
    @Volatile private var epoch = 0

    /** At launch and when Settings opens: send what is still owed, then read the server's row. Offline the phone's copy stands. */
    suspend fun refresh() {
        val mine = epoch
        state.value = cache.load()
        val r = remote() ?: return
        val result = NotificationPrefsSync.refresh(cache, r::fetch, { mine == epoch }, r::save)
        if (mine != epoch) return
        if (result != state.value) {
            state.value = result
            onChange()
        }
    }

    /** A switch or the study time changed on this phone. */
    suspend fun update(patch: NotificationPrefsPatch) {
        val mine = epoch
        val local = cache.load().applying(patch)
        cache.save(local)
        state.value = local
        onChange()
        val r = remote() ?: return
        val confirmed = NotificationPrefsSync.apply(patch, cache, { mine == epoch }) { owed -> r.save(owed) }
        if (mine != epoch) return
        if (confirmed != state.value) {
            state.value = confirmed
            onChange()
        }
    }

    /** Sign-out and account deletion: nothing of the previous account's choices carries to the next, even from a call still in flight. */
    fun clear() {
        epoch++
        cache.clear()
        state.value = NotificationPrefs.DEFAULTS
    }
}

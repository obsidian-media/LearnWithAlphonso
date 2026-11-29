package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Where a tapped notification takes the learner, as far as this build's screens go (mirrors iOS PushTapRoute). */
sealed interface PushTapRoute {
    /** A reply from support: the Help chat. */
    data object Help : PushTapRoute

    /** Today is the Learn tab. */
    data object Today : PushTapRoute
    data object Practice : PushTapRoute

    /** The Learn tab (hearts). */
    data object Learn : PushTapRoute
    data object Leaderboard : PushTapRoute
    data object Friends : PushTapRoute

    /** The Duels screen; the id is the duel the push was about (the screen lists the learner's own duels, so one that is gone is simply not there). */
    data class Duels(val id: String) : PushTapRoute

    /**
     * That rehearsal's plan (a rehearsal reminder). The id is pinned: if it is no longer active the Rehearse list opens
     * instead, never another rehearsal's plan ([RehearsalReminderTap]).
     */
    data class Rehearsal(val id: String) : PushTapRoute

    /** The Rehearse list. */
    data object Rehearsals : PushTapRoute
}

/**
 * The pure rules of notification taps. Every notification, remote or local, carries a `type` word in its data (and a push
 * for friends a `kind` and sometimes an `id`): FCM puts that data in the launch intent's extras when the app is closed or in
 * the background, and the foreground handler and the local reminders copy it onto the notification they post, so all paths
 * reach [route]. The destination words come from [NotificationPolicy.tapDestination] (pinned to
 * notification-tap-cases.json); this only turns them into a route the app can act on. A rehearsal reminder (a LOCAL
 * notification that carries the same `type` and `id` a push would) routes here too. The words on the lock screen never decide where a
 * tap goes.
 */
object PushTap {
    /** The extras (and FCM data keys) that carry the type, the kind and the id. */
    const val EXTRA_TYPE = "type"
    const val EXTRA_KIND = "kind"
    const val EXTRA_ID = "id"

    private const val MAX_TEXT = 128

    /** An extra read as text: a string, or a whole number; anything else (or something absurdly long) is nothing. */
    private fun text(value: Any?): String? = when (value) {
        is String -> value.takeIf { it.length <= MAX_TEXT }
        is Int, is Long -> value.toString()
        else -> null
    }

    /** The values may be anything an intent can hold (a tap's extras come from outside the app): malformed ones never route and never throw. */
    fun route(type: Any?, kind: Any? = null, id: Any? = null): PushTapRoute? {
        val typeText = (type as? String)?.takeIf { it.length <= MAX_TEXT } ?: return null
        val destination = NotificationPolicy.tapDestination(typeText, text(kind), text(id), NotificationPolicy.Build.NEW) ?: return null
        return when (destination) {
            "help" -> PushTapRoute.Help
            "today" -> PushTapRoute.Today
            "practice" -> PushTapRoute.Practice
            "learn" -> PushTapRoute.Learn
            "leaderboard" -> PushTapRoute.Leaderboard
            "friends" -> PushTapRoute.Friends
            "rehearsals" -> PushTapRoute.Rehearsals
            else -> when {
                destination.startsWith("duel:") -> PushTapRoute.Duels(destination.removePrefix("duel:"))
                destination.startsWith("rehearsal:") -> destination.removePrefix("rehearsal:").takeIf { it.isNotEmpty() }?.let { PushTapRoute.Rehearsal(it) }
                else -> null
            }
        }
    }

    /**
     * The id a pushed notification is posted under, so two different pushes never replace each other (a gift and a duel
     * used to share one id). Kept the same for the shipped nudge, overtake and support.
     */
    fun notificationId(type: String?, kind: String?): Int = when (type) {
        "nudge" -> 201
        "overtake" -> 202
        "support" -> 203
        "friends" -> when (kind) {
            "nudge" -> 201
            "overtake" -> 202
            "gift" -> 204
            "duel" -> 205
            else -> 200
        }
        else -> 200
    }
}

/**
 * The one tapped notification waiting to open its screen. A tap can arrive before the app can show anything (a cold start
 * still restoring the session, a lesson or a prompt on screen), so it waits here:
 *  - a newer tap replaces an older one, and an older one's [consume] never wipes a newer one (compared by sequence);
 *  - it expires after [LIFETIME_MS], and on the next foreground ([expireStale]), so a tap nobody could show never surprises
 *    the learner later;
 *  - a sign-out, or a different account signing in, drops it ([onSessionChanged]); a plain sign-in after a restore does not.
 *
 * Support replies keep their own carrier and never come through here.
 */
class PushTapQueue {
    data class Pending(val route: PushTapRoute, val seq: Long, val postedAtMs: Long)

    private val lock = Any()
    private val state = MutableStateFlow<Pending?>(null)
    private var nextSeq = 1L
    private var signedInAs: String? = null

    val pending: StateFlow<Pending?> get() = state.asStateFlow()

    /** A tap arrived. Returns its sequence number. */
    fun post(route: PushTapRoute, nowMs: Long): Long = synchronized(lock) {
        val seq = nextSeq++
        state.value = Pending(route, seq, nowMs)
        seq
    }

    /** The waiting tap if it is still fresh; a stale one is dropped here and nothing is returned. */
    fun fresh(nowMs: Long): Pending? = synchronized(lock) {
        val p = state.value ?: return null
        if (nowMs - p.postedAtMs >= LIFETIME_MS) {
            state.value = null
            return null
        }
        p
    }

    /** The tap with this sequence was shown (or closed). Clears it only if it is still the one waiting: a newer tap stays. */
    fun consume(seq: Long) = synchronized(lock) {
        if (state.value?.seq == seq) state.value = null
    }

    /** Called when the app comes back to the foreground. */
    fun expireStale(nowMs: Long) {
        fresh(nowMs)
    }

    /**
     * The signed-in account changed (null = signed out). Going from an account to none, or to another account, drops the
     * tap: it was for someone else. Going from none to an account keeps it: that is a cold start restoring the saved
     * session, or the sign-in the tap was waiting for.
     */
    fun onSessionChanged(userId: String?) = synchronized(lock) {
        val before = signedInAs
        signedInAs = userId
        if (before != null && before != userId) state.value = null
    }

    companion object {
        const val LIFETIME_MS = 60_000L
    }
}

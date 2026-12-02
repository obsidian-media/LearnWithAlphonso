package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState

/**
 * The in-context cards that ask a learner to turn a kind of notification on (mirrors iOS NotificationCardPolicy). The
 * lesson-complete streak card has its own, older policy ([ReminderPromptPolicy]) and only shares the accept flow.
 */
enum class NotificationCard(val wire: String) {
    HEARTS("hearts"),
    FRIENDS("friends"),

    /** On a rehearsal's plan screen, once the rehearsal has an event date still ahead ([RehearsalReminderCard.isDue]). */
    REHEARSAL("rehearsal"),
}

/** What a card should do right now. */
enum class NotificationCardDecision {
    /** No card. */
    HIDDEN,

    /** Offer "turn it on": accepting sets the preference and, only if the system permission is still undetermined, shows the system dialog. */
    TURN_ON,

    /** The system said no (or app notifications are off in the system settings): never ask again, offer the system settings instead. */
    OPEN_SETTINGS,
}

object NotificationCardCopy {
    const val HEARTS_TITLE = "Hearts come back on their own"
    const val HEARTS_BODY = "Want a note when you can play again?"
    const val HEARTS_ACCEPT = "Tell me when a heart is back"

    const val FRIENDS_TITLE = "Stay in touch with friends"
    const val FRIENDS_BODY = "Want to know when a friend sends you something or cheers you on?"
    const val FRIENDS_ACCEPT = "Let me know when friends reach out"

    const val REHEARSAL_TITLE = "A reminder before your event"
    const val REHEARSAL_BODY = "Want a reminder about your event? One a day at most, until it is over. Your tutor is an AI."
    const val REHEARSAL_ACCEPT = "Remind me"

    /** The rehearsal card's words with the event's short noun in them ("your interview"): one of the seven fixed kind words, never the learner's own text. */
    fun rehearsalBody(event: String?): String =
        if (event.isNullOrEmpty()) REHEARSAL_BODY else "Want a reminder about your $event? One a day at most, until it is over. Your tutor is an AI."

    const val DECLINE = "Not now"
    const val DENIED_BODY = "Notifications are off for this app. You can turn them on in Settings."
    const val OPEN_SETTINGS = "Open Settings"

    fun title(card: NotificationCard) = when (card) {
        NotificationCard.HEARTS -> HEARTS_TITLE
        NotificationCard.FRIENDS -> FRIENDS_TITLE
        NotificationCard.REHEARSAL -> REHEARSAL_TITLE
    }

    fun body(card: NotificationCard, decision: NotificationCardDecision) =
        if (decision == NotificationCardDecision.OPEN_SETTINGS) DENIED_BODY else when (card) {
            NotificationCard.HEARTS -> HEARTS_BODY
            NotificationCard.FRIENDS -> FRIENDS_BODY
            NotificationCard.REHEARSAL -> REHEARSAL_BODY
        }

    fun accept(card: NotificationCard, decision: NotificationCardDecision) =
        if (decision == NotificationCardDecision.OPEN_SETTINGS) OPEN_SETTINGS else when (card) {
            NotificationCard.HEARTS -> HEARTS_ACCEPT
            NotificationCard.FRIENDS -> FRIENDS_ACCEPT
            NotificationCard.REHEARSAL -> REHEARSAL_ACCEPT
        }
}

/**
 * When an in-context notification card shows. Anything still unknown (null) hides the card: a Pro learner whose
 * entitlement is loading must not be told about hearts, and a permission not yet read must not look "denied".
 */
object NotificationCardPolicy {
    const val MIN_DAYS_BETWEEN_OFFERS = 3
    const val MAX_DISMISSALS = 2
    private const val DAY_MS = 86_400_000L

    /**
     * @param permission the system permission, null until it has been read.
     * @param prefs the learner's switches, null until they are known.
     * @param pro [ProState.UNKNOWN] while the entitlement has not answered: it is never treated as free. Pro learners have
     *   unlimited hearts, so they never see the hearts card.
     * @param state this card's own "Not now" history (per account).
     * @param inContext the moment the card belongs to has happened (hearts: always, the card lives in the out-of-hearts
     *   screen; friends: after the learner's first friend action; rehearsal: the plan on screen has a dated event still ahead, see
     *   [RehearsalReminderCard.isDue]).
     *
     * @param firstLaunch this account's answer to the first-launch explanation screen (null: not answered).
     * @param hasRuntimePrompt false on Android 12 and below (no runtime permission dialog).
     *
     * A granted permission hides every card (the first-launch screen is the ask; the cards are the fallback for "Not now").
     * With the permission still undetermined the card is the way to ask for it (a default-on learner has never been asked),
     * and with it denied the card offers the system settings.
     */
    fun decide(
        card: NotificationCard,
        permission: ReminderPermission?,
        prefs: NotificationPrefs?,
        pro: ProState,
        state: ReminderPromptState,
        nowMs: Long,
        inContext: Boolean = true,
        firstLaunch: FirstLaunchAskOutcome? = null,
        hasRuntimePrompt: Boolean = true,
    ): NotificationCardDecision {
        if (!inContext || permission == null || prefs == null) return NotificationCardDecision.HIDDEN
        // Owner decision: the ask moved to first launch ("we should do allow notification in a way that when user start the
        // app for the first time it should ask them not when they open a specific feature"). These cards are only a quiet
        // fallback for people who said "Not now", so they never show to anyone who granted. Where there is no runtime dialog
        // (Android 12 and below) "granted" is not a decision, so only an Allow answer hides them.
        if (firstLaunch == FirstLaunchAskOutcome.ALLOWED) return NotificationCardDecision.HIDDEN
        if (permission == ReminderPermission.GRANTED && hasRuntimePrompt) return NotificationCardDecision.HIDDEN
        val switchIsOn = when (card) {
            NotificationCard.HEARTS -> {
                if (pro != ProState.FREE) return NotificationCardDecision.HIDDEN
                prefs.hearts
            }
            NotificationCard.FRIENDS -> prefs.friends
            NotificationCard.REHEARSAL -> prefs.rehearsal
        }
        if (switchIsOn && permission == ReminderPermission.GRANTED) return NotificationCardDecision.HIDDEN
        if (state.dismissals >= MAX_DISMISSALS) return NotificationCardDecision.HIDDEN
        val last = state.lastDismissedAtMs
        if (last != null && nowMs - last < MIN_DAYS_BETWEEN_OFFERS * DAY_MS) return NotificationCardDecision.HIDDEN
        return if (permission == ReminderPermission.DENIED) NotificationCardDecision.OPEN_SETTINGS else NotificationCardDecision.TURN_ON
    }

    /** The preference that accepting a card turns on. */
    fun patch(card: NotificationCard): NotificationPrefsPatch = when (card) {
        NotificationCard.HEARTS -> NotificationPrefsPatch(hearts = true)
        NotificationCard.FRIENDS -> NotificationPrefsPatch(friends = true)
        NotificationCard.REHEARSAL -> NotificationPrefsPatch(rehearsal = true)
    }

    /** What the lesson-complete streak card turns on when accepted: the three kinds it offers. */
    val STREAK_CARD_PATCH = NotificationPrefsPatch(streak = true, practice = true, recap = true)
}

/**
 * Local persistence of one card's history: "Not now" and whether its moment has happened. Keyed per account, so a second
 * account on the phone never inherits the first one's "Not now".
 */
class NotificationCardStore(
    private val kv: NotificationKeyValue,
    private val card: NotificationCard,
    private val userId: String,
) {
    private fun key(field: String) = "lwa.notification-card.$userId.${card.wire}.$field"

    fun load(): ReminderPromptState = ReminderPromptState(
        dismissals = kv.get(key("dismissals"))?.toIntOrNull() ?: 0,
        lastDismissedAtMs = kv.get(key("lastDismissedAt"))?.toLongOrNull(),
    )

    fun recordNotNow(nowMs: Long) {
        val next = ReminderPromptPolicy.afterNotNow(load(), nowMs)
        kv.put(key("dismissals"), next.dismissals.toString())
        kv.put(key("lastDismissedAt"), nowMs.toString())
    }

    /** Has the moment this card belongs to happened (the friends card: the first add, nudge or gift)? */
    fun isInContext(): Boolean = kv.get(key("inContext")) == "1"

    fun recordInContext() = kv.put(key("inContext"), "1")
}

/** What asking the system for notification permission came to. */
enum class SystemAsk {
    /** The permission is held (it already was, or the learner just allowed it). */
    GRANTED,

    /** The system dialog was shown and the learner refused. */
    REFUSED,

    /** No dialog was shown: it was asked before, or it could not be shown now. Not a refusal. */
    NOT_SHOWN,
}

/** What accepting a card does, in one order for all three cards (hearts, friends, lesson complete). */
object NotificationCardFlow {
    /**
     * [askSystem] shows the system dialog only if the permission is still undetermined right now. The switches are
     * written either way (the learner's wish, kept even if the system dialog is refused), then the plan is made again.
     * A dialog the learner refused calls [onRefused] (the hearts and friends cards count it as one "Not now", so the card
     * waits out its cool-down); a dialog that was never shown is not a refusal and calls nothing.
     */
    suspend fun accept(
        patch: NotificationPrefsPatch,
        askSystem: suspend () -> SystemAsk,
        afterGrant: suspend () -> Unit,
        savePrefs: suspend (NotificationPrefsPatch) -> Unit,
        replan: () -> Unit,
        onRefused: () -> Unit = {},
    ): SystemAsk {
        val asked = askSystem()
        when (asked) {
            SystemAsk.GRANTED -> afterGrant()
            SystemAsk.REFUSED -> onRefused()
            SystemAsk.NOT_SHOWN -> Unit
        }
        savePrefs(patch)
        replan()
        return asked
    }
}

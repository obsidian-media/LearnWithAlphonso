package com.obsidianmedia.learnwithalphonso.core.logic

/** How the learner answered the one-time notification explanation screen (mirrors iOS FirstLaunchAskOutcome). */
enum class FirstLaunchAskOutcome(val wire: String) {
    ALLOWED("allowed"),
    NOT_NOW("notNow"),
}

/**
 * The words of the first-launch notification screen, the same as on iPhone (approved mock, part B). Owner decision, quoted
 * so a later review does not undo it: "we should do allow notification in a way that when user start the app for the
 * first time it should ask them not when they open a specific feature". This deliberately REVERSES PR #349's in-context-only
 * ask; the three in-context cards stay only as a quiet fallback for people who said "Not now" ([NotificationCardPolicy]).
 */
object FirstLaunchNotificationCopy {
    const val TITLE = "Want a nudge when it matters?"
    const val SUBTITLE = "I'm Alphonso, your AI tutor. I'll only ping you for things you care about."
    const val ALLOW = "Allow notifications"
    const val NOT_NOW = "Not now"
    const val FOOTER = "You can change this any time in Settings."

    /**
     * Each benefit is a notification the app really sends: the streak reminder (`streak.*` in notification-copy.json),
     * rehearsal and journey reminders (the `rehearsal` kind), and friend nudges (the `friends` kind).
     */
    data class Benefit(val id: String, val title: String, val note: String)

    val BENEFITS = listOf(
        Benefit("streak", "Streak reminder", "A note before your streak is at risk."),
        Benefit("rehearsal", "Rehearsal and journey dates", "One a day at most, until your event is over."),
        Benefit("friends", "Friend nudges", "When a friend cheers you on or sends a freeze."),
    )
}

object FirstLaunchNotificationAsk {
    /** What "Allow notifications" turns on: the three switches the benefits stand for. */
    val PATCH = NotificationPrefsPatch(streak = true, rehearsal = true, friends = true)

    /**
     * Whether the explanation screen is due. At most once per account, and never to someone who has already answered, was
     * already asked (a "Not now" on any in-context card or the lesson-complete card), or has decided at the system level.
     *
     * @param permission the system permission, null until read (unknown: not shown).
     * @param hasRuntimePrompt false on Android 12 and below, where there is no runtime dialog: "granted" is then not a
     *   decision, so the screen is still due (Allow just turns the switches on).
     */
    fun isDue(
        permission: ReminderPermission?,
        outcome: FirstLaunchAskOutcome?,
        askedBefore: Boolean,
        hasRuntimePrompt: Boolean = true,
    ): Boolean {
        if (permission == null || outcome != null || askedBefore) return false
        return when (permission) {
            ReminderPermission.UNDETERMINED -> true
            ReminderPermission.DENIED -> false
            ReminderPermission.GRANTED -> !hasRuntimePrompt
        }
    }
}

/** Local record of the screen's answer, per account (a second account on the phone is asked on its own turn). */
class FirstLaunchAskStore(
    private val kv: NotificationKeyValue,
    private val userId: String,
    /** The lesson-complete card's "Not now" count (its own, device-wide store). */
    private val lessonCardDismissals: () -> Int = { 0 },
) {
    private fun key() = "lwa.notification-first-launch.$userId.outcome"

    fun outcome(): FirstLaunchAskOutcome? = kv.get(key())?.let { wire -> FirstLaunchAskOutcome.entries.firstOrNull { it.wire == wire } }

    fun record(outcome: FirstLaunchAskOutcome) = kv.put(key(), outcome.wire)

    /** Has this learner said "Not now" to any older ask (the three in-context cards, the lesson-complete card)? */
    fun askedBefore(): Boolean =
        lessonCardDismissals() > 0 || NotificationCard.entries.any { NotificationCardStore(kv, it, userId).load().dismissals > 0 }

    fun isDue(permission: ReminderPermission?, hasRuntimePrompt: Boolean = true): Boolean =
        FirstLaunchNotificationAsk.isDue(permission, outcome(), askedBefore(), hasRuntimePrompt)
}

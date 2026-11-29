package com.obsidianmedia.learnwithalphonso.core.logic

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit
import kotlin.math.ceil
import kotlin.math.floor

/**
 * The notification policy on Android: a port of src/lib/notification-policy.ts (plan and tapDestination), pinned to the
 * same fixtures (notification-policy-cases.json, notification-tap-cases.json). Change the policy in the TypeScript
 * reference first; this file must agree with every fixture case. The server gate (admit) is not ported: the phone never
 * decides what the server may push.
 *
 * Pure and I/O-free: no clock, no network, no storage. Everything arrives as an argument.
 *
 * The rules, in the order [plan] applies them:
 *  1. Switched-off types are dropped, and everything is dropped without OS permission.
 *  2. STUDY SLOT: each local day has ONE slot at the learner's study minute. Streak, rehearsal and practice compete
 *     for it by rank (1 rehearsal today/tomorrow, 2 streak, 3 rehearsal in 2-7 days, 4 practice); the others are dropped
 *     for that day, never carried over.
 *  3. HEARTS: one notification at the refill instant (free learners with 0 hearts only).
 *  4. QUIET HOURS 21:30-08:00 local: a hearts notification that would fire then moves to 08:00. Study slots are never
 *     moved: the picker keeps them out of quiet hours (a stored value outside it is clamped).
 *  5. RECAP: next Monday 10:00 local.
 *  6. CAP: at most 2 per local day; when more, keep hearts, then the study slot, then the recap.
 *  7. WINDOW: streak and practice today and tomorrow only; rehearsal 7 days (today to today + 6), about the nearest event each day; hearts the next refill; recap the
 *     next Monday.
 *  8. COPY KEYS, never strings (notification-copy.json). Nothing carries a learner's own words or a friend's name.
 */
object NotificationPolicy {
    /** Quiet hours start 21:30 local, in minutes after midnight. */
    const val QUIET_START = 21 * 60 + 30

    /** Quiet hours end 08:00 local. */
    const val QUIET_END = 8 * 60

    /** At most this many notifications a learner-local day. */
    const val DAILY_CAP = 2

    /** The study picker's range: 08:00 to 21:00 in quarter hours, default 18:00 (owner confirmation 2026-11-28). */
    const val STUDY_MIN = 8 * 60
    const val STUDY_MAX = 21 * 60
    const val STUDY_STEP = 15
    const val DEFAULT_STUDY_MINUTE = 18 * 60

    /** A streak reminder needs a streak of at least this many days. */
    const val STREAK_MIN = 3

    /** Rehearsal reminders are planned for this many local days, today included (today to today + 6). */
    const val REHEARSAL_WINDOW_DAYS = 7

    /** A rehearsal reminder starts at most this many days before the event. */
    const val REHEARSAL_LEAD_DAYS = 7

    /** Seconds of practice assumed per due review, for "about N minutes" (rounded, never below 2 minutes). */
    const val SECONDS_PER_REVIEW = 30
    const val MIN_PRACTICE_MINUTES = 2

    /** The recap is Monday at 10:00. */
    const val RECAP_MINUTE = 10 * 60

    /** Every planned id starts with this; the scheduler cancels everything with the prefix and schedules exactly the plan. */
    const val ID_PREFIX = "np-"

    /** The ids of the four fixed-id reminders of earlier builds: cancelled once, never used again. */
    val LEGACY_IDS = listOf("streak-reminder", "due-review-nudge", "weekly-recap", "weakness-practice-nudge")

    const val RANK_REHEARSAL_NEAR = 1
    const val RANK_STREAK = 2
    const val RANK_REHEARSAL_FAR = 3
    const val RANK_PRACTICE = 4

    enum class Permission(val wire: String) {
        GRANTED("granted"),
        DENIED("denied"),
        NOT_DETERMINED("notDetermined");

        companion object {
            fun fromWire(text: String): Permission = entries.first { it.wire == text }
        }
    }

    enum class Type(val wire: String) { STREAK("streak"), PRACTICE("practice"), REHEARSAL("rehearsal"), HEARTS("hearts"), RECAP("recap") }

    data class RehearsalState(
        val id: String,
        /** One of the seven fixed kind words, never the learner's text. */
        val kind: String,
        /** The event's calendar day (yyyy-MM-dd), or null when undated. */
        val eventDate: String?,
        val allStagesDone: Boolean,
        /** A run for this rehearsal already finished today (local day). */
        val practisedToday: Boolean,
    )

    data class PlanState(
        /** The learner's last active local day (yyyy-MM-dd), or null. */
        val lastActiveDay: String?,
        val streak: Int,
        val freezes: Int,
        val hearts: Int,
        /** Epoch milliseconds at which the next heart arrives, or null. */
        val heartsRefillAtMillis: Long?,
        val isPro: Boolean,
        val dueReviewCount: Int,
        /** One open weakness category from the fixed taxonomy, or null. */
        val weakCategory: String?,
        val rehearsals: List<RehearsalState>,
        /** 0 (Sunday) to 6, or null for no rest day. */
        val restDay: Int?,
    )

    data class PlanInput(
        val nowMillis: Long,
        /** IANA zone of the device. */
        val timeZone: String,
        val prefs: NotificationPrefs,
        val permission: Permission,
        val state: PlanState,
    )

    data class PlannedNotification(
        val id: String,
        val type: Type,
        /** Local wall-clock time, `yyyy-MM-ddTHH:mm`, in the device zone. */
        val fireAt: String,
        val titleKey: String,
        val bodyKey: String,
        /** Numbers are their decimal text. */
        val params: Map<String, String>,
        val deepLink: String,
    ) {
        /** The planned instant in [zone] (a time inside a spring-forward gap lands just after it). */
        fun fireAtMillis(zone: ZoneId): Long {
            val day = LocalDate.parse(fireAt.substring(0, 10))
            val hour = fireAt.substring(11, 13).toInt()
            val minute = fireAt.substring(14, 16).toInt()
            return ZonedDateTime.of(day, LocalTime.of(hour, minute), zone).toInstant().toEpochMilli()
        }
    }

    // ---- calendar helpers (java.time, so DST and odd offsets such as +05:30 are right) ----

    private fun zoned(ms: Long, zone: ZoneId): ZonedDateTime = Instant.ofEpochMilli(ms).atZone(zone)

    fun localDay(ms: Long, zone: ZoneId): String = zoned(ms, zone).toLocalDate().toString()

    fun localMinute(ms: Long, zone: ZoneId): Int = zoned(ms, zone).let { it.hour * 60 + it.minute }

    fun addDays(day: String, n: Int): String = LocalDate.parse(day).plusDays(n.toLong()).toString()

    /** Whole calendar days from [a] to [b] (b - a). */
    fun daysBetween(a: String, b: String): Int = ChronoUnit.DAYS.between(LocalDate.parse(a), LocalDate.parse(b)).toInt()

    /** 0 (Sunday) to 6. */
    fun weekdayOf(day: String): Int = LocalDate.parse(day).dayOfWeek.value % 7

    /** The instant at which the wall clock in [zone] reads [day] at [minute]. */
    fun wallToInstant(day: String, minute: Int, zone: ZoneId): Long =
        ZonedDateTime.of(LocalDate.parse(day), LocalTime.of(minute / 60, minute % 60), zone).toInstant().toEpochMilli()

    private fun fireAtString(day: String, minute: Int): String = "%sT%02d:%02d".format(day, minute / 60, minute % 60)

    fun inQuietHours(minute: Int): Boolean = minute >= QUIET_START || minute < QUIET_END

    /** The study minute as the planner uses it: a whole number inside the picker's range. */
    fun clampStudyMinute(raw: Int): Int = raw.coerceIn(STUDY_MIN, STUDY_MAX)

    /** Estimated minutes of practice for N due reviews (rounded half up, never below the minimum). */
    fun practiceMinutes(n: Int): Int =
        maxOf(MIN_PRACTICE_MINUTES, floor(n * SECONDS_PER_REVIEW / 60.0 + 0.5).toInt())

    // ---- plan() ----

    private class Candidate(val rank: Int, val build: () -> Partial)

    private class Partial(val type: Type, val titleKey: String, val bodyKey: String, val params: Map<String, String>, val deepLink: String)

    private class Kept(val order: Int, val item: PlannedNotification)

    private const val KEEP_HEARTS = 0
    private const val KEEP_STUDY = 1
    private const val KEEP_RECAP = 2

    fun plan(input: PlanInput): List<PlannedNotification> {
        if (input.permission != Permission.GRANTED) return emptyList()
        val prefs = input.prefs
        val state = input.state
        val zone = ZoneId.of(input.timeZone)
        val nowMs = input.nowMillis
        val today = localDay(nowMs, zone)
        val studyMinute = clampStudyMinute(prefs.studyMinute)
        val kept = ArrayList<Kept>()

        // Study slot, one per day.
        for (offset in 0 until REHEARSAL_WINDOW_DAYS) {
            val day = addDays(today, offset)
            if (wallToInstant(day, studyMinute, zone) <= nowMs) continue
            val candidates = ArrayList<Candidate>()

            if (offset <= 1) {
                if (prefs.streak && state.streak >= STREAK_MIN && state.lastActiveDay == addDays(day, -1)) {
                    val freezes = maxOf(0, state.freezes)
                    candidates += Candidate(RANK_STREAK) {
                        Partial(
                            Type.STREAK,
                            "streak.title",
                            when {
                                freezes == 0 -> "streak.body.noFreeze"
                                freezes == 1 -> "streak.body.oneFreeze"
                                else -> "streak.body.freezes"
                            },
                            if (freezes == 0) mapOf("streak" to state.streak.toString()) else mapOf("streak" to state.streak.toString(), "freezes" to freezes.toString()),
                            "today",
                        )
                    }
                }
                val studiedToday = offset == 0 && state.lastActiveDay == today
                if (prefs.practice && !studiedToday && (state.dueReviewCount > 0 || state.weakCategory != null)) {
                    val due = state.dueReviewCount
                    candidates += Candidate(RANK_PRACTICE) {
                        if (due > 0) {
                            Partial(
                                Type.PRACTICE,
                                "practice.title",
                                if (due == 1) "practice.body.reviewsOne" else "practice.body.reviews",
                                mapOf("n" to due.toString(), "minutes" to practiceMinutes(due).toString()),
                                "practice",
                            )
                        } else {
                            Partial(Type.PRACTICE, "practice.title", "practice.body.weak", mapOf("category" to state.weakCategory!!), "practice")
                        }
                    }
                }
            }

            if (prefs.rehearsal) {
                // The nearest dated event as of THIS day (not as of today): once its day has passed the next event
                // takes over. Chosen by date, the first in the list among equal dates, whatever the list's order.
                var rehearsal: RehearsalState? = null
                // A finished event only qualifies on its own day (its warm-up); otherwise the next unfinished event takes
                // the day. On the same date an unfinished event beats a finished one, then the first in the list.
                for (a in state.rehearsals) {
                    val date = a.eventDate ?: continue
                    if (date < day) continue
                    if (a.allStagesDone && date != day) continue
                    val current = rehearsal
                    if (current == null || date < current.eventDate!! ||
                        (date == current.eventDate && current.allStagesDone && !a.allStagesDone)
                    ) rehearsal = a
                }
                if (rehearsal != null) {
                    val r = rehearsal
                    val days = daysBetween(day, r.eventDate!!)
                    val eventDay = days == 0
                    // The rest day does not apply to the event day itself (the warm-up is not a study-day item).
                    val resting = !eventDay && state.restDay != null && weekdayOf(day) == state.restDay
                    val practised = offset == 0 && r.practisedToday
                    if (days <= REHEARSAL_LEAD_DAYS && !resting && !practised) {
                        candidates += Candidate(if (days <= 1) RANK_REHEARSAL_NEAR else RANK_REHEARSAL_FAR) {
                            Partial(
                                Type.REHEARSAL,
                                "rehearsal.title",
                                when (days) {
                                    0 -> "rehearsal.body.today"
                                    1 -> "rehearsal.body.tomorrow"
                                    else -> "rehearsal.body.days"
                                },
                                if (days >= 2) mapOf("kind" to r.kind, "days" to days.toString()) else mapOf("kind" to r.kind),
                                "rehearsal:${r.id}",
                            )
                        }
                    }
                }
            }

            if (candidates.isEmpty()) continue
            // The lowest rank wins; the first of equals stays (reduce keeps `a` unless `b` is strictly better).
            val best = candidates.reduce { a, b -> if (b.rank < a.rank) b else a }.build()
            kept += Kept(
                KEEP_STUDY,
                PlannedNotification("np-study-$day", best.type, fireAtString(day, studyMinute), best.titleKey, best.bodyKey, best.params, best.deepLink),
            )
        }

        // Hearts: one notification at the refill.
        val refill = state.heartsRefillAtMillis
        if (prefs.hearts && state.hearts == 0 && !state.isPro && refill != null && refill > nowMs) {
            // Round UP to the minute so the notification is never earlier than the heart.
            val refillMs = ceil(refill / 60_000.0).toLong() * 60_000L
            var day = localDay(refillMs, zone)
            var minute = localMinute(refillMs, zone)
            if (inQuietHours(minute)) {
                // 21:30-23:59 moves to the next morning; 00:00-07:59 to the same morning.
                if (minute >= QUIET_START) day = addDays(day, 1)
                minute = QUIET_END
            }
            kept += Kept(
                KEEP_HEARTS,
                PlannedNotification("np-hearts", Type.HEARTS, fireAtString(day, minute), "hearts.title", "hearts.body", emptyMap(), "learn"),
            )
        }

        // Weekly recap: the next Monday 10:00 that is still ahead.
        if (prefs.recap) {
            for (offset in 0..7) {
                val day = addDays(today, offset)
                if (weekdayOf(day) != DayOfWeek.MONDAY.value) continue
                if (wallToInstant(day, RECAP_MINUTE, zone) <= nowMs) continue
                kept += Kept(
                    KEEP_RECAP,
                    PlannedNotification("np-recap-$day", Type.RECAP, fireAtString(day, RECAP_MINUTE), "recap.title", "recap.body.neutral", emptyMap(), "leaderboard"),
                )
                break
            }
        }

        // The daily cap: at most 2 a local day, keeping hearts, then the study slot, then the recap.
        val perDay = LinkedHashMap<String, MutableList<Kept>>()
        for (k in kept) perDay.getOrPut(k.item.fireAt.substring(0, 10)) { ArrayList() } += k
        val result = ArrayList<PlannedNotification>()
        for (group in perDay.values) {
            for (k in group.sortedBy { it.order }.take(DAILY_CAP)) result += k.item
        }
        return result.sortedWith(compareBy<PlannedNotification> { it.fireAt }.thenBy { it.id })
    }

    // ---- tapDestination() ----

    enum class Build(val wire: String) {
        OLD("old"),
        NEW("new");

        companion object {
            fun fromWire(text: String): Build = entries.first { it.wire == text }
        }
    }

    /**
     * Where a tap goes. An old build (from before this foundation) routes only support replies. An unknown type, or a
     * friends push with an unknown kind, returns null: the tap just opens the app.
     */
    fun tapDestination(type: String?, kind: String?, id: String?, build: Build): String? {
        if (type == "support") return "help"
        if (build == Build.OLD) return null
        return when (type) {
            "streak", "nudge" -> "today"
            "practice" -> "practice"
            "hearts" -> "learn"
            "recap", "overtake" -> "leaderboard"
            "rehearsal" -> if (!id.isNullOrEmpty()) "rehearsal:$id" else "rehearsals"
            "friends" -> when (kind) {
                "gift" -> "friends"
                "duel" -> if (!id.isNullOrEmpty()) "duel:$id" else "friends"
                "nudge" -> "today"
                "overtake" -> "leaderboard"
                else -> null
            }
            else -> null
        }
    }
}

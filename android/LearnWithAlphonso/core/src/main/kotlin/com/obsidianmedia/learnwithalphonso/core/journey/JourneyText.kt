package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.util.Locale

/**
 * Every journey sentence a screen shows, built from the shared copy table (journey-copy.json) and the server's own values. Nothing
 * here derives a status, a date or an access: it only turns what the server said into words. The one line the table has no key for
 * is [SIGN_IN] (a 401 is a sign-in matter, and the shared table has no line for it yet).
 */
class JourneyText(private val copy: JourneyCopy) {
    fun line(key: String, vararg values: Pair<String, String>): String = copy.fill(key, *values).orEmpty()

    /** The words for a failed journey call. A paywall has its own sheet, so it reads as a retry here (the web's table). */
    fun error(error: JourneyError): String = when (error) {
        JourneyError.AUTH -> SIGN_IN
        else -> JourneyError.copyKey(error)?.let { line(it) } ?: line("error_retry")
    }

    /** "Practise from Thu 3 Dec" or "No date yet". */
    fun fromLine(from: String?): String =
        if (from != null) line("status_from", "date" to JourneyDates.shortDay(from)) else line("status_no_date")

    /** What a step row says about where it stands, in words (a tick or a dot is never the only signal). */
    fun statusLine(step: JourneyStep): String = when {
        step.status == "done" -> line("status_done")
        step.status == "skipped" -> line("status_skipped")
        step.isLesson && (step.lessons?.done ?: 0) > 0 -> line("step_lessons_progress", "n" to step.lessons!!.done.toString())
        !step.isLesson && step.stagesDone > 0 -> line("status_stages", "n" to step.stagesDone.toString())
        else -> fromLine(step.from)
    }

    /** A step's whole spoken label: its title, where it stands, the real-thing date, and its chip. */
    fun rowLabel(step: JourneyStep, chip: StepChip): String = buildString {
        append(step.title).append(". ").append(statusLine(step)).append('.')
        step.around?.let { append(' ').append(line("status_real_thing", "date" to JourneyDates.shortDay(it))).append('.') }
        append(' ').append(line(if (step.isLesson) "tag_lesson" else "tag_rehearsal")).append('.')
        chipLine(chip)?.let { append(' ').append(it).append('.') }
    }

    fun chipLine(chip: StepChip): String? = when (chip) {
        StepChip.FREE -> line("chip_free")
        StepChip.PRO -> line("chip_pro")
        StepChip.NONE -> null
    }

    /** "Today", "1 day from now" and the rest, from the journey's own today; empty for a past or a too-far date. */
    fun daysLine(day: String, today: String): String? {
        val n = JourneyDates.daysBetween(today, day) ?: return null
        return when {
            n < 0 || n > JourneyDates.MAX_DAYS_AHEAD -> null
            n == 0L -> line("date_today")
            n == 1L -> line("date_one_day_from_now")
            else -> line("date_days_from_now", "n" to n.toString())
        }
    }

    fun varietyLabel(variety: String): String? = VARIETY[variety]

    /** The banner on a journey step's plan: "Moving to Québec · step 2 of 6". */
    fun bannerLine(j: RehearsalJourney): String = line("banner_step", "title" to j.title, "n" to j.position.toString(), "total" to j.total.toString())

    /** The tag on a journey row in the Rehearse list. */
    fun rehearseTag(j: RehearsalJourney): String = line("rehearse_tag", "title" to j.title, "n" to j.position.toString(), "total" to j.total.toString())

    /** The "Next today" card's stage line: "Stage 2 of 3: The real conversation. About 6 minutes with Alphonso (AI)." */
    fun stageLine(stagesDone: Int, stageLabel: String): String = line("home_stage_line", "n" to (minOf(stagesDone, 2) + 1).toString(), "stage" to stageLabel)

    companion object {
        /** A 401 that the one refresh did not mend: the session is gone, so this is not a "try again". */
        const val SIGN_IN = "Please sign in again to see your journey."

        private val VARIETY = mapOf("fr-CA" to "Québec French", "es-ES" to "Spanish from Spain")

        fun bundled(): JourneyText? = JourneyCopy.bundled?.let(::JourneyText)
    }
}

/** What a step's chip says; decided from the three-valued Pro read (see [JourneyAccess]). */
enum class StepChip { NONE, FREE, PRO }

object JourneyDates {
    /** The furthest day a journey may be dated ahead (the server's rule, src/lib/journey-rules.ts). */
    const val MAX_DAYS_AHEAD = 540L

    fun parse(day: String?): LocalDate? = day?.let { runCatching { LocalDate.parse(it) }.getOrNull() }

    /** Whole days from [from] to [to]; null when either is not a calendar day. */
    fun daysBetween(from: String, to: String): Long? {
        val a = parse(from) ?: return null
        val b = parse(to) ?: return null
        return ChronoUnit.DAYS.between(a, b)
    }

    /** "Tue 1 Dec". */
    fun shortDay(day: String): String {
        val d = parse(day) ?: return day
        return "${dayName(d.dayOfWeek).take(3)} ${d.dayOfMonth} ${monthName(d).take(3)}"
    }

    /** "Wednesday 2 December". */
    fun longDay(day: String): String {
        val d = parse(day) ?: return day
        return "${dayName(d.dayOfWeek)} ${d.dayOfMonth} ${monthName(d)}"
    }

    private fun dayName(w: DayOfWeek) = w.getDisplayName(TextStyle.FULL, Locale.ENGLISH)
    private fun monthName(d: LocalDate) = d.month.getDisplayName(TextStyle.FULL, Locale.ENGLISH)

    /** Whether a date may be sent: a real day, from the learner's today (the server's) up to 540 days ahead. */
    fun usable(day: String?, today: String): Boolean {
        if (parse(day) == null) return false
        val n = daysBetween(today, day!!) ?: return false
        return n in 0..MAX_DAYS_AHEAD
    }
}

/**
 * What the phone does with the three-valued Pro read of a journey state: the twin of src/lib/journey-access.ts. Unknown Pro (null,
 * or a `false` while a purchase has not landed) shows no chip, no lock and an enabled Start; only a KNOWN free account sees a Pro
 * chip on a Pro step.
 */
object JourneyAccess {
    /** The Pro state for the screen: the server's answer, with the store's "Pro" ([storeSaysPro]) making a `false` unknown. */
    fun pro(state: JourneyState, storeSaysPro: Boolean): ProState = state.resolvePro(justPaid = storeSaysPro)

    /** Whether the Pro and Free chips show at all: only for a KNOWN free account with a step the server marked Pro (the web's `showChips`). */
    fun showChips(journey: Journey?, pro: ProState): Boolean = pro == ProState.FREE && journey != null && journey.steps.any { it.access == "pro" }

    fun chip(step: JourneyStep, pro: ProState, chipsShown: Boolean): StepChip {
        if (!chipsShown) return StepChip.NONE
        return when (JourneyGate.of(step, pro)) {
            StepGate.OPEN -> StepChip.NONE
            StepGate.FREE_STEP -> StepChip.FREE
            StepGate.PRO_LOCKED -> StepChip.PRO
        }
    }

    /** The pick screen's "Step 1 is free" line: only for a known free account, and only when a journey says its first step is free. */
    fun showsFreeLine(pro: ProState, available: List<JourneyAvailable>): Boolean =
        pro == ProState.FREE && available.any { it.firstStepFree == true }

    /** The client never blocks a Start on its own read: the server decides (a 402 opens the paywall). */
    @Suppress("UNUSED_PARAMETER")
    fun startAllowedLocally(step: JourneyStep): Boolean = true
}

package com.obsidianmedia.learnwithalphonso.core.journey

import java.time.LocalDate

/**
 * What Learn knows about journeys after one read. The twin of the web's `useJourneysFlag` + `useJourney` (src/lib/use-journeys-flag.ts,
 * src/lib/use-journey.ts). A screen holds `null` while loading and one of these after.
 */
sealed interface JourneyLearnLoad {
    /** The switch is off, or could not be confirmed, or the server says journeys are not on for this account: nothing is shown and nothing more is asked. */
    data object Off : JourneyLearnLoad

    /** The switch is known to be on and the state could not be read: a quiet retry, never "no journey" and never the offer. */
    data object Failed : JourneyLearnLoad

    data class Ready(val state: JourneyState) : JourneyLearnLoad
}

/**
 * Reads the journey state for Learn, and only when the learner's own switch is known to be on. The order is the whole point:
 *  1. the switch (`features.journeys`, asked WITH the learner's sign-in; see [com.obsidianmedia.learnwithalphonso.core.net.JourneysFlag]);
 *  2. only a known `true` goes on to `/api/journey`. False, unknown or unreadable is [JourneyLearnLoad.Off]: no request, no row, no error.
 */
class JourneyLearnLoader(
    /** True or false as the server says for THIS account; null when it could not be read. */
    private val flag: suspend () -> Boolean?,
    private val api: JourneyApi,
) {
    /** The switch was known on at the last read, so a later resume may read the state again (a step may have moved on). */
    var flagOn: Boolean = false
        private set

    /** The switch could not be read (offline, a failed answer) and a re-read on resume is still allowed (at most [MAX_FLAG_RETRIES] in a row). */
    private var flagRetries = 0
    private var flagUnknown = false

    suspend fun load(course: String): JourneyLearnLoad {
        val on = flag()
        flagOn = on == true
        flagUnknown = on == null
        if (on != null) flagRetries = 0
        if (on != true) return JourneyLearnLoad.Off
        return when (val r = api.state(course)) {
            is JourneyResult.Ok -> if (r.value.enabled) JourneyLearnLoad.Ready(r.value) else JourneyLearnLoad.Off
            is JourneyResult.Failed -> if (r.error == JourneyError.NOT_ENABLED) JourneyLearnLoad.Off else JourneyLearnLoad.Failed
        }
    }

    /**
     * Call on every resume: true when the switch was known on (a step may have moved on), or when the switch itself could not be read
     * (offline at launch must not hide journeys until a relaunch; bounded retries). Reading again only re-asks the SWITCH: /api/journey
     * is still called only if that read comes back true, so a learner without journeys never causes a journey request.
     */
    fun shouldReloadOnResume(): Boolean {
        if (flagOn) return true
        if (flagUnknown && flagRetries < MAX_FLAG_RETRIES) { flagRetries++; return true }
        return false
    }

    companion object {
        const val MAX_FLAG_RETRIES = 3
    }
}

/** What the "Your journey" slot draws. */
sealed interface JourneyCardModel {
    /** The active journey in this course. [linkStep] is a step KEY, or null for the journey home. */
    data class Active(
        val label: String,
        val title: String,
        val draftChip: String?,
        val body: String,
        val linkLabel: String,
        val linkStep: String?,
        val aiLabel: String,
    ) : JourneyCardModel

    /** A journey exists in another course: a line only, no link ("switch course"). */
    data class OtherCourse(val line: String) : JourneyCardModel

    /** The dismissible offer; its title opens the journey home. */
    data class Offer(val label: String, val title: String, val line: String, val action: String, val notNow: String) : JourneyCardModel

    data class Retry(val message: String, val retry: String) : JourneyCardModel
}

data class SituationChip(val stepKey: String, val title: String, val fromLine: String)

data class SituationsModel(val title: String, val allSteps: String, val chips: List<SituationChip>)

/** "Helps with: Bank account" on a unit. [stepKey] is the step's key, or null when the unit has no situation (the journey home opens). */
data class UnitHelp(val label: String, val stepKey: String?)

/** The decisions of Learn's journey card, strip and unit chip. Every word comes from [JourneyCopy] (journey-copy.json). */
object JourneyLearn {
    const val MAX_CHIPS = 3

    /** Course labels as the web's COURSES list prints them. */
    fun courseLabel(code: String): String = when (code) {
        "en" -> "English"
        "fr" -> "French"
        "es" -> "Spanish"
        else -> code
    }

    private val DAYS = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
    private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

    /** "Thu 3 Dec" from a YYYY-MM-DD day, in no locale (the web's `shortDay`). A day that does not parse is returned as written. */
    fun shortDay(iso: String): String {
        val d = runCatching { LocalDate.parse(iso) }.getOrNull() ?: return iso
        return "${DAYS[d.dayOfWeek.value - 1]} ${d.dayOfMonth} ${MONTHS[d.monthValue - 1]}"
    }

    /** "Practise from Thu 3 Dec" or "No date yet". */
    fun fromLine(from: String?, copy: JourneyCopy): String =
        if (from != null) copy.fill("status_from", "date" to shortDay(from)).orEmpty() else copy.line("status_no_date").orEmpty()

    /**
     * The "Your journey" slot, or null for nothing. [load] is null while loading. A failed read is a retry, never the offer;
     * the offer needs the switch on, no journey anywhere, something to offer and no recent "Not now" ([offerHidden]).
     */
    fun card(load: JourneyLearnLoad?, course: String, offerHidden: Boolean, copy: JourneyCopy): JourneyCardModel? {
        if (load == JourneyLearnLoad.Failed) return JourneyCardModel.Retry(copy.line("error_load").orEmpty(), copy.line("retry").orEmpty())
        val state = (load as? JourneyLearnLoad.Ready)?.state ?: return null
        if (!state.enabled) return null
        val j = state.journey
        if (j != null && j.course == course) {
            val next = j.nextStep
            val complete = j.next.state == "complete"
            val body = if (complete) {
                "${copy.line("home_complete_title").orEmpty()}. ${copy.line("home_complete_body").orEmpty()}"
            } else {
                (if (next != null) "${next.title}. " else "") + if (j.next.state == "not_due") copy.line("home_nothing_due").orEmpty() else ""
            }
            return JourneyCardModel.Active(
                label = copy.line("card_label_active").orEmpty(),
                title = copy.fill("card_title", "title" to j.title, "done" to j.progress.done.toString(), "total" to j.progress.total.toString()).orEmpty(),
                draftChip = if (j.draft) copy.line("card_draft") else null,
                body = body,
                linkLabel = copy.line(if (j.next.state == "due") "home_continue" else "strip_all_steps").orEmpty(),
                linkStep = next?.key,
                aiLabel = copy.line("ai_label").orEmpty(),
            )
        }
        val otherCourse = j?.course ?: state.otherCourseJourney?.course
        if (otherCourse != null) {
            return JourneyCardModel.OtherCourse(copy.fill("card_other_course", "course" to courseLabel(otherCourse)).orEmpty())
        }
        if (state.available.isEmpty() || offerHidden) return null
        return JourneyCardModel.Offer(
            label = copy.line("card_label_offer").orEmpty(),
            title = copy.line("card_offer").orEmpty(),
            line = copy.line("pick_free_line").orEmpty(),
            action = copy.line("card_offer_action").orEmpty(),
            notNow = copy.line("pick_not_now").orEmpty(),
        )
    }

    /** "My situations": at most three chips from the server's `situations`, only for the active journey of THIS course. */
    fun strip(load: JourneyLearnLoad?, course: String, copy: JourneyCopy): SituationsModel? {
        val state = (load as? JourneyLearnLoad.Ready)?.state ?: return null
        if (!state.enabled) return null
        val j = state.journey ?: return null
        if (j.course != course) return null
        val chips = j.situations.take(MAX_CHIPS).map { SituationChip(it.stepKey, it.title, fromLine(it.from, copy)) }
        if (chips.isEmpty()) return null
        return SituationsModel(copy.line("strip_title").orEmpty(), copy.line("strip_all_steps").orEmpty(), chips)
    }

    /**
     * "Helps with: ..." for a unit the server lists in `helpsWith`. The link is by step KEY through `situations[].helpsUnits`, never
     * by matching a title; a unit with no situation (a step further out) opens the journey home.
     */
    fun helpsWith(load: JourneyLearnLoad?, course: String, unitId: String, copy: JourneyCopy): UnitHelp? {
        val state = (load as? JourneyLearnLoad.Ready)?.state ?: return null
        if (!state.enabled) return null
        val j = state.journey ?: return null
        if (j.course != course) return null
        val titles = j.helpsWith[unitId]?.takeIf { it.isNotEmpty() } ?: return null
        val step = j.situations.firstOrNull { unitId in it.helpsUnits }
        return UnitHelp(copy.fill("unit_helps_with", "step" to titles.joinToString(", ")).orEmpty(), step?.stepKey)
    }
}

/** A small key-value store for the per-device "Not now" memory. Either call may throw (storage unavailable). */
interface JourneyLocalStore {
    fun get(key: String): String?
    fun put(key: String, value: String)
}

/**
 * "Not now" on the offer: hides it for 14 days, twice at most; after that it never shows on Learn again. One key per ACCOUNT and
 * course, so one learner's choice never hides the offer for another account or course. A per-device convenience (the web's
 * journey-offer-dismissal.ts): a store that throws reads as "not dismissed" and writes nothing.
 */
class JourneyOfferDismissal(private val store: JourneyLocalStore) {
    private data class Stored(val count: Int, val until: Long)

    private fun read(key: String): Stored = try {
        val raw = store.get(key)
        val parts = raw?.split(":")
        val count = parts?.getOrNull(0)?.toIntOrNull()
        val until = parts?.getOrNull(1)?.toLongOrNull()
        if (count != null && until != null) Stored(count, until) else Stored(0, 0)
    } catch (_: Exception) {
        Stored(0, 0)
    }

    fun hidden(key: String, nowMillis: Long): Boolean {
        val s = read(key)
        return s.count >= MAX_DISMISSALS || nowMillis < s.until
    }

    fun dismiss(key: String, nowMillis: Long) {
        val s = read(key)
        try {
            store.put(key, "${s.count + 1}:${nowMillis + HIDE_DAYS * 86_400_000L}")
        } catch (_: Exception) {
            // Storage unavailable: the card hides for this visit only.
        }
    }

    companion object {
        const val HIDE_DAYS = 14
        const val MAX_DISMISSALS = 2

        fun key(userId: String?, course: String): String = "alphonso.journeyOffer.dismissed.${userId ?: "unknown"}.$course"
    }
}

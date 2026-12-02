package com.obsidianmedia.learnwithalphonso.core.journey

import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withTimeoutOrNull

/*
 * The journey share link on Android (Rehearsals v4, "share a summary by link"). The twin of the iPhone's JourneyShare.swift and of the
 * web's share sheet (src/lib/journey-share.ts, src/lib/journey-share-preview.ts, src/components/journey/ShareSheet.tsx), against the
 * shared cases in tests/fixtures/journey-share-cases.json (a byte-for-byte copy sits in this module's test resources).
 *
 * The privacy promises this file exists to keep:
 *  - The link is shown ONCE. The only place it ever exists is [JourneyShareUi.made], which lives while the sheet is open and is
 *    cleared by [JourneyShareController.close] and by "Stop sharing". It is never written to disk, never logged, never put in an
 *    analytics event, an error or a crash report (the value redacts itself), and it reaches the clipboard only when the learner
 *    taps Copy.
 *  - What the preview shows is what the public page shows: dates start OFF, at most five phrases (the SERVER's own choice, from
 *    `journey.sharePhrases`), an optional label.
 *  - Nothing the learner said is in here: the preview copies counts and flags by name.
 */

object JourneyShareRules {
    const val PHRASE_MAX = 5
    const val LABEL_MAX = 24

    /**
     * JavaScript's `String.prototype.trim` (what the web label rule uses): tab, line feed, vertical tab, form feed, carriage return,
     * the space separators (Unicode Zs), the line and paragraph separators and the byte-order mark U+FEFF. Not U+0085, and not the
     * other control characters Kotlin's `trim()` would take.
     */
    private fun isJsWhitespace(c: Char): Boolean = when (c.code) {
        // Tab, LF, VT, FF, CR, space, no-break space, Ogham space, LS, PS, narrow no-break space, medium math space, ideographic space, BOM.
        0x09, 0x0A, 0x0B, 0x0C, 0x0D, 0x20, 0xA0, 0x1680, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0xFEFF -> true
        else -> c.code in 0x2000..0x200A
    }

    fun jsTrim(text: String): String {
        var start = 0
        var end = text.length
        while (start < end && isJsWhitespace(text[start])) start++
        while (end > start && isJsWhitespace(text[end - 1])) end--
        return text.substring(start, end)
    }
}

/** What the learner chooses to include. Stages and phrases start on; dates start OFF. */
object JourneyShareDefaults {
    val INCLUDE = ShareInclude(stages = true, phrases = true, dates = false)
}

/**
 * The label a learner may give a link: empty (shown as the default) or 1 to 24 characters of letters, numbers, spaces, hyphen and
 * apostrophe, starting with a letter or number. Nothing that could be markup passes. (The blocked-term check is a separate,
 * server-side step: `blocked_text`.) Mirrors `validShareLabel`.
 */
object JourneyShareLabel {
    sealed interface Check {
        data class Valid(val value: String) : Check
        data object Invalid : Check
    }

    fun check(raw: String): Check {
        val value = JourneyShareRules.jsTrim(raw)
        // Characters (code points), not UTF-16 units: the same count the web makes.
        val points = value.codePoints().toArray()
        if (points.size > JourneyShareRules.LABEL_MAX) return Check.Invalid
        if (points.isEmpty()) return Check.Valid(value)
        if (!letterOrNumber(points[0])) return Check.Invalid
        for (i in 1 until points.size) {
            val p = points[i]
            if (letterOrNumber(p) || p == ' '.code || p == '\''.code || p == 0x2019 || p == '-'.code) continue
            return Check.Invalid
        }
        return Check.Valid(value)
    }

    /** `\p{L}` or `\p{N}`. */
    private fun letterOrNumber(codePoint: Int): Boolean = when (Character.getType(codePoint).toByte()) {
        Character.UPPERCASE_LETTER, Character.LOWERCASE_LETTER, Character.TITLECASE_LETTER, Character.MODIFIER_LETTER, Character.OTHER_LETTER,
        Character.DECIMAL_DIGIT_NUMBER, Character.LETTER_NUMBER, Character.OTHER_NUMBER -> true
        else -> false
    }
}

/** What a viewer would see right now (the sheet's preview). Mirrors the web's `JourneyShareView`. */
data class JourneyShareView(
    val title: String,
    /** The label, or the default ("A learner") when empty or refused. */
    val label: String,
    /** The real-event date (YYYY-MM-DD), only when the learner turned dates on; null otherwise. */
    val date: String?,
    /** Each rehearsal step with its stage bar; null when stages are off (then [total] is shown). */
    val steps: List<StepBar>?,
    val total: Total?,
    /** Up to five phrases: the server's `sharePhrases`, shown only while the phrases switch is on. */
    val phrases: List<String>,
) {
    data class StepBar(val title: String, val stagesDone: Int, val stagesTotal: Int)
    data class Total(val stagesDone: Int, val stepsTouched: Int, val stepsTotal: Int)
}

object JourneySharePreview {
    private fun clamp(n: Int) = minOf(3, maxOf(0, n))

    /**
     * The preview over the journey the screen already holds. The date is passed only when its switch is on (the page applies the
     * same rule). A step counts as started once it has a rehearsal, has stages, or is done (the server reads the same facts). The
     * phrases are the server's `sharePhrases` (exactly what the page lists, five at most), shown only while the phrases switch is on.
     */
    fun of(journey: Journey, label: String, include: ShareInclude, defaultLabel: String): JourneyShareView {
        val rehearsals = journey.steps.filter { !it.isLesson }
        val shownLabel = JourneyShareRules.jsTrim(label).ifEmpty { defaultLabel }
        val date = journey.anchorDate?.takeIf { include.dates && JourneyDates.parse(it) != null }
        val phrases = if (include.phrases) journey.sharePhrases.take(JourneyShareRules.PHRASE_MAX) else emptyList()
        if (include.stages) {
            return JourneyShareView(
                journey.title, shownLabel, date, rehearsals.map { JourneyShareView.StepBar(it.title, clamp(it.stagesDone), 3) }, null, phrases,
            )
        }
        val touched = rehearsals.count { it.rehearsalId != null || it.stagesDone > 0 || it.isDone }
        return JourneyShareView(
            journey.title, shownLabel, date, null,
            JourneyShareView.Total(rehearsals.sumOf { clamp(it.stagesDone) }, touched, rehearsals.size), phrases,
        )
    }
}

/** Dates for the sheet's words. */
object JourneyShareDates {
    private val MONTHS = listOf("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")

    /** "1 March 2027" for a calendar day (YYYY-MM-DD, read as that day wherever the phone is). */
    fun day(iso: String): String? = JourneyDates.parse(iso)?.let { "${it.dayOfMonth} ${MONTHS[it.monthValue - 1]} ${it.year}" }

    /** "30 December 2026" for the moment a link lapses (an ISO timestamp), as the learner's calendar reads it. */
    fun lapse(timestamp: String, zone: ZoneId = ZoneId.systemDefault()): String? {
        val instant = runCatching { Instant.parse(timestamp) }.getOrNull()
            ?: runCatching { java.time.OffsetDateTime.parse(timestamp).toInstant() }.getOrNull()
            ?: return null
        val d = instant.atZone(zone).toLocalDate()
        return "${d.dayOfMonth} ${MONTHS[d.monthValue - 1]} ${d.year}"
    }
}

/**
 * The answer to "Create link": the address and when it lapses. The address is the ONLY place the token exists on the phone. It
 * prints and describes itself without the address, so a log line, a crash report or a debugger dump of a surrounding value cannot
 * carry it. Not serializable on purpose (nothing to persist), and not a data class (no generated copy of the address in a toString).
 */
class JourneyShareMade(val url: String, val expiresAt: String) {
    override fun toString(): String = "JourneyShareMade(address withheld, expiresAt=$expiresAt)"
}

/** What the share sheet shows. [made] is the link, while the sheet is open; nowhere else. */
data class JourneyShareUi(
    val label: String = "",
    val include: ShareInclude = JourneyShareDefaults.INCLUDE,
    val made: JourneyShareMade? = null,
    val busy: Boolean = false,
    val error: String? = null,
    val copied: Boolean = false,
    /** Lapse moments of the links this sheet knows the server stopped: a stale re-read bringing one back never re-offers Stop. */
    val stoppedLapses: Set<String> = emptySet(),
)

/**
 * One open share sheet. Make a new one for each time the sheet opens, and call [close] when it goes away: the link then does not
 * outlive the sheet. After a relaunch the screen knows only that a link exists (`journey.share`), never its address, so the sheet
 * offers "New link" (which replaces it) and "Stop sharing".
 *
 * [refresh] re-reads the journey after a change. A failed write shows its words and changes nothing; a link is never shown as made,
 * or as stopped, unless the server said so.
 */
class JourneyShareController(
    private val api: JourneyApi,
    private val journeyId: String,
    /** The learner's current link as the journey describes it (never its address), if any: its label and switches come back. */
    existing: JourneyShare?,
    private val text: JourneyText,
    /** True only when `features.journeys` is confirmed on. */
    private val enabled: suspend () -> Boolean?,
    private val refresh: suspend () -> Unit,
) {
    private val _ui = MutableStateFlow(
        JourneyShareUi(label = existing?.label.orEmpty(), include = existing?.include ?: JourneyShareDefaults.INCLUDE),
    )
    val ui: StateFlow<JourneyShareUi> = _ui.asStateFlow()
    private var closed = false

    /** The lapse moments of the links this sheet owns: the one it opened with and each one it made. */
    private val ownLapses = HashSet<String>().also { set -> existing?.let { set += it.expiresAt } }

    val defaultLabel: String get() = text.line("share_default_label")

    fun labelCheck(): JourneyShareLabel.Check = JourneyShareLabel.check(_ui.value.label)

    /** Whether the label may be sent (the field shows the hint, or the refusal). */
    fun labelIsValid(): Boolean = labelCheck() != JourneyShareLabel.Check.Invalid

    fun canCreate(): Boolean = !_ui.value.busy && !closed && labelIsValid()

    fun setLabel(label: String) = _ui.update { it.copy(label = label) }
    fun setStages(on: Boolean) = _ui.update { it.copy(include = it.include.copy(stages = on)) }
    fun setPhrases(on: Boolean) = _ui.update { it.copy(include = it.include.copy(phrases = on)) }
    fun setDates(on: Boolean) = _ui.update { it.copy(include = it.include.copy(dates = on)) }

    /** What a viewer would see right now. A label the rule refuses is not previewed. */
    fun preview(journey: Journey): JourneyShareView {
        val value = (labelCheck() as? JourneyShareLabel.Check.Valid)?.value.orEmpty()
        return JourneySharePreview.of(journey, value, _ui.value.include, defaultLabel)
    }

    /** The journey's link, unless this sheet already stopped it (a stale re-read may still describe it). */
    fun knownShare(journey: Journey): JourneyShare? = journey.share?.takeIf { it.expiresAt !in _ui.value.stoppedLapses }

    fun hasLink(journey: Journey): Boolean = _ui.value.made != null || knownShare(journey) != null

    /** When the current link lapses: the new one's, else the one the journey describes. */
    fun lapse(journey: Journey): String? = _ui.value.made?.expiresAt ?: knownShare(journey)?.expiresAt

    /** "Create link" / "New link". Nothing is sent for a label the rule refuses. */
    suspend fun create() {
        val cur = _ui.value
        if (cur.busy || closed) return
        val value = (JourneyShareLabel.check(cur.label) as? JourneyShareLabel.Check.Valid)?.value ?: return
        if (enabled() != true) return
        _ui.update { it.copy(busy = true, error = null, copied = false) }
        // Bounded: a call that never answers ends in the error words, and is cancelled so a late answer is never shown.
        val result = withTimeoutOrNull(WAIT_MS) { api.createShare(journeyId, value, cur.include) }
        when (result) {
            null -> {
                _ui.update { it.copy(busy = false, error = if (closed) null else text.error(JourneyError.FAILED)) }
                refreshQuietly() // the server may have made it: re-read so the link shows up with Stop
            }
            is JourneyResult.Failed -> {
                _ui.update { it.copy(busy = false, error = if (closed) null else text.error(result.error)) }
                if (result.error == JourneyError.FAILED) refreshQuietly()
            }
            is JourneyResult.Ok -> {
                ownLapses += result.value.expiresAt
                // A sheet that closed while this was in flight has no place to show the address: it is dropped, not kept.
                // The buttons are freed BEFORE the refresh: a refresh that hangs or throws must never leave them held down.
                _ui.update { it.copy(made = if (closed) it.made else result.value, busy = false) }
                refreshQuietly()
            }
        }
    }

    /** "Stop sharing": the link is revoked, and the address is forgotten too. */
    suspend fun stop() {
        if (_ui.value.busy || closed) return
        _ui.update { it.copy(busy = true, error = null) }
        when (val result = withTimeoutOrNull(WAIT_MS) { api.revokeShare(journeyId) }) {
            null -> {
                _ui.update { it.copy(busy = false, error = if (closed) null else text.error(JourneyError.FAILED)) }
                refreshQuietly()
            }
            is JourneyResult.Failed -> {
                _ui.update { it.copy(busy = false, error = if (closed) null else text.error(result.error)) }
                if (result.error == JourneyError.FAILED) refreshQuietly()
            }
            is JourneyResult.Ok -> {
                _ui.update { it.copy(made = null, copied = false, busy = false, stoppedLapses = it.stoppedLapses + ownLapses) }
                refreshQuietly()
            }
        }
    }

    /** Re-reads the journey after a change. A failure here changes nothing the learner did, so it is not shown as one. */
    private suspend fun refreshQuietly() {
        try {
            refresh()
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
        }
    }

    /** The address for the Copy button (the only way it reaches the clipboard). Null when there is none. */
    fun addressToCopy(): String? = _ui.value.made?.url

    fun didCopy() = _ui.update { it.copy(copied = true) }

    companion object {
        /** The longest the sheet waits on the server before it says so. */
        const val WAIT_MS = 15_000L
    }

    /** The sheet is going away: the address goes with it. */
    fun close() {
        closed = true
        _ui.update { it.copy(made = null, copied = false, error = null) }
    }
}

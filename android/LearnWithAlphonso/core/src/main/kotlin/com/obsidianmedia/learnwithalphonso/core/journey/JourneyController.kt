package com.obsidianmedia.learnwithalphonso.core.journey

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** What the journey read came to. */
sealed interface JourneyLoad {
    data object Loading : JourneyLoad

    /**
     * Nothing at all: the journeys switch is off, could not be read, or the server says journeys are off for this account. No card,
     * no error row, and (for the first two) no `/api/journey` call was made.
     */
    data object Off : JourneyLoad

    /** The read failed: a retry, never "no journey". [error] is [JourneyError.AUTH] when the session is gone. */
    data class Failed(val error: JourneyError) : JourneyLoad

    data class Loaded(val state: JourneyState) : JourneyLoad
}

/** The two words a 402 on a journey step carries. */
enum class JourneyPaywallReason { JOURNEY_PRO, JOURNEY_FREE_USED }

enum class JourneySheet { NONE, DATE, END, DELETE, SHARE }

data class JourneyUi(
    val load: JourneyLoad = JourneyLoad.Loading,
    val busy: Boolean = false,
    /** One inline line about the last refusal (words from the copy table, never a status). */
    val note: String? = null,
    /** The paywall sheet is open because the SERVER answered 402 (never from the phone's own read of Pro). */
    val paywall: JourneyPaywallReason? = null,
    /** The step whose actions are open, by KEY. */
    val selectedKey: String? = null,
    val sheet: JourneySheet = JourneySheet.NONE,
) {
    val state: JourneyState? get() = (load as? JourneyLoad.Loaded)?.state

    /** Which screen to draw for the learner's course. Exactly one; never "start a journey" for a failed read. */
    fun view(course: String): JourneyView = when (val l = load) {
        JourneyLoad.Loading -> JourneyView.Skeleton
        JourneyLoad.Off -> JourneyView.Hidden
        is JourneyLoad.Failed -> JourneyView.Error(l.error)
        is JourneyLoad.Loaded -> {
            val s = l.state
            val j = s.journey
            when {
                !s.enabled -> JourneyView.Hidden
                j != null && j.course == course -> JourneyView.Home(s, j)
                j != null || s.otherCourseJourney != null -> JourneyView.OtherCourse(s.otherCourseJourney?.course ?: j!!.course, s.otherCourseJourney?.title ?: j!!.title)
                s.available.isEmpty() -> JourneyView.NoneAvailable
                else -> JourneyView.Pick(s)
            }
        }
    }
}

sealed interface JourneyView {
    data object Skeleton : JourneyView
    data object Hidden : JourneyView
    data class Error(val error: JourneyError) : JourneyView
    data class Home(val state: JourneyState, val journey: Journey) : JourneyView
    data class OtherCourse(val course: String, val title: String) : JourneyView
    data class Pick(val state: JourneyState) : JourneyView
    /** Journeys are on but none is on offer for the course (for example only drafts exist): a quiet line, never an empty pick list. */
    data object NoneAvailable : JourneyView
}

/** What tapping Start on a step did. The screen navigates on [Open] and does nothing more on the rest. */
sealed interface StepStart {
    /** Open this rehearsal's plan: the id the SERVER gave (or the step's own, when it was already open). */
    data class Open(val rehearsalId: String) : StepStart
    /** The server said 402: the sheet is open. */
    data object Paywall : StepStart
    /** Refused with a line in [JourneyUi.note]. */
    data object Refused : StepStart
    /** Nothing was sent (busy, or the step is not in the journey). */
    data object Skipped : StepStart
}

/**
 * The state machine behind the journey screens. No Android, so it is tested directly. The rules it keeps:
 *  - [enabled] is asked first: anything but a clear true shows nothing and calls no `/api/journey` ([JourneyLoad.Off]);
 *  - a failed read is [JourneyLoad.Failed] (a retry), never "no journey", and a 401 stays [JourneyError.AUTH];
 *  - a step is found by its KEY and acted on with the journey's own id; there is no "first step" and no "first journey";
 *  - the client never blocks a Start on its own read of Pro: the server's answer decides (a 402 opens the paywall).
 */
class JourneyController(
    private val api: JourneyApi,
    private val course: String,
    /** True when `features.journeys` is confirmed on, false when off, null when it could not be read. Only a true goes further. */
    private val enabled: suspend () -> Boolean?,
    private val text: JourneyText,
    /** A step KEY from the link that brought the learner here; one that is not in the journey opens the home and nothing else. */
    private val pinnedStep: String? = null,
    /** Opens the date sheet once, on the first read ("Change your journey date" from a step's banner). */
    private val openDate: Boolean = false,
) {
    private val _ui = MutableStateFlow(JourneyUi())
    val ui: StateFlow<JourneyUi> = _ui.asStateFlow()

    suspend fun load() = read(keepNote = false)

    /** Reads the journey again after a change made elsewhere (the share sheet); keeps any line already showing. */
    suspend fun reload() = read(keepNote = true)

    /** [keepNote]: a read that follows a refusal must not wipe the line that says why. */
    private suspend fun read(keepNote: Boolean) {
        if (enabled() != true) {
            _ui.update { it.copy(load = JourneyLoad.Off, busy = false, selectedKey = null, sheet = JourneySheet.NONE) }
            return
        }
        if (_ui.value.load !is JourneyLoad.Loaded) _ui.update { it.copy(load = JourneyLoad.Loading) }
        when (val r = api.state(course)) {
            is JourneyResult.Ok -> apply(r.value, first = _ui.value.load !is JourneyLoad.Loaded, keepNote = keepNote)
            is JourneyResult.Failed -> _ui.update {
                // A refresh that fails keeps what the learner is looking at and says so; a first read that fails is a retry screen.
                if (it.load is JourneyLoad.Loaded) it.copy(note = text.error(r.error)) else it.copy(load = JourneyLoad.Failed(r.error), note = null)
            }
        }
    }

    private fun apply(state: JourneyState, first: Boolean = false, keepNote: Boolean = false) {
        _ui.update { cur ->
            if (!state.enabled) return@update cur.copy(load = JourneyLoad.Off, selectedKey = null, sheet = JourneySheet.NONE)
            val journey = state.journey
            // The link's step opens once, on the first read; later the learner's own selection stays if its step is still there.
            val selected = when {
                first -> pinnedStep?.takeIf { key -> journey?.step(key) != null }
                else -> cur.selectedKey?.takeIf { key -> journey?.step(key) != null }
            }
            cur.copy(
                load = JourneyLoad.Loaded(state), note = if (keepNote) cur.note else null, selectedKey = selected,
                sheet = if (first && openDate && journey != null) JourneySheet.DATE else cur.sheet,
            )
        }
    }

    /** Taps a step row: opens its actions, or closes them when it is already open. A key not in the journey selects nothing. */
    fun toggle(stepKey: String) {
        val journey = _ui.value.state?.journey ?: return
        if (journey.step(stepKey) == null) return
        _ui.update { it.copy(selectedKey = if (it.selectedKey == stepKey) null else stepKey) }
    }

    /** One share sheet's own controller, for this journey: a new one each time the sheet opens, closed when it goes. */
    fun shareController(journey: Journey): JourneyShareController =
        JourneyShareController(api, journey.id, journey.share, text, enabled, ::reload)

    fun openSheet(sheet: JourneySheet) = _ui.update { it.copy(sheet = sheet) }
    fun closeSheet() = _ui.update { it.copy(sheet = JourneySheet.NONE) }
    fun dismissPaywall() = _ui.update { it.copy(paywall = null) }
    fun clearNote() = _ui.update { it.copy(note = null) }

    /** Plans a journey from an offer; null on success, else the line to show in the date sheet. */
    suspend fun startJourney(templateId: String, anchorDate: String?): String? = mutate({ api.start(templateId, anchorDate) }) { apply(it) }

    /** Changes (or clears, with null) the journey's date; null on success, else the line to show in the sheet. */
    suspend fun setDate(anchorDate: String?): String? {
        val id = _ui.value.state?.journey?.id ?: return text.error(JourneyError.NOT_FOUND)
        return mutate({ api.setDate(id, anchorDate) }) { apply(it); closeSheet() }
    }

    suspend fun end(): String? {
        val id = _ui.value.state?.journey?.id ?: return text.error(JourneyError.NOT_FOUND)
        return mutate({ api.end(id) }) { apply(it); closeSheet() }
    }

    suspend fun delete(): String? {
        val id = _ui.value.state?.journey?.id ?: return text.error(JourneyError.NOT_FOUND)
        return mutate({ api.delete(id) }) { apply(it); closeSheet() }
    }

    /** "I don't need this" / "Undo": by the step's KEY. The refusal, if any, is the inline note. */
    suspend fun skip(stepKey: String) {
        val journey = _ui.value.state?.journey ?: return
        val step = journey.step(stepKey) ?: return
        if (step.status == "done") return
        val line = mutate({ if (step.isSkipped) api.unskip(journey.id, stepKey) else api.skip(journey.id, stepKey) }) { apply(it) }
        _ui.update { it.copy(note = line) }
    }

    /** Start / Start early on a rehearsal step. Never blocked by the phone's own read of Pro. */
    suspend fun startStep(stepKey: String): StepStart {
        val journey = _ui.value.state?.journey ?: return StepStart.Skipped
        val step = journey.step(stepKey) ?: return StepStart.Skipped
        if (_ui.value.busy) return StepStart.Skipped
        _ui.update { it.copy(busy = true, note = null) }
        val result = api.startStep(journey.id, stepKey)
        _ui.update { it.copy(busy = false) }
        return when (result) {
            is JourneyResult.Ok -> StepStart.Open(result.value.id)
            is JourneyResult.Failed -> when (result.error) {
                JourneyError.PAYWALL_JOURNEY_PRO -> { _ui.update { it.copy(paywall = JourneyPaywallReason.JOURNEY_PRO) }; StepStart.Paywall }
                JourneyError.PAYWALL_JOURNEY_FREE_USED -> { _ui.update { it.copy(paywall = JourneyPaywallReason.JOURNEY_FREE_USED) }; StepStart.Paywall }
                JourneyError.STEP_ALREADY_OPEN -> {
                    // It is already going: go to ITS rehearsal. With no id on the step, say so and read the journey again.
                    val id = step.rehearsalId
                    if (id != null) StepStart.Open(id) else { _ui.update { it.copy(note = text.error(result.error)) }; read(keepNote = true); StepStart.Refused }
                }
                else -> { _ui.update { it.copy(note = text.error(result.error)) }; StepStart.Refused }
            }
        }
    }

    /** Runs one write: null on success (after [onOk] saw the new state), else the line for the refusal. A second write while busy is ignored. */
    private suspend fun mutate(call: suspend () -> JourneyResult<JourneyState>, onOk: (JourneyState) -> Unit): String? {
        if (_ui.value.busy) return null
        _ui.update { it.copy(busy = true) }
        val result = call()
        _ui.update { it.copy(busy = false) }
        return when (result) {
            is JourneyResult.Ok -> { onOk(result.value); null }
            is JourneyResult.Failed -> text.error(result.error)
        }
    }
}

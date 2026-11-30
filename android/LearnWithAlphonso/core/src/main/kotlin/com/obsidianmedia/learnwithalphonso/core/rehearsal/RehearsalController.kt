package com.obsidianmedia.learnwithalphonso.core.rehearsal

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** What the screens call: [com.obsidianmedia.learnwithalphonso.core.net.RehearsalClient] in the app, a fake in tests. */
interface RehearsalApi {
    suspend fun state(course: String): RehearsalResult<RehearsalState>
    /**
     * The state WITH the journey step rows (`?v=4`). Only a caller that has confirmed the journeys switch is on asks for it; a
     * fake that knows nothing of journeys answers the ordinary state, which never has one.
     */
    suspend fun stateWithJourneys(course: String): RehearsalResult<RehearsalState> = state(course)
    suspend fun create(intake: RehearsalIntake): RehearsalResult<Rehearsal>
    suspend fun createFromPreset(course: String, presetId: String, eventDate: String?): RehearsalResult<Rehearsal>
    suspend fun presets(course: String): RehearsalResult<List<RehearsalPreset>>
    /** Adds (or clears, with null) the day of an existing rehearsal without touching its other answers. */
    suspend fun setDate(id: String, eventDate: String?): RehearsalResult<Rehearsal>
    suspend fun adjust(id: String, intake: RehearsalIntake): RehearsalResult<Rehearsal>
    suspend fun cancel(id: String): RehearsalResult<Rehearsal>
    suspend fun outcome(id: String, choice: OutcomeChoice, newDate: String?): RehearsalResult<Rehearsal>
    suspend fun delete(id: String): RehearsalResult<Unit>
}

/** The opening line of each stage, written by us (src/data/rehearsal-templates.ts REHEARSAL_OPENERS); never sent to the model. */
object RehearsalOpeners {
    fun opener(course: String, stage: Stage): String = when (course) {
        "fr" -> when (stage) {
            Stage.WARMUP -> "Échauffons-nous. Dis bonjour et explique-moi pour quoi tu te prépares."
            Stage.CONVERSATION -> "Commencez quand vous voulez. Saluez-moi comme vous le feriez le jour J."
            Stage.HARD_MOMENTS -> "Travaillons les moments délicats. Commencez par une salutation, je m'occupe du reste."
        }
        "es" -> when (stage) {
            Stage.WARMUP -> "Vamos a calentar. Saluda y cuéntame para qué te estás preparando."
            Stage.CONVERSATION -> "Empiece cuando quiera. Salúdeme como lo haría el día de la cita."
            Stage.HARD_MOMENTS -> "Practiquemos los momentos difíciles. Empiece con un saludo y yo sigo."
        }
        else -> when (stage) {
            Stage.WARMUP -> "Let's warm up. Say hello and tell me what you are getting ready for."
            Stage.CONVERSATION -> "Start whenever you are ready. Greet me the way you would on the day."
            Stage.HARD_MOMENTS -> "Let's practise the tricky moments. Start with a greeting and I will take it from there."
        }
    }
}

/** The two readings of the limit sheet: the same sheet, the reason says which learner it is for. */
enum class PaywallReason { FREE_USED, PRO_NEEDED }

data class RehearsalUiState(
    val loading: Boolean = true,
    /** The learner's OWN rehearsals only: journey step rows are taken out ([RehearsalState.withoutJourney]). */
    val state: RehearsalState? = null,
    /** The state as the server sent it, journey rows included; set only while the journeys switch is confirmed on. */
    val full: RehearsalState? = null,
    /** The last refusal; the screen turns it into words. */
    val error: RehearsalError? = null,
    val busy: Boolean = false,
    /** The Pro sheet is open: the entry was tapped by a learner who may not rehearse, or the server said 402. */
    val paywall: Boolean = false,
    /** Which words the Pro sheet carries: the free rehearsal is used, or a lapsed Pro cannot add (402 reason pro_needed). */
    val paywallReason: PaywallReason = PaywallReason.FREE_USED,
    /** The "You have 3 rehearsals going" sheet is open (Pro at the cap, or the server said 409 limit_reached). */
    val capSheet: Boolean = false,
    /** The id of the rehearsal the last create made, so the screen can open its plan. */
    val lastCreatedId: String? = null,
    /** The quick-starts in the server's order; null until they load. */
    val presets: List<RehearsalPreset>? = null,
    val presetsLoading: Boolean = false,
    /** The list could not be had (offline, an error, or the feature off): the picker offers "Something else" and a retry. */
    val presetsFailed: Boolean = false,
) {
    /** The journey step rows, in the server's order; empty unless the journeys switch is on. */
    val journeyRows: List<ActiveRehearsal> get() = full?.journeyActives.orEmpty()

    /** What the reminder planner is handed: the state as the server sent it (journey steps included while the switch is on). Learn's loader hands it the same. */
    val forReminders: RehearsalState? get() = full ?: state

    /**
     * The state a plan or a call reads for [id]: a journey step's own row when [id] names one (found by id, never by position),
     * else the learner's rehearsal of that id (see [RehearsalState.focus]); a null id is "as the server sent it" for the
     * learner's own list. An id that is nowhere focuses NOTHING, never another rehearsal.
     */
    fun stateFor(id: String?): RehearsalState? {
        val own = state ?: return null
        if (!id.isNullOrEmpty()) journeyRows.firstOrNull { it.rehearsal.id == id }?.let { return own.focusJourneyRow(it) }
        return own.focus(id)
    }
}

/**
 * The state machine behind the Rehearsal screens: no Android, so it is tested directly. Every refusal ends as an
 * [error] (and a 402 as [RehearsalUiState.paywall]), never an exception.
 */
class RehearsalController(
    private val api: RehearsalApi,
    private val course: String,
    /**
     * Whether the journeys switch is confirmed on (true), off (false) or could not be read (null). Anything but true asks for the
     * ordinary state (no `?v=4`), exactly as before journeys existed.
     */
    private val journeysOn: suspend () -> Boolean? = { false },
) {
    private val _ui = MutableStateFlow(RehearsalUiState())
    val ui: StateFlow<RehearsalUiState> = _ui.asStateFlow()

    suspend fun load() {
        _ui.update { it.copy(loading = it.state == null, error = null) }
        val journeys = journeysOn() == true
        when (val r = if (journeys) api.stateWithJourneys(course) else api.state(course)) {
            is RehearsalResult.Ok -> _ui.update { it.copy(loading = false, state = r.value.withoutJourney(), full = r.value.takeIf { journeys }, error = null) }
            is RehearsalResult.Failed -> _ui.update { it.copy(loading = false, error = r.error) }
        }
    }

    /** A tap on the Learn entry (or the Today row): what opens, and the Pro sheet when it is the paywall. */
    fun entryTapped(isPro: Boolean): RehearsalEntry = entryTapped(ProState.of(known = true, isPro = isPro))

    /** An unknown Pro state never opens the Pro sheet: the intake opens and the server's 402 decides. */
    fun entryTapped(pro: ProState): RehearsalEntry {
        val state = _ui.value.state ?: return RehearsalEntry.INTAKE
        val entry = RehearsalEntry.decide(state, pro)
        if (entry == RehearsalEntry.PAYWALL) _ui.update { it.copy(paywall = true, paywallReason = PaywallReason.FREE_USED) }
        return entry
    }

    /**
     * A tap on "Add a rehearsal": the gate the phone can decide (the server's answer to a create stays the authority). Opens the limit
     * sheet (free) or the cap sheet (Pro at the cap) and returns what happened; [AddGate.ALLOWED] opens nothing.
     */
    fun addTapped(isPro: Boolean): AddGate = addTapped(ProState.of(known = true, isPro = isPro))

    fun addTapped(pro: ProState): AddGate {
        val state = _ui.value.state ?: return AddGate.ALLOWED
        val gate = AddGate.decide(state, pro)
        when (gate) {
            AddGate.FREE_USED -> _ui.update { it.copy(paywall = true, paywallReason = PaywallReason.FREE_USED) }
            AddGate.PRO_NEEDED -> _ui.update { it.copy(paywall = true, paywallReason = PaywallReason.PRO_NEEDED) }
            AddGate.CAP -> _ui.update { it.copy(capSheet = true) }
            AddGate.ALLOWED -> Unit
        }
        return gate
    }

    private val baselines = HashMap<String, Int>()

    /**
     * How many runs of [stage] the rehearsal [rehearsalId] (the first one when null) had when the call [callId] began. Recorded the first time it is asked (the call
     * screen asks as soon as the state is loaded) and kept for that call, so a rotation or a state reload after the run
     * cannot move it; a new call (a repeat) records its own.
     */
    fun runsBefore(callId: String, stage: Stage, rehearsalId: String? = null): Int =
        baselines.getOrPut(callId) { _ui.value.stateFor(rehearsalId)?.runs?.count { it.stage == stage.wire } ?: 0 }

    /** Forgets the last refusal, so a stale one never shows under another preset or after going back. */
    fun clearError() = _ui.update { it.copy(error = null) }

    fun dismissPaywall() = _ui.update { it.copy(paywall = false, paywallReason = PaywallReason.FREE_USED) }

    fun dismissCapSheet() = _ui.update { it.copy(capSheet = false) }

    /** Creates the rehearsal; true when it exists now. A 402 opens the Pro sheet. */
    suspend fun create(intake: RehearsalIntake): Boolean = mutateThen({ api.create(intake) }) { made -> _ui.update { it.copy(lastCreatedId = made.id) } }

    /** Loads the quick-starts; a failure is [RehearsalUiState.presetsFailed], never an exception, and a list already loaded is kept. */
    suspend fun loadPresets() {
        _ui.update { it.copy(presetsLoading = true, presetsFailed = false) }
        when (val r = api.presets(course)) {
            is RehearsalResult.Ok -> _ui.update { it.copy(presetsLoading = false, presets = r.value, presetsFailed = false) }
            is RehearsalResult.Failed -> _ui.update { it.copy(presetsLoading = false, presetsFailed = it.presets == null) }
        }
    }

    /** Creates the rehearsal from a quick-start, with no intake; the refusals (a 402 opens the Pro sheet) are [create]'s. */
    suspend fun createFromPreset(presetId: String, eventDate: String?): Boolean = mutateThen({ api.createFromPreset(course, presetId, eventDate) }) { made -> _ui.update { it.copy(lastCreatedId = made.id) } }

    /** Groundwork, no screen yet: adds (or clears) the day of an existing rehearsal. */
    suspend fun setDate(id: String, eventDate: String?): Boolean = mutate { api.setDate(id, eventDate) }

    suspend fun adjust(id: String, intake: RehearsalIntake): Boolean = mutate { api.adjust(id, intake) }

    /** "How did it go?": a tap. `moved` needs [newDate]. */
    suspend fun outcome(id: String, choice: OutcomeChoice, newDate: String? = null): Boolean = mutate { api.outcome(id, choice, newDate) }

    /** "It didn't happen, close the rehearsal". */
    suspend fun close(id: String): Boolean = mutate { api.cancel(id) }

    suspend fun delete(id: String): Boolean = mutate { api.delete(id) }

    private suspend fun <T> mutate(call: suspend () -> RehearsalResult<T>): Boolean = mutateThen(call) {}

    /** [mutate], and [onValue] sees the value of a success (a create notes the new rehearsal's id) before the state is read again. */
    private suspend fun <T> mutateThen(call: suspend () -> RehearsalResult<T>, onValue: (T) -> Unit): Boolean {
        _ui.update { it.copy(busy = true, error = null) }
        return when (val r = call()) {
            is RehearsalResult.Ok -> {
                _ui.update { it.copy(busy = false) }
                onValue(r.value)
                load()
                _ui.value.error == null
            }
            is RehearsalResult.Failed -> {
                val e = r.error
                _ui.update {
                    it.copy(
                        busy = false, error = e,
                        paywall = it.paywall || e == RehearsalError.PAYWALL || e == RehearsalError.PRO_NEEDED,
                        paywallReason = when (e) { RehearsalError.PRO_NEEDED -> PaywallReason.PRO_NEEDED; RehearsalError.PAYWALL -> PaywallReason.FREE_USED; else -> it.paywallReason },
                        capSheet = it.capSheet || e == RehearsalError.LIMIT_REACHED,
                    )
                }
                // A refusal that says the list is not what the phone thought: read it again, so the list and the Add row tell the truth.
                if (e == RehearsalError.LIMIT_REACHED || e == RehearsalError.PRO_NEEDED) {
                    val keep = _ui.value.copy()
                    load()
                    _ui.update { it.copy(error = keep.error) }
                }
                false
            }
        }
    }
}

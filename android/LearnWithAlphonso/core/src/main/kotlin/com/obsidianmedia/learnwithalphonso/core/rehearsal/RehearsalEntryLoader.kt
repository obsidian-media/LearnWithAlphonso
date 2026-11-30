package com.obsidianmedia.learnwithalphonso.core.rehearsal

/** What the Learn entry's read came to: the state, the server's "off", or "could not tell" (offline, a failed answer). */
sealed interface EntryLoad {
    data class Loaded(val state: RehearsalState, val full: RehearsalState? = null) : EntryLoad {
        /** What the reminder planner is handed: the state as the server sent it, the same as the Rehearse screen hands it. */
        val forReminders: RehearsalState get() = full ?: state
    }
    /** The server's switch says false: the entry stays hidden, and nothing is retried. */
    data object Off : EntryLoad
    /** The switch or the state could not be read. The entry is hidden for now, and one more read is allowed on the next resume. */
    data object Failed : EntryLoad
}

/**
 * Reads what Learn's Rehearse card needs: the server's rehearsals switch, then the state. A read that fails must not hide the
 * entry until the app is relaunched (testers could not find it), so [shouldRetryOnResume] lets the screen ask again when it comes
 * back to the front, [maxRetries] times at most per course. A definite "off" is never retried.
 */
class RehearsalEntryLoader(
    /** True or false as the server says; null when it could not be read ([com.obsidianmedia.learnwithalphonso.core.net.RehearsalsFlag.enabledOrNull]). */
    private val enabled: suspend () -> Boolean?,
    private val api: RehearsalApi,
    private val maxRetries: Int = 3,
    /** Whether the journeys switch is confirmed on: only then is the state read with `?v=4` (and journey rows kept out of [EntryLoad.Loaded.state]). */
    private val journeysOn: suspend () -> Boolean? = { false },
) {
    private var retries = 0
    private var lastCourse: String? = null

    /** The last read failed and a retry is still allowed. */
    var needsRetry: Boolean = false
        private set

    suspend fun load(course: String): EntryLoad {
        if (course != lastCourse) { lastCourse = course; retries = 0 }
        val on = enabled()
        if (on == null) { needsRetry = true; return EntryLoad.Failed }
        if (!on) { needsRetry = false; retries = 0; return EntryLoad.Off }
        val journeys = journeysOn() == true
        return when (val r = if (journeys) api.stateWithJourneys(course) else api.state(course)) {
            is RehearsalResult.Ok -> { needsRetry = false; retries = 0; EntryLoad.Loaded(r.value.withoutJourney(), r.value.takeIf { journeys }) }
            is RehearsalResult.Failed -> { needsRetry = true; EntryLoad.Failed }
        }
    }

    companion object {
        /** What Learn shows after a read: the new state, nothing after the server's "off", and what was showing after a failed read. */
        fun merge(previous: RehearsalState?, result: EntryLoad): RehearsalState? = when (result) {
            is EntryLoad.Loaded -> result.state
            EntryLoad.Off -> null
            EntryLoad.Failed -> previous
        }
    }

    /** Call on every resume: true means "read again now" (and counts one of the [maxRetries]). */
    fun shouldRetryOnResume(): Boolean {
        if (!needsRetry || retries >= maxRetries) return false
        retries++
        return true
    }
}

package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.rehearsal.ActiveRehearsal

/** The "Your journey" section of the Rehearse list: journey step rows, below the learner's own, at most two. */
object JourneyListSection {
    const val MAX_SHOWN = 2

    /**
     * The rows to show: the journey's open steps in step order (the current step, then the next waiting for its real date), never
     * more than [MAX_SHOWN]. Ordered by the step's own position, so neither the server's date order nor a list that reorders can
     * put a different step first. An ordinary row (no `journey`) is never part of it.
     */
    fun rows(journeyRows: List<ActiveRehearsal>): List<ActiveRehearsal> =
        journeyRows.filter { it.rehearsal.journey != null }.sortedBy { it.rehearsal.journey!!.position }.take(MAX_SHOWN)
}

package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.path.PathItem

/*
 * The rules behind the Learn tab "Option A" (lessons first): what Learn draws and in what order, the hero's review chip,
 * the placement link, the one-time "Your path is ready" sheet, and where Rehearsals, Journeys, the team mission and the
 * weekly challenges live now. The screens only draw these answers. The same rules as the iOS Kit's LearnOptionA.swift.
 */

/** A block at the top of the Learn list, in the order it is drawn. */
enum class LearnSection { STATUS, HERO, MAP, NOTICES }

object LearnLayout {
    /**
     * The top of Learn. With a climb the Up next hero sits directly on the map: nothing is ever drawn between them (that
     * was the whole complaint: the lessons were buried under cards). The slim notices come after the map.
     */
    fun top(hasClimb: Boolean): List<LearnSection> =
        if (hasClimb) listOf(LearnSection.STATUS, LearnSection.HERO, LearnSection.MAP, LearnSection.NOTICES)
        else listOf(LearnSection.STATUS, LearnSection.NOTICES)

    /**
     * "Take placement" in the units header: only while placement is still offered, i.e. this course's placement is known
     * not to be taken (null is "not read yet", which never shows a link), nothing like the first-run flow is covering Learn,
     * and the offer itself is live (the core's PlacementOffer says so).
     */
    fun showsPlacementLink(placementTaken: Boolean?, onboardingSettled: Boolean, offerLive: Boolean): Boolean =
        onboardingSettled && offerLive && placementTaken == false
}

object LearnHeroCopy {
    /** "Up next . Unit 2 . The Daily Routine". [unitNumber] is the unit's place in its own level, the map strip's number. */
    fun kicker(unitNumber: Int, unitTitle: String): String = "Up next · Unit $unitNumber · $unitTitle"

    /** The level-complete kicker: no "Up next". */
    fun doneKicker(unitNumber: Int, unitCount: Int, unitTitle: String): String = "Unit $unitNumber of $unitCount · $unitTitle"

    /** The count in the "+ N to review" chip; null (no chip at all) when nothing is due. */
    fun reviewChipCount(total: Int): String? = ReviewBadge.text(total)

    fun reviewChipSpoken(total: Int): String? = when {
        total <= 0 -> null
        total == 1 -> "1 item to review"
        else -> "$total items to review"
    }

    /**
     * The lessons the path's "Fix" card sends the learner to: finished items and non-lesson items are skipped, a repeat is
     * counted once, order is kept. Weak-spot items that route to the review queue are already in the due count.
     */
    fun fixLessonIds(items: List<PathItem>): List<String> {
        val seen = LinkedHashSet<String>()
        for (item in items) {
            val ref = item.ref ?: continue
            if (item.state != "done" && ref.kind == "lesson") seen.add(ref.id)
        }
        return seen.toList()
    }

    /** The count on the review chip: what is due plus the Fix lessons, each counted once. */
    fun reviewTotal(dueCount: Int, fixLessonIds: List<String>): Int = maxOf(0, dueCount) + fixLessonIds.toSet().size

    /** What a tap on the chip opens: the review queue when anything is due, otherwise the first Fix lesson. */
    sealed interface ReviewTap {
        data object Review : ReviewTap
        data class Lesson(val id: String) : ReviewTap
        data object Nothing : ReviewTap
    }

    fun reviewTap(dueCount: Int, fixLessonIds: List<String>): ReviewTap = when {
        dueCount > 0 -> ReviewTap.Review
        fixLessonIds.isNotEmpty() -> ReviewTap.Lesson(fixLessonIds.first())
        else -> ReviewTap.Nothing
    }

    /**
     * The level to offer "Back to your level (X)" for: the level the learner's own next lesson is in, when the level on
     * screen is another one. null when the hero already is in the learner's level (or there is no next lesson at all).
     */
    fun backToLevel(ownNextLessonLevel: String?, shownLevel: String): String? =
        ownNextLessonLevel?.takeIf { it != shownLevel }
}

/** "Your path is ready" is a one-time sheet on Learn now, not a card that stays. */
object PathReadySheet {
    fun seenKey(userId: String, course: String): String = "pathReadySheetSeen.v1.$userId.$course"

    /**
     * Shown when the goal is only a suggestion and this learner has not met the sheet for this course yet. Like the web, only
     * once the learner has completed at least one lesson: a brand-new learner meets the lessons first.
     */
    fun shouldShow(goalIsSuggested: Boolean, alreadySeen: Boolean, hasCompletedLesson: Boolean): Boolean =
        goalIsSuggested && !alreadySeen && hasCompletedLesson

    /** Nothing else is up: a sheet over a dialog, a lesson or the name prompt would be swallowed or would interrupt. */
    fun canPresent(coverUp: Boolean, modalsOpen: Int, alreadyShowing: Boolean): Boolean = !coverUp && modalsOpen <= 0 && !alreadyShowing

    /** The account and course a snapshot of the path belongs to. */
    fun owner(userId: String?, course: String): String? = userId?.let { "$it|$course" }

    /** A snapshot may be shown only for the account and course it was taken for. */
    fun ownedBy(snapshotOwner: String?, currentOwner: String?): Boolean = snapshotOwner != null && snapshotOwner == currentOwner
}

/** A row of the "Your rehearsal" / "Your journey" section at the top of Practice. */
enum class PracticePlanRow { REHEARSAL_HERO, REHEARSAL_ENTRY, REHEARSAL_PINNED, REHEARSAL_MORE, JOURNEY_STRIP, JOURNEY_CARD }

object PracticePlan {
    /**
     * The same conditions the Learn tab used. Nothing rehearsal-shaped while Rehearsals are off. On the event day the warm-up
     * hero is shown (and the pinned row is not repeated). The journey rows depend only on the journey read.
     */
    data class Inputs(
        val rehearsalsOn: Boolean,
        val heroPinned: Boolean = false,
        val pinned: Boolean = false,
        val moreLink: Boolean = false,
        val journeyStrip: Boolean = false,
        val journeyCard: Boolean = false,
    )

    fun rows(input: Inputs): List<PracticePlanRow> = buildList {
        if (input.rehearsalsOn) {
            if (input.heroPinned) add(PracticePlanRow.REHEARSAL_HERO)
            add(PracticePlanRow.REHEARSAL_ENTRY)
            if (input.pinned && !input.heroPinned) add(PracticePlanRow.REHEARSAL_PINNED)
            if (input.moreLink) add(PracticePlanRow.REHEARSAL_MORE)
        }
        if (input.journeyStrip) add(PracticePlanRow.JOURNEY_STRIP)
        if (input.journeyCard) add(PracticePlanRow.JOURNEY_CARD)
    }
}

/**
 * When the always-on state may be re-read. A foreground return is throttled so it cannot hammer the server; a lesson's own
 * signals (the queue moves when a lesson is queued and again when its sync ends) are forced, so the read after the sync is
 * never skipped.
 */
object RefreshThrottle {
    const val WINDOW_MS: Long = 20_000

    fun shouldRun(lastCompletedMs: Long?, nowMs: Long, force: Boolean, windowMs: Long = WINDOW_MS): Boolean {
        if (force) return true
        if (lastCompletedMs == null) return true
        return nowMs - lastCompletedMs >= windowMs
    }
}

/** A block of the Profile "This week" section (the team mission and the weekly challenges moved here from Learn). */
enum class WeeklyHubSection { TEAM, LOAD_FAILED, CHALLENGES, QUESTS }

object WeeklyHub {
    /**
     * The same conditions the Learn rail detail used: the team mission only with a mission, the challenges and quests only
     * when there are some, and the retry line whenever a read failed.
     */
    fun sections(missionPresent: Boolean, challengeCount: Int, questCount: Int, readFailed: Boolean): List<WeeklyHubSection> = buildList {
        if (missionPresent) add(WeeklyHubSection.TEAM)
        if (readFailed) add(WeeklyHubSection.LOAD_FAILED)
        if (challengeCount > 0) add(WeeklyHubSection.CHALLENGES)
        if (questCount > 0) add(WeeklyHubSection.QUESTS)
    }

    /**
     * The dot on the Profile tab: there is no "new" signal for these, so it shows while a weekly quest reward is waiting to be
     * claimed (the same signal the old rail's dot used).
     */
    fun showsProfileDot(claimableQuestCount: Int): Boolean = claimableQuestCount > 0
}

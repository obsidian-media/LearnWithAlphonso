package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.path.PathItem
import com.obsidianmedia.learnwithalphonso.core.path.PathItemRef
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNotEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** The Learn tab "Option A" rules. The same cases as the iOS Kit's LearnOptionATests, in Kotlin. */
class LearnOptionATest {
    // ---- Nothing between the hero and the map

    @Test
    fun `the map sits directly under the hero`() {
        val order = LearnLayout.top(hasClimb = true)
        val hero = order.indexOf(LearnSection.HERO)
        val map = order.indexOf(LearnSection.MAP)
        assertTrue(hero >= 0)
        assertTrue(map >= 0)
        assertEquals(hero + 1, map, "no card may sit between the Up next hero and the map")
    }

    @Test
    fun `status is first and the notices come after the map`() {
        assertEquals(
            listOf(LearnSection.STATUS, LearnSection.HERO, LearnSection.MAP, LearnSection.NOTICES),
            LearnLayout.top(hasClimb = true),
        )
    }

    @Test
    fun `without a climb there is no hero and no map`() {
        assertEquals(listOf(LearnSection.STATUS, LearnSection.NOTICES), LearnLayout.top(hasClimb = false))
    }

    // ---- Review chip

    @Test
    fun `the review chip is hidden at zero and shows the count otherwise`() {
        assertNull(LearnHeroCopy.reviewChipCount(0))
        assertNull(LearnHeroCopy.reviewChipSpoken(0))
        assertNull(LearnHeroCopy.reviewChipCount(-3))
        assertEquals("6", LearnHeroCopy.reviewChipCount(6))
        assertEquals("99+", LearnHeroCopy.reviewChipCount(250))
        assertEquals("1 item to review", LearnHeroCopy.reviewChipSpoken(1))
        assertEquals("6 items to review", LearnHeroCopy.reviewChipSpoken(6))
    }

    private fun lessonItem(id: String, lesson: String, state: String = "todo") =
        PathItem("lesson", id, id.uppercase(), "", 5, state, PathItemRef("lesson", lesson))

    @Test
    fun `fix lessons are counted once, finished and review items are skipped`() {
        val items = listOf(
            lessonItem("a", "u1l1"),
            lessonItem("b", "u1l1"),
            lessonItem("c", "u1l2", state = "done"),
            PathItem("review", "d", "D", "", 5, "todo", PathItemRef("review", "r")),
            lessonItem("e", "u2l1"),
            PathItem("lesson", "f", "F", "", 5, "todo", null),
        )
        val ids = LearnHeroCopy.fixLessonIds(items)
        assertEquals(listOf("u1l1", "u2l1"), ids)
        assertEquals(6, LearnHeroCopy.reviewTotal(4, ids))
        assertEquals(0, LearnHeroCopy.reviewTotal(0, emptyList()))
        assertEquals(2, LearnHeroCopy.reviewTotal(0, listOf("x", "x", "y")), "a repeated lesson id is counted once")
    }

    @Test
    fun `a chip tap opens review when anything is due, else the first fix lesson, else nothing`() {
        assertEquals(LearnHeroCopy.ReviewTap.Review, LearnHeroCopy.reviewTap(3, listOf("x")))
        assertEquals(LearnHeroCopy.ReviewTap.Lesson("x"), LearnHeroCopy.reviewTap(0, listOf("x", "y")))
        assertEquals(LearnHeroCopy.ReviewTap.Nothing, LearnHeroCopy.reviewTap(0, emptyList()))
    }

    @Test
    fun `a chip made only of fix lessons still shows and opens a lesson`() {
        val total = LearnHeroCopy.reviewTotal(0, listOf("u3l2"))
        assertEquals("1", LearnHeroCopy.reviewChipCount(total))
        assertEquals(LearnHeroCopy.ReviewTap.Lesson("u3l2"), LearnHeroCopy.reviewTap(0, listOf("u3l2")))
    }

    // ---- Unit numbering matches the map strip

    @Test
    fun `the hero kicker uses the map strip number for a unit above one`() {
        val timing = LessonTiming(secondsPerQuestion = mapOf("mcq" to 15), secondsPerNewWord = 10)
        val units = (1..5).map { n ->
            LearnMap.Unit("u$n", "T$n", listOf(LearnMap.Lesson("u${n}l1", "L$n", "s", emptyList(), 0)))
        }
        val climb = LearnMap.of(units, setOf("u1l1", "u2l1"), timing)
        assertNotNull(climb)
        assertEquals(3, climb!!.strip.number)
        assertEquals(5, climb.strip.count)
        assertEquals("Up next · Unit 3 · T3", LearnHeroCopy.kicker(climb.strip.number, climb.strip.name))
    }

    @Test
    fun `the kicker words`() {
        assertEquals("Up next · Unit 2 · The Daily Routine", LearnHeroCopy.kicker(2, "The Daily Routine"))
        assertEquals("Unit 4 of 9 · Travel", LearnHeroCopy.doneKicker(4, 9, "Travel"))
    }

    // ---- Back to your level

    @Test
    fun `back to your level shows only when the learner's own next lesson is in another level`() {
        assertEquals("A2", LearnHeroCopy.backToLevel("A2", "B1"))
        assertNull(LearnHeroCopy.backToLevel("B1", "B1"))
        assertNull(LearnHeroCopy.backToLevel(null, "B1"))
    }

    // ---- Placement link

    @Test
    fun `the placement link shows only while the offer is live`() {
        assertTrue(LearnLayout.showsPlacementLink(placementTaken = false, onboardingSettled = true, offerLive = true))
        assertFalse(LearnLayout.showsPlacementLink(placementTaken = true, onboardingSettled = true, offerLive = true))
        assertFalse(LearnLayout.showsPlacementLink(placementTaken = null, onboardingSettled = true, offerLive = true), "unknown is not offered")
        assertFalse(LearnLayout.showsPlacementLink(placementTaken = false, onboardingSettled = false, offerLive = true))
        assertFalse(LearnLayout.showsPlacementLink(placementTaken = false, onboardingSettled = true, offerLive = false))
    }

    // ---- Your path is ready, once

    @Test
    fun `the path ready sheet shows once for a suggested goal after a first lesson`() {
        assertTrue(PathReadySheet.shouldShow(goalIsSuggested = true, alreadySeen = false, hasCompletedLesson = true))
        assertFalse(PathReadySheet.shouldShow(goalIsSuggested = true, alreadySeen = true, hasCompletedLesson = true))
        assertFalse(PathReadySheet.shouldShow(goalIsSuggested = false, alreadySeen = false, hasCompletedLesson = true))
        assertFalse(PathReadySheet.shouldShow(goalIsSuggested = true, alreadySeen = false, hasCompletedLesson = false), "not before the first lesson is done")
    }

    @Test
    fun `the path ready seen key is per learner and course`() {
        assertNotEquals(PathReadySheet.seenKey("a", "en"), PathReadySheet.seenKey("b", "en"))
        assertNotEquals(PathReadySheet.seenKey("a", "en"), PathReadySheet.seenKey("a", "fr"))
    }

    @Test
    fun `the path ready sheet waits for any cover, sheet or dialog`() {
        assertTrue(PathReadySheet.canPresent(coverUp = false, modalsOpen = 0, alreadyShowing = false))
        assertFalse(PathReadySheet.canPresent(coverUp = true, modalsOpen = 0, alreadyShowing = false), "name prompt or first-run cover")
        assertFalse(PathReadySheet.canPresent(coverUp = false, modalsOpen = 1, alreadyShowing = false), "another sheet or dialog")
        assertFalse(PathReadySheet.canPresent(coverUp = false, modalsOpen = 0, alreadyShowing = true))
    }

    @Test
    fun `a path snapshot belongs to the learner and course it was taken for`() {
        val mine = PathReadySheet.owner("u1", "en")
        assertTrue(PathReadySheet.ownedBy(mine, PathReadySheet.owner("u1", "en")))
        assertFalse(PathReadySheet.ownedBy(mine, PathReadySheet.owner("u1", "fr")))
        assertFalse(PathReadySheet.ownedBy(mine, PathReadySheet.owner("u2", "en")))
        assertFalse(PathReadySheet.ownedBy(mine, PathReadySheet.owner(null, "en")))
        assertFalse(PathReadySheet.ownedBy(null, null))
    }

    // ---- Rehearsals and Journeys on Practice

    @Test
    fun `nothing rehearsal-shaped on practice while the feature is off`() {
        assertEquals(
            emptyList<PracticePlanRow>(),
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn = false, heroPinned = true, pinned = true, moreLink = true)),
        )
    }

    @Test
    fun `rehearsal rows follow the old Learn conditions`() {
        assertEquals(listOf(PracticePlanRow.REHEARSAL_ENTRY), PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn = true)))
        assertEquals(
            listOf(PracticePlanRow.REHEARSAL_ENTRY, PracticePlanRow.REHEARSAL_PINNED, PracticePlanRow.REHEARSAL_MORE),
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn = true, pinned = true, moreLink = true)),
        )
        // Event day: the hero carries the pinned item, so the pinned row is not repeated.
        assertEquals(
            listOf(PracticePlanRow.REHEARSAL_HERO, PracticePlanRow.REHEARSAL_ENTRY),
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn = true, heroPinned = true, pinned = true)),
        )
    }

    @Test
    fun `journey rows depend only on the journey read`() {
        assertEquals(
            listOf(PracticePlanRow.JOURNEY_STRIP, PracticePlanRow.JOURNEY_CARD),
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn = false, journeyStrip = true, journeyCard = true)),
        )
        assertEquals(
            listOf(PracticePlanRow.REHEARSAL_ENTRY, PracticePlanRow.JOURNEY_CARD),
            PracticePlan.rows(PracticePlan.Inputs(rehearsalsOn = true, journeyCard = true)),
        )
    }

    // ---- Refresh throttle

    @Test
    fun `a foreground refresh is throttled but a lesson signal never is`() {
        val now = 1_000_000L
        assertTrue(RefreshThrottle.shouldRun(null, now, force = false))
        assertFalse(RefreshThrottle.shouldRun(now - 5_000, now, force = false))
        assertTrue(RefreshThrottle.shouldRun(now - 21_000, now, force = false))
        // The sync-end signal arrives inside the window of the enqueue signal's refresh: it must still run.
        assertTrue(RefreshThrottle.shouldRun(now - 1_000, now, force = true))
    }

    // ---- Team mission and Weekly on Profile

    @Test
    fun `weekly hub sections follow the old rail conditions`() {
        assertEquals(emptyList<WeeklyHubSection>(), WeeklyHub.sections(missionPresent = false, challengeCount = 0, questCount = 0, readFailed = false))
        assertEquals(
            listOf(WeeklyHubSection.TEAM, WeeklyHubSection.CHALLENGES, WeeklyHubSection.QUESTS),
            WeeklyHub.sections(missionPresent = true, challengeCount = 2, questCount = 1, readFailed = false),
        )
        assertEquals(
            listOf(WeeklyHubSection.LOAD_FAILED),
            WeeklyHub.sections(missionPresent = false, challengeCount = 0, questCount = 0, readFailed = true),
        )
    }

    @Test
    fun `the profile dot shows only while a reward is waiting`() {
        assertFalse(WeeklyHub.showsProfileDot(0))
        assertTrue(WeeklyHub.showsProfileDot(1))
    }
}

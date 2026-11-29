package com.obsidianmedia.learnwithalphonso.ui.nav

import com.obsidianmedia.learnwithalphonso.core.logic.PushTapRoute
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PushTapTargetsTest {
    @Test
    fun `every route lands on a real screen, Today and Learn on the Learn tab`() {
        assertEquals(PushTapTargets.Target(Routes.LEARN, true), PushTapTargets.target(PushTapRoute.Today))
        assertEquals(PushTapTargets.Target(Routes.LEARN, true), PushTapTargets.target(PushTapRoute.Learn))
        assertEquals(PushTapTargets.Target(Routes.PRACTICE, true), PushTapTargets.target(PushTapRoute.Practice))
        assertEquals(PushTapTargets.Target(Routes.LEAGUE, false), PushTapTargets.target(PushTapRoute.Leaderboard))
        assertEquals(PushTapTargets.Target(Routes.FRIENDS, false), PushTapTargets.target(PushTapRoute.Friends))
        assertEquals(PushTapTargets.Target(Routes.DUELS, false), PushTapTargets.target(PushTapRoute.Duels("d9")))
    }

    @Test
    fun `a rehearsal reminder opens that rehearsal's plan pinned by id, or the list`() {
        assertEquals(PushTapTargets.Target("rehearsal?mode=:r-1", false), PushTapTargets.target(PushTapRoute.Rehearsal("r-1")))
        assertEquals(PushTapTargets.Target("rehearsal?mode=list", false), PushTapTargets.target(PushTapRoute.Rehearsals))
    }

    @Test
    fun `a support reply is not routed here`() {
        assertNull(PushTapTargets.target(PushTapRoute.Help))
    }

    @Test
    fun `a tap waits while the learner is in a lesson, a review, a placement or a call`() {
        for (route in listOf(Routes.LESSON, Routes.REVIEW, Routes.PLACEMENT, Routes.SCENARIO, Routes.CAMPAIGN, Routes.REHEARSAL_CALL)) {
            assertFalse(route, PushTapTargets.isReady(route, false, false))
        }
    }

    @Test
    fun `a tap also waits in a story, the path builder, every rehearsal screen and the Help chat`() {
        for (route in listOf(Routes.STORY, Routes.PATH_BUILD, Routes.REHEARSAL, Routes.REHEARSAL_CALL, Routes.REHEARSAL_PRO, Routes.HELP, Routes.HELP_REPLY)) {
            assertFalse(route, PushTapTargets.isReady(route, false, false))
        }
    }

    @Test
    fun `a tap waits while a sheet or dialog is open, then goes through`() {
        assertFalse(PushTapTargets.isReady(Routes.LEARN, false, false, modalsOpen = 1))
        assertFalse(PushTapTargets.isReady(Routes.LEARN, false, false, modalsOpen = 2))
        assertTrue(PushTapTargets.isReady(Routes.LEARN, false, false, modalsOpen = 0))
    }

    @Test
    fun `the open-modal count never goes below zero`() {
        PushTapModals.exit()
        PushTapModals.enter()
        assertEquals(1, PushTapModals.open.value)
        PushTapModals.exit()
        assertEquals(0, PushTapModals.open.value)
    }

    @Test
    fun `a tap waits behind a first-run cover or the name prompt, or before any screen`() {
        assertFalse(PushTapTargets.isReady(Routes.LEARN, true, false))
        assertFalse(PushTapTargets.isReady(Routes.LEARN, false, true))
        assertFalse(PushTapTargets.isReady(null, false, false))
    }

    @Test
    fun `a tap goes through on the tabs and on browsing screens`() {
        for (route in Routes.tabs + listOf(Routes.SETTINGS, Routes.FRIENDS, Routes.LEAGUE, Routes.DUELS)) {
            assertTrue(route, PushTapTargets.isReady(route, false, false))
        }
    }
}

package com.obsidianmedia.learnwithalphonso.ui.learn

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Learn tab "Option A" (lessons first). The Compose screens are not run on the JVM, so these read the Kotlin source (comments
 * stripped) to pin that the screens USE the rules that :core tests (LearnOptionATest): the hero sits directly on the map, the
 * removed cards are gone from Learn and live in their new homes, the one-time sheet goes through its gate, and the always-on
 * loading is owned by the tab host. This is the Android twin of the iOS Kit's LearnOptionATests and web's learn.test.
 */
class LearnOptionASourceGuardsTest {
    private val ui = "src/main/java/com/obsidianmedia/learnwithalphonso/ui/"
    private fun read(path: String): String = strip(File(ui + path).readText().replace("\r\n", "\n"))
    private fun strip(src: String): String = src.replace(Regex("(?s)/\\*.*?\\*/"), "").replace(Regex("(?m)(^|\\s)//.*$"), "$1")

    private val learn get() = read("learn/LearnScreen.kt")

    @Test
    fun `Learn draws the top of the list from LearnLayout, the hero directly before the map`() {
        val src = learn
        assertTrue("LearnLayout.top(hasClimb = climb != null)" in src)
        val body = src.substringAfter("LearnLayout.top(hasClimb = climb != null)").substringBefore("item(key = \"levels\")")
        val hero = body.indexOf("LearnSection.HERO ->")
        val map = body.indexOf("LearnSection.MAP ->")
        assertTrue(hero in 0 until map)
        // Between the hero branch and the map branch there is nothing but the hero's own item.
        val between = body.substring(hero, map)
        assertEquals("exactly one list item between the hero branch and the map branch, the hero's own", 1, Regex("""item\(key =""").findAll(between).count())
        assertTrue("learn-hero" in between)
        assertTrue("learn-climb" in body.substring(map))
    }

    @Test
    fun `the removed Learn cards are gone from Learn`() {
        val src = learn
        val gone = listOf(
            "ForYouRail", "RailItem", "for-you", "PlacementOfferCard", "StreakFreezeSavedCard", "LearnPathCards", "path-cards", "RehearsalHeroCard",
            "JourneyLearnCard", "JourneySituationsStrip", "TeamMissionCard", "TeamMissionViewModel", "ChallengesCard", "QuestsCard", "Jump to current",
            "learnFixedItems", "GreetingBubble",
        )
        for (name in gone) assertTrue("$name is still on Learn", name !in src)
    }

    @Test
    fun `the placement link, the path ready sheet and the freeze toast go through their gates`() {
        val src = learn
        assertTrue("LearnLayout.showsPlacementLink(" in src)
        assertTrue("NextUnitsRow(showsPlacementLink)" in src)
        assertTrue("PathReadySheet.shouldShow(" in src)
        assertTrue("PathReadySheet.canPresent(" in src)
        assertTrue("PathReadySheet.ownedBy(" in src)
        assertTrue("PathReadySheet.owner(" in src)
        assertTrue("FreezeSavedToast(" in src)
        // The seen flag is written by the sheet's own onShown, never when the decision is made.
        assertEquals(1, Regex("""putBoolean\(it, true\)""").findAll(src).count())
        assertTrue("onShown = {" in src)
        // The review chip: due plus fix lessons, once each, and the tap goes through the core's routing.
        assertTrue("LearnHeroCopy.reviewTotal(" in src && "LearnHeroCopy.reviewTap(" in src && "LearnHeroCopy.fixLessonIds(" in src)
        assertTrue("LearnHeroCopy.backToLevel(" in src)
        assertTrue("LearnHeroCopy.kicker(c.strip.number, c.strip.name)" in src)
    }

    @Test
    fun `the zero-freezes line is only inside the freeze row`() {
        val src = learn
        val shop = src.substringAfter("if (onBuyStreakFreeze != null && showFreezeShop)").substringBefore("@Composable\nprivate fun StatPill")
        assertTrue("StreakFreezeCopy.zeroFreezesLine(" in shop)
        assertEquals(1, Regex("""zeroFreezesLine\(""").findAll(src).count())
    }

    @Test
    fun `the current unit is the map, so its lessons are not listed twice`() {
        val src = learn
        assertTrue("if (climb == null) unitItems(unit, state.completedLessonIds, state.course, onOpenLesson)" in src)
    }

    @Test
    fun `Practice draws Your rehearsal and Your journey, Profile draws This week`() {
        val practice = read("practice/PracticeHubScreen.kt")
        assertTrue("rememberPracticePlan(" in practice && "PracticePlanSection(" in practice && "topSection" in practice)
        val plan = read("practice/PracticePlanSection.kt")
        assertTrue("PracticePlan.rows(" in plan)
        for (name in listOf("RehearsalHeroCard(", "PinnedRow(", "MoreRehearsalsLink(", "JourneySituationsStrip(", "JourneyLearnCard(", "RehearsalPaywallSheet(")) assertTrue("$name missing from Practice", name in plan)
        val profile = read("profile/ProfileHubScreen.kt")
        assertTrue("ProfileWeeklySection(container, learn)" in profile)
        val weekly = read("profile/WeeklyHubUi.kt")
        assertTrue("WeeklyHub.sections(" in weekly)
        for (name in listOf("TeamMissionCard(", "ChallengesCard(", "QuestsCard(", "WeeklyLoadFailedCard(")) assertTrue("$name missing from Profile", name in weekly)
        // The team mission's own loading cannot be skipped because the section is empty: it runs before the early return.
        assertTrue(weekly.indexOf("missionVm.refresh()") in 0 until weekly.indexOf("if (sections.isEmpty()) return"))
        val root = read("RootScreen.kt")
        assertTrue("WeeklyHub.showsProfileDot(" in root && "BadgedBox(" in root)
        // The dot is a derived Boolean, so Learn's other state changes do not recompose the tab bar and the NavHost.
        assertTrue("derivedStateOf { WeeklyHub.showsProfileDot(" in root)
        assertEquals(0, Regex("""val learnState by""").findAll(root).count())
        // Profile reads the weekly numbers again on entry.
        assertTrue("LaunchedEffect(learnVm) { learnVm.refresh() }" in weekly)
    }

    @Test
    fun `the always-on loading is owned by the tab host, not by a tab`() {
        val root = read("RootScreen.kt")
        assertTrue("LearnSideStateKeeper(" in root)
        assertTrue("RehearsalSideState(" in root)
        val keeper = read("learn/LearnSideState.kt")
        // Cleared synchronously while composing, before any effect or suspend point.
        assertTrue("remember(userId, course) { side.adopt(userId, course) }" in keeper)
        val adopt = keeper.substringAfter("fun adopt(").substringBefore("fun refresh(")
        assertTrue(adopt.indexOf("_rehearsal.value = null") >= 0 && adopt.indexOf("job?.cancel()") >= 0)
        // Launch and course change, the foreground return (throttled) and a lesson's sync signals (forced).
        assertTrue("LifecycleResumeEffect(" in keeper)
        assertTrue("RefreshThrottle.shouldRun(" in keeper)
        val collector = keeper.substringAfter("container.syncStore.queueChanges")
        assertTrue("side.refresh(userNow, courseNow, force = true)" in collector)
        assertTrue(".drop(1)" in collector)
        // Practice reads again when its own entry resumes (back from a Rehearsal or Journey screen), and the tab host forces a read
        // when one of those routes pops.
        val practice = read("practice/PracticeHubScreen.kt")
        assertTrue("LifecycleResumeEffect(plan.side, course)" in practice && "plan.side.onResume(" in practice)
        assertTrue("wasThere && !isThere" in root && "sideState.refresh(userId, activeCourse, force = true)" in root)
        // Learn no longer starts any of it.
        val learn = learn
        assertTrue("rehearsalLoader" !in learn && "onRehearsalCourse" !in learn && "RehearsalEntryLoader" !in learn)
    }

    @Test
    fun `the map carries the 3D icons and the entrance motion behind reduced motion`() {
        val map = read("learn/LearnClimbMap.kt")
        assertTrue("LessonTopicIcon.slugForTitle(node.title)" in map)
        assertTrue("LessonTopicIcon.DONE_BADGE_SLUG" in map && "LessonTopicIcon.LOCK_BADGE_SLUG" in map && "LessonTopicIcon.CHEST_SLUG" in map)
        assertTrue("if (!reduceMotion) PulsingRing(" in map)
        assertTrue("if (reduceMotion || entered) 1f else 0f" in map)
        assertEquals(0, Regex("""greeting|GreetingBubble""").findAll(map).count())
        val hero = read("learn/LearnUpNextHero.kt")
        assertTrue("LearnHeroCopy.reviewChipCount(model.reviewCount)" in hero)
        assertTrue("if (!model.finished) StartButton(" in hero)
        assertTrue("rememberShine(reduceMotion)" in hero && "rememberBreath(reduceMotion)" in hero)
    }
}

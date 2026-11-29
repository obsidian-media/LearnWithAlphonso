package com.obsidianmedia.learnwithalphonso.ui.nav

import com.obsidianmedia.learnwithalphonso.core.logic.PushTapRoute

/** Where a tapped notification's route lands in this app's navigation, and when the app is calm enough to take it there. */
object PushTapTargets {
    data class Target(val route: String, val isTab: Boolean)

    /** Today is the Learn tab. A support reply keeps its own carrier and has no target here. */
    fun target(route: PushTapRoute): Target? = when (route) {
        PushTapRoute.Help -> null
        PushTapRoute.Today, PushTapRoute.Learn -> Target(Routes.LEARN, true)
        PushTapRoute.Practice -> Target(Routes.PRACTICE, true)
        PushTapRoute.Leaderboard -> Target(Routes.LEAGUE, false)
        PushTapRoute.Friends -> Target(Routes.FRIENDS, false)
        // The Duels screen lists the learner's own duels; a duel that no longer exists is simply not in it.
        is PushTapRoute.Duels -> Target(Routes.DUELS, false)
    }

    /** Screens where a learner is in the middle of something: a tap waits (up to 60 seconds) instead of pulling them out. */
    private val busyPrefixes = listOf("lesson/", "placement/", "review/", "practice/scenario", "practice/campaign", "rehearsal/call")

    /** Ready: a screen is showing, no first-run cover and no name prompt is up, and the learner is not mid lesson, review, placement or call. */
    fun isReady(currentRoute: String?, firstRunCoverUp: Boolean, namePromptUp: Boolean): Boolean =
        currentRoute != null && !firstRunCoverUp && !namePromptUp && busyPrefixes.none { currentRoute.startsWith(it) }
}

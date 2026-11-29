package com.obsidianmedia.learnwithalphonso.ui.nav

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import com.obsidianmedia.learnwithalphonso.core.logic.PushTapRoute
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** How many sheets and dialogs the app has open right now: a tapped notification waits while any is up. */
object PushTapModals {
    private val count = MutableStateFlow(0)
    val open: StateFlow<Int> get() = count.asStateFlow()

    fun enter() = count.update { it + 1 }
    fun exit() = count.update { (it - 1).coerceAtLeast(0) }
}

/** Put this in a sheet or dialog: while it is on screen, a tapped notification waits instead of opening over it. */
@Composable
fun PushTapModalGuard() {
    DisposableEffect(Unit) {
        PushTapModals.enter()
        onDispose { PushTapModals.exit() }
    }
}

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
        // The rehearsal screen pins the id: an id that is no longer active opens the list, never another plan.
        is PushTapRoute.Rehearsal -> Target(Routes.rehearsal(":${route.id}"), false)
        PushTapRoute.Rehearsals -> Target(Routes.rehearsal("list"), false)
    }

    /**
     * Screens where a learner is in the middle of something (or reading something they chose): a tap waits (up to 60
     * seconds) instead of pulling them out. All rehearsal screens (plan, intake, stage call, Pro) share the prefix.
     */
    internal val busyPrefixes = listOf(
        "lesson/", "placement/", "review/", "practice/scenario", "practice/campaign",
        "rehearsal", "listen/story/", "path/build", "help",
    )

    /**
     * Ready: a screen is showing, no first-run cover, name prompt, sheet or dialog is up ([modalsOpen]), and the learner is
     * not mid lesson, review, placement, call, rehearsal, story or the Help chat.
     */
    fun isReady(currentRoute: String?, firstRunCoverUp: Boolean, namePromptUp: Boolean, modalsOpen: Int = 0): Boolean =
        currentRoute != null && !firstRunCoverUp && !namePromptUp && modalsOpen <= 0 && busyPrefixes.none { currentRoute.startsWith(it) }
}

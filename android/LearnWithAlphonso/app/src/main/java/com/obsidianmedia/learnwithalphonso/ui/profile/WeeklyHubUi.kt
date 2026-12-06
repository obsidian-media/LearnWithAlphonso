package com.obsidianmedia.learnwithalphonso.ui.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.lifecycle.viewmodel.compose.viewModel
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.logic.WeeklyHub
import com.obsidianmedia.learnwithalphonso.core.logic.WeeklyHubSection
import com.obsidianmedia.learnwithalphonso.core.net.WeeklyChallenge
import com.obsidianmedia.learnwithalphonso.core.net.WeeklyQuest
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsOverline
import com.obsidianmedia.learnwithalphonso.ui.components.DsProgressBar
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.learn.LearnViewModel
import com.obsidianmedia.learnwithalphonso.ui.league.TeamMissionCard
import com.obsidianmedia.learnwithalphonso.ui.league.TeamMissionViewModel
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

internal const val TAG_WEEKLY_SECTION = "profile-weekly-section"

/**
 * "This week" on Profile: the team mission, the weekly challenges and the weekly quests, which used to be the For you rail's
 * detail panel on Learn. Which blocks show is [WeeklyHub.sections] (the old rail's conditions). The numbers come from the
 * always-on Learn view-model (the tab host keeps it fresh), so the Profile tab can wear a dot while a quest reward waits.
 *
 * The team mission view-model refreshes from an effect that runs before anything is decided, so an empty section cannot
 * skip its own loading.
 */
@Composable
internal fun ProfileWeeklySection(container: AppContainer, learnVm: LearnViewModel) {
    val state by learnVm.state.collectAsState()
    // This view-model outlives the screen (kept with the Profile back-stack entry), so refresh on every entry. Null (no team,
    // loading, or a failed refresh) means no block.
    val missionVm: TeamMissionViewModel = viewModel(key = "team-mission-profile") { TeamMissionViewModel(container.progressClient) }
    val mission by missionVm.state.collectAsState()
    LaunchedEffect(missionVm) { missionVm.refresh() }
    // The weekly numbers too, so the dot and this section are current on every entry (the host's reads are throttled or signal-driven).
    LaunchedEffect(learnVm) { learnVm.refresh() }

    val sections = WeeklyHub.sections(mission != null, state.challenges.size, state.quests.size, state.weeklyLoadFailed)
    if (sections.isEmpty()) return
    Column(Modifier.fillMaxWidth().testTag(TAG_WEEKLY_SECTION), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        sections.forEach { section ->
            when (section) {
                WeeklyHubSection.TEAM -> mission?.let { TeamMissionCard(it) }
                WeeklyHubSection.LOAD_FAILED -> WeeklyLoadFailedCard(onRetry = learnVm::refresh)
                WeeklyHubSection.CHALLENGES -> ChallengesCard(state.challenges)
                WeeklyHubSection.QUESTS -> QuestsCard(state.quests, onClaim = learnVm::claimQuest)
            }
        }
    }
}

/** A read of the weekly card failed: say so and offer Try again, as the web does; what loaded before stays below it. */
@Composable
private fun WeeklyLoadFailedCard(onRetry: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    DsCard(spacing = AlphonsoTokens.Space.s2) {
        Text("Couldn't load this week's challenges and quests.", style = FootnoteType, color = ds.inkSoft)
        DsCompactButton("Try again", onRetry, primary = true)
    }
}

/** This week's challenges in full: progress bars. They pay themselves, so no claim. */
@Composable
private fun ChallengesCard(challenges: List<WeeklyChallenge>) {
    val ds = LocalAlphonsoTokens.current
    DsCard(spacing = AlphonsoTokens.Space.s2) {
        DsOverline("This week's challenges")
        challenges.forEach { c ->
            Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
                Text(c.title, style = BodyType, color = if (c.completed) ds.inkSoft else ds.ink)
                DsProgressBar(minOf(c.progress, c.threshold).toFloat() / maxOf(c.threshold, 1))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("${minOf(c.progress, c.threshold)}/${c.threshold}", style = CaptionType, color = ds.inkSoft, modifier = Modifier.weight(1f))
                    if (c.completed) Text("Done", style = FootnoteType, color = ds.actionText)
                }
            }
        }
    }
}

/** This week's quests (weekly_quests): progress bars and a Claim button on a finished one; same look as the challenges. */
@Composable
private fun QuestsCard(quests: List<WeeklyQuest>, onClaim: (WeeklyQuest) -> Unit) {
    val ds = LocalAlphonsoTokens.current
    DsCard(spacing = AlphonsoTokens.Space.s2) {
        DsOverline("This week's quests")
        quests.forEach { q ->
            Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
                Text("${q.title} (+${q.xpReward} XP)", style = BodyType, color = if (q.claimed) ds.inkSoft else ds.ink)
                DsProgressBar(minOf(q.progress, q.target).toFloat() / maxOf(q.target, 1))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("${minOf(q.progress, q.target)}/${q.target}", style = CaptionType, color = ds.inkSoft, modifier = Modifier.weight(1f))
                    if (q.claimable) DsCompactButton("Claim", { onClaim(q) }, primary = true)
                    else if (q.claimed) Text("Claimed", style = FootnoteType, color = ds.actionText)
                }
            }
        }
    }
}

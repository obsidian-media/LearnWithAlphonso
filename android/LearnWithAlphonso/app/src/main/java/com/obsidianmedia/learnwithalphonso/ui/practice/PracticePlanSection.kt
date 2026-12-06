package com.obsidianmedia.learnwithalphonso.ui.practice

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.R
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyCardModel
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyCopy
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyLearn
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyOfferDismissal
import com.obsidianmedia.learnwithalphonso.core.journey.SituationsModel
import com.obsidianmedia.learnwithalphonso.core.logic.PracticePlan
import com.obsidianmedia.learnwithalphonso.core.logic.PracticePlanRow
import com.obsidianmedia.learnwithalphonso.core.rehearsal.PinnedItem
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalCopy
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage
import com.obsidianmedia.learnwithalphonso.ui.components.DsOverline
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.learn.JourneyLearnCard
import com.obsidianmedia.learnwithalphonso.ui.learn.JourneySituationsStrip
import com.obsidianmedia.learnwithalphonso.ui.learn.RehearsalSideState
import com.obsidianmedia.learnwithalphonso.ui.path.MoreRehearsalsLink
import com.obsidianmedia.learnwithalphonso.ui.path.PathUi
import com.obsidianmedia.learnwithalphonso.ui.path.PathViewModel
import com.obsidianmedia.learnwithalphonso.ui.path.PinnedRow
import com.obsidianmedia.learnwithalphonso.ui.rehearsal.RehearsalHeroCard
import com.obsidianmedia.learnwithalphonso.ui.rehearsal.RehearsalPaywallSheet
import com.obsidianmedia.learnwithalphonso.ui.rehearsal.entryOpensPaywall
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

internal const val TAG_PRACTICE_PLAN = "practice-plan"

/**
 * What "Your rehearsal" and "Your journey" show at the top of Practice. They used to be cards between the Learn hero and the
 * lessons; Learn is lessons-first now. Which rows show is [PracticePlan.rows] (the conditions Learn used); this holds the data
 * they draw. It has no loading of its own: the rehearsal and journey reads, the path and the reminder feed are the tab host's
 * (see LearnSideStateKeeper), so none of it depends on this tab being opened.
 */
/** What the tab host hands Practice for "Your rehearsal" and "Your journey": the always-on state, the path, and where the taps go. */
class PracticePlanWiring(
    val side: RehearsalSideState,
    val pathVm: PathViewModel,
    val onOpenRehearsal: (mode: String) -> Unit,
    val onOpenRehearsalStage: (id: String, stage: Stage) -> Unit,
    val onOpenRehearsalPro: () -> Unit,
    val onOpenJourney: (stepKey: String?) -> Unit,
)

internal class PracticePlanModel(val rows: List<PracticePlanRow>, val rehearsal: RehearsalRows, val journey: JourneyRows)

/** The data the rehearsal rows draw. */
internal class RehearsalRows(val state: RehearsalState?, val hero: PinnedItem?, val pinned: PinnedItem?, val moreText: String?, val pro: ProState)

/** The data the journey rows draw. */
internal class JourneyRows(val strip: SituationsModel?, val card: JourneyCardModel?)

/** Where the section's taps go. */
internal class PracticePlanActions(
    val onOpenRehearsal: (mode: String) -> Unit,
    val onOpenRehearsalStage: (id: String, stage: Stage) -> Unit,
    val onOpenRehearsalPro: () -> Unit,
    val onOpenJourney: (stepKey: String?) -> Unit,
    val onRetryJourney: () -> Unit,
    val onNotNowJourney: () -> Unit,
)

@Composable
internal fun rememberPracticePlan(
    container: AppContainer, course: Course, side: RehearsalSideState, pathVm: PathViewModel, journeyDismissedKey: String?,
): PracticePlanModel {
    val rehearsal by side.rehearsal.collectAsState()
    val journey by side.journey.collectAsState()
    val pathUi by pathVm.ui.collectAsState()
    val entitlement by container.entitlements.state.collectAsState()
    val pro = ProState.of(entitlement.known, entitlement.isPro)
    // Rehearsals are off unless the server says so (a null state is "off or not read yet": nothing rehearsal-shaped is drawn).
    val on = rehearsal != null
    val path = (pathUi as? PathUi.Ready)?.path?.takeIf { pathVm.courseCode == course.code }
    val hero = if (on) path?.heroPinned else null
    // The rehearsal's item for today. On the event day the hero carries it, so it is not repeated.
    val pinned = if (on) path?.todayPinned?.takeIf { !it.hero } else null
    val moreText = if (on && path != null && path.pinnedMore > 0) {
        if (path.todayPinned != null) RehearsalCopy.moreLink(path.pinnedMore) else RehearsalCopy.standaloneLink(path.pinnedMore)
    } else null
    val copy = remember { JourneyCopy.bundled }
    val strip = copy?.let { JourneyLearn.strip(journey, course.code, it) }
    val dismissKey = JourneyOfferDismissal.key(container.session.userId, course.code)
    val card = copy?.let {
        JourneyLearn.card(journey, course.code, journeyDismissedKey == dismissKey || container.journeyOfferDismissal.hidden(dismissKey, System.currentTimeMillis()), it)
    }
    val rows = PracticePlan.rows(
        PracticePlan.Inputs(rehearsalsOn = on, heroPinned = hero != null, pinned = pinned != null, moreLink = moreText != null, journeyStrip = strip != null, journeyCard = card != null),
    )
    return PracticePlanModel(rows, RehearsalRows(rehearsal, hero, pinned, moreText, pro), JourneyRows(strip, card))
}

/** The section itself: one compact block of rows, not a stack of cards. Only composed when there is at least one row. */
@Composable
internal fun PracticePlanSection(model: PracticePlanModel, actions: PracticePlanActions) {
    var paywall by rememberSaveable { mutableStateOf(false) }
    val rehearsal = model.rehearsal
    Column(Modifier.fillMaxWidth().testTag(TAG_PRACTICE_PLAN), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        val rehearsalRows = model.rows.any { it == PracticePlanRow.REHEARSAL_HERO || it == PracticePlanRow.REHEARSAL_ENTRY || it == PracticePlanRow.REHEARSAL_PINNED || it == PracticePlanRow.REHEARSAL_MORE }
        if (rehearsalRows) DsOverline("Your rehearsal")
        model.rows.forEach { row ->
            when (row) {
                PracticePlanRow.REHEARSAL_HERO -> rehearsal.hero?.let { hero ->
                    RehearsalHeroCard(hero) { actions.onOpenRehearsalStage(hero.rehearsalId, Stage.WARMUP) }
                }
                PracticePlanRow.REHEARSAL_ENTRY -> rehearsal.state?.let { rs ->
                    val active = rs.active
                    val title = RehearsalCopy.entryTitle(active)
                    val value = RehearsalCopy.entryValue(active)
                    // "2 going" when more than one is active; a tap still opens the nearest plan (the list is the "+N more" link).
                    val chip = RehearsalCopy.goingChip(rs.actives.size)
                    RehearsalEntryRow(title, value, chip) {
                        if (entryOpensPaywall(rs, rehearsal.pro)) paywall = true else actions.onOpenRehearsal("")
                    }
                }
                PracticePlanRow.REHEARSAL_PINNED -> rehearsal.pinned?.let { p ->
                    PinnedRow(p) { if (p.isFollowUp) actions.onOpenRehearsal("outcome:${p.rehearsalId}") else p.stageOrNull?.let { actions.onOpenRehearsalStage(p.rehearsalId, it) } }
                }
                PracticePlanRow.REHEARSAL_MORE -> rehearsal.moreText?.let { MoreRehearsalsLink(it) { actions.onOpenRehearsal("list") } }
                PracticePlanRow.JOURNEY_STRIP -> model.journey.strip?.let { JourneySituationsStrip(it, actions.onOpenJourney) }
                PracticePlanRow.JOURNEY_CARD -> model.journey.card?.let { card ->
                    JourneyLearnCard(card, onOpen = actions.onOpenJourney, onRetry = actions.onRetryJourney, onNotNow = actions.onNotNowJourney)
                }
            }
        }
    }
    if (paywall) RehearsalPaywallSheet(
        rehearsal.state?.history?.firstOrNull(), onSeePro = { paywall = false; actions.onOpenRehearsalPro() }, onNotNow = { paywall = false },
    )
}

/** The rehearsal row: "Rehearse / a real talk", or the rehearsal going with its date; a "2 going" chip for several. */
@Composable
private fun RehearsalEntryRow(title: String, value: String, chip: String?, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
    Row(
        Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch).clip(shape).background(ds.card).border(2.dp, ds.line, shape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = listOfNotNull(title, value, chip).joinToString(", ") }
            .padding(AlphonsoTokens.Space.s3),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
    ) {
        Icon(painterResource(R.drawable.ds_mic), null, tint = ds.actionText, modifier = Modifier.size(AlphonsoTokens.Space.s8))
        Column(Modifier.weight(1f)) {
            Text(title, style = HeadlineType, color = ds.ink)
            Text(value, style = CaptionType, color = ds.inkSoft)
        }
        chip?.let {
            Text(it, style = CaptionType, color = ds.onAction, modifier = Modifier.clip(CircleShape).background(ds.action).padding(horizontal = AlphonsoTokens.Space.s2))
        }
        Text("›", style = FootnoteType, color = ds.inkSoft)
    }
}

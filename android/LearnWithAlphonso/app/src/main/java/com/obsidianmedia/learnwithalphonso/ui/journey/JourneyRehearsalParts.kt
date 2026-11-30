package com.obsidianmedia.learnwithalphonso.ui.journey

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyText
import com.obsidianmedia.learnwithalphonso.core.journey.RehearsalJourney
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ActiveRehearsal
import com.obsidianmedia.learnwithalphonso.ui.components.DsPill
import com.obsidianmedia.learnwithalphonso.ui.components.DsPillTone
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

/**
 * The banner on a journey step's own plan. It reads the OPEN rehearsal's `journey` (so it is that step's, never "the first active"),
 * offers the way back to the journey and, in place of an Adjust, a link to the journey's date.
 */
@Composable
fun JourneyBanner(journey: RehearsalJourney, onBackToJourney: () -> Unit, onChangeDate: () -> Unit) {
    val text = remember { JourneyText.bundled() } ?: return
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
    Column(
        Modifier.fillMaxWidth().clip(shape).background(ds.choiceTint).border(2.dp, ds.choice, shape).padding(AlphonsoTokens.Space.s3),
        verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1),
    ) {
        Text(text.bannerLine(journey), style = FootnoteType, color = ds.ink, modifier = Modifier.semantics { heading() })
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
            TextButton(onClick = onBackToJourney, modifier = Modifier.heightIn(min = AlphonsoTokens.Space.minTouch)) { Text(text.line("banner_back"), color = ds.actionText) }
            TextButton(onClick = onChangeDate, modifier = Modifier.heightIn(min = AlphonsoTokens.Space.minTouch)) { Text(text.line("date_change_journey"), color = ds.actionText) }
        }
    }
}

/** The line under a journey plan: what belongs to the journey and what is never kept. */
@Composable
fun JourneyBannerFooter() {
    val text = remember { JourneyText.bundled() } ?: return
    val ds = LocalAlphonsoTokens.current
    Text(text.line("banner_footer"), style = CaptionType, color = ds.inkSoft)
}

/**
 * "Your journey" in the Rehearse list: the journey's open steps below the learner's own rehearsals, at most two, each tagged with its
 * step, and "See all steps". Journey rows never count in the Pro counter or the cap (the list passes only the learner's own for that).
 */
@Composable
fun JourneyRowsSection(rows: List<ActiveRehearsal>, onOpen: (String) -> Unit, onSeeAll: () -> Unit) {
    val text = remember { JourneyText.bundled() } ?: return
    if (rows.isEmpty()) return
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
    Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        Text(text.line("rehearse_section"), style = TitleType, color = ds.ink, modifier = Modifier.padding(top = AlphonsoTokens.Space.s2).semantics { heading() })
        rows.forEach { entry ->
            val r = entry.rehearsal
            val j = r.journey ?: return@forEach
            androidx.compose.runtime.key(r.id) {
                val tag = text.rehearseTag(j)
                val next = entry.next?.let { s -> text.line("rehearse_next", "stage" to s.label) }
                Column(
                    Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch).clip(shape).background(ds.card).border(2.dp, ds.line, shape)
                        .clickable(role = Role.Button, onClick = { onOpen(r.id) })
                        .semantics(mergeDescendants = true) { contentDescription = listOfNotNull(tag, text.line("status_stages", "n" to entry.doneCount().toString()), next).joinToString(". ") }
                        .padding(AlphonsoTokens.Space.s3),
                    verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                        Text(tag, style = HeadlineType, color = ds.ink, modifier = Modifier.weight(1f))
                        DsPill(text.line("tag_rehearsal"), DsPillTone.INFO)
                    }
                    Text(text.line("status_stages", "n" to entry.doneCount().toString()), style = CaptionType, color = ds.inkSoft)
                    entry.next?.let { Text(text.line("rehearse_next", "stage" to it.label), style = CaptionType, color = ds.inkSoft) }
                }
            }
        }
        TextButton(onClick = onSeeAll, modifier = Modifier.heightIn(min = AlphonsoTokens.Space.minTouch)) {
            Text(text.line("rehearse_see_all"), color = ds.actionText)
        }
    }
}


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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyAccess
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyAvailable
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyState
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyText
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.ui.components.DsBackBar
import com.obsidianmedia.learnwithalphonso.ui.components.DsHeroCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsPill
import com.obsidianmedia.learnwithalphonso.ui.components.DsPillTone
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

/**
 * Pick a journey, then give a date. Shown only with something on offer and nothing going (the controller decides; a failed read never
 * reaches here). "Something else" opens the ordinary Rehearsals intake. The tutor is labelled AI.
 */
@Composable
fun JourneyPick(
    state: JourneyState, pro: ProState, text: JourneyText, today: String, onBack: () -> Unit, onSomethingElse: () -> Unit,
    onStart: suspend (templateId: String, anchorDate: String?) -> String?,
) {
    val ds = LocalAlphonsoTokens.current
    var pickedId by rememberSaveable { mutableStateOf<String?>(null) }
    val chosen = state.available.firstOrNull { it.id == pickedId }
    Column(Modifier.verticalScroll(rememberScrollState())) {
        DsBackBar(text.line("nav_learn"), onBack)
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s6), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            DsHeroCard {
                Text(text.line("pick_title"), style = TitleType, color = ds.onHero, modifier = Modifier.semantics { heading() })
                Text(text.line("pick_blurb"), style = FootnoteType, color = ds.onHeroSoft)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                    DsPill(text.line("ai_pill"), DsPillTone.INFO, Modifier.clearAndSetSemantics { })
                    Text(text.line("ai_label"), style = CaptionType, color = ds.onHeroSoft)
                }
            }
            Text(text.line("pick_heading"), style = HeadlineType, color = ds.ink, modifier = Modifier.semantics { heading() })
            Text(text.line("pick_heading_hint"), style = FootnoteType, color = ds.inkSoft)
            state.available.forEach { a -> androidx.compose.runtime.key(a.id) { OfferCard(a, text) { pickedId = a.id } } }
            val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
            Column(
                Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch).clip(shape).border(2.dp, ds.line, shape)
                    .clickable(role = Role.Button, onClick = onSomethingElse).padding(AlphonsoTokens.Space.s3),
                verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1),
            ) {
                Text(text.line("pick_something_else"), style = FootnoteType, color = ds.actionText)
                Text(text.line("pick_something_else_hint"), style = CaptionType, color = ds.inkSoft)
            }
            if (JourneyAccess.showsFreeLine(pro, state.available)) Text(text.line("pick_free_line"), style = FootnoteType, color = ds.inkSoft)
            Text(text.line("home_no_advice"), style = FootnoteType, color = ds.inkSoft)
        }
    }
    chosen?.let { a ->
        JourneyDateSheet(
            title = a.title, dateLabel = a.dateLabel, today = today, initialDate = null, compressed = false,
            submitLabel = text.line("date_plan_button"), text = text, onSubmit = { onStart(a.id, it) }, onClose = { pickedId = null },
        )
    }
}

@Composable
private fun OfferCard(a: JourneyAvailable, text: JourneyText, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
    val variety = text.varietyLabel(a.variety)
    val steps = text.line("pick_steps_count", "n" to a.steps.toString())
    Column(
        Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch).clip(shape).background(ds.card).border(2.dp, ds.line, shape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = listOfNotNull(a.title, a.blurb, steps, variety).joinToString(". ") }
            .padding(AlphonsoTokens.Space.s3),
        verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1),
    ) {
        Text(a.title, style = HeadlineType, color = ds.ink)
        Text(a.blurb, style = FootnoteType, color = ds.inkSoft)
        Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1), verticalAlignment = Alignment.CenterVertically) {
            DsPill(steps, DsPillTone.INFO)
            variety?.let { DsPill(it, DsPillTone.INFO) }
            // A preview account sees a draft journey marked as one.
            if (a.draft) DsPill(text.line("card_draft"), DsPillTone.NEUTRAL)
        }
    }
}

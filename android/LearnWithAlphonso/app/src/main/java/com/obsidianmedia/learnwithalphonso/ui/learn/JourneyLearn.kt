package com.obsidianmedia.learnwithalphonso.ui.learn

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyCardModel
import com.obsidianmedia.learnwithalphonso.core.journey.SituationsModel
import com.obsidianmedia.learnwithalphonso.core.journey.UnitHelp
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

/**
 * Learn's journey pieces. All decisions (what shows, which words, which step a tap pins) are made in core
 * (`JourneyLearn`, tested on the JVM); these only lay the result out. A tap passes a step KEY, or null for the journey home.
 * Learn's lesson map is untouched.
 */

/** The "Your journey" slot under the rail: the active journey, a switch-course line, the dismissible offer or a quiet retry. */
@Composable
internal fun JourneyLearnCard(model: JourneyCardModel, onOpen: (stepKey: String?) -> Unit, onNotNow: () -> Unit, onRetry: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    when (model) {
        is JourneyCardModel.Active -> DsCard(Modifier.semantics { contentDescription = model.label }, padding = AlphonsoTokens.Space.s3, spacing = AlphonsoTokens.Space.s1) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                Text(model.title, style = HeadlineType, color = ds.ink, modifier = Modifier.weight(1f).semantics { heading() })
                model.draftChip?.let { Text(it, style = OverlineType, color = ds.inkSoft, modifier = Modifier.clip(RoundedCornerShape(AlphonsoTokens.Radius.pill)).background(ds.sunk).padding(horizontal = 8.dp, vertical = 2.dp)) }
            }
            if (model.body.isNotBlank()) Text(model.body, style = FootnoteType, color = ds.inkSoft)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                PillLink(model.linkLabel, filled = true) { onOpen(model.linkStep) }
                Text(model.aiLabel, style = FootnoteType, color = ds.inkSoft)
            }
        }
        is JourneyCardModel.OtherCourse -> DsCard(padding = AlphonsoTokens.Space.s3) { Text(model.line, style = FootnoteType, color = ds.ink) }
        is JourneyCardModel.Offer -> DsCard(Modifier.semantics { contentDescription = model.label }, padding = AlphonsoTokens.Space.s3, spacing = AlphonsoTokens.Space.s1) {
            Text(
                model.title, style = HeadlineType, color = ds.ink,
                modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = AlphonsoTokens.Space.minTouch)
                    .clickable(role = Role.Button) { onOpen(null) }.semantics { heading() }.padding(vertical = AlphonsoTokens.Space.s2),
            )
            Text(model.line, style = FootnoteType, color = ds.inkSoft)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                PillLink(model.action, filled = true) { onOpen(null) }
                Text(
                    model.notNow, style = FootnoteType, color = ds.inkSoft,
                    modifier = Modifier.defaultMinSize(minHeight = AlphonsoTokens.Space.minTouch).clickable(role = Role.Button, onClick = onNotNow).padding(horizontal = AlphonsoTokens.Space.s3, vertical = AlphonsoTokens.Space.s3),
                )
            }
        }
        is JourneyCardModel.Retry -> Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
            Text(model.message, style = FootnoteType, color = ds.inkSoft, modifier = Modifier.weight(1f, fill = false))
            Text(
                model.retry, style = FootnoteType, color = ds.actionText,
                modifier = Modifier.defaultMinSize(minHeight = AlphonsoTokens.Space.minTouch).clickable(role = Role.Button, onClick = onRetry).padding(horizontal = AlphonsoTokens.Space.s3, vertical = AlphonsoTokens.Space.s3),
            )
        }
    }
}

/** "My situations": up to three chips above the map, each pinning its step by key, and an "All steps" link to the journey home. */
@Composable
internal fun JourneySituationsStrip(model: SituationsModel, onOpen: (stepKey: String?) -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Column(Modifier.fillMaxWidth().semantics { contentDescription = model.title }, verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(model.title, style = HeadlineType, color = ds.ink, modifier = Modifier.weight(1f).semantics { heading() })
            Text(
                model.allSteps, style = FootnoteType, color = ds.actionText,
                modifier = Modifier.defaultMinSize(minHeight = AlphonsoTokens.Space.minTouch).clickable(role = Role.Button) { onOpen(null) }.padding(horizontal = AlphonsoTokens.Space.s2, vertical = AlphonsoTokens.Space.s3),
            )
        }
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
            val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
            model.chips.forEach { chip ->
                Column(
                    Modifier.width(164.dp).defaultMinSize(minHeight = AlphonsoTokens.Space.minTouch).clip(shape).background(ds.card).border(1.dp, ds.line, shape)
                        .clickable(role = Role.Button) { onOpen(chip.stepKey) }.padding(AlphonsoTokens.Space.s3),
                ) {
                    Text(chip.title, style = CaptionType, color = ds.ink)
                    Text(chip.fromLine, style = FootnoteType, color = ds.inkSoft)
                }
            }
        }
    }
}

/** "Helps with: Bank account" under a unit's name; it only adds a chip, never reorders the units. */
@Composable
internal fun JourneyHelpsWithChip(help: UnitHelp, onOpen: (stepKey: String?) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = AlphonsoTokens.Space.s1)) {
        PillLink(help.label, filled = false) { onOpen(help.stepKey) }
    }
}

@Composable
private fun PillLink(label: String, filled: Boolean, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    androidx.compose.foundation.layout.Box(
        Modifier.defaultMinSize(minHeight = AlphonsoTokens.Space.minTouch)
            .clip(RoundedCornerShape(AlphonsoTokens.Radius.pill)).background(if (filled) ds.action else ds.actionTint)
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = AlphonsoTokens.Space.s4, vertical = AlphonsoTokens.Space.s2),
        contentAlignment = Alignment.Center,
    ) { Text(label, style = FootnoteType, color = if (filled) ds.onAction else ds.actionText) }
}

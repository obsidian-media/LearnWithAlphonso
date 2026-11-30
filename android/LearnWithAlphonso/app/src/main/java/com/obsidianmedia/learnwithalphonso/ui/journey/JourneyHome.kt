package com.obsidianmedia.learnwithalphonso.ui.journey

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.core.journey.Journey
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyAccess
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyController
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyDates
import com.obsidianmedia.learnwithalphonso.core.journey.JourneySheet
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyState
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyStep
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyText
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyUi
import com.obsidianmedia.learnwithalphonso.core.journey.StepChip
import com.obsidianmedia.learnwithalphonso.core.journey.StepStart
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsBackBar
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsHeroCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsPill
import com.obsidianmedia.learnwithalphonso.ui.components.DsPillTone
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * The journey home: where the learner stands in one journey. Everything it shows (status, dates, access, which step is next) is what
 * the server said; this screen derives none of it. A step is acted on by its KEY, the next step is the one the server names, and
 * a step's rehearsal is opened by that step's own `rehearsalId`: nothing here is "the first" of anything.
 */
@Composable
fun JourneyHome(
    state: JourneyState, journey: Journey, ui: JourneyUi, pro: ProState, text: JourneyText, controller: JourneyController, scope: CoroutineScope,
    onBack: () -> Unit, onOpenRehearsal: (String) -> Unit, onOpenLesson: (String) -> Unit, onOpenPro: () -> Unit,
) {
    val ds = LocalAlphonsoTokens.current
    val chipsShown = JourneyAccess.showChips(journey, pro)
    fun start(step: JourneyStep) {
        scope.launch { (controller.startStep(step.key) as? StepStart.Open)?.let { onOpenRehearsal(it.rehearsalId) } }
    }
    LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
        item(key = "back") { DsBackBar(text.line("nav_learn"), onBack) }
        item(key = "header") { Header(journey, text, onDate = { controller.openSheet(JourneySheet.DATE) }) }
        ui.note?.let { note ->
            item(key = "note") {
                Text(
                    note, style = FootnoteType, color = ds.wrongInk,
                    modifier = Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).semantics { liveRegion = LiveRegionMode.Assertive },
                )
            }
        }
        item(key = "next") {
            Box(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter)) { NextToday(journey, ui.busy, text, onStart = ::start, onOpenRehearsal = onOpenRehearsal, onOpenLesson = onOpenLesson) }
        }
        item(key = "progress") { Progress(journey, text) }
        item(key = "steps-heading") {
            Text(
                text.line("home_steps_heading"), style = TitleType, color = ds.ink,
                modifier = Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).semantics { heading() },
            )
        }
        // Stable keys are the step keys, so a row keeps its place and its open state as the journey changes.
        items(journey.steps, key = { it.key }) { step ->
            val selected = ui.selectedKey == step.key
            Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                StepRow(step, JourneyAccess.chip(step, pro, chipsShown), selected, text) { controller.toggle(step.key) }
                if (selected) StepPanel(
                    step, journey, ui.busy, text, onStart = ::start, onOpenRehearsal = onOpenRehearsal, onOpenLesson = onOpenLesson,
                    onSkip = { scope.launch { controller.skip(step.key) } },
                )
            }
        }
        item(key = "footer") {
            Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
                Text(text.line("home_no_advice"), style = FootnoteType, color = ds.inkSoft)
                Text(text.line("home_footer_no_scores"), style = FootnoteType, color = ds.inkSoft)
                Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                    TextButton(onClick = { controller.openSheet(JourneySheet.SHARE) }, modifier = Modifier.heightIn(min = AlphonsoTokens.Space.minTouch)) { Text(text.line("home_share"), color = ds.actionText) }
                    TextButton(onClick = { controller.openSheet(JourneySheet.END) }, modifier = Modifier.heightIn(min = AlphonsoTokens.Space.minTouch)) { Text(text.line("end_action"), color = ds.actionText) }
                    TextButton(onClick = { controller.openSheet(JourneySheet.DELETE) }, modifier = Modifier.heightIn(min = AlphonsoTokens.Space.minTouch)) { Text(text.line("delete_action"), color = ds.actionText) }
                }
                Box(Modifier.size(AlphonsoTokens.Space.s6))
            }
        }
    }
    JourneySheets(state, journey, ui, text, controller, scope, onOpenPro)
}

@Composable
private fun Header(journey: Journey, text: JourneyText, onDate: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        Text(journey.title, style = HeadlineType, color = ds.ink, modifier = Modifier.semantics { heading() })
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
            text.varietyLabel(journey.variety)?.let { DsPill(it, DsPillTone.INFO) }
            DsPill(text.line("ai_pill"), DsPillTone.INFO, Modifier.clearAndSetSemantics { })
            Text(text.line("ai_label"), style = CaptionType, color = ds.inkSoft)
        }
        val anchor = journey.anchorDate
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
            val line = if (anchor != null) {
                buildString {
                    append(journey.dateLabel).append(": ").append(JourneyDates.longDay(anchor))
                    text.daysLine(anchor, journey.today)?.let { append(" · ").append(it) }
                }
            } else text.line("date_not_set", "label" to journey.dateLabel)
            Text(line, style = FootnoteType, color = ds.inkSoft, modifier = Modifier.weight(1f))
            TextButton(onClick = onDate, modifier = Modifier.heightIn(min = AlphonsoTokens.Space.minTouch)) {
                Text(text.line(if (anchor != null) "date_change" else "date_add"), color = ds.actionText)
            }
        }
        if (journey.compressed) {
            Text(text.line("date_compressed"), style = FootnoteType, color = ds.inkSoft, modifier = Modifier.clip(RoundedCornerShape(AlphonsoTokens.Radius.control)).background(ds.sunk).padding(AlphonsoTokens.Space.s3))
        }
    }
}

@Composable
private fun Progress(journey: Journey, text: JourneyText) {
    val ds = LocalAlphonsoTokens.current
    val line = text.line("home_progress", "done" to journey.progress.done.toString(), "total" to journey.progress.total.toString())
    Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter)) {
        DsCard(padding = AlphonsoTokens.Space.s3, spacing = AlphonsoTokens.Space.s2) {
            Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { contentDescription = line }, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                journey.steps.forEach { s ->
                    val color = when {
                        s.status == "done" -> ds.right
                        s.stagesDone > 0 || (s.lessons?.done ?: 0) > 0 -> ds.action
                        else -> ds.line
                    }
                    Box(Modifier.weight(1f).heightIn(min = 8.dp).clip(RoundedCornerShape(4.dp)).background(color))
                }
            }
            // A count, never a score.
            Text(line, style = FootnoteType, color = ds.ink)
        }
    }
}

/** The "Next today" card. It names the step the SERVER says is next, by key: when that key is not in the list it draws nothing. */
@Composable
private fun NextToday(
    journey: Journey, busy: Boolean, text: JourneyText, onStart: (JourneyStep) -> Unit, onOpenRehearsal: (String) -> Unit, onOpenLesson: (String) -> Unit,
) {
    val ds = LocalAlphonsoTokens.current
    if (journey.isComplete) {
        DsHeroCard {
            Text(text.line("home_complete_title"), style = TitleType, color = ds.onHero, modifier = Modifier.semantics { heading() })
            Text(text.line("home_complete_body"), style = FootnoteType, color = ds.onHeroSoft)
        }
        return
    }
    val step = journey.nextStep ?: return
    val started = step.rehearsalId != null || step.stagesDone > 0
    val due = journey.next.state == "due" || started
    DsHeroCard {
        if (!due) {
            Text(text.line("home_nothing_due"), style = TitleType, color = ds.onHero, modifier = Modifier.semantics { heading() })
            Text(
                step.from?.let { text.line("home_not_due", "step" to step.title, "date" to JourneyDates.shortDay(it)) } ?: step.title,
                style = FootnoteType, color = ds.onHeroSoft,
            )
        } else {
            Text(text.line("home_next_today").uppercase(), style = OverlineType, color = ds.onHeroKick)
            Text(step.title, style = TitleType, color = ds.onHero, modifier = Modifier.semantics { heading() })
            Text(
                if (step.isLesson) text.line("step_lessons_progress", "n" to (step.lessons?.done ?: 0).toString())
                else text.stageLine(step.stagesDone, Stage.entries[minOf(step.stagesDone, 2)].label),
                style = FootnoteType, color = ds.onHeroSoft,
            )
            DsPill(text.line("ai_pill"), DsPillTone.INFO, Modifier.clearAndSetSemantics { })
        }
        StepAction(step, early = !due, busy = busy, text = text, primary = true, onStart = onStart, onOpenRehearsal = onOpenRehearsal, onOpenLesson = onOpenLesson)
    }
}

/**
 * The one thing a step offers: Continue (its rehearsal is open: the id is that rehearsal's own), Open lesson, or Start (the request
 * pins the step by key; the server decides whether the learner may). Start is never disabled by the phone's own read of Pro.
 * Nothing at all for a finished or skipped step.
 */
@Composable
private fun StepAction(
    step: JourneyStep, early: Boolean, busy: Boolean, text: JourneyText, primary: Boolean,
    onStart: (JourneyStep) -> Unit, onOpenRehearsal: (String) -> Unit, onOpenLesson: (String) -> Unit,
) {
    if (step.isDone || step.isSkipped) return
    when {
        step.isLesson -> step.lessons?.nextLessonId?.let { id -> DsCompactButton(text.line("step_open_lesson"), { onOpenLesson(id) }, primary = primary) }
        step.rehearsalId != null -> DsCompactButton(text.line("home_continue"), { onOpenRehearsal(step.rehearsalId!!) }, primary = primary)
        else -> DsCompactButton(text.line(if (early) "home_start_early" else "step_start"), { onStart(step) }, primary = primary, enabled = !busy)
    }
}

/** One row of "Your steps, in order". Its spoken name is its words (title, where it stands, tag), never only a tick or a colour. */
@Composable
private fun StepRow(step: JourneyStep, chip: StepChip, selected: Boolean, text: JourneyText, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
    val done = step.isDone
    Row(
        Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch).clip(shape).background(ds.card)
            .border(2.dp, if (selected || step.status == "current") ds.choice else ds.line, shape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) {
                contentDescription = text.rowLabel(step, chip)
                stateDescription = text.line(if (selected) "step_expanded" else "step_collapsed")
            }
            .padding(AlphonsoTokens.Space.s3),
        horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
    ) {
        Box(
            Modifier.size(32.dp).clip(CircleShape).background(if (done) ds.right else if (step.status == "current") ds.choiceTint else ds.sunk)
                .border(2.dp, if (done) ds.right else if (step.status == "current") ds.choice else ds.line, CircleShape),
            contentAlignment = Alignment.Center,
        ) { Text(if (done) text.line("mark_done") else step.position.toString(), style = FootnoteType, color = if (done) ds.onAction else ds.ink) }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
            Text(step.title, style = FootnoteType, color = ds.ink)
            Text(
                buildString {
                    append(text.statusLine(step))
                    step.around?.let { append(" · ").append(text.line("status_real_thing", "date" to JourneyDates.shortDay(it))) }
                },
                style = CaptionType, color = ds.inkSoft,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1), verticalAlignment = Alignment.CenterVertically) {
                DsPill(text.line(if (step.isLesson) "tag_lesson" else "tag_rehearsal"), DsPillTone.INFO)
                text.chipLine(chip)?.let { DsPill(it, if (chip == StepChip.PRO) DsPillTone.GOLD else DsPillTone.GOOD) }
            }
        }
    }
}

/** What a tapped step offers: its preview (when not started), the one action, and "I don't need this" / "Undo". */
@Composable
private fun StepPanel(
    step: JourneyStep, journey: Journey, busy: Boolean, text: JourneyText,
    onStart: (JourneyStep) -> Unit, onOpenRehearsal: (String) -> Unit, onOpenLesson: (String) -> Unit, onSkip: () -> Unit,
) {
    val ds = LocalAlphonsoTokens.current
    Column(Modifier.fillMaxWidth().padding(start = AlphonsoTokens.Space.s2), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        if (!step.isLesson && step.rehearsalId == null) step.preview?.let { StepPreview(it, journey.variety, text) }
        if (step.isLesson) Text(text.line("step_lessons_heading"), style = FootnoteType, color = ds.ink)
        Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2), verticalAlignment = Alignment.CenterVertically) {
            StepAction(step, early = !step.due && step.rehearsalId == null, busy = busy, text = text, primary = true, onStart = onStart, onOpenRehearsal = onOpenRehearsal, onOpenLesson = onOpenLesson)
            if (!step.isDone) TextButton(onClick = onSkip, enabled = !busy, modifier = Modifier.heightIn(min = AlphonsoTokens.Space.minTouch)) {
                Text(text.line(if (step.isSkipped) "step_undo" else "step_skip"), color = ds.actionText)
            }
        }
    }
}

/** An un-started step's hand-written preview: the note, who the learner talks to, the three stage goals and the first phrases with meanings. */
@Composable
fun StepPreview(preview: com.obsidianmedia.learnwithalphonso.core.journey.StepPreview, variety: String, text: JourneyText) {
    val ds = LocalAlphonsoTokens.current
    DsCard(padding = AlphonsoTokens.Space.s3, spacing = AlphonsoTokens.Space.s2) {
        Text(preview.note, style = FootnoteType, color = ds.ink)
        if (preview.counterpart.isNotBlank()) Text(text.line("step_talking_to", "role" to preview.counterpart), style = CaptionType, color = ds.inkSoft)
        preview.stageGoals.forEachIndexed { i, goal -> Text("${i + 1}. $goal", style = CaptionType, color = ds.ink) }
        preview.phrases.forEach { p ->
            Column(Modifier.semantics(mergeDescendants = true) { contentDescription = "${p.text}. ${p.meaning}" }) {
                Text(p.text, style = FootnoteType, color = ds.ink)
                Text(p.meaning, style = CaptionType, color = ds.inkSoft)
            }
        }
        text.varietyLabel(variety)?.let { Text(it, style = CaptionType, color = ds.inkSoft) }
    }
}

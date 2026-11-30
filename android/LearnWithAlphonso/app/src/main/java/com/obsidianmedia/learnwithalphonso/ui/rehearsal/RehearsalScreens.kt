package com.obsidianmedia.learnwithalphonso.ui.rehearsal

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Phrasebook
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewmodel.compose.viewModel
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ActiveRehearsal
import com.obsidianmedia.learnwithalphonso.core.rehearsal.AddGate
import com.obsidianmedia.learnwithalphonso.core.rehearsal.EventKind
import com.obsidianmedia.learnwithalphonso.core.rehearsal.MAX_ACTIVE_PRO_DEFAULT
import com.obsidianmedia.learnwithalphonso.core.rehearsal.PaywallReason
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalSelection
import com.obsidianmedia.learnwithalphonso.core.rehearsal.INTAKE_TEXT_MAX
import com.obsidianmedia.learnwithalphonso.core.rehearsal.IntakeCheck
import com.obsidianmedia.learnwithalphonso.core.rehearsal.OutcomeChoice
import com.obsidianmedia.learnwithalphonso.core.rehearsal.PresetCopy
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Rehearsal
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalApi
import com.obsidianmedia.learnwithalphonso.core.logic.RehearsalReminderTap
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalController
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalCopy
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalEntry
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalPartner
import com.obsidianmedia.learnwithalphonso.core.rehearsal.StagePartnerRules
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalRules
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalSummary
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage
import com.obsidianmedia.learnwithalphonso.ui.ai.AiConsentGate
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsBackBar
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsChip
import com.obsidianmedia.learnwithalphonso.ui.components.DsChipRow
import com.obsidianmedia.learnwithalphonso.ui.components.DsConfirmDialog
import com.obsidianmedia.learnwithalphonso.ui.components.DsField
import com.obsidianmedia.learnwithalphonso.ui.components.DsHeroCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsPill
import com.obsidianmedia.learnwithalphonso.ui.components.DsPillTone
import com.obsidianmedia.learnwithalphonso.ui.components.DsProgressBar
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/** Holds the controller across rotation; the screens read [controller]'s state. */
class RehearsalViewModel(api: RehearsalApi, course: String, journeysOn: suspend () -> Boolean? = { false }) : ViewModel() {
    /** [journeysOn] is the journeys switch (true, false, or null when unreadable): the journey step rows are asked for only while it is a clear true. */
    val controller = RehearsalController(api, course, journeysOn)
}

/** "Tue 1 Dec 2026" -> the UTC millis a Material date picker works in, and back. */
private fun LocalDate.toPickerMillis(): Long = atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
internal fun DatePickerState.selectedDay(): String? = selectedDateMillis?.let { Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }

/** Days the picker offers: from [first] on (the event is in the future, or today). */
@OptIn(ExperimentalMaterial3Api::class)
internal fun fromDay(first: LocalDate) = object : SelectableDates {
    override fun isSelectableDate(utcTimeMillis: Long): Boolean =
        !Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate().isBefore(first)
}

/**
 * The Rehearsals screen: the plan when one is active, the stepped intake when none is, "How did it go?" after the event.
 * [mode] "outcome" opens the follow-up (the Today row). The tutor is always labelled AI and nothing here is a score.
 */
@Composable
fun RehearsalScreen(
    container: AppContainer, mode: String, onBack: () -> Unit,
    onOpenStage: (id: String, stage: Stage) -> Unit, onOpenPaywall: () -> Unit,
    /** Hector (and hard mode) from a stage's partner sheet; Alphonso's start is [onOpenStage]. */
    onOpenPartnerStage: (id: String, stage: Stage, partner: RehearsalPartner, hardMode: Boolean) -> Unit = { _, _, _, _ -> },
    /** The journey home, pinned to a step KEY (null for the home). Reached from a journey step's banner and the list's "See all steps". */
    onOpenJourney: (stepKey: String?) -> Unit = {},
    /** "Change your journey date" on a step's banner: the journey with its date sheet open. */
    onChangeJourneyDate: (stepKey: String?) -> Unit = {},
) {
    val course = remember { container.activeCourse.course.value }
    val vm: RehearsalViewModel = viewModel(key = "rehearsal-${course.code}") { RehearsalViewModel(container.rehearsalClient, course.code) { container.journeysEnabledOrNull() } }
    val c = vm.controller
    val ui by c.ui.collectAsState()
    // mode is "", "list", "outcome" or "outcome:<rehearsal id>" (the Today row names the rehearsal it is about).
    var screen by rememberSaveable { mutableStateOf(mode.substringBefore(':')) }
    // A tapped reminder (mode ":<id>") is resolved ONCE against the loaded state: that plan if the id is still active, else the list.
    var tapPending by rememberSaveable { mutableStateOf(RehearsalReminderTap.isTapMode(mode)) }
    // Several rehearsals: the one whose plan is open, whether a plan was opened from the list (Back returns to it),
    // and whether the add flow (picker, intake, preview) is running while others are already going. "" only until the
    // state arrives: it is then resolved ONCE to a real id (see below) and kept, so a reorder never moves the learner.
    var selectedId by rememberSaveable { mutableStateOf(mode.substringAfter(':', "")) }
    var backToList by rememberSaveable { mutableStateOf(mode == "list") }
    var adding by rememberSaveable { mutableStateOf(false) }
    val hostScope = rememberCoroutineScope()
    LaunchedEffect(Unit) { c.load() }
    // The last loaded brief's phrases stay on the phone, so the phrasebook opens with no connection.
    val phraseStore = remember { PhrasebookStore(container.prefs) }
    var returnedFromPhrases by remember { mutableStateOf(false) }
    LaunchedEffect(ui.state) {
        val loaded = ui.state ?: return@LaunchedEffect
        // Every active rehearsal keeps its own phrases on the phone; closed or deleted ones lose theirs.
        phraseStore.replaceAll(course.code, Phrasebook.snapshots(loaded))
        // Every create, close, moved date, finished run and delete re-reads the state: the reminder is planned again from it.
        // A journey step is an ordinary rehearsal for the reminder planner: it is fed the state as the server sent it (journey rows included
        // while the journeys switch is on), though the learner's own list never shows them.
        container.reminders.onRehearsalsLoaded(course.code, ui.full ?: loaded)
    }
    // Pro as the store knows it. Unknown (the store has not answered yet) never blocks, labels or hides anything.
    val entitlement by container.entitlements.state.collectAsState()
    val pro = ProState.of(entitlement.known, entitlement.isPro)
    // The selection is decided ONCE: a plan or "How did it go?" opened with no id means "the nearest right now", and that id is
    // then stored. An id that is no longer active (closed, deleted) goes back to the list, never to another rehearsal.
    val opensOne = screen == "outcome" || screen == "adjust" || screen == "phrases" || (screen == "" && !adding && (backToList || ui.state?.actives.orEmpty().isNotEmpty()))
    LaunchedEffect(ui.state, screen, selectedId) {
        val loaded = ui.state ?: return@LaunchedEffect
        if (tapPending) {
            tapPending = false
            val launch = RehearsalReminderTap.launch(mode, ui.full ?: loaded)
            selectedId = launch.selectedId; screen = launch.screen; backToList = launch.backToList
            return@LaunchedEffect
        }
        if (adding || !opensOne) return@LaunchedEffect
        val resolved = RehearsalSelection.resolve(loaded, selectedId, ui.journeyRows)
        when {
            resolved != null -> if (selectedId.isEmpty()) selectedId = resolved
            selectedId.isNotEmpty() -> { selectedId = ""; screen = if (loaded.actives.isNotEmpty()) "list" else "" }
        }
    }
    // The Personalise step of a new rehearsal edits the one just made; every other screen reads the selected one (the nearest until it is stored).
    val focusId = if (adding && screen == "adjust") ui.lastCreatedId ?: selectedId else selectedId
    // A journey step's plan is its own row, found by id; every other screen reads the learner's own rehearsals only.
    val focused = ui.stateFor(focusId.ifEmpty { null })
    val isPro = pro.maybePro
    fun showList() { selectedId = ""; screen = "list" }
    /** The add flow ends (made, or backed out of) and the plan of the rehearsal in hand shows. */
    fun settleOn(id: String) { adding = false; selectedId = id; screen = "" }
    // System Back from the add flow's picker returns to the list; from a preview or the intake, to the picker (the handler below).
    BackHandler(enabled = adding) { c.clearError(); adding = false; screen = "list" }
    // System Back from the phrasebook returns to the plan, focus on the entry.
    BackHandler(enabled = screen == "phrases") { returnedFromPhrases = true; screen = "" }
    // System Back from a preview or the intake returns to the picker.
    BackHandler(enabled = (ui.state?.active == null || adding) && (screen == "intake" || screen.startsWith(PRESET_PREFIX))) { c.clearError(); screen = "" }
    // System Back from a plan opened from the list returns to the list.
    BackHandler(enabled = backToList && !adding && screen == "" && focused?.active != null) { showList() }
    // A learner who may not rehearse (free one used, not Pro) with nothing active meets the Pro sheet at once.
    // (Not while a journey step's plan is open: that row is not the learner's own, so its absence from their list says nothing.)
    LaunchedEffect(ui.state, pro, selectedId) { ui.state?.let { if (it.active == null && ui.journeyRows.none { r -> r.rehearsal.id == selectedId }) c.entryTapped(pro) } }
    val ds = LocalAlphonsoTokens.current
    AiConsentGate(container, onDecline = onBack) {
        Column(Modifier.fillMaxSize().background(ds.surface)) {
            val state = focused
            when {
                state == null && ui.loading -> Text("Loading…", style = BodyType, color = ds.inkSoft, modifier = Modifier.padding(AlphonsoTokens.Space.gutter))
                screen == "phrases" && !adding && (state == null || state.active != null) -> {
                    val snap = state?.let { Phrasebook.snapshot(it) } ?: phraseStore.load(course.code, selectedId)
                    if (snap == null) { LaunchedEffect(Unit) { screen = "" } } else RehearsalPhrasebookScreen(container, snap, onBack = { returnedFromPhrases = true; screen = "" })
                }
                state == null -> {
                    DsBackBar("Learn", onBack)
                    // Offline: the saved phrases still open.
                    phraseStore.load(course.code, selectedId)?.let { saved ->
                        PhrasebookEntryCard(saved.entries.size, remember { FocusRequester() }) { screen = "phrases" }
                    }
                    Text(RehearsalCopy.errorText(ui.error ?: com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalError.FAILED), style = BodyType, color = ds.wrongInk, modifier = Modifier.padding(AlphonsoTokens.Space.gutter))
                    AlphonsoPrimaryButton("Try again", { hostScope.launch { c.load() } }, Modifier.padding(AlphonsoTokens.Space.gutter))
                }
                // A stored id that is no longer active: the effect above is sending the learner back to the list; show nothing meanwhile.
                !adding && selectedId.isNotEmpty() && state.active == null && state.actives.isNotEmpty() && (screen == "" || screen == "outcome" || screen == "adjust") -> Unit
                !adding && state.active != null && screen == "outcome" -> HowDidItGo(
                    state.active!!, ui.busy, ui.error, c, onBack = { screen = "" },
                    onDone = { selectedId = ""; if (c.ui.value.state?.actives.orEmpty().isNotEmpty()) screen = "list" else onBack() }, onMoved = { screen = "" },
                )
                state.active != null && screen == "adjust" -> RehearsalIntakeScreen(course.code, state.active, ui.busy, ui.error, c, onBack = { settleOn(focusId) }, onSaved = { settleOn(focusId) })
                !adding && state.active != null && screen == "list" -> RehearsalList(
                    state, pro, onBack = onBack,
                    onOpen = { id -> selectedId = id; backToList = true; screen = "" },
                    onAdd = { if (c.addTapped(pro) == AddGate.ALLOWED) { c.clearError(); adding = true; screen = "" } },
                    onHowDidItGo = { id -> selectedId = id; backToList = true; screen = "outcome" },
                    onOpenPaywall = onOpenPaywall,
                    // Journey step rows (only while the journeys switch is on) sit in their own section; a step opens by its own id.
                    journeyRows = ui.journeyRows, onOpenJourneyRow = { id -> selectedId = id; backToList = true; screen = "" }, onOpenJourney = onOpenJourney,
                )
                !adding && state.active != null -> RehearsalPlan(
                    state, c, onBack = if (backToList) ({ showList() }) else onBack, backLabel = if (backToList) RehearsalCopy.LIST_TITLE else "Learn",
                    onOpenStage = onOpenStage, onAdjust = { screen = "adjust" }, onOpenPartnerStage = onOpenPartnerStage, onOpenPaywall = onOpenPaywall, isPro = isPro,
                    onOpenPhrases = { screen = "phrases" }, refocusPhrases = returnedFromPhrases, onRefocused = { returnedFromPhrases = false },
                    onOpenList = { backToList = true; showList() },
                    onOpenJourney = onOpenJourney, onChangeJourneyDate = onChangeJourneyDate,
                    onDeleted = {
                        // A journey step's rehearsal goes back to its journey (its step is not done any more), never to the learner's own list.
                        if (state.active?.journey != null) { selectedId = ""; onBack() }
                        else { selectedId = ""; if (c.ui.value.state?.actives.orEmpty().isNotEmpty()) { backToList = true; screen = "list" } }
                    },
                    reminderCard = {
                        val rehearsal = state.active!!
                        com.obsidianmedia.learnwithalphonso.ui.notifications.NotificationAskSlot(
                            container, com.obsidianmedia.learnwithalphonso.core.logic.NotificationCard.REHEARSAL,
                            inContextNow = com.obsidianmedia.learnwithalphonso.core.logic.RehearsalReminderCard.isDue(rehearsal.eventDate, LocalDate.now().toString()),
                            event = rehearsal.kind.short,
                        )
                    }
                )
                // The free rehearsal is used and the learner is not Pro: the Pro sheet is the screen, the picker stays hidden.
                !adding && entryOpensPaywall(state, pro) -> DsBackBar("Learn", onBack)
                screen == "intake" -> RehearsalIntakeScreen(course.code, null, ui.busy, ui.error, c, onBack = { c.clearError(); screen = "" }, onSaved = { settleOn(c.ui.value.lastCreatedId ?: "") })
                screen.startsWith(PRESET_PREFIX) && ui.presets?.any { it.id == screen.removePrefix(PRESET_PREFIX) } == true -> {
                    val preset = ui.presets!!.first { it.id == screen.removePrefix(PRESET_PREFIX) }
                    // Start now: the plan shows once the state has an active rehearsal. Personalise: the same, with Adjust on top.
                    RehearsalPresetPreview(preset, ui.busy, ui.error, c, onBack = { c.clearError(); screen = "" }, onStarted = { settleOn(c.ui.value.lastCreatedId ?: "") }, onPersonalise = { screen = "adjust" })
                }
                else -> RehearsalPresetPicker(
                    ui, c, onBack = { if (adding) { c.clearError(); adding = false; screen = "list" } else onBack() },
                    onPick = { c.clearError(); screen = PRESET_PREFIX + it }, onSomethingElse = { c.clearError(); screen = "intake" },
                )
            }
        }
        if (ui.paywall) {
            // With rehearsals already going (or a lapsed Pro) the sheet is the limit sheet; a learner with nothing going meets the Pro sheet.
            val limit = ui.paywallReason == PaywallReason.PRO_NEEDED || ui.state?.actives.orEmpty().isNotEmpty()
            val notNow = { c.dismissPaywall(); if (adding) { c.clearError(); adding = false; screen = "list" } else if (ui.state?.active == null) onBack() }
            if (limit) RehearsalLimitSheet(onSeePro = { c.dismissPaywall(); onOpenPaywall() }, onNotNow = notNow)
            else RehearsalPaywallSheet(ui.state?.history?.firstOrNull(), onSeePro = { c.dismissPaywall(); onOpenPaywall() }, onNotNow = notNow)
        }
        if (ui.capSheet) RehearsalCapSheet(ui.state?.maxActivePro ?: MAX_ACTIVE_PRO_DEFAULT, onDismiss = { c.dismissCapSheet(); if (adding) { c.clearError(); adding = false; screen = "list" } })
    }
}

/** The screen key of one quick-start's preview ("preset:" plus the server's preset id). */
private const val PRESET_PREFIX = "preset:"

// ---------------------------------------------------------------- the stepped intake

private const val STEPS = 4

/** The four questions, one per screen with a progress bar; also the Adjust screen (pre-filled). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RehearsalIntakeScreen(
    course: String, editing: Rehearsal?, busy: Boolean, error: com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalError?,
    controller: RehearsalController, onBack: () -> Unit, onSaved: () -> Unit,
) {
    val ds = LocalAlphonsoTokens.current
    val scope = rememberCoroutineScope()
    var step by rememberSaveable { mutableIntStateOf(1) }
    var kind by rememberSaveable { mutableStateOf(editing?.kind) }
    var date by rememberSaveable { mutableStateOf(editing?.eventDate) }
    var who by rememberSaveable { mutableStateOf(editing?.counterpart ?: "") }
    var worries by rememberSaveable { mutableStateOf(editing?.worries ?: "") }
    var invalid by remember { mutableStateOf(false) }
    val today = remember { LocalDate.now() }
    val pickerState = rememberDatePickerState(
        initialSelectedDateMillis = date?.takeIf { RehearsalRules.isCalendarDate(it) }?.let { LocalDate.parse(it).toPickerMillis() },
        selectableDates = fromDay(today),
    )
    LaunchedEffect(pickerState.selectedDateMillis) { date = pickerState.selectedDay() }
    BackHandler(enabled = step > 1) { step -= 1 }

    fun submit(worriesText: String) {
        when (val check = RehearsalRules.validate(course, kind, date, who, worriesText)) {
            is IntakeCheck.Invalid -> invalid = true
            is IntakeCheck.Valid -> scope.launch {
                invalid = false
                val ok = if (editing != null) controller.adjust(editing.id, check.intake) else controller.create(check.intake)
                if (ok) onSaved()
            }
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        DsBackBar(if (step > 1) "Step ${step - 1}" else "Learn", { if (step > 1) step -= 1 else onBack() })
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                Text(if (editing != null) "Adjust your rehearsal" else "Rehearse", style = HeadlineType, color = ds.ink, modifier = Modifier.semantics { heading() })
                DsPill(RehearsalCopy.AI_LABEL, DsPillTone.INFO)
            }
            DsProgressBar(step / STEPS.toFloat(), label = "Progress", value = "Step $step of $STEPS")
            Text("Step $step of $STEPS", style = CaptionType, color = ds.inkSoft)
            when (step) {
                1 -> {
                    Text("What is coming up?", style = TitleType, color = ds.ink)
                    DsChipRow { EventKind.entries.forEach { k -> DsChip(k.label, selected = kind == k, onClick = { kind = k }) } }
                }
                2 -> {
                    Text("When is it?", style = TitleType, color = ds.ink)
                    DatePicker(pickerState, showModeToggle = false, title = null, headline = null)
                    DsChip("Not sure yet", selected = date == null, onClick = { pickerState.selectedDateMillis = null; date = null })
                    Text("If you are not sure, the plan still works. Alphonso offers a stage every other day.", style = FootnoteType, color = ds.inkSoft)
                }
                3 -> {
                    Text("Who will you be talking to?", style = TitleType, color = ds.ink)
                    DsField(who, { if (it.length <= INTAKE_TEXT_MAX) who = it }, (kind ?: EventKind.OTHER).placeholder, label = "Example: “a hiring manager”. Up to $INTAKE_TEXT_MAX characters.", maxLines = 3)
                    Text(RehearsalCopy.PRIVACY_LINE, style = FootnoteType, color = ds.inkSoft)
                }
                else -> {
                    Text("What worries you most?", style = TitleType, color = ds.ink)
                    Text("Optional", style = CaptionType, color = ds.inkSoft)
                    DsField(worries, { if (it.length <= INTAKE_TEXT_MAX) worries = it }, "Questions about salary, and my English when I am nervous", label = "Optional. Up to $INTAKE_TEXT_MAX characters.", maxLines = 3)
                    Text("For example: a type of question, understanding fast speech, your accent.", style = FootnoteType, color = ds.inkSoft)
                }
            }
            if (invalid) Text(com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalCopy.errorText(com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalError.INVALID), style = FootnoteType, color = ds.wrongInk)
            error?.let { Text(RehearsalCopy.errorText(it), style = FootnoteType, color = ds.wrongInk) }
            if (step < STEPS) {
                val canNext = when (step) { 1 -> kind != null; 3 -> who.trim().isNotEmpty(); else -> true }
                AlphonsoPrimaryButton("Next", { step += 1 }, enabled = canNext)
            } else {
                AlphonsoPrimaryButton(if (editing != null) "Save changes" else "Make my plan", { submit(worries) }, busy = busy)
                TextButton(onClick = { worries = ""; submit("") }, enabled = !busy, modifier = Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch)) { Text("Skip", color = ds.actionText) }
            }
            Text(RehearsalCopy.PLAN_FOOTER, style = CaptionType, color = ds.inkSoft, modifier = Modifier.padding(bottom = AlphonsoTokens.Space.s6))
        }
    }
}

// ---------------------------------------------------------------- the plan

/** "Your rehearsal plan": three stages, one primary button (the server's next stage), Adjust and Delete quiet. */
@Composable
fun RehearsalPlan(
    state: RehearsalState, controller: RehearsalController, onBack: () -> Unit, onOpenStage: (String, Stage) -> Unit, onAdjust: () -> Unit,
    onOpenPartnerStage: (String, Stage, RehearsalPartner, Boolean) -> Unit = { _, _, _, _ -> }, onOpenPaywall: () -> Unit = {}, isPro: Boolean = false,
    onOpenPhrases: () -> Unit = {}, refocusPhrases: Boolean = false, onRefocused: () -> Unit = {},
    /** "Learn", or "Your rehearsals" when the plan was opened from the list. */
    backLabel: String = "Learn",
    /** "All rehearsals": the list (the Past section and Add live there). */
    onOpenList: () -> Unit = {},
    /** The rehearsal was deleted from this plan. */
    onDeleted: () -> Unit = {},
    /** A journey step's plan: the journey home, pinned to a step KEY. */
    onOpenJourney: (stepKey: String?) -> Unit = {},
    onChangeJourneyDate: (stepKey: String?) -> Unit = {},
    /** "Remind me" about the event, offered here in context and nowhere else (never the list, never launch). */
    reminderCard: @Composable () -> Unit = {},
) {
    val r = state.active ?: return
    val phraseCount = Phrasebook.entries(r.brief).size
    val phrasesOpen = Phrasebook.isOpen(state)
    val phrasesFocus = remember { FocusRequester() }
    // Back from the phrasebook, TalkBack returns to the card that opened it.
    LaunchedEffect(refocusPhrases) { if (refocusPhrases) { if (phrasesOpen) runCatching { phrasesFocus.requestFocus() }; onRefocused() } }
    val ds = LocalAlphonsoTokens.current
    val scope = rememberCoroutineScope()
    var confirming by remember { mutableStateOf(false) }
    // The stage whose partner is being chosen: every start asks "Alphonso or Hector?" first (Alphonso is the main button).
    var choosing by remember { mutableStateOf<Stage?>(null) }
    val next = state.next ?: Stage.WARMUP
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        DsBackBar(backLabel, onBack)
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            // A journey step's plan: the banner reads THIS rehearsal's own `journey` (never "the first active").
            r.journey?.let { j -> com.obsidianmedia.learnwithalphonso.ui.journey.JourneyBanner(j, onBackToJourney = { onOpenJourney(j.stepKey) }, onChangeDate = { onChangeJourneyDate(j.stepKey) }) }
            DsHeroCard {
                Text("YOUR REHEARSAL PLAN", style = OverlineType, color = ds.onHeroKick)
                Text(r.kind.label, style = TitleType, color = ds.onHero, modifier = Modifier.semantics { heading() })
                Text(RehearsalCopy.whenLine(r.eventDate, LocalDate.now()), style = FootnoteType, color = ds.onHeroSoft)
                Text(RehearsalCopy.withLine(r), style = FootnoteType, color = ds.onHeroSoft)
            }
            // Unknown permission or switch hides the card; granted-and-on hides it too; denied offers the system settings.
            reminderCard()
            Stage.entries.forEach { stage ->
                val done = state.isDone(stage)
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(AlphonsoTokens.Radius.control)).background(if (done) ds.rightTint else ds.card)
                        .border(2.dp, if (done) ds.right else ds.line, RoundedCornerShape(AlphonsoTokens.Radius.control))
                        .clickable(role = Role.Button, onClickLabel = "${if (done) "Repeat" else "Start"} ${stage.label}") { choosing = stage }
                        .padding(AlphonsoTokens.Space.s3),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
                ) {
                    Text(if (done) "✓" else "${stage.number}", style = HeadlineType, color = if (done) ds.rightInk else ds.ink)
                    Column(Modifier.weight(1f)) {
                        Text(stage.label, style = HeadlineType, color = ds.ink)
                        Text(RehearsalCopy.stageRowSubtitle(stage, done), style = CaptionType, color = ds.inkSoft)
                        if (stage == Stage.HARD_MOMENTS && state.hardModeDone) Text(StagePartnerRules.HARD_MODE_DONE, style = CaptionType, color = ds.rightInk)
                    }
                    if (!done && stage == next) Text("Next", style = CaptionType, color = ds.choice)
                    Text(if (done) "Repeat" else "Start", style = FootnoteType, color = ds.actionText)
                }
            }
            // After stage 1, the brief's phrases: above "Next:", hidden when the brief has none.
            if (phrasesOpen) PhrasebookEntryCard(phraseCount, phrasesFocus, onOpenPhrases)
            AlphonsoPrimaryButton(RehearsalCopy.nextButton(next), { choosing = next })
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                // A journey step cannot be adjusted here (the server refuses it): its date and words belong to the journey.
                if (r.journey == null) TextButton(onClick = onAdjust) { Text("Adjust", color = ds.inkSoft) }
                TextButton(onClick = { confirming = true }) { Text("Delete this rehearsal", color = ds.inkSoft) }
                TextButton(onClick = onOpenList) { Text(RehearsalCopy.ALL_REHEARSALS, color = ds.actionText) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2), verticalAlignment = Alignment.Top) {
                DsPill(RehearsalCopy.AI_LABEL, DsPillTone.INFO)
                Text(RehearsalCopy.PLAN_FOOTER, style = CaptionType, color = ds.inkSoft, modifier = Modifier.weight(1f))
            }
            if (r.journey != null) com.obsidianmedia.learnwithalphonso.ui.journey.JourneyBannerFooter()
        }
    }
    choosing?.let { stage ->
        StagePartnerSheet(
            stage, state.hectorAvailable, isPro, onDismiss = { choosing = null },
            onChoose = { choice ->
                choosing = null
                when (choice) {
                    is StagePartnerRules.Choice.Start ->
                        if (choice.partner == RehearsalPartner.HECTOR) onOpenPartnerStage(r.id, stage, choice.partner, choice.hardMode) else onOpenStage(r.id, stage)
                    // Hector without Pro: the existing Pro screen, never a refusal after the call has started.
                    StagePartnerRules.Choice.Paywall -> onOpenPaywall()
                }
            },
        )
    }
    if (confirming) DsConfirmDialog(
        "Delete this rehearsal?", "Its plan and run notes are removed. You can not undo this.", "Delete",
        onConfirm = { confirming = false; scope.launch { if (controller.delete(r.id)) onDeleted() } }, onDismiss = { confirming = false }, destructive = true,
    )
}

// ---------------------------------------------------------------- how did it go

/** Four full-width taps. "Moved" opens a date picker; the other way out is closing the rehearsal. Nothing is typed. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HowDidItGo(
    r: Rehearsal, busy: Boolean, error: com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalError?, controller: RehearsalController,
    onBack: () -> Unit, onDone: () -> Unit, onMoved: () -> Unit,
) {
    val ds = LocalAlphonsoTokens.current
    val scope = rememberCoroutineScope()
    var moving by rememberSaveable { mutableStateOf(false) }
    val today = remember { LocalDate.now() }
    val picker = rememberDatePickerState(selectableDates = fromDay(today.plusDays(1)))
    val newDay = picker.selectedDay()
    BackHandler(enabled = moving) { moving = false }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        DsBackBar("Plan", { if (moving) moving = false else onBack() })
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            Text(RehearsalCopy.FOLLOW_UP_TITLE, style = HeadlineType, color = ds.ink, modifier = Modifier.semantics { heading() })
            Text("${RehearsalCopy.dateLabel(today.toString())} · ${r.kind.label}", style = FootnoteType, color = ds.inkSoft)
            if (moving) {
                Text(RehearsalCopy.MOVE_PROMPT, style = TitleType, color = ds.ink)
                Text(RehearsalCopy.MOVE_NOTE, style = FootnoteType, color = ds.inkSoft)
                DatePicker(picker, showModeToggle = false, title = null, headline = null)
                AlphonsoPrimaryButton(RehearsalCopy.moveButton(newDay), { newDay?.let { d -> scope.launch { if (controller.outcome(r.id, OutcomeChoice.MOVED, d)) onMoved() } } }, enabled = newDay != null && RehearsalRules.isFutureDay(newDay, today), busy = busy)
                AlphonsoSecondaryButton(RehearsalCopy.CLOSE_BUTTON, { scope.launch { if (controller.close(r.id)) onDone() } }, enabled = !busy)
            } else {
                Text("How did your ${r.kind.short} go?", style = TitleType, color = ds.ink)
                Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2), verticalAlignment = Alignment.CenterVertically) {
                    DsPill(RehearsalCopy.AI_LABEL, DsPillTone.INFO)
                    Text("One tap is enough. Alphonso (AI) will remember it.", style = FootnoteType, color = ds.inkSoft)
                }
                OutcomeChoice.entries.forEach { choice ->
                    Column(
                        Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch).clip(RoundedCornerShape(AlphonsoTokens.Radius.control)).background(ds.card)
                            .border(2.dp, ds.line, RoundedCornerShape(AlphonsoTokens.Radius.control))
                            .clickable(enabled = !busy, role = Role.Button) {
                                if (choice == OutcomeChoice.MOVED) moving = true else scope.launch { if (controller.outcome(r.id, choice)) onDone() }
                            }.padding(AlphonsoTokens.Space.s4),
                    ) {
                        Text(RehearsalCopy.outcomeRowTitle(choice), style = HeadlineType, color = ds.ink)
                        RehearsalCopy.outcomeRowDetail(choice)?.let { Text(it, style = CaptionType, color = ds.inkSoft) }
                    }
                }
            }
            error?.let { Text(RehearsalCopy.errorText(it), style = FootnoteType, color = ds.wrongInk) }
            Text(RehearsalCopy.OUTCOME_FOOTER, style = CaptionType, color = ds.inkSoft, modifier = Modifier.padding(bottom = AlphonsoTokens.Space.s6))
        }
    }
}

// ---------------------------------------------------------------- the Pro sheet

/** After the free rehearsal, for a learner who is not Pro: what they did, what stays free, and two equal ways out. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RehearsalPaywallSheet(latest: RehearsalSummary?, onSeePro: () -> Unit, onNotNow: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    ModalBottomSheet(
        onDismissRequest = onNotNow, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
    ) {
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s6), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            Text(RehearsalCopy.PAYWALL_TITLE, style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
            Text(RehearsalCopy.PAYWALL_SUBTITLE, style = HeadlineType, color = ds.ink)
            Text(RehearsalCopy.paywallBody(latest), style = FootnoteType, color = ds.inkSoft)
            Text("• ${RehearsalCopy.PAYWALL_STAYS_1}", style = FootnoteType, color = ds.ink)
            Text("• ${RehearsalCopy.PAYWALL_STAYS_2}", style = FootnoteType, color = ds.ink)
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                AlphonsoPrimaryButton("See Pro", onSeePro, Modifier.weight(1f))
                AlphonsoSecondaryButton("Not now", onNotNow, Modifier.weight(1f))
            }
            Text(RehearsalCopy.PAYWALL_PRICE_NOTE, style = CaptionType, color = ds.inkSoft)
        }
    }
}

// ---------------------------------------------------------------- the list (several at once)

/**
 * "Your rehearsals": a card per active rehearsal in the server's order (nearest first, never re-sorted here), the Add row, and
 * Past. A learner whose Pro ended sees the same cards and a banner; the Add row then opens the limit sheet.
 */
@Composable
fun RehearsalList(
    state: RehearsalState, pro: ProState, onBack: () -> Unit, onOpen: (String) -> Unit, onAdd: () -> Unit,
    onHowDidItGo: (String) -> Unit, onOpenPaywall: () -> Unit,
    /** The journey's open steps (empty unless the journeys switch is on): their own section, never counted below. */
    journeyRows: List<ActiveRehearsal> = emptyList(), onOpenJourneyRow: (String) -> Unit = {}, onOpenJourney: (stepKey: String?) -> Unit = {},
) {
    val ds = LocalAlphonsoTokens.current
    val today = remember { LocalDate.now() }
    val lapsed = state.proLapsed(pro)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        DsBackBar("Learn", onBack)
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                Text(RehearsalCopy.LIST_TITLE, style = HeadlineType, color = ds.ink, modifier = Modifier.semantics { heading() })
                DsPill(RehearsalCopy.AI_LABEL, DsPillTone.INFO)
            }
            // A Pro learner sees how many of the cap are going; a free learner has no counter.
            if (pro == ProState.PRO) Text(RehearsalCopy.counterLine(state.actives.size, state.maxActivePro), style = FootnoteType, color = ds.inkSoft)
            if (lapsed) DsCard(padding = AlphonsoTokens.Space.s3, spacing = AlphonsoTokens.Space.s2) {
                Text(RehearsalCopy.LAPSE_BANNER, style = FootnoteType, color = ds.ink)
                AlphonsoSecondaryButton(RehearsalCopy.LAPSE_BUTTON, onOpenPaywall, fullWidth = false)
            }
            // Stable keys are the rehearsal ids, so a card keeps its place as the list changes.
            state.actives.forEach { entry -> androidx.compose.runtime.key(entry.rehearsal.id) { RehearsalCard(entry, today, lapsed, onOpen, onHowDidItGo) } }
            com.obsidianmedia.learnwithalphonso.ui.journey.JourneyRowsSection(
                com.obsidianmedia.learnwithalphonso.core.journey.JourneyListSection.rows(journeyRows), onOpen = onOpenJourneyRow, onSeeAll = { onOpenJourney(null) },
            )
            val atCap = pro == ProState.PRO && state.actives.size >= state.maxActivePro
            Row(
                Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch).clip(RoundedCornerShape(AlphonsoTokens.Radius.control))
                    .border(2.dp, ds.line, RoundedCornerShape(AlphonsoTokens.Radius.control)).clickable(role = Role.Button, onClick = onAdd).padding(AlphonsoTokens.Space.s3),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2),
            ) {
                Text(RehearsalCopy.ADD_ROW, style = HeadlineType, color = ds.actionText, modifier = Modifier.weight(1f))
                if (atCap) Text(RehearsalCopy.addRowAtCap(state.actives.size, state.maxActivePro), style = CaptionType, color = ds.inkSoft)
            }
            if (state.history.isNotEmpty()) {
                Text(RehearsalCopy.PAST_TITLE, style = TitleType, color = ds.ink, modifier = Modifier.padding(top = AlphonsoTokens.Space.s2).semantics { heading() })
                // The most recent few; each with its outcome chip. Past rehearsals stay readable and never count towards the cap.
                state.history.take(PAST_SHOWN).forEach { item ->
                    Row(Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                        Column(Modifier.weight(1f)) {
                            Text(item.kind.label, style = BodyType, color = ds.ink)
                            RehearsalCopy.dateLabel(item.eventDate)?.let { Text(it, style = CaptionType, color = ds.inkSoft) }
                        }
                        DsPill(RehearsalCopy.pastChip(item), DsPillTone.NEUTRAL)
                    }
                }
            }
            Text(RehearsalCopy.PLAN_FOOTER, style = CaptionType, color = ds.inkSoft, modifier = Modifier.padding(bottom = AlphonsoTokens.Space.s6))
        }
    }
}

/** How many Past items the list shows. */
private const val PAST_SHOWN = 5

/** One active rehearsal: the whole card opens its plan; an overdue one also offers "How did it go?" (a separate button, never nested). */
@Composable
private fun RehearsalCard(entry: ActiveRehearsal, today: LocalDate, lapsed: Boolean, onOpen: (String) -> Unit, onHowDidItGo: (String) -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val r = entry.rehearsal
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
    Column(Modifier.fillMaxWidth().clip(shape).background(ds.card).border(2.dp, ds.line, shape)) {
        Column(
            Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = { onOpen(r.id) })
                .semantics(mergeDescendants = true) { contentDescription = RehearsalCopy.cardSpoken(entry, today) }
                .padding(AlphonsoTokens.Space.s3),
            verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                Text(r.kind.label, style = HeadlineType, color = ds.ink, modifier = Modifier.weight(1f))
                if (lapsed) DsPill(RehearsalCopy.ACTIVE_TAG, DsPillTone.GOOD)
            }
            Text(RehearsalCopy.cardWhen(r.eventDate, today), style = FootnoteType, color = ds.inkSoft)
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1), verticalAlignment = Alignment.CenterVertically) {
                Stage.entries.forEach { st -> Box(Modifier.size(10.dp).clip(CircleShape).background(if (entry.isDone(st)) ds.right else ds.line)) }
                Text("${entry.doneCount()} of 3", style = CaptionType, color = ds.inkSoft, modifier = Modifier.padding(start = AlphonsoTokens.Space.s1))
            }
            entry.next?.let { Text(RehearsalCopy.nextButton(it), style = CaptionType, color = ds.inkSoft) }
            Text("${RehearsalCopy.withLine(r)} · ${RehearsalCopy.partnerLine(entry)}", style = CaptionType, color = ds.inkSoft)
        }
        if (RehearsalCopy.isOverdue(r.eventDate, today)) {
            Box(Modifier.padding(start = AlphonsoTokens.Space.s3, end = AlphonsoTokens.Space.s3, bottom = AlphonsoTokens.Space.s3)) {
                com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton(RehearsalCopy.FOLLOW_UP_TITLE, { onHowDidItGo(r.id) }, primary = true, description = RehearsalCopy.followUpLabel(entry, today))
            }
        }
    }
}

/**
 * Adding one more is not possible for a learner who is not Pro (their free rehearsal is used, or their Pro ended with one going):
 * what they have stays theirs, a second needs Pro. Free learners never see the cap sheet.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RehearsalLimitSheet(onSeePro: () -> Unit, onNotNow: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    ModalBottomSheet(
        onDismissRequest = onNotNow, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
    ) {
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s6), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            Text(RehearsalCopy.LIMIT_TITLE, style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
            Text(RehearsalCopy.LIMIT_SUBTITLE, style = HeadlineType, color = ds.ink)
            Text(RehearsalCopy.LIMIT_BODY, style = FootnoteType, color = ds.inkSoft)
            Text("• ${RehearsalCopy.LIMIT_BULLET_1}", style = FootnoteType, color = ds.ink)
            Text("• ${RehearsalCopy.LIMIT_BULLET_2}", style = FootnoteType, color = ds.ink)
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                AlphonsoPrimaryButton("See Pro", onSeePro, Modifier.weight(1f))
                AlphonsoSecondaryButton("Not now", onNotNow, Modifier.weight(1f))
            }
            Text(RehearsalCopy.PAYWALL_PRICE_NOTE, style = CaptionType, color = ds.inkSoft)
        }
    }
}

/** A Pro learner at the cap: finish one (or close one whose event has passed) to make room. A single button. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RehearsalCapSheet(max: Int, onDismiss: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    ModalBottomSheet(
        onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
    ) {
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s6), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            Text(RehearsalCopy.capTitle(max), style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
            Text(RehearsalCopy.CAP_BODY, style = FootnoteType, color = ds.inkSoft)
            AlphonsoPrimaryButton(RehearsalCopy.GOT_IT, onDismiss)
        }
    }
}

/** Whether a tap on the Learn entry opens the Pro sheet (the one place the rule lives for the screens). */
fun entryOpensPaywall(state: RehearsalState?, pro: ProState): Boolean = state != null && RehearsalEntry.decide(state, pro) == RehearsalEntry.PAYWALL

/** The event day: the 2-minute warm-up takes Learn's hero for that day only. */
@Composable
fun RehearsalHeroCard(item: com.obsidianmedia.learnwithalphonso.core.rehearsal.PinnedItem, onStart: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    DsHeroCard(Modifier.padding(vertical = AlphonsoTokens.Space.s1)) {
        Text(RehearsalCopy.heroOverline(item.kindOrNull).uppercase(), style = OverlineType, color = ds.onHeroKick)
        Text(RehearsalCopy.HERO_TITLE, style = TitleType, color = ds.onHero, modifier = Modifier.semantics { heading() })
        Text(RehearsalCopy.HERO_LINE, style = FootnoteType, color = ds.onHeroSoft)
        com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton(RehearsalCopy.HERO_BUTTON, onStart, primary = true)
    }
}

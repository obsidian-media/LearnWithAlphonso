package com.obsidianmedia.learnwithalphonso.ui.rehearsal

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.viewmodel.compose.viewModel
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.net.AiConversationClient
import com.obsidianmedia.learnwithalphonso.core.net.ProgressSyncClient
import com.obsidianmedia.learnwithalphonso.core.rehearsal.CallSource
import com.obsidianmedia.learnwithalphonso.core.rehearsal.EventKind
import com.obsidianmedia.learnwithalphonso.core.rehearsal.REHEARSAL_FINISH_MIN_REPLIES
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalChatRefusal
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalCopy
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalPartner
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalOpeners
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalSpeaking
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage
import com.obsidianmedia.learnwithalphonso.core.rehearsal.StagePartnerRules
import com.obsidianmedia.learnwithalphonso.core.logic.RecorderPort
import com.obsidianmedia.learnwithalphonso.core.voice.VoiceCharacter
import com.obsidianmedia.learnwithalphonso.ui.ai.AiConsentGate
import com.obsidianmedia.learnwithalphonso.ui.ai.AiReportStatusHost
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsPill
import com.obsidianmedia.learnwithalphonso.ui.components.DsPillTone
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.practice.BaseConversationViewModel
import com.obsidianmedia.learnwithalphonso.ui.practice.CallRecapController
import com.obsidianmedia.learnwithalphonso.ui.practice.OpenerSpeechCache
import com.obsidianmedia.learnwithalphonso.ui.practice.RehearsalTranscript
import com.obsidianmedia.learnwithalphonso.ui.practice.call.CallHeader
import com.obsidianmedia.learnwithalphonso.ui.practice.call.PracticeCallScreen
import com.obsidianmedia.learnwithalphonso.ui.practice.call.alphonsoKit
import com.obsidianmedia.learnwithalphonso.ui.practice.call.hectorKit
import com.obsidianmedia.learnwithalphonso.ui.practice.call.systemMotionReduced
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * One stage of a rehearsal as a live call. The opener is ours (RehearsalOpeners); every reply is asked of the server with
 * only the rehearsal id and stage: it builds the prompt from the stored brief and the memory of earlier runs, so the
 * app holds and sends no prompt text.
 */
class RehearsalConversationViewModel(
    private val rehearsalId: String,
    private val stage: Stage,
    recorder: RecorderPort, requestMic: suspend () -> Boolean, ai: AiConversationClient, progress: ProgressSyncClient,
    player: com.obsidianmedia.learnwithalphonso.ui.practice.ReplyPlayer,
    course: Course = Course.ENGLISH,
    alphonsoVoice: (String) -> String? = { null },
    openerCache: OpenerSpeechCache = OpenerSpeechCache.shared,
    /** Who plays the other person (Hector is Pro) and hard mode: the same two values go with EVERY turn of this call. */
    private val partner: RehearsalPartner = RehearsalPartner.ALPHONSO,
    private val hardMode: Boolean = false,
) : BaseConversationViewModel(recorder, requestMic, ai, progress, player, RehearsalOpeners.opener(course.code, stage), course, alphonsoVoice, openerCache) {
    override fun systemPrompt(): String = ""
    override val callSource: CallSource get() = CallSource.Rehearsal(rehearsalId, stage, partner, hardMode)
    /** A Hector call speaks in Hector's voice (/api/tts character "hector"); the voice id the screen passes is his own choice. */
    override val speechCharacter: VoiceCharacter? get() = if (partner == RehearsalPartner.HECTOR) VoiceCharacter.Hector else null

    private val _proRequired = MutableStateFlow(false)
    /** The server refused the first turn of a Hector or hard-mode call for want of Pro (402 pro_required): the screen opens the Pro screen. */
    val proRequired: StateFlow<Boolean> = _proRequired.asStateFlow()
    fun proRequiredHandled() { _proRequired.value = false }

    override fun chatErrorMessage(e: Throwable): String {
        if (RehearsalChatRefusal.of(e) == RehearsalChatRefusal.PRO_REQUIRED) _proRequired.value = true
        return RehearsalChatRefusal.message(e)
    }
}

/** The stage call, then its debrief in place of a stars result. */
@Composable
fun RehearsalCallScreen(
    container: AppContainer, id: String, stageWire: String, onBack: () -> Unit,
    onOpenStage: (String, Stage, RehearsalPartner, Boolean) -> Unit, onOpenMemory: () -> Unit = {},
    /** Who plays the partner (Hector is Pro) and hard mode, from the stage's partner sheet. */
    partner: RehearsalPartner = RehearsalPartner.ALPHONSO, hardMode: Boolean = false,
    onOpenPaywall: () -> Unit = {},
) {
    val stage = Stage.fromWire(stageWire) ?: run { onBack(); return }
    val course = remember { container.activeCourse.course.value }
    val host: RehearsalViewModel = viewModel(key = "rehearsal-${course.code}") { RehearsalViewModel(container.rehearsalClient, course.code) { container.journeysEnabledOrNull() } }
    val c = host.controller
    val ui by c.ui.collectAsState()
    // Pro as the store knows it: unknown never locks Hector (the run's start asks the server once).
    val entitlement by container.entitlements.state.collectAsState()
    val proNow = com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.of(entitlement.known, entitlement.isPro)
    LaunchedEffect(Unit) { c.load() }
    val ds = LocalAlphonsoTokens.current
    // The call is for ONE rehearsal: its progress, runs and next stage, whichever place it has in the list.
    // A journey step's own row is found by its id too (the controller asked with ?v=4 only because the journeys switch is on).
    val state = ui.stateFor(id)
    val rehearsal = state?.active?.takeIf { it.id == id }
    if (rehearsal == null) {
        Column(Modifier.fillMaxSize().background(ds.surface).padding(AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            if (ui.loading || (state == null && ui.error == null)) Text("Loading…", style = BodyType, color = ds.inkSoft)
            else {
                Text(RehearsalCopy.errorText(ui.error ?: com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalError.NOT_FOUND), style = BodyType, color = ds.wrongInk)
                AlphonsoSecondaryButton("Back to Rehearsals", onBack)
            }
        }
        return
    }
    val playback = remember { container.newPlayback() }
    val journeyDefaultVoice = rehearsal.journey?.defaultVoice
    val vm: RehearsalConversationViewModel = viewModel(key = "rehearsal-call-${course.code}-$id-${stage.wire}-${partner.wire}-$hardMode") {
        RehearsalConversationViewModel(
            id, stage, container.newRecorder(), { container.micPermission.request() }, container.aiClient, container.progressClient, { playback.play(it) }, course,
            // The voice chosen in Settings > Voices for the partner of this call: Hector's own for a Hector rehearsal.
            // On a journey step the journey may ask for a voice (Alphonso only): the learner's own choice still wins, then the journey's, then the default.
            alphonsoVoice = { cc ->
                val character = if (partner == RehearsalPartner.HECTOR) VoiceCharacter.Hector else VoiceCharacter.Alphonso
                com.obsidianmedia.learnwithalphonso.core.journey.JourneyVoice.of(container.voicePrefs.load(), character, cc, journeyDefaultVoice)
            },
            partner = partner, hardMode = hardMode,
        )
    }
    val proRequired by vm.proRequired.collectAsState()
    // A 402 pro_required on the first turn (Pro lapsed, or unknown at the sheet): the existing Pro screen, once.
    LaunchedEffect(proRequired) { if (proRequired) { vm.proRequiredHandled(); onOpenPaywall() } }
    // Runs of this stage before this call (kept by the controller per call, so a rotation keeps it): a new one after it is what the debrief shows.
    val runsBefore = c.runsBefore(vm.callId, stage, id)
    val callState by vm.state.collectAsState()
    val scope = rememberCoroutineScope()
    val result by vm.result.collectAsState()
    val endCall: () -> Unit = { scope.launch { if (vm.finishPractice() == null) onBack() } }
    BackHandler(enabled = result == null, onBack = endCall)
    if (result != null) {
        val recapUi by vm.recap.ui.collectAsState()
        var choosing by remember { mutableStateOf<Stage?>(null) }
        // The run is written when the recap lands; read the state again once it is over (done, empty or failed).
        LaunchedEffect(recapUi.status) { if (recapUi.status != CallRecapController.Status.PENDING) c.load() }
        RehearsalDebrief(
            rehearsal.kind, stage, state, runsBefore, vm.elapsedSeconds, callState.turns.count { it.role == "user" },
            pending = recapUi.status == CallRecapController.Status.PENDING, fixCount = recapUi.recap?.reviewCount ?: 0,
            rehearsalSpeaking = recapUi.rehearsalSpeaking, courseCode = course.code,
            // Each stage start asks who to practise with (pick 5B), the next stage and a repeat included: nothing is carried over.
            onNext = { s -> choosing = s }, onAgain = { choosing = stage }, onDone = onBack,
        )
        choosing?.let { next ->
            StagePartnerSheet(
                next, state?.hectorAvailable, proNow.maybePro, onDismiss = { choosing = null },
                onChoose = { choice ->
                    choosing = null
                    when (choice) {
                        is StagePartnerRules.Choice.Start -> onOpenStage(id, next, choice.partner, choice.hardMode)
                        StagePartnerRules.Choice.Paywall -> onOpenPaywall()
                    }
                },
            )
        }
        return
    }
    val context = LocalContext.current
    AiConsentGate(container, onDecline = onBack) {
        LaunchedEffect(Unit) { vm.speakOpener() }
        DisposableEffect(Unit) { onDispose { vm.onLeave() } }
        PracticeCallScreen(
            // Hector brings his own art and name; the header's AI label stays for either partner.
            kit = remember(partner) { if (partner == RehearsalPartner.HECTOR) hectorKit(context) else alphonsoKit(context) }, title = RehearsalCopy.callTitle(rehearsal.kind), scenarioId = "rehearsal", course = course,
            header = CallHeader(RehearsalCopy.callTitle(rehearsal.kind), RehearsalCopy.callSubline(stage, partner, hardMode), stage.number),
            vm = vm, playback = playback, reducedMotion = systemMotionReduced(context), onEnd = endCall,
            statusHost = { AiReportStatusHost(container.aiReports) },
            transcript = { RehearsalTranscript(container, vm, course.code) },
        )
    }
}

/**
 * After a run: no stars and no score. What went well, what to try next time (from the run the server wrote for this
 * stage), how many items went to Fix before it sticks (only when the recap says so), and the next step.
 */
@Composable
fun RehearsalDebrief(
    kind: EventKind, stage: Stage, state: com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState?, runsBefore: Int,
    seconds: Int, turns: Int, pending: Boolean, fixCount: Int, onNext: (Stage) -> Unit, onAgain: () -> Unit, onDone: () -> Unit,
    rehearsalSpeaking: RehearsalSpeaking? = null, courseCode: String = "en",
) {
    val ds = LocalAlphonsoTokens.current
    val counted = state != null && state.runs.count { it.stage == stage.wire } > runsBefore
    val run = if (counted) state?.latestRun(stage) else null
    val next = state?.next ?: stage
    Column(Modifier.fillMaxSize().background(ds.surface).verticalScroll(rememberScrollState()).padding(AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
            Text(RehearsalCopy.debriefStageLine(stage).uppercase(), style = OverlineType, color = ds.inkSoft)
            DsPill(RehearsalCopy.AI_LABEL, DsPillTone.INFO)
        }
        when {
            run != null -> {
                Text(RehearsalCopy.debriefHeadline(kind, stage), style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
                Text(RehearsalCopy.debriefStats(seconds, turns), style = FootnoteType, color = ds.inkSoft)
                HowYouSpokeCard(rehearsalSpeaking, courseCode)
                if (run.wentWell.isNotEmpty()) DebriefList("What went well", run.wentWell)
                if (run.corrections.isNotEmpty()) DebriefList("Try again next time", run.corrections.take(2))
                RehearsalCopy.fixLine(fixCount)?.let { DsCard(padding = AlphonsoTokens.Space.s3, fill = ds.heartTint) { Text(it, style = HeadlineType, color = ds.heartText) } }
            }
            pending -> Text("Alphonso is writing up this run…", style = BodyType, color = ds.inkSoft)
            else -> {
                Text("That one was too short to count", style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
                Text("A run counts after about $REHEARSAL_FINISH_MIN_REPLIES replies from you. Nothing was scored.", style = FootnoteType, color = ds.inkSoft)
            }
        }
        if (run != null) AlphonsoPrimaryButton(RehearsalCopy.nextButton(next), { onNext(next) }, modifier = Modifier.padding(top = AlphonsoTokens.Space.s2))
        if (run != null) AlphonsoSecondaryButton("Run this stage again", onAgain) else AlphonsoPrimaryButton("Run this stage again", onAgain, enabled = !pending)
        AlphonsoSecondaryButton("Done", onDone)
        Text(RehearsalCopy.DEBRIEF_FOOTER, style = CaptionType, color = ds.inkSoft)
    }
}

@Composable
private fun DebriefList(title: String, items: List<String>) {
    val ds = LocalAlphonsoTokens.current
    DsCard(padding = AlphonsoTokens.Space.s3) {
        Text(title, style = HeadlineType, color = ds.ink, modifier = Modifier.semantics { heading() })
        items.forEach { Text("• $it", style = BodyType, color = ds.ink, modifier = Modifier.fillMaxWidth()) }
    }
}

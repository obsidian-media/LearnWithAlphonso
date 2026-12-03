package com.obsidianmedia.learnwithalphonso.ui.lesson

import com.obsidianmedia.learnwithalphonso.core.logic.TalkInput
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.content.Question
import com.obsidianmedia.learnwithalphonso.core.logic.AiConsentCopy
import com.obsidianmedia.learnwithalphonso.core.logic.AiConsentStatus
import com.obsidianmedia.learnwithalphonso.core.logic.ConversationTurnEngine
import com.obsidianmedia.learnwithalphonso.core.logic.RecorderPort
import com.obsidianmedia.learnwithalphonso.core.logic.SpokenAnswer
import com.obsidianmedia.learnwithalphonso.core.logic.TurnEvent
import com.obsidianmedia.learnwithalphonso.core.logic.TurnPhase
import com.obsidianmedia.learnwithalphonso.core.net.AiConversationClient
import com.obsidianmedia.learnwithalphonso.audio.HoldToTalkButton
import com.obsidianmedia.learnwithalphonso.ui.ai.AiConsentDialog
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSectionHeader
import com.obsidianmedia.learnwithalphonso.ui.components.AskingAlphonso
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.dsTextFieldColors
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SpeakUiState(val heard: String? = null, val error: String? = null, val micUnavailable: Boolean = false)

/**
 * Port of SpeakQuestionCard.swift's capture path. A transcript becomes the
 * picked answer only when it normalises to something; silence is "didn't
 * catch that", never a wrong answer (Plan 3 Review Focus 2).
 */
class SpeakQuestionViewModel(
    private val recorder: RecorderPort,
    requestMic: suspend () -> Boolean,
    private val ai: AiConversationClient,
    private val course: Course,
    private val onPick: (String?) -> Unit,
    handsFreePrefs: android.content.SharedPreferences? = null,
) : ViewModel() {
    val engine = ConversationTurnEngine(recorder, requestMic, { audio, timing -> ai.transcribe(audio, "audio/m4a", course.code, timing) }, viewModelScope)
    /** Hands-free on the one-shot exercises: the one shared setting (see OneShotHandsFree). */
    val handsFree = com.obsidianmedia.learnwithalphonso.ui.practice.OneShotHandsFree(
        viewModelScope, engine, { try { recorder.levelDBFS() } catch (e: Exception) { null } }, handsFreePrefs, press = { pressBegan() },
    )
    private val _state = MutableStateFlow(SpeakUiState())
    val state: StateFlow<SpeakUiState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            engine.events.collect { event ->
                // Before the screen's own state moves: noise pauses hands-free, a refused mic or a failure pauses it.
                handsFree.onTurnEvent(event)
                when (event) {
                    is TurnEvent.Transcribed -> {
                        val text = event.text.trim()
                        if (SpokenAnswer.normalise(text).isEmpty()) _state.update { it.copy(error = "Didn't catch that. Try again.") }
                        else { _state.update { it.copy(heard = text, error = null) }; onPick(text) }
                    }
                    TurnEvent.Empty, TurnEvent.TooShort -> _state.update { it.copy(error = "Didn't catch that. Try again, or type the phrase.") }
                    TurnEvent.MicDenied -> _state.update { it.copy(micUnavailable = true, error = "Microphone access is off. Turn it on in Settings > Apps > Learn with Alphonso > Permissions, or type the phrase.") }
                    is TurnEvent.Failed -> _state.update { it.copy(error = if (event.consentRequired) null else "Couldn't check that just now. Try again.") }
                }
            }
        }
    }

    fun pressBegan() { _state.update { it.copy(error = null) }; engine.pressBegan() }
    fun pressEnded() = engine.pressEnded()
    override fun onCleared() { handsFree.tearDown(); engine.tearDown() }
}

@Composable
fun SpeakQuestionCard(container: AppContainer, question: Question.Speak, course: Course, checked: Boolean, isCorrect: Boolean, picked: String?, onPick: (String?) -> Unit, inStage: Boolean = false) {
    val ds = LocalAlphonsoTokens.current
    val context = LocalContext.current
    val isConnected by container.connectivity.isConnected.collectAsState()
    val vm: SpeakQuestionViewModel = viewModel(key = "speak-${question.id}") {
        SpeakQuestionViewModel(container.newRecorder(), { container.micPermission.request() }, container.aiClient, course, onPick, container.prefs)
    }
    val state by vm.state.collectAsState()
    val phase by vm.engine.phase.collectAsState()
    // Cancel, not tearDown: the view model outlives a rotation and the next press must still work.
    DisposableEffect(Unit) { onDispose { vm.engine.cancel() } }
    // Voice is AI: without the account's consent the learner types instead, and is offered the sheet. Never a wall.
    val consent by container.aiConsent.state.collectAsState()
    val hasAiConsent = container.aiConsent.statusOf(consent) == AiConsentStatus.GRANTED
    val consentStatus = container.aiConsent.statusOf(consent)
    var showConsent by rememberSaveable { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val canCapture = isConnected && !state.micUnavailable && hasAiConsent
    // Hands-free listens while the phrase waits for an answer and is not being said to the learner. Check stays theirs.
    var hearing by remember { mutableStateOf(false) }
    var hearJob by remember { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    DisposableEffect(Unit) { onDispose { hearJob?.cancel() } }
    val handsFreeListening = canCapture && !checked && state.heard == null && (picked ?: "").isBlank() && !hearing
    LaunchedEffect(hearing) { vm.handsFree.modelPreparing.value = hearing }
    val hear: () -> Unit = {
        Speech.get(context).speak(question.answer, course)
        // The device voice reports no end; give the phrase its time before the mic may open again.
        // A second tap restarts the time, and leaving the screen cancels it, so it never clears early or late.
        hearJob?.cancel()
        hearJob = scope.launch { hearing = true; kotlinx.coroutines.delay(2500); hearing = false }
    }
    if (canCapture) com.obsidianmedia.learnwithalphonso.ui.practice.OneShotHandsFreeEffects(vm.handsFree, vm.engine, handsFreeListening)

    Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        if (inStage) {
            // In the lesson's room (round 6): Alphonso's bubble asks, the verdict sheet explains.
            LessonSpeakPhraseCard(question.answer) { hear() }
        } else {
            AlphonsoSectionHeader("Speaking")
            AskingAlphonso(question.prompt, hasMedia = true)
            DsCard(spacing = AlphonsoTokens.Space.s1) {
                Text("YOUR PHRASE", style = CaptionType, color = ds.inkSoft)
                Text(question.answer, style = TitleType, color = ds.ink)
                AlphonsoSecondaryButton("🔊  Hear it first", onClick = { hear() }, fullWidth = false)
            }
        }
        if (canCapture) {
            val hint = when (phase) {
                TurnPhase.RECORDING, TurnPhase.REQUESTING_MIC -> TalkInput.RECORDING_LINE
                TurnPhase.TRANSCRIBING -> "Checking what you said..."
                TurnPhase.IDLE -> TalkInput.IDLE_LINE
            }
            HoldToTalkButton(
                phase = phase, busyLabel = if (phase == TurnPhase.TRANSCRIBING) "Checking what you said..." else null,
                tint = ds.choice, hint = hint, accessibilityLabel = "Hold to say the phrase", enabled = !checked,
                onPressBegan = vm::pressBegan, onPressEnded = vm::pressEnded,
            )
            com.obsidianmedia.learnwithalphonso.ui.practice.OneShotHandsFreeBar(vm.handsFree, "Alphonso", handsFreeListening)
            state.heard?.let {
                DsCard(fill = ds.sunk, spacing = AlphonsoTokens.Space.s1) {
                    Text("WE HEARD", style = CaptionType, color = ds.inkSoft)
                    Text(it, style = BodyType, color = ds.ink)
                }
            }
        } else {
            Text(
                // Only the account saying no reads "AI is turned off"; a setting still loading or unreadable must not claim it.
                when {
                    state.micUnavailable || !isConnected -> AiConsentCopy.speakFallback(micUnavailable = state.micUnavailable, isConnected = isConnected, hasAiConsent = false)
                    consentStatus == AiConsentStatus.LOADING -> AiConsentCopy.checkingSetting
                    consentStatus == AiConsentStatus.UNAVAILABLE -> AiConsentCopy.checkFailedTitle
                    else -> AiConsentCopy.speakFallback(micUnavailable = false, isConnected = true, hasAiConsent = false)
                },
                style = FootnoteType, color = ds.inkSoft,
            )
            if (isConnected && !state.micUnavailable) {
                when (consentStatus) {
                    AiConsentStatus.DENIED -> AlphonsoSecondaryButton(AiConsentCopy.useVoiceInstead, onClick = { showConsent = true }, fullWidth = false)
                    AiConsentStatus.UNAVAILABLE -> AlphonsoSecondaryButton(AiConsentCopy.retry, onClick = { scope.launch { container.aiConsent.refresh() } }, fullWidth = false)
                    else -> Unit
                }
            }
            if (inStage) LessonTextField(picked ?: "", { onPick(it) }, "Type the phrase", enabled = !checked)
            else AnswerField(picked ?: "", onPick, "Type the phrase", enabled = !checked)
        }
        // A consent refusal has no line of its own: the typing fallback already says why voice is off, and a line left
        // over from before would outlive the learner opting back in.
        state.error?.let { Text(it, style = FootnoteType, color = ds.wrong) }
        if (showConsent) AiConsentDialog(container.aiConsent, onNotNow = { showConsent = false }, onAllowed = { showConsent = false })
        if (checked && !inStage) Explanation(container, isCorrect, question.explanation, course, question)
    }
}

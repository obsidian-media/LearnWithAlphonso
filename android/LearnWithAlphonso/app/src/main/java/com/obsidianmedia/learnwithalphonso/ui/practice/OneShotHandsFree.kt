package com.obsidianmedia.learnwithalphonso.ui.practice

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.SystemClock
import android.view.WindowManager
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.obsidianmedia.learnwithalphonso.core.logic.ConversationTurnEngine
import com.obsidianmedia.learnwithalphonso.core.logic.HandsFreeCopy
import com.obsidianmedia.learnwithalphonso.core.logic.HandsFreeInterruption
import com.obsidianmedia.learnwithalphonso.core.logic.HandsFreeLoop
import com.obsidianmedia.learnwithalphonso.core.logic.OneShotHandsFreeCopy
import com.obsidianmedia.learnwithalphonso.core.logic.OneShotHandsFreePreference
import com.obsidianmedia.learnwithalphonso.core.logic.OneShotHandsFreeRule
import com.obsidianmedia.learnwithalphonso.core.logic.TurnEvent
import com.obsidianmedia.learnwithalphonso.core.logic.TurnPhase
import com.obsidianmedia.learnwithalphonso.core.logic.VoicePhase
import com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialog
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialogBody
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialogTitle
import com.obsidianmedia.learnwithalphonso.ui.components.DsSwitch
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.practice.call.HandsFreeBinding
import com.obsidianmedia.learnwithalphonso.ui.practice.call.SharedPrefsHandsFreeStore
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch

/**
 * Hands-free on the one-shot exercises (Say it right, Say the picture, the lesson speaking card, the phrasebook).
 * Owner decisions 2026-12-02, verbatim: "the next word come by itself after 2 seconds"; "all one-shot screens share ONE
 * hands-free setting, shown as the switch on each screen: turning it on in one place turns it on everywhere, remembered
 * per device, with the same once-per-device safety note. Separate from calls' hands-free."
 *
 * One of these per screen's view model. It owns a [com.obsidianmedia.learnwithalphonso.core.logic.HandsFreeController]
 * (the same loop calls use, tuned for a short answer: a turn ends 1.2 s after you stop), feeds it the engine's phase, and
 * performs a press and a release through the screen's own functions. The learner's switch is one stored value
 * ([OneShotHandsFreePreference]), so every screen's switch is the same switch.
 */
class OneShotHandsFree(
    scope: CoroutineScope,
    private val engine: ConversationTurnEngine,
    private val levelDbfs: () -> Double?,
    private val prefs: SharedPreferences?,
    press: () -> Unit,
) {
    private val preference = prefs?.let { OneShotHandsFreePreference(SharedPrefsHandsFreeStore(it)) }
    val controller = HandsFreeBinding.newController(
        HandsFreeLoop.Tuning.HECTOR,
        press = press,
        release = { engine.pressEnded() },
        cancel = { HandsFreeBinding.releaseMic(engine) },
    )
    private val _on = MutableStateFlow(preference?.shouldStartOn == true)
    /** The learner's switch (the shared one-shot setting). */
    val on: StateFlow<Boolean> = _on.asStateFlow()
    /** The word is being said to the learner: the loop waits, so the mic never opens under it. */
    val modelPlaying = MutableStateFlow(false)
    /** The word was asked for and is being fetched or spoken (set by the view model, from the moment it is asked for). */
    val modelPreparing = MutableStateFlow(false)
    val status: StateFlow<HandsFreeLoop.Status> get() = controller.status

    init {
        scope.launch { controller.status.collect { if (it is HandsFreeLoop.Status.Paused) HandsFreeBinding.releaseMic(engine) } }
        scope.launch {
            combine(engine.phase, modelPlaying, modelPreparing) { phase, playingNow, preparing ->
                val playing = playingNow || preparing
                when {
                    phase == TurnPhase.REQUESTING_MIC -> VoicePhase.REQUESTING_PERMISSION
                    phase == TurnPhase.RECORDING -> VoicePhase.RECORDING
                    phase == TurnPhase.TRANSCRIBING -> VoicePhase.TRANSCRIBING
                    playing -> VoicePhase.SPEAKING
                    else -> VoicePhase.IDLE
                }
            }.distinctUntilChanged().collect { controller.phase(it) }
        }
    }

    /** True once the once-per-device safety note has been confirmed. */
    fun noteConfirmed(): Boolean = prefs?.getBoolean(HandsFreeCopy.NOTE_SEEN_KEY, false) == true

    /** The learner's own switch (the note was already confirmed, or this is the confirmation). */
    fun learnerSets(on: Boolean) {
        preference?.remember(on)
        _on.value = on
        if (!on) controller.disable()
    }

    fun confirmNote() { prefs?.edit()?.putBoolean(HandsFreeCopy.NOTE_SEEN_KEY, true)?.apply() }

    /** Listens only while the switch is on and the screen waits for an answer with the word not playing. */
    fun sync(listening: Boolean) {
        val want = OneShotHandsFreeRule.shouldListen(_on.value && noteConfirmed(), listening, modelPlaying.value || modelPreparing.value)
        if (want && !controller.isOn) controller.enable()
        else if (!want && controller.isOn) controller.disable()
    }

    /** A turn event, before the screen resets its own state: noise pauses, a refused mic or a failure pauses. */
    fun onTurnEvent(event: TurnEvent) {
        HandsFreeBinding.onTurnEvent(controller, event)
        if (event == TurnEvent.TooShort && controller.isOn) controller.turnHadNoWords()
    }

    fun levelTick() {
        val now = SystemClock.elapsedRealtime() / 1000.0
        levelDbfs()?.let { controller.level(it, now) }
        controller.tick(now)
    }

    fun tearDown() = controller.disable()
}

/** Keeps hands-free in step with the screen, and does what it needs from the platform while it is on. */
@Composable
internal fun OneShotHandsFreeEffects(
    hf: OneShotHandsFree,
    engine: ConversationTurnEngine,
    listening: Boolean,
    advanceWhen: Boolean = false,
    reduceMotion: Boolean = false,
    onAdvance: () -> Unit = {},
) {
    val on by hf.on.collectAsState()
    val status by hf.status.collectAsState()
    val enginePhase by engine.phase.collectAsState()
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val running = status != HandsFreeLoop.Status.Off
    val playing by hf.modelPlaying.collectAsState()
    val preparing by hf.modelPreparing.collectAsState()
    LaunchedEffect(on, listening, playing, preparing) { hf.sync(listening) }

    // The level, while a turn records (one reader: the recorder's peak resets on every read).
    val recording = enginePhase == TurnPhase.RECORDING
    LaunchedEffect(recording, on) {
        while (recording && on) { hf.levelTick(); delay(50) }
    }

    // The next word comes by itself two seconds after a result (Reduce Motion waits for Next).
    LaunchedEffect(advanceWhen, on, reduceMotion) {
        if (advanceWhen && on && !reduceMotion && hf.noteConfirmed()) {
            delay(OneShotHandsFreeRule.AUTO_ADVANCE_MS)
            onAdvance()
        }
    }

    // Screen-on only: the screen is kept awake while it listens, and it stops when the app leaves the foreground.
    DisposableEffect(running) {
        val window = context.findOneShotActivity()?.window
        if (running) window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose { if (running) window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }
    DisposableEffect(owner) {
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_STOP) hf.controller.disable() }
        owner.lifecycle.addObserver(observer)
        onDispose { owner.lifecycle.removeObserver(observer) }
    }
    // Another app, a call or removed earbuds takes the audio: pause.
    DisposableEffect(running) {
        if (!running) return@DisposableEffect onDispose {}
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val interrupted = { hf.controller.audioInterrupted(); HandsFreeBinding.releaseMic(engine) }
        val request = audio?.let {
            AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setOnAudioFocusChangeListener { change -> if (HandsFreeInterruption.pauses(change)) interrupted() }
                .build()
                .also { r -> it.requestAudioFocus(r) }
        }
        val noisy = object : BroadcastReceiver() {
            override fun onReceive(c: Context?, intent: Intent?) { interrupted() }
        }
        androidx.core.content.ContextCompat.registerReceiver(context, noisy, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED)
        onDispose {
            runCatching { context.unregisterReceiver(noisy) }
            if (audio != null && request != null) audio.abandonAudioFocusRequest(request)
        }
    }
}

/**
 * The switch row of a one-shot exercise: the shared switch (with the once-per-device safety note), what it is doing, a
 * Pause or Resume, and between a result and the next word how soon the next word comes.
 */
@Composable
internal fun OneShotHandsFreeBar(
    hf: OneShotHandsFree,
    partner: String,
    listening: Boolean,
    nextIn: Int? = null,
    onNextNow: (() -> Unit)? = null,
    /** Reduce Motion (or the app was in the background): no countdown, a Next button instead (phrasebook rows). */
    waitingNext: Boolean = false,
) {
    val ds = LocalAlphonsoTokens.current
    val on by hf.on.collectAsState()
    val status by hf.status.collectAsState()
    var showNote by remember { mutableStateOf(false) }
    var secondsLeft by remember(nextIn) { mutableStateOf(nextIn) }
    LaunchedEffect(nextIn) {
        secondsLeft = nextIn
        if (nextIn != null && nextIn > 1) { delay(1000); secondsLeft = nextIn - 1 }
    }
    val shown = on && hf.noteConfirmed()
    val paused = status is HandsFreeLoop.Status.Paused
    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            Modifier.fillMaxWidth().toggleable(value = shown, role = Role.Switch) { wantsOn ->
                if (!wantsOn) hf.learnerSets(false)
                else if (hf.noteConfirmed()) hf.learnerSets(true)
                else showNote = true
            },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(HandsFreeCopy.TOGGLE, style = FootnoteType, color = ds.ink, modifier = Modifier.weight(1f))
            DsSwitch(checked = shown, onChange = null)
        }
        Text(
            if (shown) (if (paused) OneShotHandsFreeCopy.SUBTITLE_PAUSED else OneShotHandsFreeCopy.SUBTITLE_ON) else OneShotHandsFreeCopy.SUBTITLE_OFF,
            style = FootnoteType, color = ds.inkSoft,
        )
        if (shown && listening) {
            OneShotHandsFreeCopy.statusLine(status)?.let { Text(it, style = FootnoteType, color = ds.choice) }
            DsCompactButton(if (paused) HandsFreeCopy.RESUME else HandsFreeCopy.PAUSE, { hf.controller.togglePause() })
        }
        if (shown && waitingNext && onNextNow != null) DsCompactButton(OneShotHandsFreeCopy.NEXT_NOW, onNextNow, primary = true)
        val left = secondsLeft
        if (shown && left != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(OneShotHandsFreeCopy.nextIn(left), style = FootnoteType, color = ds.ink)
                if (onNextNow != null) DsCompactButton(OneShotHandsFreeCopy.NEXT_NOW, onNextNow)
            }
        }
    }
    if (showNote) {
        DsDialog({ showNote = false }) {
            DsDialogTitle(HandsFreeCopy.FIRST_USE_TITLE)
            DsDialogBody(OneShotHandsFreeCopy.firstUseBody(partner))
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                DsCompactButton(HandsFreeCopy.CANCEL, { showNote = false })
                DsCompactButton(HandsFreeCopy.FIRST_USE_CONFIRM, {
                    hf.confirmNote()
                    hf.learnerSets(true)
                    showNote = false
                }, primary = true)
            }
        }
    }
}

private tailrec fun Context.findOneShotActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findOneShotActivity()
    else -> null
}

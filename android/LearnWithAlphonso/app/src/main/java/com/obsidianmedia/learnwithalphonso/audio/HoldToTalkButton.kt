package com.obsidianmedia.learnwithalphonso.audio

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.toTextStyle
import com.obsidianmedia.learnwithalphonso.core.logic.SayItRight
import com.obsidianmedia.learnwithalphonso.core.logic.TalkLatch
import com.obsidianmedia.learnwithalphonso.core.logic.TalkInput
import com.obsidianmedia.learnwithalphonso.core.logic.TurnPhase
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoColor

/**
 * The 72 dp microphone: hold to talk, or tap to start and tap to stop. Press begins a turn, release ends it; a press
 * released sooner than [SayItRight.LATCH_MS] is a tap that latches the recording on, and the next tap sends it. The
 * engine handles everything in between. `busyLabel` replaces the button while transcribing, thinking or speaking.
 *
 * Owner decision 2026-12-02 ("yes and also we should add hands free option too , no ?"): a tap alternative so nobody
 * needs a held press. TalkBack and Switch Access activate it through the click action, which toggles.
 */
@Composable
fun HoldToTalkButton(
    phase: TurnPhase,
    busyLabel: String?,
    tint: Color,
    hint: String,
    accessibilityLabel: String,
    enabled: Boolean = true,
    onPressBegan: () -> Unit,
    onPressEnded: () -> Unit,
) {
    val palette = AlphonsoColor.palette
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (busyLabel != null) {
            CircularProgressIndicator(color = tint)
            Text(busyLabel, style = MaterialTheme.typography.bodySmall, color = palette.inkSoft)
        } else {
            val recording = phase == TurnPhase.RECORDING || phase == TurnPhase.REQUESTING_MIC
            val recordingNow by rememberUpdatedState(recording)
            // A recording a tap left running stops and sends itself.
            LaunchedEffect(recording) {
                if (recording) { kotlinx.coroutines.delay(TalkInput.MAX_RECORD_MS); onPressEnded() }
            }
            Box(
                Modifier
                    .size(72.dp)
                    .clip(CircleShape)
                    .background(if (recording) palette.destructive else tint)
                    .semantics {
                        contentDescription = accessibilityLabel
                        // The usage hint rides on the state, not on the name, so the name stays what it was.
                        stateDescription = if (recording) TalkInput.STATE_RECORDING else "${TalkInput.STATE_READY}. ${TalkInput.HINT}"
                        role = Role.Button
                        if (enabled) onClick(label = if (recording) "Stop and send" else "Start talking") {
                            if (recording) onPressEnded() else onPressBegan()
                            true
                        }
                    }
                    .holdOrTapToTalk(enabled, { recordingNow }, onPressBegan, onPressEnded),
                contentAlignment = Alignment.Center,
            ) { Text("🎤", style = AlphonsoTokens.Type.title.toTextStyle()) }
            Text(hint, style = MaterialTheme.typography.bodySmall, color = palette.inkSoft)
        }
    }
}

/**
 * Hold to talk, or tap to start and tap to stop (the rule Say it right has). A press starts a turn unless one is already
 * recording; its release sends only after a real hold ([SayItRight.releaseStops]) or when it was the second tap, so a
 * quick first tap latches the recording on. A cancelled press always ends the turn.
 */
internal fun Modifier.holdOrTapToTalk(
    enabled: Boolean,
    isRecording: () -> Boolean,
    onBegan: () -> Unit,
    onEnded: () -> Unit,
): Modifier = pointerInput(enabled) {
    if (!enabled) return@pointerInput
    detectTapGestures(onPress = {
        val latch = TalkLatch()
        if (latch.press(isRecording(), System.currentTimeMillis())) onBegan()
        var ended = false
        try {
            val released = tryAwaitRelease()
            ended = latch.release(System.currentTimeMillis(), completed = released)
        } finally {
            // Cancelled with the coroutine too (the screen went): the turn ends.
            if (ended || latch.release(System.currentTimeMillis(), completed = false)) onEnded()
        }
    })
}

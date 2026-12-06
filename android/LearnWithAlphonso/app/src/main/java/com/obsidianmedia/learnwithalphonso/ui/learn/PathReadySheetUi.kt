package com.obsidianmedia.learnwithalphonso.ui.learn

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.path.LearningPath
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.launch

internal const val TAG_PATH_READY_SHEET = "path-ready-sheet"

/** What the sheet tells its host. */
internal class PathReadyActions(
    /** Runs once the sheet is really composed: the host records "seen" here, never earlier. */
    val onShown: () -> Unit,
    /** After a save landed: the host reads the path again. */
    val onSaved: () -> Unit,
    val onChangeTarget: () -> Unit,
    val onClose: () -> Unit,
)

/**
 * "Your path is ready", as a one-time sheet on Learn (it used to be a card that stayed above the lessons while the goal was
 * only a suggestion). Shown once per learner and course (PathReadySheet in core decides, and the seen flag is written by
 * [onShown], which runs when the sheet is really on screen). "Looks good" saves the suggested goal as the learner's own;
 * "Change target" opens the planner. Every word comes from the server's path, as the card's did.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PathReadySheetUi(path: LearningPath, container: AppContainer, course: Course, actions: PathReadyActions) {
    val onShown = actions.onShown
    val onSaved = actions.onSaved
    val onChangeTarget = actions.onChangeTarget
    val onClose = actions.onClose
    val ds = LocalAlphonsoTokens.current
    val scope = rememberCoroutineScope()
    var saving by remember { mutableStateOf(false) }
    var saveFailed by remember { mutableStateOf(false) }
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    // Recorded only now that the sheet is composed, never before.
    LaunchedEffect(Unit) { onShown() }
    ModalBottomSheet(
        onDismissRequest = { if (!saving) onClose() }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
    ) {
        Column(
            Modifier.fillMaxWidth().testTag(TAG_PATH_READY_SHEET).verticalScroll(rememberScrollState())
                .padding(start = AlphonsoTokens.Space.gutter, end = AlphonsoTokens.Space.gutter, bottom = AlphonsoTokens.Space.s6),
            verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
        ) {
            Text("YOUR PATH IS READY", style = OverlineType, color = ds.rightInk, modifier = Modifier.semantics { heading() })
            Text(path.goalLabel, style = TitleType, color = ds.ink)
            path.goal?.built?.let { Text(it, style = FootnoteType, color = ds.inkSoft) }
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2), verticalAlignment = Alignment.CenterVertically) {
                AlphonsoPrimaryButton("Looks good", enabled = !saving, fullWidth = false, onClick = {
                    saving = true
                    saveFailed = false
                    scope.launch {
                        val ok = runCatching { container.goalClient.save(course.code, path.progress.targetLevel, path.progress.targetDate) }.isSuccess
                        saving = false
                        saveFailed = !ok
                        if (ok) { onSaved(); onClose() }
                    }
                })
                AlphonsoSecondaryButton("Change target", onClick = onChangeTarget, fullWidth = false)
            }
            if (saveFailed) Text("Couldn't save that. Try again.", modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = FootnoteType, color = ds.wrongInk)
        }
    }
}

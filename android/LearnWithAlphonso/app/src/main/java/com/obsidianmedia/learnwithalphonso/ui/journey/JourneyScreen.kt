package com.obsidianmedia.learnwithalphonso.ui.journey

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyAccess
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyApi
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyController
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyText
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyView
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsBackBar
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.launch

/** Holds the controller across rotation; the screen reads [controller]'s state. */
class JourneyViewModel(api: JourneyApi, course: String, enabled: suspend () -> Boolean?, text: JourneyText, step: String?, openDate: Boolean = false) : ViewModel() {
    val controller = JourneyController(api, course, enabled, text, step, openDate)
}

/**
 * The journey screen for the learner's course. Exactly one of: a skeleton while the read is loading; a retry when it failed (never
 * "start a journey"); nothing at all when journeys are off, unconfirmed or unreadable; the journey home; a note to switch course;
 * the pick list. [step] is a step KEY from the link that brought the learner here.
 */
@Composable
fun JourneyScreen(
    container: AppContainer, step: String?, openDate: Boolean, today: () -> String, onBack: () -> Unit,
    onOpenRehearsal: (id: String) -> Unit, onOpenLesson: (course: String, lessonId: String) -> Unit,
    onOpenPro: () -> Unit, onSomethingElse: () -> Unit,
) {
    val text = remember { JourneyText.bundled() } ?: return
    val course = remember { container.activeCourse.course.value }
    val vm: JourneyViewModel = viewModel(key = "journey-${course.code}-${step.orEmpty()}-$openDate") {
        JourneyViewModel(container.journeyClient, course.code, { container.journeysEnabledOrNull() }, text, step, openDate)
    }
    val c = vm.controller
    val ui by c.ui.collectAsState()
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { c.load() }
    // Coming back from a step's rehearsal reads the journey again, so its ticks are the server's.
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        var first = true
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_RESUME) { if (first) first = false else scope.launch { c.load() } } }
        owner.lifecycle.addObserver(observer)
        onDispose { owner.lifecycle.removeObserver(observer) }
    }
    // The store's word on Pro counts only when it says Pro; the server's `pro` (true, false or null) is what decides everything else.
    val entitlement by container.entitlements.state.collectAsState()
    val storeSaysPro = ProState.of(entitlement.known, entitlement.isPro) == ProState.PRO
    val ds = LocalAlphonsoTokens.current
    Column(Modifier.fillMaxSize().background(ds.surface)) {
        when (val view = ui.view(course.code)) {
            // Journeys off, unconfirmed or unreadable: nothing to show here, so the learner goes back to where they came from (like the web).
            JourneyView.Hidden -> LaunchedEffect(Unit) { onBack() }
            JourneyView.Skeleton -> JourneySkeleton(onBack, text)
            is JourneyView.Error -> JourneyError(view.error, text, onBack, onRetry = { scope.launch { c.load() } })
            is JourneyView.Home -> JourneyHome(
                view.state, view.journey, ui, JourneyAccess.pro(view.state, storeSaysPro), text, c, scope,
                onBack = onBack, onOpenRehearsal = onOpenRehearsal, onOpenLesson = { id -> onOpenLesson(course.code, id) }, onOpenPro = onOpenPro,
            )
            is JourneyView.OtherCourse -> {
                DsBackBar(text.line("nav_learn"), onBack)
                Text(
                    text.line("card_other_course", "course" to courseWord(view.course)), style = BodyType, color = ds.ink,
                    modifier = Modifier.padding(AlphonsoTokens.Space.gutter),
                )
            }
            JourneyView.NoneAvailable -> {
                DsBackBar(text.line("nav_learn"), onBack)
                Text(text.line("error_unknown_template"), style = BodyType, color = ds.ink, modifier = Modifier.padding(AlphonsoTokens.Space.gutter))
            }
            is JourneyView.Pick -> JourneyPick(
                view.state, JourneyAccess.pro(view.state, storeSaysPro), text, today = today(),
                onBack = onBack, onSomethingElse = onSomethingElse, onStart = { id, date -> c.startJourney(id, date) },
            )
        }
    }
}

private fun courseWord(code: String): String = when (code) { "fr" -> "French"; "es" -> "Spanish"; "en" -> "English"; else -> code }

@Composable
private fun JourneySkeleton(onBack: () -> Unit, text: JourneyText) {
    val ds = LocalAlphonsoTokens.current
    DsBackBar(text.line("nav_learn"), onBack)
    Column(
        Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
    ) {
        for (h in listOf(32, 140, 80, 80)) Column(Modifier.fillMaxWidth().height(h.dp).clip(RoundedCornerShape(AlphonsoTokens.Radius.control)).background(ds.sunk)) {}
    }
}

@Composable
private fun JourneyError(error: com.obsidianmedia.learnwithalphonso.core.journey.JourneyError, text: JourneyText, onBack: () -> Unit, onRetry: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    DsBackBar(text.line("nav_learn"), onBack)
    Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
        // A gone session is its own line (sign in again); every other failed read is "could not load, try again". Never "start a journey".
        val line = if (error == com.obsidianmedia.learnwithalphonso.core.journey.JourneyError.AUTH) text.error(com.obsidianmedia.learnwithalphonso.core.journey.JourneyError.AUTH) else text.line("error_load")
        Text(line, style = FootnoteType, color = ds.ink, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive })
        AlphonsoSecondaryButton(text.line("retry"), onRetry, fullWidth = false)
    }
}

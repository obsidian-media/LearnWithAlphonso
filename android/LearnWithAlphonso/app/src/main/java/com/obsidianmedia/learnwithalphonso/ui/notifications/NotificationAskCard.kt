package com.obsidianmedia.learnwithalphonso.ui.notifications

import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCard
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardCopy
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardDecision
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCardPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.ReminderPermission
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.notifications.NotificationCards
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.lesson.EdgeVariant
import com.obsidianmedia.learnwithalphonso.ui.lesson.LessonEdgeButton
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.launch

/**
 * One in-context notification card (hearts, friends), or nothing. It feeds core's [NotificationCardPolicy] what the phone
 * knows and draws the answer; a hidden card leaves no empty space. Never placed anywhere but the moment it belongs to
 * (the out-of-hearts screen, the Friends screen once a friend exists), and never asks for the system permission by itself:
 * only the accept button does, through [NotificationCards].
 *
 * Anything not yet known hides the card: the learner's switches until they have been read, and Pro while the entitlement
 * has not answered (a Pro learner has unlimited hearts and must never be told about them).
 */
@Composable
fun NotificationAskSlot(
    container: AppContainer, card: NotificationCard, modifier: Modifier = Modifier,
    /** The moment this card belongs to, when the screen it lives on decides it (the rehearsal card: a dated event ahead). Null: the card's own remembered moment. */
    inContextNow: Boolean? = null,
    /** The event's short noun for the rehearsal card ("interview"): one of the seven fixed kind words, never the learner's text. */
    event: String? = null,
) {
    val cards = container.notificationCards
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val userId = container.session.userId
    val prefs by container.notificationPrefs.prefs.collectAsState()
    val entitlement by container.entitlements.state.collectAsState()
    val moment by cards.momentVersion.collectAsState()
    var prefsKnown by remember(userId) { mutableStateOf(false) }
    var permission by remember { mutableStateOf<ReminderPermission?>(cards.permissionNow()) }
    var history by remember(userId) { mutableStateOf(cards.history(card)) }
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(userId) {
        runCatching { container.notificationPrefs.refresh() }
        prefsKnown = true
    }
    // Back from the system settings or the system dialog: the permission may have changed.
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_RESUME) permission = cards.permissionNow() }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }

    val inContext = inContextNow ?: remember(moment, userId) { cards.isInContext(card) }
    val decision = history?.let {
        NotificationCardPolicy.decide(
            card, permission, prefs.takeIf { prefsKnown }, ProState.of(entitlement.known, entitlement.isPro), it, System.currentTimeMillis(), inContext,
            firstLaunch = cards.firstLaunchOutcome(), hasRuntimePrompt = cards.hasRuntimePrompt,
        )
    } ?: NotificationCardDecision.HIDDEN
    if (decision == NotificationCardDecision.HIDDEN) return

    val ds = LocalAlphonsoTokens.current
    DsCard(modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        Text(NotificationCardCopy.title(card), style = HeadlineType, color = ds.brand, modifier = Modifier.semantics { heading() })
        val body = if (card == NotificationCard.REHEARSAL && decision == NotificationCardDecision.TURN_ON) NotificationCardCopy.rehearsalBody(event) else NotificationCardCopy.body(card, decision)
        Text(body, style = FootnoteType, color = ds.inkSoft)
        LessonEdgeButton(
            NotificationCardCopy.accept(card, decision), EdgeVariant.PRIMARY,
            onClick = {
                if (busy) return@LessonEdgeButton
                if (decision == NotificationCardDecision.OPEN_SETTINGS) {
                    // Denied once: never ask again, send the learner to the system settings.
                    NotificationCards.openAppNotificationSettings(context)
                } else {
                    busy = true
                    scope.launch {
                        try {
                            cards.accept(card)
                        } finally {
                            busy = false
                            permission = cards.permissionNow()
                            history = cards.history(card)
                        }
                    }
                }
            },
            modifier = Modifier.heightIn(min = 48.dp),
            enabled = !busy,
        )
        LessonEdgeButton(
            NotificationCardCopy.DECLINE, EdgeVariant.SECONDARY,
            onClick = {
                cards.notNow(card)
                history = cards.history(card)
            },
            modifier = Modifier.heightIn(min = 48.dp),
            enabled = !busy,
        )
    }
}

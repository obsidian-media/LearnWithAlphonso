package com.obsidianmedia.learnwithalphonso.ui.journey

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.obsidianmedia.learnwithalphonso.core.journey.Journey
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyController
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyPaywallReason
import com.obsidianmedia.learnwithalphonso.core.journey.JourneySheet
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyState
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyText
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyUi
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** The sheets the journey home can open: the date, the two confirms, and the paywall (only after the server said 402). */
@Composable
internal fun JourneySheets(
    @Suppress("UNUSED_PARAMETER") state: JourneyState, journey: Journey, ui: JourneyUi, text: JourneyText,
    controller: JourneyController, scope: CoroutineScope, onOpenPro: () -> Unit,
) {
    when (ui.sheet) {
        JourneySheet.NONE -> Unit
        JourneySheet.DATE -> JourneyDateSheet(
            title = text.line("date_change_journey"), dateLabel = journey.dateLabel, today = journey.today, initialDate = journey.anchorDate,
            compressed = journey.compressed, submitLabel = text.line("date_change"), text = text,
            onSubmit = { controller.setDate(it) }, onClose = controller::closeSheet,
        )
        JourneySheet.SHARE -> {
            // A new controller each time the sheet opens, so a link never outlives the sheet that showed it.
            val share = remember { controller.shareController(journey) }
            JourneyShareSheet(journey, text, share, onClose = controller::closeSheet)
        }
        JourneySheet.END -> JourneyConfirmSheet(
            text.line("end_action"), text.line("end_confirm"), text.line("end_and_start"), text, onClose = controller::closeSheet,
            onConfirm = { controller.end() },
        )
        JourneySheet.DELETE -> JourneyConfirmSheet(
            text.line("delete_action"), null, text.line("delete_action"), text, onClose = controller::closeSheet,
            onConfirm = { controller.delete() },
        )
    }
    ui.paywall?.let { reason ->
        JourneyPaywallSheet(reason, journey.title, text, onSeePro = { controller.dismissPaywall(); onOpenPro() }, onNotNow = controller::dismissPaywall)
    }
}

/** A plain confirm sheet for the two things that end a journey. [onConfirm] answers the line to show, or null once it is done. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JourneyConfirmSheet(title: String, body: String?, confirmLabel: String, text: JourneyText, onClose: () -> Unit, onConfirm: suspend () -> String?) {
    val ds = LocalAlphonsoTokens.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    ModalBottomSheet(
        onDismissRequest = onClose, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
    ) {
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s6), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            Text(title, style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
            body?.let { Text(it, style = FootnoteType, color = ds.inkSoft) }
            error?.let { Text(it, style = FootnoteType, color = ds.wrongInk) }
            AlphonsoPrimaryButton(confirmLabel, {
                if (!busy) scope.launch { busy = true; error = null; error = onConfirm(); busy = false }
            }, busy = busy)
            AlphonsoSecondaryButton(text.line("pick_not_now"), onClose)
        }
    }
}

/**
 * The sheet in front of a journey step the learner may not start. It opens ONLY because the server answered 402: never from the
 * phone's own read of Pro, which can be unknown. No countdown, no "limited": the first step stays theirs.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JourneyPaywallSheet(reason: JourneyPaywallReason, title: String, text: JourneyText, onSeePro: () -> Unit, onNotNow: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    ModalBottomSheet(
        onDismissRequest = onNotNow, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
    ) {
        Column(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s6), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            Text(
                if (reason == JourneyPaywallReason.JOURNEY_PRO) text.line("paywall_journey_pro_title", "title" to title) else text.line("paywall_journey_free_used_title"),
                style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() },
            )
            if (reason == JourneyPaywallReason.JOURNEY_PRO) {
                for (key in listOf("paywall_journey_pro_bullet_1", "paywall_journey_pro_bullet_2", "paywall_journey_pro_bullet_3")) Text("• ${text.line(key)}", style = FootnoteType, color = ds.ink)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                AlphonsoPrimaryButton(text.line("paywall_see_pro"), onSeePro, Modifier.weight(1f))
                AlphonsoSecondaryButton(text.line("pick_not_now"), onNotNow, Modifier.weight(1f))
            }
        }
    }
}

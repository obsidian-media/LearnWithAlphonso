package com.obsidianmedia.learnwithalphonso.ui.journey

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.ContextWrapper
import android.os.Build
import android.os.PersistableBundle
import android.view.WindowManager
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ModalBottomSheetProperties
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.SecureFlagPolicy
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.obsidianmedia.learnwithalphonso.core.journey.Journey
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyShareController
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyShareDates
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyShareLabel
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyShareMade
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyText
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsField
import com.obsidianmedia.learnwithalphonso.ui.components.DsSwitch
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// "Share your progress" on Android (Rehearsals v4): a preview of exactly what a teacher, mentor or recruiter would see, three
// switches (stages, phrases, dates; dates start OFF), a label, and the link. Every decision (the preview, the label rule, what Create
// and Stop do) lives in :core's JourneyShareController, tested against the shared cases; this file lays it out. Every word comes from
// journey-copy.json through JourneyText.
//
// The link is shown ONCE and kept nowhere: it lives in the controller for as long as this sheet is open and is cleared when the sheet
// goes. It is never written to storage, a log or an analytics event, is not selectable, is marked sensitive on the clipboard, and
// reaches the clipboard only when the learner taps Copy (cleared again after two minutes and when the sheet goes). There is no "send" intent: Copy is the one way out. While the app is not in
// front the address is hidden, and the window is secure (no screenshot, a blank recents card) while the address is on screen.

/** The sheet in front of a journey home: a new controller each time it opens, closed when it goes (a button, a swipe down, the back key). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun JourneyShareSheet(journey: Journey, text: JourneyText, share: JourneyShareController, onClose: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val scope = rememberCoroutineScope()
    val ui by share.ui.collectAsState()
    val inFront = rememberInFront()
    val context = LocalContext.current
    // However the sheet goes, the address goes with it, and so does a copy of it on the clipboard (if it is still ours).
    DisposableEffect(share) { onDispose { share.close(); clearOurClip(context) } }
    // Copy bumps this; two minutes after the last Copy the clipboard is cleared (if it still holds our copy), as on the iPhone.
    var copyTick by remember { mutableIntStateOf(0) }
    LaunchedEffect(copyTick) {
        if (copyTick > 0) { delay(CLIP_LIFETIME_MS); clearOurClip(context) }
    }
    // "Stop sharing" forgets the address: the copy goes too.
    LaunchedEffect(ui.made == null) { if (ui.made == null) clearOurClip(context) }
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    ModalBottomSheet(
        onDismissRequest = { share.close(); onClose() }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
        // The sheet is its own window (not the activity's, and not a DialogWindowProvider), so ITS window is secure for its whole life:
        // the policy cannot change while it is open, and this sheet is the one place the address ever appears. No screenshot or
        // screen recording of it, and a blank card in recents.
        properties = ModalBottomSheetProperties(securePolicy = SecureFlagPolicy.SecureOn),
    ) {
        SecureWhile(ui.made != null)
        val view = share.preview(journey)
        val hasLink = share.hasLink(journey)
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s6),
            verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
        ) {
            Text(text.line("share_title"), style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
            Text(text.line("share_intro"), style = FootnoteType, color = ds.inkSoft)
            // What they will see.
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(AlphonsoTokens.Radius.control)).background(ds.card)
                    .border(1.dp, ds.line, RoundedCornerShape(AlphonsoTokens.Radius.control)).padding(AlphonsoTokens.Space.s3),
                verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2),
            ) {
                Text(text.line("share_preview_heading"), style = OverlineType, color = ds.inkSoft, modifier = Modifier.semantics { heading() })
                Text(text.line("share_view_working_on", "label" to view.label, "title" to view.title), style = HeadlineType, color = ds.ink)
                view.date?.let { d -> JourneyShareDates.day(d)?.let { Text(text.line("share_view_date", "date" to it), style = FootnoteType, color = ds.inkSoft) } }
                view.steps?.forEach { step ->
                    val count = text.line("share_view_stage_count", "n" to step.stagesDone.toString())
                    Row(
                        Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2),
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1), modifier = Modifier.clearAndSetSemantics {}) {
                            for (n in 1..3) Box(Modifier.size(10.dp).clip(CircleShape).background(if (step.stagesDone >= n) ds.right else ds.line))
                        }
                        Text(step.title, style = FootnoteType, color = ds.ink, modifier = Modifier.weight(1f))
                        Text(count, style = FootnoteType, color = ds.inkSoft)
                    }
                }
                view.total?.let {
                    Text(
                        text.line("share_view_total", "stages" to it.stagesDone.toString(), "steps" to it.stepsTouched.toString(), "total" to it.stepsTotal.toString()),
                        style = FootnoteType, color = ds.ink,
                    )
                }
                if (view.phrases.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(text.line("share_phrases_heading"), style = FootnoteType, color = ds.ink)
                        view.phrases.forEach { Text(it, style = FootnoteType, color = ds.inkSoft) }
                        Text(text.line("share_phrases_note"), style = CaptionType, color = ds.inkSoft)
                    }
                }
            }
            // What to include.
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(AlphonsoTokens.Radius.control)).background(ds.card)
                    .border(1.dp, ds.line, RoundedCornerShape(AlphonsoTokens.Radius.control)).padding(AlphonsoTokens.Space.s3),
                verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2),
            ) {
                Text(text.line("share_choose"), style = HeadlineType, color = ds.ink, modifier = Modifier.semantics { heading() })
                val valid = share.labelCheck() != JourneyShareLabel.Check.Invalid
                DsField(
                    value = ui.label, onChange = share::setLabel, placeholder = text.line("share_label_title"), label = text.line("share_label_title"),
                    isError = !valid,
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                        capitalization = androidx.compose.ui.text.input.KeyboardCapitalization.Words, autoCorrectEnabled = false,
                        keyboardType = androidx.compose.ui.text.input.KeyboardType.Text,
                    ),
                )
                if (valid) Text(text.line("share_label_hint"), style = FootnoteType, color = ds.inkSoft)
                else Text(text.line("error_invalid_label"), style = FootnoteType, color = ds.wrongInk, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                SwitchRow(text.line("share_include_stages"), ui.include.stages, share::setStages)
                SwitchRow(text.line("share_include_phrases"), ui.include.phrases, share::setPhrases)
                SwitchRow(text.line("share_include_dates"), ui.include.dates, share::setDates)
            }
            Text(
                text.line("share_never_included"), style = FootnoteType, color = ds.inkSoft,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(AlphonsoTokens.Radius.control)).background(ds.choiceTint)
                    .padding(horizontal = AlphonsoTokens.Space.s3, vertical = AlphonsoTokens.Space.s2),
            )
            Text(text.line("share_anyone"), style = FootnoteType, color = ds.inkSoft)
            Text(text.line("share_lapse"), style = FootnoteType, color = ds.inkSoft)
            ui.made?.let { LinkBlock(it, inFront, ui.copied, text, onCopy = { if (copyLink(share, context)) copyTick++ }) }
            // An earlier link (after a relaunch its address is not known): when it lapses.
            if (ui.made == null && share.knownShare(journey) != null) {
                share.lapse(journey)?.let { JourneyShareDates.lapse(it) }?.let {
                    Text(text.line("share_active", "date" to it), style = FootnoteType, color = ds.ink)
                }
            }
            ui.error?.let { Text(it, style = FootnoteType, color = ds.wrongInk, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive }) }
            AlphonsoPrimaryButton(
                text.line(if (hasLink) "share_new_link" else "share_create"), { scope.launch { share.create() } },
                enabled = !ui.busy && share.labelIsValid(), busy = ui.busy,
            )
            if (hasLink) DsCompactButton(text.line("share_stop"), { scope.launch { share.stop() } }, Modifier.fillMaxWidth(), enabled = !ui.busy, danger = true)
            AlphonsoSecondaryButton(text.line("pick_not_now"), { share.close(); onClose() })
            if (hasLink) Text(text.line("share_stop_note"), style = FootnoteType, color = ds.inkSoft)
        }
    }
}

@Composable
private fun SwitchRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2),
    ) {
        Text(label, style = FootnoteType, color = ds.ink, modifier = Modifier.weight(1f))
        DsSwitch(checked, onChange, modifier = Modifier.semantics { contentDescription = label })
    }
}

/** What stands in for the address while the app is not in front: a bullet (U+2022). */
private val BULLET = 0x2022.toChar()

/** The address, once. Not selectable (Copy is the one way out), and hidden whenever the app is not in front. */
@Composable
private fun LinkBlock(made: JourneyShareMade, inFront: Boolean, copied: Boolean, text: JourneyText, onCopy: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        Text(
            if (inFront) made.url else BULLET.toString().repeat(24), style = FootnoteType, color = ds.ink,
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(AlphonsoTokens.Radius.control)).background(ds.sunk)
                .border(1.dp, ds.line, RoundedCornerShape(AlphonsoTokens.Radius.control)).padding(AlphonsoTokens.Space.s3)
                .semantics { contentDescription = if (inFront) made.url else text.line("share_once") },
        )
        Text(text.line("share_once"), style = FootnoteType, color = ds.inkSoft)
        AlphonsoPrimaryButton(text.line("share_copy"), onCopy)
        Text(
            if (copied) text.line("share_copied") else "", style = FootnoteType, color = ds.rightInk,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
    }
}

/** The clip's label: how we recognise our own copy later. It says nothing about the address. */
private const val CLIP_TAG = "journey-share-link"
private const val CLIP_LIFETIME_MS = 120_000L

/**
 * The only way the address reaches the clipboard: the learner tapped Copy. Marked sensitive (Android 13 and later keep it out of the
 * clipboard preview and the keyboard's suggestions) and tagged so [clearOurClip] can tell it from something the learner copied since.
 * True when it was copied.
 */
private fun copyLink(share: JourneyShareController, context: Context): Boolean {
    val address = share.addressToCopy() ?: return false
    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return false
    val clip = ClipData.newPlainText(CLIP_TAG, address)
    // ClipDescription.EXTRA_IS_SENSITIVE (API 33), written out so older systems simply ignore the extra.
    clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
    clipboard.setPrimaryClip(clip)
    share.didCopy()
    return true
}

/**
 * Clears the clipboard, but only when what it holds is still OUR copy (the tag), never something the learner copied since. The system
 * may refuse a clear from an app that is not in front (Android 10 and later); then the copy stays until it is replaced.
 */
private fun clearOurClip(context: Context) {
    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
    if (clipboard.primaryClipDescription?.label?.toString() != CLIP_TAG) return
    runCatching {
        if (Build.VERSION.SDK_INT >= 28) clipboard.clearPrimaryClip() else clipboard.setPrimaryClip(ClipData.newPlainText("", ""))
    }
}

/** True while the app is in front (resumed). The address is hidden the moment it is not, before the system takes its recents card. */
@Composable
private fun rememberInFront(): Boolean {
    val owner = LocalLifecycleOwner.current
    var front by remember { mutableStateOf(owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) }
    DisposableEffect(owner) {
        val observer = LifecycleEventObserver { _, _ -> front = owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED) }
        owner.lifecycle.addObserver(observer)
        onDispose { owner.lifecycle.removeObserver(observer) }
    }
    return front
}

/** Marks the app's own window secure while [on] (a link is on screen), so what is behind the sheet leaves no screenshot or recents card either. */
@Composable
private fun SecureWhile(on: Boolean) {
    val context = LocalContext.current
    DisposableEffect(on) {
        val window = context.findActivity()?.window
        val added = window != null && on && (window.attributes.flags and WindowManager.LayoutParams.FLAG_SECURE) == 0
        if (added) window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        onDispose { if (added) window?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

package com.obsidianmedia.learnwithalphonso.ui.friends

import androidx.compose.foundation.layout.heightIn
import androidx.compose.ui.semantics.semantics
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsChip
import com.obsidianmedia.learnwithalphonso.ui.components.DsChipRow
import com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsConfirmDialog
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialog
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialogTitle
import com.obsidianmedia.learnwithalphonso.ui.components.DsPill
import com.obsidianmedia.learnwithalphonso.ui.components.DsPillTone
import com.obsidianmedia.learnwithalphonso.ui.components.DsSwitch
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.lesson.EdgeVariant
import com.obsidianmedia.learnwithalphonso.ui.lesson.LessonEdgeButton
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewModelScope
import com.obsidianmedia.learnwithalphonso.core.buddy.BuddyCopy
import com.obsidianmedia.learnwithalphonso.core.buddy.canSendPresets
import com.obsidianmedia.learnwithalphonso.core.buddy.BuddyMessage
import com.obsidianmedia.learnwithalphonso.core.buddy.BuddyPool
import com.obsidianmedia.learnwithalphonso.core.buddy.BuddyRequest
import com.obsidianmedia.learnwithalphonso.core.buddy.MyBuddy
import com.obsidianmedia.learnwithalphonso.core.net.FriendProgress
import com.obsidianmedia.learnwithalphonso.core.net.ProgressSyncClient
import com.obsidianmedia.learnwithalphonso.core.net.cancelBuddyRequest
import com.obsidianmedia.learnwithalphonso.core.net.endBuddy
import com.obsidianmedia.learnwithalphonso.core.net.blockUser
import com.obsidianmedia.learnwithalphonso.core.net.getBuddyMessages
import com.obsidianmedia.learnwithalphonso.core.net.getBuddyPool
import com.obsidianmedia.learnwithalphonso.core.net.joinBuddyPool
import com.obsidianmedia.learnwithalphonso.core.net.leaveBuddyPool
import com.obsidianmedia.learnwithalphonso.core.net.getBuddyRequests
import com.obsidianmedia.learnwithalphonso.core.net.getMyBuddy
import com.obsidianmedia.learnwithalphonso.core.net.requestBuddy
import com.obsidianmedia.learnwithalphonso.core.net.respondBuddyRequest
import com.obsidianmedia.learnwithalphonso.core.net.sendBuddyMessage
import com.obsidianmedia.learnwithalphonso.ui.social.BlockConfirmDialog
import com.obsidianmedia.learnwithalphonso.ui.social.SocialSafetyMenu
import com.obsidianmedia.learnwithalphonso.ui.social.SocialTarget
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class BuddyUiState(
    val isLoading: Boolean = true,
    /** The first result arrived; later reloads keep the section on screen instead of a spinner. */
    val hasLoaded: Boolean = false,
    /** The lookup itself failed: that is not "no buddy", and the section must not offer to ask a friend. */
    val loadFailed: Boolean = false,
    val buddy: MyBuddy? = null,
    val requests: List<BuddyRequest> = emptyList(),
    /** The active pair's newest messages, oldest first (empty while unpaired). */
    val messages: List<BuddyMessage> = emptyList(),
    /** Opt-in matching state while unpaired (null while paired). */
    val pool: BuddyPool? = null,
    /** An action is running, or its reload has not landed yet: a second tap could act on a request that is gone. */
    val busy: Boolean = false,
    /** The last action's answer in fixed wording (BuddyCopy.statusMessage). */
    val message: String? = null,
) {
    /** Friends with no pending request either way (the server answers the rest, but offering them would only fail). */
    fun askable(friends: List<FriendProgress>): List<FriendProgress> {
        val pending = requests.map { it.otherId }.toSet()
        return friends.filter { it.userId !in pending }
    }
}

/**
 * The Friends screen's study buddy section (study together Phase 4; web: src/components/BuddyCard.tsx, iOS:
 * BuddySectionView.swift). Only the newest load is applied; a cancelled load is rethrown, never reported as a failure.
 */
class BuddyViewModel(private val client: ProgressSyncClient, private val seed: BuddyUiState? = null) : ViewModel() {
    private val _state = MutableStateFlow(seed ?: BuddyUiState())
    val state: StateFlow<BuddyUiState> = _state.asStateFlow()
    private var loadGeneration = 0

    init { load() }

    fun load() { if (seed == null) viewModelScope.launch { reload() } }

    /** True when this reload's result was applied (it was still the newest one). */
    private suspend fun reload(): Boolean {
        val generation = ++loadGeneration
        _state.update { it.copy(isLoading = true) }
        return try {
            val buddy = client.getMyBuddy()
            val requests = client.getBuddyRequests()
            // Messages only while paired; their failure is a load failure, never an empty history.
            val messages = if (buddy == null) emptyList() else client.getBuddyMessages()
            // Matching state only while unpaired; its failure is a load failure, never "matching is off".
            val pool = if (buddy == null) client.getBuddyPool() else null
            if (generation != loadGeneration) return false
            // An answer describes the state before this reload; it must not outlive it (web: the stamp in BuddyCard).
            _state.update {
                it.copy(isLoading = false, hasLoaded = true, loadFailed = false, buddy = buddy, requests = requests, messages = messages, pool = pool, message = null)
            }
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (generation == loadGeneration) _state.update { it.copy(isLoading = false, loadFailed = true) }
            false
        }
    }

    fun ask(friendId: String) = act { client.requestBuddy(friendId) }
    fun respond(request: BuddyRequest, accept: Boolean) = act { client.respondBuddyRequest(request.requestId, accept) }
    fun cancel(request: BuddyRequest) = act { client.cancelBuddyRequest(request.requestId) }
    fun end() = act { client.endBuddy() }
    fun send(presetId: String) = act { client.sendBuddyMessage(presetId) }
    fun join(course: String, ageConfirmed: Boolean) = act { client.joinBuddyPool(course, ageConfirmed) }
    fun leave() = act { client.leaveBuddyPool() }

    /** Blocking a matched buddy ends the pair on the server (trigger); reload to show it. */
    fun block(userId: String, name: String) {
        _state.update { it.copy(busy = true, message = null) }
        viewModelScope.launch {
            val blocked = try {
                client.blockUser(userId).first
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                false
            }
            reload()
            _state.update { it.copy(busy = false, message = if (blocked) BuddyCopy.blockedLine(name) else BuddyCopy.statusMessage("unknown")) }
        }
    }

    private fun act(action: suspend () -> String) {
        _state.update { it.copy(busy = true, message = null) }
        viewModelScope.launch {
            val text = try {
                BuddyCopy.statusMessage(action())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                BuddyCopy.statusMessage("unknown")
            }
            // The answer is shown only with the state its own reload produced; a superseded reload drops it.
            val applied = reload()
            _state.update { it.copy(busy = false, message = if (applied) text else it.message) }
        }
    }
}

@Composable
fun BuddySection(vm: BuddyViewModel, friends: List<FriendProgress>, knownAgeRange: String?, onReport: (SocialTarget) -> Unit) {
    val asksAge = BuddyCopy.needsAgeConfirmation(knownAgeRange)
    val ds = LocalAlphonsoTokens.current
    val state by vm.state.collectAsState()
    var confirmingEnd by remember { mutableStateOf(false) }
    var choosingPreset by remember { mutableStateOf(false) }
    var blockTarget by remember { mutableStateOf<SocialTarget?>(null) }
    // Declared-age confirmation for matching (owner decision: minimum age 13); the server refuses without it.
    var ageConfirmed by remember { mutableStateOf(false) }

    // Refreshes when the screen comes back and every minute while it is visible (no realtime socket); stops in the background.
    val lifecycleOwner = LocalLifecycleOwner.current
    LaunchedEffect(vm, lifecycleOwner) {
        lifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            // Load on every return to the foreground, then every minute while visible.
            while (true) {
                vm.load()
                delay(60_000)
            }
        }
    }

    DsCard {
        val buddy = state.buddy
        when {
            !state.hasLoaded && !state.loadFailed ->
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = ds.choice) }
            state.loadFailed -> {
                Text(BuddyCopy.LOAD_FAILED, style = BodyType, color = ds.ink)
                DsCompactButton("Try again", { vm.load() })
            }
            buddy != null -> {
                Row(verticalAlignment = Alignment.Top) {
                    Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                            Text(buddy.buddyName, style = HeadlineType, color = ds.ink, modifier = Modifier.weight(1f, fill = false))
                            if (buddy.isMatch) DsPill(BuddyCopy.MATCHED_LABEL, DsPillTone.NEUTRAL)
                        }
                        Text(BuddyCopy.weekLine(buddy.myCount, buddy.buddyCount, buddy.goal), style = BodyType, color = ds.ink)
                        Text(BuddyCopy.streakLine(buddy.streakWeeks), style = FootnoteType, color = ds.inkSoft)
                        Text(BuddyCopy.graceLine(buddy.graceAvailable), style = FootnoteType, color = ds.inkSoft)
                    }
                    if (buddy.isMatch) {
                        // A matched buddy is not a friend: block and report live right here (guideline 1.2), outside the
                        // merged semantics above so TalkBack reaches the menu on its own.
                        SocialSafetyMenu(
                            onBlock = { blockTarget = SocialTarget(buddy.buddyId, buddy.buddyName) },
                            onReport = { onReport(SocialTarget(buddy.buddyId, buddy.buddyName)) },
                            contentDescription = BuddyCopy.safetyMenuLabel(buddy.buddyName),
                        )
                    }
                }
                if (buddy.canSendPresets) {
                    DsCompactButton("Send ${buddy.buddyName} a message", { choosingPreset = true }, enabled = !state.busy)
                    if (choosingPreset) {
                        DsDialog({ choosingPreset = false }) {
                            DsDialogTitle("Send ${buddy.buddyName} a message")
                            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                                BuddyCopy.PRESETS.forEach { preset ->
                                    DsChip(preset.text, false, onClick = { choosingPreset = false; vm.send(preset.id) }, modifier = Modifier.fillMaxWidth())
                                }
                            }
                            DsCompactButton("Cancel", { choosingPreset = false })
                        }
                    }
                } else {
                    // Matching is switched off; the server refuses this pair's presets (matching_paused).
                    Text(BuddyCopy.statusMessage("matching_paused"), style = FootnoteType, color = ds.inkSoft)
                }
                state.messages.takeLast(10).forEach { m ->
                    BuddyCopy.messageLine(m.isMine, buddy.buddyName, m.presetId)?.let { line ->
                        Text(line, style = FootnoteType, color = ds.ink)
                    }
                }
                DsCompactButton("End study buddy", { confirmingEnd = true }, enabled = !state.busy, danger = true)
            }
            else -> {
                Text(BuddyCopy.INTRO, style = FootnoteType, color = ds.inkSoft)
                state.requests.forEach { r ->
                    if (r.direction == BuddyRequest.Direction.INCOMING) {
                        Text(BuddyCopy.incomingLine(r.otherName), style = BodyType, color = ds.ink)
                        Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                            DsCompactButton("Accept", { vm.respond(r, accept = true) }, primary = true, enabled = !state.busy)
                            DsCompactButton("Decline", { vm.respond(r, accept = false) }, enabled = !state.busy)
                        }
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                            Text(BuddyCopy.outgoingLine(r.otherName), style = BodyType, color = ds.ink, modifier = Modifier.weight(1f))
                            DsCompactButton("Cancel request", { vm.cancel(r) }, enabled = !state.busy)
                        }
                    }
                }
                // Opt-in matching. A waiting learner can always stop looking, even while matching is switched off.
                val pool = state.pool
                // A local copy: BuddyPool lives in :core, and Kotlin does not smart-cast another module's properties.
                val waitingCourse = pool?.takeIf { it.waiting }?.course
                if (pool != null && waitingCourse != null) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                        Text(BuddyCopy.waitingLine(waitingCourse), style = BodyType, color = ds.ink, modifier = Modifier.weight(1f))
                        DsCompactButton(BuddyCopy.STOP_LOOKING, { vm.leave() }, enabled = !state.busy)
                    }
                } else if (pool != null && pool.matchingEnabled && pool.courses.isNotEmpty()) {
                    Text(BuddyCopy.POOL_INTRO, style = FootnoteType, color = ds.inkSoft)
                    if (asksAge) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().heightIn(min = AlphonsoTokens.Space.minTouch).semantics(mergeDescendants = true) { }) {
                        Text(BuddyCopy.AGE_CONFIRM, style = HeadlineType, color = ds.ink, modifier = Modifier.weight(1f))
                        DsSwitch(ageConfirmed, { ageConfirmed = it }, modifier = Modifier.semantics { contentDescription = BuddyCopy.AGE_CONFIRM })
                    }
                    pool.courses.forEachIndexed { index, course ->
                        LessonEdgeButton(
                            BuddyCopy.findButton(course), if (index == 0) EdgeVariant.PRIMARY else EdgeVariant.SECONDARY,
                            { vm.join(course, !asksAge || ageConfirmed) }, enabled = !state.busy && (!asksAge || ageConfirmed),
                        )
                    }
                }
                val askable = state.askable(friends)
                if (askable.isNotEmpty()) {
                    Text("Ask a friend to be your study buddy", style = CaptionType, color = ds.inkSoft)
                    DsChipRow {
                        askable.forEach { f -> DsChip(f.displayName, false, onClick = { vm.ask(f.userId) }) }
                    }
                }
            }
        }
        state.message?.let { Text(it, style = FootnoteType, color = ds.inkSoft) }
    }

    blockTarget?.let { target ->
        BlockConfirmDialog(
            target,
            onConfirm = { t -> blockTarget = null; vm.block(t.id, t.displayName) },
            onDismiss = { blockTarget = null },
            title = BuddyCopy.blockConfirm(target.displayName),
        )
    }

    if (confirmingEnd) {
        DsConfirmDialog(
            title = BuddyCopy.endConfirm(state.buddy?.buddyName ?: "your buddy"), message = null,
            confirmLabel = "Yes, end", onConfirm = { confirmingEnd = false; vm.end() },
            onDismiss = { confirmingEnd = false }, cancelLabel = "Keep", destructive = true,
        )
    }
}

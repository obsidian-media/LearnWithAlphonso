package com.obsidianmedia.learnwithalphonso.ui.lesson

import com.obsidianmedia.learnwithalphonso.core.content.hasVariantForGoal
import com.obsidianmedia.learnwithalphonso.ui.components.GoalTagPill
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsConfirmDialog
import com.obsidianmedia.learnwithalphonso.ui.components.DsEmptyState
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.achievements.BadgeUnlockSheet
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material3.Icon
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.DisplayType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.NumeralType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.rememberFirstRunAsset
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import com.obsidianmedia.learnwithalphonso.audio.rememberHaptics
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.R
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.content.Lesson
import com.obsidianmedia.learnwithalphonso.core.logic.ExplainRules
import com.obsidianmedia.learnwithalphonso.core.logic.HeartsEconomy
import com.obsidianmedia.learnwithalphonso.ui.explain.ExplainInMyLanguage
import com.obsidianmedia.learnwithalphonso.core.logic.LessonFinishCopy
import com.obsidianmedia.learnwithalphonso.core.logic.LessonLockedCopy
import com.obsidianmedia.learnwithalphonso.core.logic.LessonStage
import com.obsidianmedia.learnwithalphonso.core.logic.LessonTiming
import com.obsidianmedia.learnwithalphonso.core.logic.LessonLeaveCopy
import com.obsidianmedia.learnwithalphonso.core.logic.LessonXp
import com.obsidianmedia.learnwithalphonso.core.logic.OutOfHeartsModel
import com.obsidianmedia.learnwithalphonso.core.logic.ReminderPermission
import com.obsidianmedia.learnwithalphonso.core.logic.ReminderPromptPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.UnitRooms
import com.obsidianmedia.learnwithalphonso.core.logic.VocabItem
import com.obsidianmedia.learnwithalphonso.core.logic.correctAnswerText
import com.obsidianmedia.learnwithalphonso.core.logic.formatElapsed
import com.obsidianmedia.learnwithalphonso.core.logic.promptText
import com.obsidianmedia.learnwithalphonso.core.logic.typeKey
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoRadius
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSectionHeader
import com.obsidianmedia.learnwithalphonso.ui.learn.LeagueTierPalette
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoColor
import com.obsidianmedia.learnwithalphonso.ui.word.SaveWordHost
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun LessonScreen(container: AppContainer, course: Course, lessonId: String, onExit: () -> Unit, onReviewInstead: () -> Unit = onExit, onOpenAchievements: () -> Unit = {}) {
    val palette = AlphonsoColor.palette
    val ds = LocalAlphonsoTokens.current
    val found = container.content.findLesson(lessonId, course)
    if (found == null) {
        Column(Modifier.fillMaxSize().systemBarsPadding().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
            Text("Lesson not found", color = palette.ink)
            com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton("Back", onClick = onExit)
        }
        return
    }
    val vm: LessonViewModel = viewModel(key = "lesson-$lessonId") {
        LessonViewModel(
            lesson = found.second, course = course, content = container.content, client = container.progressClient,
            translation = container.translationGrading, syncStore = container.syncStore,
            isConnected = { container.connectivity.isConnected.value },
            lastKnownTier = { container.tierCache.lastKnownTier },
            rememberTier = { container.tierCache.lastKnownTier = it },
            hasAiConsent = { container.aiConsent.isGranted },
            ownerUserId = { container.session.userId },
            // "isPro" here means unlimited hearts: Pro, or Pro not read yet (see EntitlementStore.heartsUnlimited).
            isPro = { container.entitlements.heartsUnlimited },
            learnerGoal = { container.learnerProfileClient.fetch().answers.goal },
        )
    }
    val state by vm.state.collectAsState()
    LaunchedEffect(vm) { vm.onScreenShown() }
    // The lesson's sound effects and haptics: each moment arrives once, as an event, so a recomposition cannot repeat it.
    val haptics = rememberHaptics()
    // Each moment's cues run in this screen's scope: leaving the lesson cancels any still to come (XP, achievement).
    LaunchedEffect(vm) { vm.soundEffects.collect { request -> launch { container.soundEffects.play(request, haptics) } } }
    // The lesson's time counts only while the app is in front.
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, vm) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> vm.onAppVisible(false)
                Lifecycle.Event.ON_START -> vm.onAppVisible(true)
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    val finished = state.phase as? LessonPhase.Finished
    LaunchedEffect(finished?.result?.progress?.lastActiveDate, finished != null) {
        if (finished != null) {
            // Reschedule today's streak reminder. Never asks for permission here: a cold dialog over the first
            // celebration gets permanent refusals. The ask lives behind the reminder card's "Remind me".
            container.reminders.onLessonFinished(finished.result.progress)
        }
    }
    var showReminderCard by remember { mutableStateOf(false) }
    LaunchedEffect(finished != null) {
        if (finished == null) return@LaunchedEffect
        val permission = container.notificationPermission.status()
        val cheap = permission == ReminderPermission.UNDETERMINED && container.reminderPromptStore.load().dismissals < ReminderPromptPolicy.MAX_DISMISSALS
        if (!cheap) return@LaunchedEffect
        val completed = runCatching { container.progressClient.fetchCompletedLessonIds(course.code) }.getOrDefault(emptyList()).toSet().size
        showReminderCard = ReminderPromptPolicy.shouldShowCard(completed, permission, container.reminderPromptStore.load(), System.currentTimeMillis(), container.notificationCards.firstLaunchOutcome())
    }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val unitRooms = remember { runCatching { UnitRooms.fromJson(context.assets.open("content/unit-rooms.json").bufferedReader().use { it.readText() }) }.getOrDefault(emptyMap()) }
    val timing = remember { runCatching { LessonTiming.fromJson(context.assets.open("content/lesson-timing.json").bufferedReader().use { it.readText() }) }.getOrNull() }
    val unit = container.content.findLesson(state.lesson.id, course)?.first
    // The unit's own room from the room map (Alphonso's study by day for a unit it does not know).
    val roomId = LessonStage.roomId(unit?.id, unitRooms)
    val unitIndex = unit?.let { u -> container.content.bundle(course).units.indexOfFirst { it.id == u.id } } ?: -1
    val unitLine = if (unit != null && unitIndex >= 0) "Unit ${unitIndex + 1} · ${unit.title}" else state.lesson.subtitle
    // Hearts for the HUD: null (shown as ∞) for Alphonso Pro.
    val pro = container.entitlements.state.collectAsState().value.let { !it.known || it.isPro }
    val hearts by produceState<Int?>(if (pro) null else HeartsEconomy.MAX_HEARTS, pro, state.heartsSpent) {
        value = if (pro) null else container.syncStore.lastKnownProgress()?.hearts ?: HeartsEconomy.MAX_HEARTS
    }

    // "Leave this lesson?": the HUD X and system Back ask first once an answer is in, so one stray tap or swipe does not
    // throw the run away. Before the first answer there is nothing to lose and they leave at once (same as the web and iPhone).
    var showLeaveConfirm by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
    val requestClose: () -> Unit = { if (LessonLeaveCopy.needsConfirmation(state.answers.size)) showLeaveConfirm = true else onExit() }
    val inLesson = state.phase == LessonPhase.Overview || state.phase == LessonPhase.Vocab || state.phase == LessonPhase.Quiz
    androidx.activity.compose.BackHandler(enabled = inLesson && state.outOfHearts == null && !state.lessonLocked, onBack = requestClose)
    if (showLeaveConfirm) {
        DsConfirmDialog(
            title = LessonLeaveCopy.LESSON.title, message = LessonLeaveCopy.LESSON.body,
            confirmLabel = LessonLeaveCopy.LESSON.leave, cancelLabel = LessonLeaveCopy.LESSON.stay, destructive = true,
            onConfirm = { showLeaveConfirm = false; onExit() }, onDismiss = { showLeaveConfirm = false },
        )
    }

    SaveWordHost(container) {
        // The lesson follows the theme, Royal night included. It was pinned light (LessonLightScope) because each room is
        // a lit painting. Owner, 2026-12-02: "lesson should follow the theme and go dark also", then "Approve" on the Royal
        // light vs night mock. The room art is dimmed in night (LessonStage), Meadow has no night.
        run {
            val gate = state.outOfHearts
            val phase = state.phase
            val locked = state.lessonLocked
            val onStage = !locked && gate == null && (phase == LessonPhase.Overview || phase == LessonPhase.Vocab || phase == LessonPhase.Quiz || phase is LessonPhase.Finished)
            Column(Modifier.fillMaxSize().background(lessonSurface())) {
                if (!onStage) {
                    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = onExit) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = palette.moss) }
                        Text(state.lesson.title, style = MaterialTheme.typography.titleMedium, color = palette.ink)
                    }
                }
                if (locked) {
                    LessonLockedContent(onBack = onExit)
                } else if (gate != null) {
                    OutOfHeartsContent(
                        model = gate, isOnline = container.connectivity.isConnected.collectAsState().value,
                        buying = state.buyingHeart, buyMessage = state.buyMessage,
                        onBuy = vm::buyHeart, onRefillDue = vm::onRefillDue, onReviewInstead = onReviewInstead,
                        // Pro learners have unlimited hearts and never see this; while Pro is still loading it waits.
                        notificationCard = { com.obsidianmedia.learnwithalphonso.ui.notifications.NotificationAskSlot(container, com.obsidianmedia.learnwithalphonso.core.logic.NotificationCard.HEARTS) },
                    )
                } else when (phase) {
                    LessonPhase.Overview -> {
                        val words = vm.vocab
                        val total = state.total
                        // "About N min" from the same rules as the web (lesson-timing.json).
                        val minutes = timing?.estimateMinutes(state.lesson.questions.map { it.typeKey }, words.size) ?: 1
                        val sample = words.take(3).map { it.term.trimEnd('.', '!', '?', '…') }
                        val steps = buildList {
                            if (words.isNotEmpty()) add(LessonStartStep(R.drawable.ds_book, "${words.size} new word${if (words.size == 1) "" else "s"}", sample.joinToString(", ") + if (words.size > sample.size) "…" else ""))
                            add(LessonStartStep(R.drawable.ds_check, "Practice", "$total question${if (total == 1) "" else "s"}: pick, listen, say it back"))
                            add(LessonStartStep(R.drawable.ds_star, "Review", "Anything you miss comes back later"))
                        }
                        LessonStart(
                            roomId, unitLine, state.lesson.title,
                            "About $minutes min · $total question${if (total == 1) "" else "s"} · Up to ${LessonXp.maxXp(total)} XP",
                            steps, hearts, onClose = requestClose, onStart = vm::begin, waiting = state.startPending,
                            goalTag = state.goal?.takeIf { g -> state.lesson.questions.any { it.hasVariantForGoal(g) } },
                        )
                    }
                    LessonPhase.Vocab -> if (androidx.compose.ui.platform.LocalDensity.current.fontScale >= 1.5f) {
                        // At the largest text sizes a fixed card would clip its words, so the words stay one scrolling list.
                        Column {
                            Box(Modifier.padding(start = 16.dp, end = 16.dp, top = 8.dp)) { LessonHud(0f, hearts, requestClose, onLight = true) }
                            VocabScreen(container, state.lesson, vm.vocab, course, onStart = vm::startPractice)
                        }
                    } else {
                        LessonWordDeck(
                            overline = "Vocabulary \u00B7 ${state.lesson.subtitle}", title = state.lesson.title, items = vm.vocab,
                            hearts = hearts, onClose = requestClose, onSpeak = { Speech.get(context).speak(it, course) },
                            image = { VocabImage(it, height = 160.dp) }, onStart = vm::startPractice,
                            extra = { item -> ExplainInMyLanguage(container, ExplainRules.word(item.term, item.example, course.code)) },
                        )
                    }
                    LessonPhase.Quiz -> QuizStage(vm, state, course, container, roomId, hearts, requestClose)
                    is LessonPhase.Finished -> {
                        val result = phase.result
                        val correct = state.correctCount
                        val total = state.total
                        val headline = if (total > 0) "${LessonFinishCopy.headline(correct, total)} You got $correct of $total." else LessonFinishCopy.GOOD
                        val tiles = buildList {
                            add(TileKind.XP to "+${result.xpGain}")
                            if (result.progress.streak > 0) add(TileKind.STREAK to "${result.progress.streak}")
                            if (total > 0) add(TileKind.ACCURACY to "${Math.round(correct * 100.0 / total)}%")
                            state.elapsedMs?.let { add(TileKind.TIME to formatElapsed(it)) }
                        }
                        val unlocked = result.newlyUnlocked.mapNotNull { id -> container.content.achievements.firstOrNull { it.id == id } }
                        // The celebration sheet, once per finished lesson; the list below it keeps the toasts for after it is closed.
                        var celebrating by androidx.compose.runtime.saveable.rememberSaveable(result) { mutableStateOf(unlocked.isNotEmpty()) }
                        if (celebrating) BadgeUnlockSheet(unlocked, onContinue = { celebrating = false }, onSeeAll = { celebrating = false; onOpenAchievements() })
                        // The takeover, once per finished lesson, over the complete screen (a promotion is the rarer news).
                        var leagueUp by androidx.compose.runtime.saveable.rememberSaveable(result) { mutableStateOf(phase.isLeaguePromotion) }
                        if (leagueUp) LeagueUpTakeover(result.progress.leagueTier, onContinue = { leagueUp = false })
                        LessonComplete(
                            roomId = roomId, headline = headline, onHearHeadline = { Speech.get(context).speak(headline, Course.ENGLISH) },
                            tiles = tiles,
                            // The XP lines use the server's own count of right answers, and add up to the award.
                            xpLines = LessonXp.breakdown(result.correct ?: correct, total, result.xpGain),
                            correct = correct, total = total, heartsBonus = result.heartsBonus,
                            achievements = unlocked.map { it.title to it.description }, missed = state.missed,
                            continueLabel = if (vm.nextLessonId != null) "Continue to next lesson" else "Back to Learn",
                            onContinue = { if (vm.nextLessonId != null) vm.continueToNextLesson() else onExit() },
                        ) {
                            if (showReminderCard) {
                                LessonReminderCard(
                                    onRemindMe = {
                                        showReminderCard = false
                                        scope.launch {
                                            // Asks for the system permission only while undetermined, then writes the streak, practice and recap switches.
                                            container.notificationCards.acceptLessonCard()
                                            container.reminders.onLessonFinished(phase.result.progress)
                                        }
                                    },
                                    onNotNow = {
                                        container.reminderPromptStore.recordNotNow(System.currentTimeMillis())
                                        showReminderCard = false
                                    },
                                )
                            }
                            GeneratedPracticeSection(container, state.lesson.id, course)
                        }
                    }
                    is LessonPhase.QueuedOffline -> OfflineFinishScreen(phase.message, phase.pending.optimisticXpEstimate, state.correctCount, state.total)
                    is LessonPhase.SaveFailed -> Column(
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(AlphonsoTokens.Space.gutter),
                        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3, Alignment.CenterVertically),
                    ) {
                        rememberFirstRunAsset("poses/alphonso-hearts-calm.webp")?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.height(AlphonsoTokens.Space.s12 * 3).clearAndSetSemantics { }) }
                        DsCard {
                            Text(phase.message, style = HeadlineType, color = ds.ink, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                            phase.supportLine?.let { Text(it, style = FootnoteType, color = ds.inkSoft, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth()) }
                        }
                        if (phase.supportLine != null) com.obsidianmedia.learnwithalphonso.ui.support.GetHelpButton(prominent = true)
                        AlphonsoPrimaryButton("Back", onClick = onExit)
                    }
                    is LessonPhase.Error -> Box(Modifier.fillMaxSize().padding(AlphonsoTokens.Space.gutter), contentAlignment = Alignment.Center) { DsEmptyState(phase.message, null, artAsset = "lesson/hmm.webp") }
                }
            }
        }
    }
}

/**
 * The question in the unit's room: the room and HUD on top, Alphonso's bubble over his robe, the answers below. It
 * scrolls; Check and the verdict sheet are pinned at the foot.
 */
@Composable
private fun QuizStage(vm: LessonViewModel, state: LessonUiState, course: Course, container: AppContainer, roomId: String, hearts: Int?, onExit: () -> Unit) {
    val context = LocalContext.current
    val question = state.currentQuestion
    val layout = LessonStage.layout(LocalConfiguration.current.screenHeightDp, question.promptText)
    var started by remember(state.isReinforcing, question.id) { mutableStateOf(false) }
    val answered = state.checked
    val correct = if (answered) vm.isCurrentCorrect() else false
    val expression = LessonStage.expression(picked = !state.picked.isNullOrBlank() || started, verdict = if (answered) correct else null)
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            // A question showing its goal version says so, on the room just above Alphonso's bubble.
            val variantGoal = state.goal?.takeIf { !state.isReinforcing && question.hasVariantForGoal(it) }
            LessonRoom(roomId, expression, layout.roomHeight.dp, layout.alphonsoWidth.dp) {
                Box(Modifier.fillMaxSize()) {
                    Box(Modifier.padding(16.dp)) {
                        LessonHud((state.idx + if (answered) 1 else 0).toFloat() / maxOf(1, state.total), hearts, onExit, valueText = "Question ${state.idx + 1} of ${state.total}")
                    }
                    if (variantGoal != null) Box(Modifier.align(Alignment.BottomStart).padding(start = 16.dp, bottom = 52.dp)) { GoalTagPill(variantGoal) }
                }
            }
            Box(Modifier.padding(horizontal = 16.dp).offset(y = if (layout.size == LessonStage.Size.SMALL) (-36).dp else (-44).dp)) {
                key(state.isReinforcing, question.id) {
                    LessonStageQuestion(
                        container = container, question = question, course = course, vocabImages = container.content.vocabImages,
                        checked = answered, isCorrect = correct, isReinforcing = state.isReinforcing,
                        compact = layout.size == LessonStage.Size.SMALL, picked = state.picked, onPick = vm::pick,
                        onStarted = { started = it }, translationVerdict = state.translationVerdict,
                    )
                }
            }
        }
        when {
            state.isSubmitting -> Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = LocalAlphonsoTokens.current.choice) }
            state.isChecking -> Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) { Text("Checking…", color = LocalAlphonsoTokens.current.ink, modifier = Modifier.semantics { liveRegion = androidx.compose.ui.semantics.LiveRegionMode.Polite }) }
            !answered -> Box(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                LessonEdgeButton("Check", EdgeVariant.PRIMARY, { vm.check() }, enabled = !state.picked.isNullOrBlank())
            }
            else -> {
                val more = state.isReinforcing || state.pendingReinforcement != null || state.idx < state.total - 1
                LessonVerdictSheet(
                    correct = correct, title = if (correct) "Exactly!" else "Not quite",
                    // Only XP the server will pay: a replay pays past the best earlier score only.
                    xp = vm.answerXp(),
                    correctAnswer = question.correctAnswerText,
                    onHearAnswer = { Speech.get(context).speak(question.correctAnswerText, course) },
                    continueLabel = if (more) (if (correct) "Continue" else "Got it") else "Finish",
                    onContinue = vm::continueOrFinish,
                    explanation = {
                        // The sheet already says right or wrong with Alphonso's face: only the one-line why here.
                        Explanation(container, correct, question.explanation, course, question, inSheet = true)
                    },
                    // A wrong answer can be explained in the learner's own language; a right one has nothing to explain.
                    extra = {
                        if (!correct) {
                            val request = remember(question.id, state.picked, course.code) {
                                ExplainRules.wrongAnswer(question.promptText, state.picked.orEmpty(), question.correctAnswerText, course.code)
                            }
                            ExplainInMyLanguage(container, request)
                        }
                    },
                )
            }
        }
    }
}

/**
 * A league promotion: a full-screen takeover, rarer and bigger than an achievement (CD 01, the iOS `LeaguePromotionOverlay`).
 * The tier's colour tints the screen, the shield enters, then "League up!", Alphonso's line and Continue.
 */
@Composable
private fun LeagueUpTakeover(tier: String, onContinue: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val tierColor = LeagueTierPalette.color(tier)
    val label = tier.replaceFirstChar { it.uppercase() }
    androidx.compose.ui.window.Dialog(
        onDismissRequest = onContinue,
        properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Box(Modifier.fillMaxSize().background(ds.surface).background(tierColor.copy(alpha = 0.15f))) {
            Column(
                Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(AlphonsoTokens.Space.gutter),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s5, Alignment.CenterVertically),
            ) {
                Icon(painterResource(R.drawable.ds_league), null, tint = tierColor, modifier = Modifier.size(AlphonsoTokens.Space.s12 * 2))
                Text("League up!", style = DisplayType, color = ds.ink, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
                Text("You've been promoted to $label!", style = BodyType, color = ds.ink, textAlign = TextAlign.Center)
                LessonEdgeButton("Continue", EdgeVariant.PRIMARY, onContinue)
            }
        }
    }
}

/**
 * The words to learn as one scrolling list, used at the largest text sizes (a fixed card would clip its words). Drawn in
 * the design system like the card deck: DS tokens and type, and a drawn speaker button instead of the 🔊 emoji, whose
 * look and name depended on the device's emoji font (audit Android A-17).
 */
@Composable
private fun VocabScreen(container: AppContainer, lesson: Lesson, items: List<VocabItem>, course: Course, onStart: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val context = LocalContext.current
    Column(Modifier.fillMaxSize().padding(AlphonsoTokens.Space.gutter), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
        Text("Vocabulary · ${lesson.subtitle}", style = FootnoteType, color = ds.actionText)
        Text(lesson.title, style = TitleType, color = ds.brand, modifier = Modifier.semantics { heading() })
        Text("${items.size} word${if (items.size == 1) "" else "s"} to learn before you practice.", style = BodyType, color = ds.inkSoft)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
            items.forEach { item ->
                DsCard {
                    item.image?.let { VocabImage(it) }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                        Text(item.term, style = HeadlineType, color = ds.brand, modifier = Modifier.weight(1f, fill = false))
                        Box(
                            Modifier.size(AlphonsoTokens.Space.minTouch).clip(CircleShape).background(ds.choiceTint)
                                .clickable(role = Role.Button, onClickLabel = "Hear ${item.term}") { Speech.get(context).speak(item.term, course) }
                                .semantics { contentDescription = "Hear ${item.term}" },
                            contentAlignment = Alignment.Center,
                        ) { DsIcon(R.drawable.ds_speaker, ds.choice, 20.dp) }
                    }
                    if (item.meaning.isNotEmpty()) Text(item.meaning, style = FootnoteType, color = ds.inkSoft)
                    if (item.example.isNotEmpty()) Text(item.example, style = FootnoteType.copy(fontStyle = FontStyle.Italic), color = ds.inkSoft)
                    ExplainInMyLanguage(container, ExplainRules.word(item.term, item.example, course.code))
                }
            }
        }
        LessonEdgeButton("Start practice", EdgeVariant.PRIMARY, onStart)
    }
}

@Composable
internal fun OfflineFinishScreen(message: String, estimate: Int, correct: Int, total: Int) {
    val ds = LocalAlphonsoTokens.current
    val pose = rememberFirstRunAsset("lesson/happy.webp")
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(AlphonsoTokens.Space.gutter),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3, Alignment.CenterVertically),
    ) {
        pose?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.height(AlphonsoTokens.Space.s12 * 3).clearAndSetSemantics { }) }
        Text(message, style = TitleType, color = ds.ink, textAlign = TextAlign.Center)
        DsCard {
            // "Up to", as on iOS: a replay earns only past its best, which this screen may not know offline.
            Text("Up to +$estimate XP once it syncs", style = HeadlineType, color = ds.actionText, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            Text("A lesson you've already finished only earns XP for a better score.", style = FootnoteType, color = ds.inkSoft, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            Text("$correct/$total correct", style = BodyType, color = ds.inkSoft, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        }
    }
}

/**
 * Shown instead of the lesson when the server refuses it as not unlocked yet (start-lesson-session's 409
 * lesson-locked), before any of it is played: its finish could never be saved. The web lesson page says the same.
 */
@Composable
internal fun LessonLockedContent(onBack: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(AlphonsoTokens.Space.gutter),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3, Alignment.CenterVertically),
    ) {
        Text(
            LessonLockedCopy.TITLE, style = HeadlineType, color = ds.ink, textAlign = TextAlign.Center,
            modifier = Modifier.semantics { heading(); liveRegion = LiveRegionMode.Polite },
        )
        Text(LessonLockedCopy.MESSAGE, style = BodyType, color = ds.inkSoft, textAlign = TextAlign.Center)
        LessonEdgeButton(LessonLockedCopy.BACK_TITLE, EdgeVariant.PRIMARY, onBack)
    }
}

/**
 * Shown instead of the lesson when it cannot start at 0 hearts, matching iOS OutOfHeartsSheet and the web's
 * HeartsModal: a live countdown to the refill, "Use 50 XP for a heart" (online only) and "Review instead",
 * because review and practice never cost hearts. Every path leads somewhere.
 */
@Composable
internal fun OutOfHeartsContent(
    model: OutOfHeartsModel,
    isOnline: Boolean,
    buying: Boolean,
    buyMessage: String?,
    onBuy: () -> Unit,
    onRefillDue: () -> Unit,
    onReviewInstead: () -> Unit,
    /** The in-context "tell me when a heart is back" card (draws nothing when it should not show). */
    notificationCard: @Composable () -> Unit = {},
) {
    val ds = LocalAlphonsoTokens.current
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(model) {
        var refillHandled = false
        while (true) {
            now = System.currentTimeMillis()
            if (!refillHandled && model.isRefillDue(now)) {
                refillHandled = true
                onRefillDue()
            }
            delay(1_000)
        }
    }
    val pose = rememberFirstRunAsset("poses/alphonso-hearts-calm.webp")
    // The lesson behind it, dimmed; the sheet rises from the foot with Alphonso calm on top.
    Box(Modifier.fillMaxSize().background(ds.heroB.copy(alpha = 0.45f)), contentAlignment = Alignment.BottomCenter) {
        val shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet)
        Column(
            Modifier.fillMaxWidth().clip(shape).background(ds.surface).verticalScroll(rememberScrollState()).padding(AlphonsoTokens.Space.gutter),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
        ) {
            pose?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.height(AlphonsoTokens.Space.s12 * 3).clearAndSetSemantics { }) }
            Text(OutOfHeartsModel.TITLE, style = DisplayType, color = ds.brand, modifier = Modifier.semantics { heading() })
            // The model's sentence, with the countdown in the heart colour so it reads at a glance.
            val message = model.message(now)
            val countdown = model.countdown(now)
            val annotated = buildAnnotatedString {
                val at = countdown?.let { message.indexOf(it) } ?: -1
                if (countdown == null || at < 0) append(message) else {
                    append(message.substring(0, at))
                    withStyle(SpanStyle(color = ds.heart, fontWeight = FontWeight.Bold)) { append(countdown) }
                    append(message.substring(at + countdown.length))
                }
            }
            Text(
                annotated, style = BodyType, color = ds.inkSoft, textAlign = TextAlign.Center,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
            Row(
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2),
                modifier = Modifier.semantics(mergeDescendants = true) { contentDescription = "${model.hearts} hearts" },
            ) {
                Icon(painterResource(R.drawable.ds_heart_solid), null, tint = ds.heart, modifier = Modifier.size(AlphonsoTokens.Space.s12 + AlphonsoTokens.Space.s1))
                Text("${model.hearts}", style = NumeralType, color = ds.heart, modifier = Modifier.clearAndSetSemantics { })
            }
            if (model.showsBuy(isOnline)) {
                if (buying) CircularProgressIndicator(color = ds.choice)
                else LessonEdgeButton(OutOfHeartsModel.BUY_TITLE, EdgeVariant.PRIMARY, onBuy)
            }
            buyMessage?.let { Text(it, style = CaptionType, color = ds.wrongInk, textAlign = TextAlign.Center) }
            LessonEdgeButton(OutOfHeartsModel.REVIEW_INSTEAD_TITLE, EdgeVariant.SECONDARY, onReviewInstead)
            notificationCard()
        }
    }
}

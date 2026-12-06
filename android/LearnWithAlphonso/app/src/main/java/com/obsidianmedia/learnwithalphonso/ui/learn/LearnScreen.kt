package com.obsidianmedia.learnwithalphonso.ui.learn

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.BuildConfig
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.firstrun.PlacementOffer
import com.obsidianmedia.learnwithalphonso.core.logic.FoldRow
import com.obsidianmedia.learnwithalphonso.core.logic.FoldUnit
import com.obsidianmedia.learnwithalphonso.core.logic.HeartsEconomy
import com.obsidianmedia.learnwithalphonso.core.logic.LearnFold
import com.obsidianmedia.learnwithalphonso.core.logic.LearnHeroCopy
import com.obsidianmedia.learnwithalphonso.core.logic.LearnLayout
import com.obsidianmedia.learnwithalphonso.core.logic.LearnSection
import com.obsidianmedia.learnwithalphonso.core.logic.PathReadySheet
import com.obsidianmedia.learnwithalphonso.core.logic.StreakDisplay
import com.obsidianmedia.learnwithalphonso.core.logic.StreakFreezeCopy
import com.obsidianmedia.learnwithalphonso.core.logic.UnitRooms
import com.obsidianmedia.learnwithalphonso.core.net.LessonCompletionProgress
import com.obsidianmedia.learnwithalphonso.core.path.LearningPath
import com.obsidianmedia.learnwithalphonso.core.sync.DeadLetterNotice
import com.obsidianmedia.learnwithalphonso.core.sync.PendingSyncNotice
import com.obsidianmedia.learnwithalphonso.data.DeadLetterDismissals
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoRowCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsChip
import com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialog
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialogTitle
import com.obsidianmedia.learnwithalphonso.ui.components.DsOverline
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.rememberFirstRunAsset
import com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModals
import com.obsidianmedia.learnwithalphonso.ui.path.PathUi
import com.obsidianmedia.learnwithalphonso.ui.path.PathViewModel
import com.obsidianmedia.learnwithalphonso.ui.social.ToastBanner
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

val Course.flag: String get() = when (this) { Course.ENGLISH -> "🇬🇧"; Course.FRENCH -> "🇫🇷"; Course.SPANISH -> "🇪🇸" }
val Course.displayName: String get() = when (this) { Course.ENGLISH -> "English"; Course.FRENCH -> "French"; Course.SPANISH -> "Spanish" }

/**
 * The two lines about queued work (LessonBrowserView.swift): finished lessons and review answers still saved only on
 * this phone, with a "Sync now" that survives the screen, and lessons the server permanently rejected, with a way to
 * contact support. Slim lines after the map; the list gives the gutter.
 */
@Composable
private fun SyncNotices(container: AppContainer, vm: LearnViewModel) {
    val ds = LocalAlphonsoTokens.current
    val lessons by vm.pendingLessons.collectAsState()
    val reviewAnswers by vm.pendingReviewAnswers.collectAsState()
    val syncing by container.syncCoordinator.syncing.collectAsState()
    val isConnected by container.connectivity.isConnected.collectAsState()
    val dead by vm.deadLetters.collectAsState()
    val dismissals = remember { DeadLetterDismissals(container.prefs) }
    val uriHandler = LocalUriHandler.current
    var dismissed by remember { mutableStateOf(dismissals.dismissed) }
    // The list starts empty before the first read: pruning then would forget every dismissal.
    LaunchedEffect(dead) {
        dismissals.prune(dead.map { it.identity })
        dismissed = dismissals.dismissed
    }

    val hourglass = rememberFirstRunAsset("poses/alphonso-refill-hourglass.webp")
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        PendingSyncNotice.message(lessons, reviewAnswers, isConnected)?.let { message ->
            DsCard(padding = AlphonsoTokens.Space.s3) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                    hourglass?.let { androidx.compose.foundation.Image(it, null, contentScale = androidx.compose.ui.layout.ContentScale.Fit, modifier = Modifier.heightIn(max = AlphonsoTokens.Space.s12 + AlphonsoTokens.Space.s2).clearAndSetSemantics { }) }
                    Text(message, style = FootnoteType, color = ds.inkSoft, modifier = Modifier.weight(1f))
                    DsCompactButton(
                        if (syncing) PendingSyncNotice.SYNCING_TITLE else PendingSyncNotice.SYNC_NOW_TITLE, { container.syncCoordinator.syncNow() },
                        primary = true, enabled = !syncing,
                    )
                }
            }
        }
        val visible = DeadLetterNotice.visible(dead.map { it.identity }, dismissed)
        DeadLetterNotice.message(visible.size)?.let { message ->
            DsCard(padding = AlphonsoTokens.Space.s3, fill = ds.wrongTint) {
                Text(message, style = FootnoteType, color = ds.wrongInk)
                Row(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                    DsCompactButton(DeadLetterNotice.CONTACT_TITLE, {
                        val reasons = dead.filter { it.identity in visible }.map { it.reason }
                        // No mail app installed: the notice stays, and there is nothing to crash on.
                        runCatching { uriHandler.openUri(DeadLetterNotice.supportMailUri(visible, reasons, BuildConfig.VERSION_NAME)) }
                    }, primary = true)
                    DsCompactButton(DeadLetterNotice.DISMISS_TITLE, { dismissals.dismiss(visible); dismissed = dismissals.dismissed })
                }
            }
        }
    }
}

/**
 * Port of LessonBrowserView.swift, Learn tab "Option A" (lessons first). Top to bottom: the slim status row, the Up next hero,
 * the climbing map of the current unit directly under it (nothing between them: [LearnLayout]), the slim notices, then the
 * "Next units" header and the folded units. Everything else that used to sit above the lessons has its own home: Rehearsals
 * and Journeys on Practice, the team mission and the weekly challenges on Profile, "Your path is ready" as a one-time sheet
 * here, the freeze-saved notice as a toast, Review and Fix as the hero's chip.
 *
 * The view-model and the path view-model come from the tab host, which keeps them fresh whichever tab is open.
 */
@Composable
fun LearnScreen(
    container: AppContainer,
    vm: LearnViewModel,
    pathVm: PathViewModel,
    /** A cover the host has up (the first run, the name prompt, the notifications screen): the path-ready sheet waits for it. */
    coverUp: Boolean,
    onOpenLesson: (Course, String) -> Unit,
    onOpenReview: (Course) -> Unit,
    onOpenPlacement: (Course) -> Unit,
    onOpenSettings: () -> Unit,
    onOpenPath: () -> Unit = {},
    onBuildPath: () -> Unit = {},
) {
    val state by vm.state.collectAsState()
    val progress by vm.progress.collectAsState()
    val dueCount by vm.dueCount.collectAsState()
    val ds = LocalAlphonsoTokens.current
    val units = state.unitsForLevel(container.content)
    val listState = rememberLazyListState()

    // Every visit, not just the first: a freeze a lesson just spent shows on return (the view-model reads the server's record).
    androidx.lifecycle.compose.LifecycleResumeEffect(vm) {
        vm.refresh()
        onPauseOrDispose { }
    }

    val pathUi by pathVm.ui.collectAsState()
    val readyPath = (pathUi as? PathUi.Ready)?.path

    // Round 6.1 Learn fold: finished units fold to one row per run, the current unit is open, later units show a name.
    // In LEARNING order (band by band), like the web's foldUnits: the curriculum interleaves bands, and the server opens
    // lessons only in this order, so the hero's "Back to your level" must not point at the raw array's first undone lesson.
    val courseUnits = remember(state.course, container.content) {
        LearnFold.inLearningOrder(container.content.bundle(state.course).units) { it.level }.map(::foldUnitOf)
    }
    val completedSet = state.completedLessonIds
    val currentUnit = LearnFold.currentUnitOf(courseUnits, completedSet)
    var showAllUnits by rememberSaveable { mutableStateOf(false) }
    val limited = LearnFold.limitAhead(LearnFold.foldLearn(units.map(::foldUnitOf), completedSet), showAllUnits)
    val rows = limited.rows
    var expandedKeys by rememberSaveable { mutableStateOf("") }
    fun isExpanded(key: String) = expandedKeys.split(",").contains(key)
    fun toggle(key: String) { expandedKeys = (expandedKeys.split(",").filter { it.isNotEmpty() && it != key } + if (isExpanded(key)) emptyList() else listOf(key)).joinToString(",") }
    val context = androidx.compose.ui.platform.LocalContext.current
    // The climbing map: one level's climb from the shared model. No timing file, no map (nothing honest to say about minutes).
    val timing = remember { runCatching { com.obsidianmedia.learnwithalphonso.core.logic.LessonTiming.fromJson(context.assets.open("content/lesson-timing.json").bufferedReader().use { it.readText() }) }.getOrNull() }
    val climbUnits = remember(units, container.content) { climbUnitsOf(units, container.content.vocabImages) }
    val climb = remember(climbUnits, completedSet, timing) { timing?.let { com.obsidianmedia.learnwithalphonso.core.logic.LearnMap.of(climbUnits, completedSet, it) } }
    val reduceMotion = com.obsidianmedia.learnwithalphonso.ui.lesson.rememberReduceMotion()
    val unitRooms = remember { runCatching { UnitRooms.fromJson(context.assets.open("content/unit-rooms.json").bufferedReader().use { it.readText() }) }.getOrDefault(emptyMap()) }
    var showFreezeShop by rememberSaveable { mutableStateOf(false) }

    // The placement offer (PlacementOffer in the core): the unit header's quiet "Take placement" link, only while it is offered.
    var offerDismissed by remember(state.course) { mutableStateOf(container.prefs.getBoolean(PlacementOffer.dismissKey(state.course.code), false)) }
    val firstRunLevel by produceState<String?>(null) { value = runCatching { container.learnerProfileClient.fetch().answers.level }.getOrNull() }
    val offerStyle = if (state.placementTaken == null) PlacementOffer.Style.NONE
        else PlacementOffer.style(firstRunLevel, placementTaken = state.placementTaken == true, dismissed = offerDismissed, surface = PlacementOffer.Surface.LEARN)
    val showsPlacementLink = LearnLayout.showsPlacementLink(state.placementTaken, onboardingSettled = !coverUp, offerLive = offerStyle != PlacementOffer.Style.NONE)

    // ---- The hero: what Start opens, the review chip, and the way back to the learner's own level.
    val fixLessonIds = remember(readyPath) { LearnHeroCopy.fixLessonIds(readyPath?.fix?.items.orEmpty()) }
    val reviewTotal = LearnHeroCopy.reviewTotal(dueCount, fixLessonIds)
    val ownLevel = currentUnit?.lessonId?.let { id -> container.content.bundle(state.course).units.firstOrNull { u -> u.lessons.any { it.id == id } }?.level }
    val homeLevel = LearnHeroCopy.backToLevel(ownLevel, state.selectedLevel)
    fun openReviewChip() {
        when (val tap = LearnHeroCopy.reviewTap(dueCount, fixLessonIds)) {
            LearnHeroCopy.ReviewTap.Review -> onOpenReview(state.course)
            is LearnHeroCopy.ReviewTap.Lesson -> onOpenLesson(state.course, tap.id)
            LearnHeroCopy.ReviewTap.Nothing -> Unit
        }
    }

    // ---- "Your path is ready": a one-time sheet, never over anything else, recorded as seen only when it really appears.
    var pathReadyShowing by remember { mutableStateOf(false) }
    var pathReadySnapshot by remember { mutableStateOf<LearningPath?>(null) }
    var pathReadyOwner by remember { mutableStateOf<String?>(null) }
    var pathReadySeenKey by remember { mutableStateOf<String?>(null) }
    val modalsOpen by PushTapModals.open.collectAsState()
    val userId = container.session.userId
    val currentOwner = PathReadySheet.owner(userId, state.course.code)
    val hasCompletedLesson = completedSet.isNotEmpty()
    // The path belongs to the course on screen (the host's path view-model is keyed by the active course).
    val pathMatchesCourse = pathVm.courseCode == state.course.code
    LaunchedEffect(readyPath?.goalIsSuggested, hasCompletedLesson, coverUp, modalsOpen, currentOwner, pathMatchesCourse, pathReadyShowing) {
        val path = readyPath ?: return@LaunchedEffect
        val id = userId ?: return@LaunchedEffect
        if (!pathMatchesCourse || !PathReadySheet.canPresent(coverUp, modalsOpen, pathReadyShowing)) return@LaunchedEffect
        // A moment after everything settles; any change of the keys above starts this over.
        delay(1_500)
        val key = PathReadySheet.seenKey(id, state.course.code)
        if (!PathReadySheet.shouldShow(path.goalIsSuggested, container.prefs.getBoolean(key, false), hasCompletedLesson)) return@LaunchedEffect
        pathReadySnapshot = path
        pathReadyOwner = currentOwner
        pathReadySeenKey = key
        pathReadyShowing = true
    }
    // A sheet for another account or course is put away at once.
    LaunchedEffect(currentOwner, pathReadyOwner, pathReadyShowing) {
        if (pathReadyShowing && !PathReadySheet.ownedBy(pathReadyOwner, currentOwner)) pathReadyShowing = false
    }

    // The hero compresses a little as the list scrolls (scale only; held still under reduced motion).
    val heroCompress by remember {
        derivedStateOf {
            when {
                listState.firstVisibleItemIndex >= 2 -> 1f
                listState.firstVisibleItemIndex == 1 -> (listState.firstVisibleItemScrollOffset / 400f).coerceIn(0f, 1f)
                else -> 0f
            }
        }
    }

    Box(Modifier.fillMaxSize().background(ds.surface)) {
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                CoursePicker(state.course, onSelect = { picked -> container.activeCourse.set(picked); vm.selectCourse(picked) })
                Spacer(Modifier.weight(1f))
                Text("Learn with Alphonso", style = HeadlineType, color = ds.ink)
                Spacer(Modifier.weight(1f))
                IconButton(onClick = onOpenSettings) { Icon(Icons.Filled.Settings, contentDescription = "Settings", tint = ds.actionText) }
            }
            ToastBanner(state.notice, onClear = vm::clearNotice)
            LazyColumn(state = listState, contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
                // Stable keys on every item: the sections come and go as data loads, and unkeyed items shifting index is the one
                // way a lazy list can show a row twice. The top of the list is LearnLayout.top, in that order: nothing is ever
                // drawn between the hero and the map.
                LearnLayout.top(hasClimb = climb != null).forEach { section ->
                    when (section) {
                        // The slim status row (streak with its protected mark, hearts, XP, league). The streak pill opens the freeze shop.
                        LearnSection.STATUS -> item(key = "header") {
                            StatusHeader(
                                progress, showFreezeShop = showFreezeShop, onToggleFreezeShop = { showFreezeShop = !showFreezeShop },
                                onBuyStreakFreeze = vm::buyStreakFreeze, freezeSaved = state.freezeSavedOn != null,
                            )
                        }
                        LearnSection.HERO -> climb?.let { c ->
                            item(key = "learn-hero") {
                                val unit = units.firstOrNull { it.id == c.unitId }
                                val unitIndex = container.content.bundle(state.course).units.indexOfFirst { it.id == c.unitId }.coerceAtLeast(0)
                                LearnUpNextHero(
                                    HeroModel(
                                        kicker = if (c.next == null) LearnHeroCopy.doneKicker(c.strip.number, c.strip.count, c.strip.name)
                                            else LearnHeroCopy.kicker(c.strip.number, c.strip.name),
                                        title = c.next?.title ?: "You reached the top",
                                        subtitle = c.next?.coverage ?: "Every lesson in this level is done. Nice climbing!",
                                        roomId = unit?.let { unitRooms[it.id] } ?: LearnFold.roomArtFor(unitIndex),
                                        reviewCount = reviewTotal,
                                        finished = c.next == null,
                                        backToLevel = homeLevel,
                                    ),
                                    HeroActions(
                                        onBackToLevel = { homeLevel?.let { vm.selectLevel(it) } },
                                        onStart = { c.next?.let { onOpenLesson(state.course, it.lessonId) } },
                                        onReview = ::openReviewChip,
                                        // No goal yet: straight to the planner (the road has nothing to show). With one: the road.
                                        onPath = { if (pathUi is PathUi.None) onBuildPath() else onOpenPath() },
                                    ),
                                    reduceMotion = reduceMotion,
                                    modifier = Modifier.graphicsLayer {
                                        val k = if (reduceMotion) 0f else heroCompress
                                        transformOrigin = TransformOrigin(0.5f, 0f)
                                        scaleX = 1f - 0.04f * k
                                        scaleY = 1f - 0.04f * k
                                    },
                                )
                            }
                        }
                        // The climbing map: this level's current unit as a climb, with the start sheet for the next lesson.
                        LearnSection.MAP -> climb?.let { c ->
                            item(key = "learn-climb") {
                                LearnClimbMap(c, continueLessonId = currentUnit?.lessonId, reduceMotion = reduceMotion, onOpenLesson = { id -> onOpenLesson(state.course, id) })
                            }
                        }
                        LearnSection.NOTICES -> item(key = "notices") { SyncNotices(container, vm) }
                    }
                }
                item(key = "levels") {
                    Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                        NextUnitsRow(showsPlacementLink) { onOpenPlacement(state.course) }
                        UnitsHeader(state.selectedLevel, units, state.completedLessonIds, onSelect = vm::selectLevel)
                    }
                }
                rows.forEach { row ->
                    when (row) {
                        is FoldRow.DoneRun -> {
                            val open = isExpanded(row.key)
                            item(key = row.key) {
                                FoldHeaderRow("${LearnFold.runLabel(row)} · ${row.done} / ${row.total}", open, "Finished", onClick = { toggle(row.key) })
                            }
                            if (open) units.filter { it.id in row.unitIds }.forEach { unit -> unitItems(unit, state.completedLessonIds, state.course, onOpenLesson) }
                        }
                        is FoldRow.UnitRow -> {
                            val unit = units.first { it.id == row.unitId }
                            val open = row.current || isExpanded(row.key)
                            // The current unit IS the map above, so its lessons are not listed twice. Without a map (no timing
                            // file) the list is the only way in, so it stays.
                            if (row.current) {
                                if (climb == null) unitItems(unit, state.completedLessonIds, state.course, onOpenLesson)
                            } else {
                                item(key = row.key) {
                                    FoldHeaderRow("${unit.eyebrow} · ${unit.title}", open, "Ahead", onClick = { toggle(row.key) })
                                }
                                if (open) unit.lessons.forEachIndexed { i, l -> lessonItem(l, i, state.completedLessonIds, state.course, onOpenLesson) }
                            }
                        }
                    }
                }
                if (limited.hidden > 0) {
                    item(key = "show-all-units") {
                        TextButton(onClick = { showAllUnits = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                            Text("Show all units in ${state.selectedLevel} (${limited.hidden} more)", color = ds.ink, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
        // A freeze saved the streak: a toast over the top of Learn, once per saved day (the same seen record as before).
        state.freezeSavedOn?.let { savedOn ->
            val shownStreak = progress?.let { StreakDisplay.shown(it, System.currentTimeMillis()).streak } ?: 0
            FreezeSavedToast(
                StreakFreezeCopy.savedBody(savedOn == vm.today(), shownStreak, progress?.streakFreezes ?: 0),
                onDone = vm::dismissFreezeSaved,
                modifier = Modifier.align(Alignment.TopCenter).padding(start = AlphonsoTokens.Space.gutter, end = AlphonsoTokens.Space.gutter, top = 56.dp),
            )
        }
        val snapshot = pathReadySnapshot
        if (pathReadyShowing && snapshot != null && PathReadySheet.ownedBy(pathReadyOwner, currentOwner)) {
            PathReadySheetUi(
                snapshot, container, state.course,
                PathReadyActions(
                    // Recorded now that the sheet is really on screen, never before.
                    onShown = { pathReadySeenKey?.let { container.prefs.edit().putBoolean(it, true).apply() } },
                    onSaved = { pathVm.reload(quiet = true) },
                    onChangeTarget = { pathReadyShowing = false; onBuildPath() },
                    onClose = { pathReadyShowing = false },
                ),
            )
        }
    }
}

/** "Next units" with a quiet "Take placement" link, shown only while placement is still offered (it replaces the offer cards). */
@Composable
private fun NextUnitsRow(showsPlacementLink: Boolean, onPlacement: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text("Next units", style = HeadlineType, color = ds.ink, modifier = Modifier.weight(1f).semantics { heading() })
        if (showsPlacementLink) {
            Text(
                "Take placement ›", style = FootnoteType, color = ds.actionText,
                modifier = Modifier.heightIn(min = 48.dp).clickable(role = Role.Button, onClickLabel = "Take the placement test", onClick = onPlacement)
                    .padding(horizontal = AlphonsoTokens.Space.s2).wrapContentHeight(Alignment.CenterVertically),
            )
        }
    }
}

private fun foldUnitOf(u: com.obsidianmedia.learnwithalphonso.core.content.Unit) = FoldUnit(u.id, u.eyebrow, u.title, u.lessons.map { it.id })

private fun androidx.compose.foundation.lazy.LazyListScope.unitItems(
    unit: com.obsidianmedia.learnwithalphonso.core.content.Unit, completed: Set<String>, course: Course, onOpenLesson: (Course, String) -> kotlin.Unit,
) {
    item(key = "unit-${unit.id}") {
        DsOverline("${unit.eyebrow} · ${unit.title}", Modifier.padding(top = 8.dp))
    }
    unit.lessons.forEachIndexed { index, lesson -> lessonItem(lesson, index, completed, course, onOpenLesson) }
}

private fun androidx.compose.foundation.lazy.LazyListScope.lessonItem(
    lesson: com.obsidianmedia.learnwithalphonso.core.content.Lesson, index: Int, completed: Set<String>, course: Course, onOpenLesson: (Course, String) -> kotlin.Unit,
) {
    item(key = lesson.id) {
        val ds = LocalAlphonsoTokens.current
        val accent = when {
            lesson.id in completed -> ds.line
            index == 0 -> ds.flame
            else -> ds.actionText
        }
        AlphonsoRowCard(lesson.title, lesson.subtitle, accent = accent, modifier = Modifier.clickable { onOpenLesson(course, lesson.id) })
    }
}

/** A folded run or a later unit: one slim row; tap to open in place. 48dp minimum, wraps rather than clips at large font. */
@Composable
private fun FoldHeaderRow(label: String, open: Boolean, kind: String, onClick: () -> kotlin.Unit) {
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(shape).background(ds.card).border(2.dp, ds.line, shape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) {
                contentDescription = "$kind, $label"
                stateDescription = if (open) "Expanded" else "Collapsed"
            }
            .padding(horizontal = AlphonsoTokens.Space.s4, vertical = AlphonsoTokens.Space.s3),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
    ) {
        Text(label, style = FootnoteType, color = ds.inkSoft, modifier = Modifier.weight(1f))
        Text(if (open) "▾" else "▸", style = CaptionType, color = ds.inkSoft)
    }
}

@Composable
fun CoursePicker(course: Course, onSelect: (Course) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val ds = LocalAlphonsoTokens.current
    TextButton(onClick = { open = true }, modifier = Modifier.semantics { contentDescription = "Course: ${course.displayName}" }) {
        Text("${course.flag} ${course.code.uppercase()}", style = FootnoteType, color = ds.actionText, fontWeight = FontWeight.SemiBold)
    }
    if (open) {
        DsDialog({ open = false }) {
            DsDialogTitle("Course")
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                Course.entries.forEach { c ->
                    DsChip("${c.flag} ${c.displayName}", c == course, onClick = { open = false; onSelect(c) }, modifier = Modifier.fillMaxWidth())
                }
            }
            DsCompactButton("Cancel", { open = false })
        }
    }
}

/**
 * The units header: the band's name and how far through it the learner is, with the level picker as a compact menu
 * (the web's select beside the same heading). One menu instead of five capsules.
 */
@Composable
private fun UnitsHeader(selected: String, units: List<com.obsidianmedia.learnwithalphonso.core.content.Unit>, completed: Set<String>, onSelect: (String) -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val name = LEVELS.firstOrNull { it.first == selected }?.second ?: ""
    val lessons = units.flatMap { it.lessons }
    val percent = if (lessons.isEmpty()) 0 else Math.round(100f * lessons.count { it.id in completed } / lessons.size)
    var open by remember { mutableStateOf(false) }
    // At large font scales the menu drops under the title (as on iOS) so neither is cut off.
    val stacked = LocalDensity.current.fontScale >= 1.3f
    val title: @Composable (Modifier) -> kotlin.Unit = { m ->
        Column(m.semantics(mergeDescendants = true) { heading() }) {
            Text("$selected · $name", style = HeadlineType, color = ds.ink)
            Text("$percent% complete", style = CaptionType, color = ds.inkSoft)
        }
    }
    val menu: @Composable () -> kotlin.Unit = {
        Box {
            val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
            Row(
                Modifier.heightIn(min = 48.dp).clip(shape).background(ds.card).border(2.dp, ds.line, shape)
                    .clickable(role = Role.Button, onClickLabel = "Change level", onClick = { open = true })
                    .semantics(mergeDescendants = true) { contentDescription = "Level: $selected, $name" }
                    .padding(horizontal = AlphonsoTokens.Space.s3),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1),
            ) {
                Text(selected, style = FootnoteType, fontWeight = FontWeight.Bold, color = ds.ink)
                Text("▾", style = CaptionType, color = ds.inkSoft)
            }
            DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                LEVELS.forEach { (id, levelName) ->
                    DropdownMenuItem(
                        text = { Text("$id · $levelName", color = ds.ink) },
                        onClick = { open = false; onSelect(id) },
                        modifier = Modifier.semantics { contentDescription = "$id $levelName${if (id == selected) ", selected" else ""}" },
                    )
                }
            }
        }
    }
    if (stacked) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) { title(Modifier); menu() }
    } else {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) { title(Modifier.weight(1f)); menu() }
    }
}

/**
 * The slim status row (StatusHeaderView.swift): streak, hearts, XP and league as small pills in one line. Android has no
 * cross-tab top bar, so the stats stay here. The streak pill is also the way to the streak-freeze shop, and the shop row is
 * where the zero-freezes line lives now. [freezeSaved] puts the snowflake on the pill while the "freeze saved your streak"
 * toast is up. Nothing when no cache yet.
 */
@Composable
fun StatusHeader(
    progress: LessonCompletionProgress?, showFreezeShop: Boolean = false, onToggleFreezeShop: (() -> Unit)? = null, onBuyStreakFreeze: (() -> Unit)? = null,
    freezeSaved: Boolean = false,
) {
    if (progress == null) return
    val ds = LocalAlphonsoTokens.current
    val reduceMotion = com.obsidianmedia.learnwithalphonso.ui.lesson.rememberReduceMotion()
    // The streak as it reads today (StreakDisplay, the server's own rule): alive only by a freeze reads as protected,
    // and a run the next lesson would restart reads 0 instead of the old number.
    val streak = StreakDisplay.shown(progress, System.currentTimeMillis())
    var showFreezeInfo by rememberSaveable { mutableStateOf(false) }
    if (showFreezeInfo) StreakFreezeSheet(progress.streakFreezes, onDismiss = { showFreezeInfo = false })
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // A FlowRow, so at a large font size the pills wrap onto a second line instead of clipping.
        @OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
        androidx.compose.foundation.layout.FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            // Missed days a streak freeze covers (or one that just did): the snowflake the freeze row uses, as on iOS.
            StatPill(
                "🔥", "${streak.streak}", StreakDisplay.accessibilityLabel(streak),
                PillExtras(
                    hint = if (streak.state == StreakDisplay.State.PROTECTED || (freezeSaved && streak.streak > 0)) "❄️" else null,
                    onClick = onToggleFreezeShop, stateText = if (showFreezeShop) "Streak freezes shown" else "Double tap for streak freezes",
                    flicker = !reduceMotion && streak.streak > 0,
                ),
            )
            HeartsPill(progress)
            StatPill("⭐", "${progress.xp}", "XP: ${progress.xp}")
            Spacer(Modifier.weight(1f))
            Text(
                progress.leagueTier.replaceFirstChar { it.uppercase() },
                color = ds.onHero,
                style = CaptionType,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.clip(CircleShape).background(LeagueTierPalette.color(progress.leagueTier)).padding(horizontal = 10.dp, vertical = 4.dp),
            )
        }
        if (onBuyStreakFreeze != null && showFreezeShop) {
            // A card like the other Learn rows (parchment, hairline edge), so the words never sit straight on the garden photo.
            // Ink on parchment, and the buy button is the secondary button: moss text alone is under 4.5:1 on Studio Ink's parchment.
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(ds.card).border(1.dp, ds.line, RoundedCornerShape(14.dp)).padding(start = 12.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
            ) {
                Text("❄️ ${StreakFreezeCopy.countText(progress.streakFreezes)}", style = FootnoteType, color = ds.ink,
                    // The count is also the way in to "How streak freezes work" (A1): a 48dp button, spoken as the count and what it opens.
                    modifier = Modifier.weight(1f).heightIn(min = AlphonsoTokens.Space.minTouch)
                        .clickable(role = Role.Button, onClickLabel = "How streak freezes work", onClick = { showFreezeInfo = true })
                        .semantics { contentDescription = "${StreakFreezeCopy.countText(progress.streakFreezes)}. What are streak freezes?" }
                        .wrapContentHeight(Alignment.CenterVertically),
                )
                DsCompactButton("Buy freeze ($STREAK_FREEZE_XP_COST XP)", onBuyStreakFreeze)
            }
            // A3: with none in hand, say what earns the next one. It shows with the freeze row (the pill is the way here), not on Learn's face.
            if (progress.streakFreezes == 0) Text(StreakFreezeCopy.zeroFreezesLine(streak.streak), style = FootnoteType, color = ds.inkSoft)
        }
    }
}

/** What a stat pill can add to its icon, value and spoken label: a hint, a tap with its state, a flickering icon. */
private class PillExtras(val hint: String? = null, val onClick: (() -> Unit)? = null, val stateText: String? = null, val flicker: Boolean = false)

@Composable
private fun StatPill(icon: String, value: String, label: String, extras: PillExtras = PillExtras()) {
    val ds = LocalAlphonsoTokens.current
    val onClick = extras.onClick
    val stateText = extras.stateText
    val hint = extras.hint
    val tap = if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier
    Row(
        Modifier.heightIn(min = if (onClick != null) 48.dp else 0.dp).clip(CircleShape).background(ds.card).border(1.dp, ds.line, CircleShape).then(tap).padding(horizontal = 10.dp, vertical = 4.dp)
            .semantics(mergeDescendants = true) { contentDescription = label; if (stateText != null) stateDescription = stateText },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (extras.flicker) FlickeringFlame(icon) else Text(icon, style = FootnoteType)
        Text(value, style = FootnoteType, fontWeight = FontWeight.Bold, color = ds.ink)
        if (hint != null) Text(hint, style = CaptionType, color = ds.inkSoft)
        // A tappable pill says so: the chevron shows (and flips) the streak-freeze shop.
        if (onClick != null) Icon(
            if (stateText != null && stateText.startsWith("Streak freezes shown")) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown,
            contentDescription = null, tint = ds.inkSoft, modifier = Modifier.size(16.dp).clearAndSetSemantics { },
        )
    }
}

/** The streak flame, flickering a little (scale and opacity only). Only drawn when motion is allowed. */
@Composable
private fun FlickeringFlame(icon: String) {
    val t by rememberInfiniteTransition(label = "flame").animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(
            keyframes { durationMillis = 1800; 0f at 0; 0.7f at 300; 0.2f at 650; 1f at 1100; 0.35f at 1500; 0f at 1800 },
            RepeatMode.Restart,
        ),
        label = "flame-t",
    )
    Text(
        icon, style = FootnoteType,
        modifier = Modifier.graphicsLayer { val k = 1f + 0.08f * t; scaleX = k; scaleY = k; alpha = 1f - 0.18f * t; transformOrigin = TransformOrigin(0.5f, 1f) },
    )
}

/**
 * The hearts counter. Below the cap it ticks on its own: a heart that has come due appears without a sync (the same
 * rule the server applies), and the wait for the next one shows beside the count.
 */
@Composable
private fun HeartsPill(progress: LessonCompletionProgress) {
    if (progress.hearts >= HeartsEconomy.MAX_HEARTS) {
        StatPill("❤️", "${progress.hearts}", "Hearts: ${progress.hearts}")
        return
    }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(progress.hearts, progress.heartsRefillAt) {
        while (true) {
            now = System.currentTimeMillis()
            delay(1000)
        }
    }
    val shown = HeartsEconomy.resolveHeartsRefill(progress.hearts, progress.heartsRefillAt?.toLong(), now)
    val wait = HeartsEconomy.nextHeartCountdown(shown.hearts, shown.heartsRefillAt, now)
    StatPill(
        "❤️", "${shown.hearts}",
        if (wait != null) "Hearts: ${shown.hearts}, next heart in $wait" else "Hearts: ${shown.hearts}",
        PillExtras(hint = wait?.let { "+1 in $it" }),
    )
}

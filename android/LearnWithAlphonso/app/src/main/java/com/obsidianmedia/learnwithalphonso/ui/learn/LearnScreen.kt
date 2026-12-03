package com.obsidianmedia.learnwithalphonso.ui.learn

import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import com.obsidianmedia.learnwithalphonso.core.content.hasVariantForGoal
import com.obsidianmedia.learnwithalphonso.core.logic.StreakDisplay
import com.obsidianmedia.learnwithalphonso.core.logic.StreakFreezeCopy
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.ui.semantics.clearAndSetSemantics
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsChip
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialog
import com.obsidianmedia.learnwithalphonso.ui.components.DsDialogTitle
import com.obsidianmedia.learnwithalphonso.ui.components.DsOverline
import com.obsidianmedia.learnwithalphonso.ui.components.DsPill
import com.obsidianmedia.learnwithalphonso.ui.components.DsPillTone
import com.obsidianmedia.learnwithalphonso.ui.components.DsProgressBar
import com.obsidianmedia.learnwithalphonso.ui.components.DsCompactButton
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import com.obsidianmedia.learnwithalphonso.data.DeadLetterDismissals
import com.obsidianmedia.learnwithalphonso.core.sync.PendingSyncNotice
import com.obsidianmedia.learnwithalphonso.core.sync.DeadLetterNotice
import com.obsidianmedia.learnwithalphonso.BuildConfig
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import com.obsidianmedia.learnwithalphonso.core.firstrun.PlacementOffer
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import androidx.lifecycle.viewmodel.compose.viewModel
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.net.LessonCompletionProgress
import com.obsidianmedia.learnwithalphonso.ui.social.ToastBanner
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoRowCard
import com.obsidianmedia.learnwithalphonso.ui.league.TeamMissionCard
import com.obsidianmedia.learnwithalphonso.ui.league.TeamMissionViewModel
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.stateDescription
import com.obsidianmedia.learnwithalphonso.core.logic.CurrentUnit
import com.obsidianmedia.learnwithalphonso.core.logic.HeartsEconomy
import com.obsidianmedia.learnwithalphonso.core.logic.FoldRow
import com.obsidianmedia.learnwithalphonso.core.logic.FoldUnit
import com.obsidianmedia.learnwithalphonso.core.logic.LearnFold
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.rememberFirstRunAsset
import com.obsidianmedia.learnwithalphonso.core.logic.LessonStage
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.size
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.heading
import com.obsidianmedia.learnwithalphonso.R
import com.obsidianmedia.learnwithalphonso.core.logic.LearnRail
import com.obsidianmedia.learnwithalphonso.core.path.PathGoalCard
import com.obsidianmedia.learnwithalphonso.ui.path.PathUi
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import kotlinx.coroutines.launch

val Course.flag: String get() = when (this) { Course.ENGLISH -> "🇬🇧"; Course.FRENCH -> "🇫🇷"; Course.SPANISH -> "🇪🇸" }
val Course.displayName: String get() = when (this) { Course.ENGLISH -> "English"; Course.FRENCH -> "French"; Course.SPANISH -> "Spanish" }

/**
 * The two lines about queued work (LessonBrowserView.swift): finished lessons and review answers still saved only on
 * this phone, with a "Sync now" that survives the screen, and lessons the server permanently rejected, with a way to
 * contact support. Outside the lazy list so it never shifts the continue-lesson scroll target.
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
    PendingSyncNotice.message(lessons, reviewAnswers, isConnected)?.let { message ->
        DsCard(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter, vertical = AlphonsoTokens.Space.s1), padding = AlphonsoTokens.Space.s3) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                hourglass?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.height(AlphonsoTokens.Space.s12 + AlphonsoTokens.Space.s2).clearAndSetSemantics { }) }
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
        DsCard(Modifier.padding(horizontal = AlphonsoTokens.Space.gutter, vertical = AlphonsoTokens.Space.s1), padding = AlphonsoTokens.Space.s3, fill = ds.wrongTint) {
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

/** Port of LessonBrowserView.swift: header, review row, placement banner, band picker, units and lessons. */
@Composable
fun LearnScreen(
    container: AppContainer,
    onOpenLesson: (Course, String) -> Unit,
    onOpenReview: (Course) -> Unit,
    onOpenPlacement: (Course) -> Unit,
    onOpenSettings: () -> Unit,
    onOpenPath: () -> Unit = {},
    onBuildPath: () -> Unit = {},
    onOpenPathRef: (com.obsidianmedia.learnwithalphonso.core.path.PathItemRef) -> Unit = {},
    /** Rehearsals: the plan or the intake (the Learn entry), a stage call, "How did it go?", and the Pro screen. */
    onOpenRehearsal: (mode: String) -> Unit = {},
    onOpenRehearsalStage: (id: String, stage: com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage) -> Unit = { _, _ -> },
    onOpenRehearsalPro: () -> Unit = {},
    /** Journeys: a step KEY pins that step on the journey screen, null opens the journey home. Wired to the journey route by the nav graph. */
    onOpenJourney: (stepKey: String?) -> Unit = {},
) {
    val vm: LearnViewModel = viewModel { LearnViewModel(container.content, container.progressClient, container.syncStore, initialCourse = container.activeCourse.course.value, userId = container.session.userId, freezeSavedSeen = com.obsidianmedia.learnwithalphonso.data.PrefsFreezeSavedSeen(container.prefs, container.session.userId)) }
    val state by vm.state.collectAsState()
    // Learn follows the active course when the account changes. It writes the course only when the learner picks one
    // (below), never its initial state: a screen built from the default must not overwrite the account's saved choice.
    LaunchedEffect(Unit) { container.activeCourse.course.collect { if (it != vm.state.value.course) vm.selectCourse(it) } }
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

    // The team mission: this view-model outlives the screen (kept with the Learn back-stack entry), so refresh on every
    // entry. Null (no team, loading, or a failed refresh) means no card, and no list item either.
    val missionVm: TeamMissionViewModel = viewModel(key = "team-mission-learn") { TeamMissionViewModel(container.progressClient) }
    val teamMission by missionVm.state.collectAsState()
    LaunchedEffect(missionVm) { missionVm.refresh() }

    // Round 6.1 Learn fold: finished units fold to one row per run, the current unit is open, later units show a name.
    // In LEARNING order (band by band), like the web's foldUnits: the curriculum interleaves bands, and the server opens
    // lessons only in this order, so the map's "Continue" must not point at the raw array's first undone lesson.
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
    val scope = rememberCoroutineScope()
    // The one path view-model for this course: the rail card reads its goal, and the card opened from the rail shows it in full.
    val pathVm = com.obsidianmedia.learnwithalphonso.ui.path.rememberPathViewModel(container, state.course)
    val pathUi by pathVm.ui.collectAsState()
    // Which rail card is open in place below the rail: "", "path", "team" or "weekly". The streak pill opens the freeze shop.
    var forYouOpen by rememberSaveable { mutableStateOf("") }
    var showFreezeShop by rememberSaveable { mutableStateOf(false) }
    // Rehearsals: hidden unless the server's features.rehearsals is true; the rail card reads the state to say what a tap does.
    // A read that fails (offline at launch, a slow answer) must not hide the card until the next launch: the loader allows a bounded
    // number of re-reads, one per resume, and a definite "off" from the server is never retried.
    val rehearsalLoader = remember(container) { com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalEntryLoader({ container.rehearsalsEnabledOrNull() }, container.rehearsalClient, journeysOn = { container.journeysEnabledOrNull() }) }
    var rehearsalAttempt by remember { mutableIntStateOf(0) }
    androidx.lifecycle.compose.LifecycleResumeEffect(state.course) {
        if (rehearsalLoader.shouldRetryOnResume()) rehearsalAttempt++
        onPauseOrDispose { }
    }
    // A failed re-read keeps the card that was showing; only the server's "off" (or another course) takes it away.
    var rehearsalState by remember(state.course) { mutableStateOf<com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState?>(null) }
    LaunchedEffect(state.course, rehearsalAttempt) {
        // Another course is not "no rehearsals": what the reminder planner knew of the old one stops counting, and its pending reminders stay until this course loads.
        container.reminders.onRehearsalCourse(state.course.code)
        val loaded = rehearsalLoader.load(state.course.code)
        // Off is an answer (the pending rehearsal reminders go); a failed read tells the planner nothing.
        when (loaded) {
            is com.obsidianmedia.learnwithalphonso.core.rehearsal.EntryLoad.Loaded -> container.reminders.onRehearsalsLoaded(state.course.code, loaded.forReminders)
            com.obsidianmedia.learnwithalphonso.core.rehearsal.EntryLoad.Off -> container.reminders.onRehearsalsFeature(false)
            com.obsidianmedia.learnwithalphonso.core.rehearsal.EntryLoad.Failed -> Unit
        }
        rehearsalState = com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalEntryLoader.merge(rehearsalState, loaded)
    }
    val entitlement by container.entitlements.state.collectAsState()
    val pro = com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.of(entitlement.known, entitlement.isPro)
    // Journeys: asked ONLY once the learner's own switch is known on (JourneyLearnLoader); an off, unknown or unreadable switch means
    // no /api/journey request, no card, no strip, no chip, no error row and no layout shift. null here is "still loading".
    val journeyCopy = remember { com.obsidianmedia.learnwithalphonso.core.journey.JourneyCopy.bundled }
    var journeyAttempt by remember { mutableIntStateOf(0) }
    var journeyLoad by remember(state.course) { mutableStateOf<com.obsidianmedia.learnwithalphonso.core.journey.JourneyLearnLoad?>(null) }
    LaunchedEffect(state.course, journeyAttempt) { journeyLoad = container.journeyLearnLoader.load(state.course.code) }
    // Back on Learn (a step may have moved on): read again, but only when the switch was known on.
    androidx.lifecycle.compose.LifecycleResumeEffect(state.course) {
        if (journeyLoad != null && container.journeyLearnLoader.shouldReloadOnResume()) journeyAttempt++
        onPauseOrDispose { }
    }
    val journeyDismissKey = com.obsidianmedia.learnwithalphonso.core.journey.JourneyOfferDismissal.key(container.session.userId, state.course.code)
    var journeyDismissedKey by remember { mutableStateOf<String?>(null) }
    val journeyStrip = journeyCopy?.let { com.obsidianmedia.learnwithalphonso.core.journey.JourneyLearn.strip(journeyLoad, state.course.code, it) }
    val journeyCard = journeyCopy?.let {
        com.obsidianmedia.learnwithalphonso.core.journey.JourneyLearn.card(
            journeyLoad, state.course.code, journeyDismissedKey == journeyDismissKey || container.journeyOfferDismissal.hidden(journeyDismissKey, System.currentTimeMillis()), it,
        )
    }
    val journeyHelp: (String) -> com.obsidianmedia.learnwithalphonso.core.journey.UnitHelp? = { unitId ->
        journeyCopy?.let { com.obsidianmedia.learnwithalphonso.core.journey.JourneyLearn.helpsWith(journeyLoad, state.course.code, unitId, it) }
    }
    var rehearsalSheet by rememberSaveable { mutableStateOf(false) }
    fun toggleForYou(which: String) { forYouOpen = if (forYouOpen == which) "" else which }
    // Items before the unit rows: status, rail, units header, jump button, plus the ones that come and go (the climbing map is one).
    // The placement offer (PlacementOffer in the core): prominent for "some" and "confident" learners, the small card for
    // everyone else and after "Not now", nothing once placed or while that is still unknown.
    var offerDismissed by remember(state.course) { mutableStateOf(container.prefs.getBoolean(PlacementOffer.dismissKey(state.course.code), false)) }
    val firstRunLevel by produceState<String?>(null) { value = runCatching { container.learnerProfileClient.fetch().answers.level }.getOrNull() }
    val offerStyle = if (state.placementTaken == null) PlacementOffer.Style.NONE
        else PlacementOffer.style(firstRunLevel, placementTaken = state.placementTaken == true, dismissed = offerDismissed, surface = PlacementOffer.Surface.LEARN)
    val fixedItems = learnFixedItems(hasClimb = climb != null && (pathUi as? PathUi.Ready)?.path?.heroPinned == null, forYouDetailOpen = forYouOpen.isNotEmpty(), showsPlacement = offerStyle != PlacementOffer.Style.NONE, pathCards = com.obsidianmedia.learnwithalphonso.ui.path.learnPathCardCount((pathUi as? PathUi.Ready)?.path) > 0, rehearsalHero = (pathUi as? PathUi.Ready)?.path?.heroPinned != null, journeyStrip = journeyStrip != null, journeyCard = journeyCard != null, freezeSavedCard = state.freezeSavedOn != null)
    val currentRowIndex = rows.indexOfFirst { it is FoldRow.UnitRow && it.current }.let { if (it < 0) -1 else fixedItems + it }
    // No scroll on first show: the status row and the climbing map are the top of the screen. "Jump to current" is the way down.
    Column(Modifier.fillMaxSize().background(ds.surface)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            CoursePicker(state.course, onSelect = { picked -> container.activeCourse.set(picked); vm.selectCourse(picked) })
            Spacer(Modifier.weight(1f))
            Text("Learn with Alphonso", style = HeadlineType, color = ds.ink)
            Spacer(Modifier.weight(1f))
            IconButton(onClick = onOpenSettings) { Icon(Icons.Filled.Settings, contentDescription = "Settings", tint = ds.actionText) }
        }
        ToastBanner(state.notice, onClear = vm::clearNotice)
        if (rehearsalSheet) com.obsidianmedia.learnwithalphonso.ui.rehearsal.RehearsalPaywallSheet(
            rehearsalState?.history?.firstOrNull(), onSeePro = { rehearsalSheet = false; onOpenRehearsalPro() }, onNotNow = { rehearsalSheet = false },
        )
        SyncNotices(container, vm)
        LazyColumn(state = listState, contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            // Stable keys on every item: the header, challenges and placement card come and go as data loads,
            // and unkeyed items shifting index is the one way a lazy list can show a row twice.
            // The slim status row (streak with its protected mark, hearts, XP, league). The streak pill opens the freeze shop.
            // A2: the server says a freeze saved the streak and the learner has not dismissed that day. The body reads the streak the header shows.
            state.freezeSavedOn?.let { savedOn ->
                item(key = "freeze-saved") {
                    val shownStreak = progress?.let { com.obsidianmedia.learnwithalphonso.core.logic.StreakDisplay.shown(it, System.currentTimeMillis()).streak } ?: 0
                    StreakFreezeSavedCard(
                        com.obsidianmedia.learnwithalphonso.core.logic.StreakFreezeCopy.savedBody(savedOn == vm.today(), shownStreak, progress?.streakFreezes ?: 0),
                        onDone = vm::dismissFreezeSaved,
                    )
                }
            }
            item(key = "header") { StatusHeader(progress, showFreezeShop = showFreezeShop, onToggleFreezeShop = { showFreezeShop = !showFreezeShop }, onBuyStreakFreeze = vm::buyStreakFreeze) }
            // The placement offer comes first, above the map, so it is never below the fold.
            if (offerStyle != PlacementOffer.Style.NONE) {
                item(key = "placement") {
                    PlacementOfferCard(offerStyle, onStart = { onOpenPlacement(state.course) }, onNotNow = {
                        container.prefs.edit().putBoolean(PlacementOffer.dismissKey(state.course.code), true).apply()
                        offerDismissed = true
                    })
                }
            }
            // "My situations": up to three chips from the server's situations, above the map; nothing while journeys are off or unknown.
            journeyStrip?.let { strip ->
                item(key = "journey-strip") { JourneySituationsStrip(strip, onOpen = onOpenJourney) }
            }
            // The day of the event: the 2-minute warm-up takes the hero for that day only (the lesson is back tomorrow).
            ((pathUi as? PathUi.Ready)?.path?.heroPinned)?.let { hero ->
                item(key = "rehearsal-hero") {
                    com.obsidianmedia.learnwithalphonso.ui.rehearsal.RehearsalHeroCard(hero) { onOpenRehearsalStage(hero.rehearsalId, com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage.WARMUP) }
                }
            }
            // The climbing map replaces the old hero: this level's unit as a climb, with the start sheet for the next lesson.
            // "Unit N of M" counts the units of the level on screen. Continue lesson only when the next lesson is the course-wide one.
            // On the event day the warm-up hero above TAKES the map's place; tomorrow the map is back.
            climb?.takeIf { (pathUi as? PathUi.Ready)?.path?.heroPinned == null }?.let { c ->
                item(key = "learn-climb") {
                    LearnClimbMap(c, greeting(progress), continueLessonId = currentUnit?.lessonId, reduceMotion = reduceMotion, onOpenLesson = { id -> onOpenLesson(state.course, id) })
                }
            }
            // Path cards (Your path is ready, Today, Fix before it sticks) between the map and the rail: one list item, present only with content.
            if (com.obsidianmedia.learnwithalphonso.ui.path.learnPathCardCount((pathUi as? PathUi.Ready)?.path) > 0) {
                item(key = "path-cards") {
                    com.obsidianmedia.learnwithalphonso.ui.path.LearnPathCards(pathVm, container, state.course, onBuild = onBuildPath, onOpenRef = onOpenPathRef, onOpenReview = { onOpenReview(state.course) },
                        onOpenPinned = { p -> if (p.isFollowUp) onOpenRehearsal("outcome:${p.rehearsalId}") else p.stageOrNull?.let { onOpenRehearsalStage(p.rehearsalId, it) } },
                        onOpenRehearsalList = { onOpenRehearsal("list") })
                }
            }
            item(key = "for-you") {
                val hasNoGoal = pathUi is PathUi.None
                val pathValue = when (val u = pathUi) {
                    PathUi.Loading -> "Loading"
                    is PathUi.Failed -> "Couldn't load"
                    PathUi.None -> LearnRail.PATH_UNSET
                    is PathUi.Ready -> if (u.path.goalIsSuggested) "Suggested for you" else PathGoalCard.lines(u.path).headline
                }
                // A finished quest that is not yet claimed is a reward waiting to be claimed (challenges pay themselves).
                val claimReady = state.quests.any { it.claimable }
                val cards = buildList<RailItem> {
                    add(RailItem("review", R.drawable.ds_book, "Review", LearnRail.reviewValue(dueCount), LearnRail.reviewSpoken(dueCount), showsDot = dueCount > 0, expanded = null) { onOpenReview(state.course) })
                    add(RailItem("path", R.drawable.ds_target, if (hasNoGoal) "Build my path" else "My path", pathValue, "${if (hasNoGoal) "Build my path" else "My path"}, $pathValue", expanded = if (hasNoGoal) null else forYouOpen == "path") {
                        // No goal yet: straight to the planner (what the goal card did). With a goal: open its detail below.
                        if (hasNoGoal) onBuildPath() else toggleForYou("path")
                    })
                    teamMission?.let { m -> LearnRail.teamValue(m).let { v -> add(RailItem("team", R.drawable.ds_friends, "Team mission", v, "Team mission, $v", expanded = forYouOpen == "team") { toggleForYou("team") }) } }
                    if (state.challenges.isNotEmpty() || state.quests.isNotEmpty() || state.weeklyLoadFailed) LearnRail.weeklyValue(state.challenges, state.quests.size, state.weeklyLoadFailed).let { v -> add(RailItem("weekly", R.drawable.ds_star_solid, "Weekly", v, "Weekly challenges, $v${if (claimReady) ", reward ready to claim" else ""}", showsDot = claimReady, expanded = forYouOpen == "weekly") { toggleForYou("weekly") }) }
                }
                // Rehearse a real conversation: FIRST in the rail (testers could not find it at the end). Present only while the server flag is on.
                val rehearsalItem = rehearsalState?.let { rs ->
                    val active = rs.active
                    val value = com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalCopy.entryValue(active)
                    val title = com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalCopy.entryTitle(active)
                    // "2 going" when more than one is active; a tap still opens the nearest plan (the list is the "+N more" link).
                    val chip = com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalCopy.goingChip(rs.actives.size)
                    RailItem("rehearsal", R.drawable.ds_mic, title, value, "$title, $value${chip?.let { ", $it" } ?: ""}", expanded = null, chip = chip) {
                        if (com.obsidianmedia.learnwithalphonso.ui.rehearsal.entryOpensPaywall(rs, pro)) rehearsalSheet = true else onOpenRehearsal("")
                    }
                }
                ForYouRail(listOfNotNull(rehearsalItem) + cards)
            }
            // The opened card's full detail, in place under the rail.
            if (forYouOpen.isNotEmpty()) {
                item(key = "for-you-detail") {
                    when (forYouOpen) {
                        "path" -> {
                            // A lesson on the Today row says so when it has questions written for the learner's goal.
                            val learnerGoal by com.obsidianmedia.learnwithalphonso.ui.components.rememberLearnerGoal(container)
                            com.obsidianmedia.learnwithalphonso.ui.path.PathCard(pathVm, onOpenRoad = onOpenPath, onBuild = onBuildPath, onOpenRef = onOpenPathRef, goalTagFor = { item ->
                                val ref = item.ref
                                learnerGoal?.takeIf { g ->
                                    ref != null && ref.kind == "lesson" &&
                                        container.content.findLesson(ref.id, state.course)?.second?.questions?.any { it.hasVariantForGoal(g) } == true
                                }
                            })
                        }
                        "team" -> teamMission?.let { TeamMissionCard(it) }
                        "weekly" -> Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                            if (state.weeklyLoadFailed) WeeklyLoadFailedCard(onRetry = vm::refresh)
                            if (state.challenges.isNotEmpty()) ChallengesCard(state.challenges)
                            if (state.quests.isNotEmpty()) QuestsCard(state.quests, onClaim = vm::claimQuest)
                        }
                    }
                }
            }
            // "Your journey" under the rail (and its detail): the active journey, a switch-course line, the dismissible offer or a retry.
            journeyCard?.let { card ->
                item(key = "journey-card") {
                    JourneyLearnCard(
                        card, onOpen = onOpenJourney, onRetry = { journeyAttempt++ },
                        onNotNow = {
                            container.journeyOfferDismissal.dismiss(journeyDismissKey, System.currentTimeMillis())
                            journeyDismissedKey = journeyDismissKey
                        },
                    )
                }
            }
            item(key = "levels") { UnitsHeader(state.selectedLevel, units, state.completedLessonIds, onSelect = vm::selectLevel) }
            item(key = "jump") {
                if (currentRowIndex >= 0) {
                    TextButton(
                        onClick = { scope.launch { listState.animateScrollToItem(currentRowIndex) } },
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) { Text("Jump to current", color = ds.actionText, fontWeight = FontWeight.SemiBold) }
                }
            }
            rows.forEach { row ->
                when (row) {
                    is FoldRow.DoneRun -> {
                        val open = isExpanded(row.key)
                        item(key = row.key) {
                            FoldHeaderRow("${LearnFold.runLabel(row)} \u00B7 ${row.done} / ${row.total}", open, "Finished", onClick = { toggle(row.key) })
                        }
                        if (open) units.filter { it.id in row.unitIds }.forEach { unit -> unitItems(unit, state.completedLessonIds, state.course, onOpenLesson, journeyHelp(unit.id), onOpenJourney) }
                    }
                    is FoldRow.UnitRow -> {
                        val unit = units.first { it.id == row.unitId }
                        val open = row.current || isExpanded(row.key)
                        if (row.current) {
                            unitItems(unit, state.completedLessonIds, state.course, onOpenLesson, journeyHelp(unit.id), onOpenJourney)
                        } else {
                            item(key = row.key) {
                                Column {
                                    FoldHeaderRow("${unit.eyebrow} \u00B7 ${unit.title}", open, "Ahead", onClick = { toggle(row.key) })
                                    journeyHelp(unit.id)?.let { JourneyHelpsWithChip(it, onOpenJourney) }
                                }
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
}

private fun foldUnitOf(u: com.obsidianmedia.learnwithalphonso.core.content.Unit) = FoldUnit(u.id, u.eyebrow, u.title, u.lessons.map { it.id })

private fun androidx.compose.foundation.lazy.LazyListScope.unitItems(
    unit: com.obsidianmedia.learnwithalphonso.core.content.Unit, completed: Set<String>, course: Course, onOpenLesson: (Course, String) -> kotlin.Unit,
    help: com.obsidianmedia.learnwithalphonso.core.journey.UnitHelp? = null, onOpenJourney: (String?) -> kotlin.Unit = {},
) {
    // The journey chip lives INSIDE the unit's own header item, so the item count above the units (Jump to current) never changes.
    item(key = "unit-${unit.id}") {
        Column {
            DsOverline("${unit.eyebrow} \u00B7 ${unit.title}", Modifier.padding(top = 8.dp))
            help?.let { JourneyHelpsWithChip(it, onOpenJourney) }
        }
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
        Text(if (open) "\u25BE" else "\u25B8", style = CaptionType, color = ds.inkSoft)
    }
}

private fun greeting(progress: LessonCompletionProgress?): String {
    val streak = progress?.let { StreakDisplay.shown(it, System.currentTimeMillis()).streak } ?: 0
    return if (streak > 0) "Nice $streak-day streak! Ready for today's lesson?" else "Ready for today's lesson?"
}

/** One card of the For you rail. [expanded] is null for a card that opens a screen, true or false for one that opens in place. */
internal class RailItem(
    val id: String,
    val icon: Int,
    val title: String,
    val value: String,
    val spoken: String,
    val showsDot: Boolean = false,
    val expanded: Boolean?,
    /** A small count under the value ("2 going"); null for no chip. */
    val chip: String? = null,
    val onClick: () -> kotlin.Unit,
)

/** Learn's "For you" rail: Review, the goal path, the team mission and the weekly challenges as one row of small cards. */
@Composable
internal fun ForYouRail(items: List<RailItem>) {
    val ds = LocalAlphonsoTokens.current
    Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        Text("For you", style = HeadlineType, color = ds.ink, modifier = Modifier.semantics { heading() })
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
            items.forEach { item ->
                val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
                Column(
                    Modifier.width((124 * LocalDensity.current.fontScale.coerceIn(1f, 2f)).dp).heightIn(min = 48.dp).clip(shape).background(ds.card).border(2.dp, ds.line, shape)
                        .clickable(role = Role.Button, onClick = item.onClick)
                        .semantics(mergeDescendants = true) {
                            contentDescription = item.spoken
                            item.expanded?.let { stateDescription = if (it) "Expanded" else "Collapsed" }
                        }
                        .padding(AlphonsoTokens.Space.s3),
                    verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1),
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Icon(painterResource(item.icon), null, tint = ds.actionText, modifier = Modifier.size(AlphonsoTokens.Space.s8))
                        if (item.showsDot) Box(Modifier.size(8.dp).clip(CircleShape).background(ds.heart))
                    }
                    Text(item.title, style = FootnoteType, fontWeight = FontWeight.Bold, color = ds.ink)
                    Text(item.value, style = CaptionType, color = ds.inkSoft)
                    item.chip?.let { DsPill(it, DsPillTone.INFO) }
                }
            }
        }
    }
}

/** A read of the weekly card failed: say so and offer Try again, as the web does; what loaded before stays below it. */
@Composable
private fun WeeklyLoadFailedCard(onRetry: () -> kotlin.Unit) {
    val ds = LocalAlphonsoTokens.current
    DsCard(spacing = AlphonsoTokens.Space.s2) {
        Text("Couldn't load this week's challenges and quests.", style = FootnoteType, color = ds.inkSoft)
        DsCompactButton("Try again", onRetry, primary = true)
    }
}

/** This week's challenges in full (what the rail's Weekly card opens): progress bars. They pay themselves, so no claim. */
@Composable
private fun ChallengesCard(challenges: List<com.obsidianmedia.learnwithalphonso.core.net.WeeklyChallenge>) {
    val ds = LocalAlphonsoTokens.current
    DsCard(spacing = AlphonsoTokens.Space.s2) {
        DsOverline("This week's challenges")
        challenges.forEach { c ->
            Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
                Text(c.title, style = BodyType, color = if (c.completed) ds.inkSoft else ds.ink)
                DsProgressBar(minOf(c.progress, c.threshold).toFloat() / maxOf(c.threshold, 1))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("${minOf(c.progress, c.threshold)}/${c.threshold}", style = CaptionType, color = ds.inkSoft, modifier = Modifier.weight(1f))
                    if (c.completed) Text("Done", style = FootnoteType, color = ds.actionText)
                }
            }
        }
    }
}

/** This week's quests (weekly_quests): progress bars and a Claim button on a finished one; same look as the challenges. */
@Composable
private fun QuestsCard(quests: List<com.obsidianmedia.learnwithalphonso.core.net.WeeklyQuest>, onClaim: (com.obsidianmedia.learnwithalphonso.core.net.WeeklyQuest) -> kotlin.Unit) {
    val ds = LocalAlphonsoTokens.current
    DsCard(spacing = AlphonsoTokens.Space.s2) {
        DsOverline("This week's quests")
        quests.forEach { q ->
            Column(verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
                Text("${q.title} (+${q.xpReward} XP)", style = BodyType, color = if (q.claimed) ds.inkSoft else ds.ink)
                DsProgressBar(minOf(q.progress, q.target).toFloat() / maxOf(q.target, 1))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("${minOf(q.progress, q.target)}/${q.target}", style = CaptionType, color = ds.inkSoft, modifier = Modifier.weight(1f))
                    if (q.claimable) DsCompactButton("Claim", { onClaim(q) }, primary = true)
                    else if (q.claimed) Text("Claimed", style = FootnoteType, color = ds.actionText)
                }
            }
        }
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
                Text("\u25BE", style = CaptionType, color = ds.inkSoft)
            }
            DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                LEVELS.forEach { (id, levelName) ->
                    DropdownMenuItem(
                        text = { Text("$id \u00B7 $levelName", color = ds.ink) },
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
 * cross-tab top bar, so the stats stay here. The streak pill is also the way to the streak-freeze shop. Nothing when no
 * cache yet.
 */
@Composable
fun StatusHeader(progress: LessonCompletionProgress?, showFreezeShop: Boolean = false, onToggleFreezeShop: (() -> Unit)? = null, onBuyStreakFreeze: (() -> Unit)? = null) {
    if (progress == null) return
    val ds = LocalAlphonsoTokens.current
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
            // Missed days a streak freeze covers: the snowflake the freeze row uses, as on iOS.
            StatPill(
                "🔥", "${streak.streak}", StreakDisplay.accessibilityLabel(streak), hint = if (streak.state == StreakDisplay.State.PROTECTED) "❄️" else null,
                onClick = onToggleFreezeShop, stateText = if (showFreezeShop) "Streak freezes shown" else "Double tap for streak freezes",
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
                Text("\u2744\uFE0F ${StreakFreezeCopy.countText(progress.streakFreezes)}", style = FootnoteType, color = ds.ink,
                    // The count is also the way in to "How streak freezes work" (A1): a 48dp button, spoken as the count and what it opens.
                    modifier = Modifier.weight(1f).heightIn(min = AlphonsoTokens.Space.minTouch)
                        .clickable(role = Role.Button, onClickLabel = "How streak freezes work", onClick = { showFreezeInfo = true })
                        .semantics { contentDescription = "${StreakFreezeCopy.countText(progress.streakFreezes)}. What are streak freezes?" }
                        .wrapContentHeight(Alignment.CenterVertically),
                )
                DsCompactButton("Buy freeze ($STREAK_FREEZE_XP_COST XP)", onBuyStreakFreeze)
            }
        }
        // A3: with none in hand, say what earns the next one.
        if (progress.streakFreezes == 0) Text(StreakFreezeCopy.zeroFreezesLine(streak.streak), style = FootnoteType, color = ds.inkSoft)
    }
}

@Composable
private fun StatPill(icon: String, value: String, label: String, hint: String? = null, onClick: (() -> Unit)? = null, stateText: String? = null) {
    val ds = LocalAlphonsoTokens.current
    val tap = if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier
    Row(
        Modifier.heightIn(min = if (onClick != null) 48.dp else 0.dp).clip(CircleShape).background(ds.card).border(1.dp, ds.line, CircleShape).then(tap).padding(horizontal = 10.dp, vertical = 4.dp)
            .semantics(mergeDescendants = true) { contentDescription = label; if (stateText != null) stateDescription = stateText },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(icon, style = FootnoteType)
        Text(value, style = FootnoteType, fontWeight = FontWeight.Bold, color = ds.ink)
        if (hint != null) Text(hint, style = CaptionType, color = ds.inkSoft)
        // A tappable pill says so: the chevron shows (and flips) the streak-freeze shop.
        if (onClick != null) androidx.compose.material3.Icon(
            if (stateText != null && stateText.startsWith("Streak freezes shown")) androidx.compose.material.icons.Icons.Filled.KeyboardArrowUp else androidx.compose.material.icons.Icons.Filled.KeyboardArrowDown,
            contentDescription = null, tint = ds.inkSoft, modifier = Modifier.size(16.dp).clearAndSetSemantics { },
        )
    }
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
            kotlinx.coroutines.delay(1000)
        }
    }
    val shown = HeartsEconomy.resolveHeartsRefill(progress.hearts, progress.heartsRefillAt?.toLong(), now)
    val wait = HeartsEconomy.nextHeartCountdown(shown.hearts, shown.heartsRefillAt, now)
    StatPill(
        "❤️", "${shown.hearts}",
        if (wait != null) "Hearts: ${shown.hearts}, next heart in $wait" else "Hearts: ${shown.hearts}",
        hint = wait?.let { "+1 in $it" },
    )
}

/**
 * How many LazyColumn items sit above the unit rows, so Jump to current scrolls to the right one: the header, the For
 * you rail, the levels menu and the jump row always; the climbing map, the open For-you detail and the placement
 * banner when shown. Keep it in step with the `item(...)` calls before the unit rows in [LearnScreen].
 */
internal fun learnFixedItems(
    hasClimb: Boolean, forYouDetailOpen: Boolean, showsPlacement: Boolean, pathCards: Boolean = false, rehearsalHero: Boolean = false,
    journeyStrip: Boolean = false, journeyCard: Boolean = false, freezeSavedCard: Boolean = false,
): Int =
    4 + (if (rehearsalHero) 1 else 0) + (if (hasClimb) 1 else 0) + (if (forYouDetailOpen) 1 else 0) + (if (showsPlacement) 1 else 0) + (if (pathCards) 1 else 0) +
        (if (journeyStrip) 1 else 0) + (if (journeyCard) 1 else 0) + (if (freezeSavedCard) 1 else 0)

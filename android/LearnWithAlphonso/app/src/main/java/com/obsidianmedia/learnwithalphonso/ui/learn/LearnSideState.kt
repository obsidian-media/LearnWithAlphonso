package com.obsidianmedia.learnwithalphonso.ui.learn

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.viewModelScope
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyLearnLoad
import com.obsidianmedia.learnwithalphonso.core.logic.RefreshThrottle
import com.obsidianmedia.learnwithalphonso.core.rehearsal.EntryLoad
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalEntryLoader
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState
import com.obsidianmedia.learnwithalphonso.ui.path.PathViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

/**
 * The always-on half of Rehearsals and Journeys: the server's "Rehearsals are on" answer, this course's rehearsal state, the
 * journey read, and the feed that keeps the pending rehearsal reminders right. It used to be loaded by the Learn tab, so the
 * reminder planner only heard of rehearsals while Learn was on screen; Learn is lessons-first now and these live on Practice,
 * so the loading cannot depend on any one tab being opened. [LearnSideStateKeeper] drives it from the tab host.
 *
 * One instance per signed-in account (the host keys it by user id). Another account or course empties the state before
 * anything is awaited, so nothing of the previous learner is ever shown for the next one.
 */
class RehearsalSideState internal constructor(
    private val src: SideSources,
    private val clock: () -> Long = System::currentTimeMillis,
) : ViewModel() {
    constructor(container: AppContainer) : this(ContainerSideSources(container))

    private val _rehearsal = MutableStateFlow<RehearsalState?>(null)
    /** This course's rehearsal state; null while off, unknown, or not read yet. A failed re-read keeps what was showing. */
    val rehearsal: StateFlow<RehearsalState?> = _rehearsal.asStateFlow()

    private val _journey = MutableStateFlow<JourneyLearnLoad?>(null)
    /** The learner's journey read; null while still loading (the journeys loader asks only once the switch is known on). */
    val journey: StateFlow<JourneyLearnLoad?> = _journey.asStateFlow()

    // The account and course the state belongs to.
    private var identity: String? = null
    private var identityUser: String? = null
    // When the last refresh COMPLETED (one still running has not made anything fresher yet), in epoch millis.
    private var lastCompleted: Long? = null
    private var generation = 0
    private var job: Job? = null

    /**
     * Another account or course empties the state at once, synchronously (before any read is awaited). Another course is NOT
     * "no rehearsals": the planner is told the old course stops counting, and the reminders already pending stay until this
     * course has loaded. Another ACCOUNT on the same course clears everything the planner was told too (a course code that
     * did not change would not). True when it emptied the state, false when nothing changed.
     *
     * Safe to call while composing: it is idempotent (the same account and course returns at once, changing nothing), and a
     * recomposition that is thrown away leaves only a state that the next call would have emptied anyway.
     */
    fun adopt(userId: String?, course: Course): Boolean {
        val user = userId.orEmpty()
        val key = "$user|${course.code}"
        if (key == identity) return false
        // A first adoption counts as an account change: the host keys this view-model by account, so another account always arrives
        // as a fresh instance (identity null). The planner's inputs live in the app, not here, and an in-process one may be the
        // previous account's; at a cold start they are empty already, so clearing them is harmless.
        val accountChanged = identity == null || user != identityUser
        identity = key
        identityUser = user
        lastCompleted = null
        generation++
        job?.cancel()
        _rehearsal.value = null
        _journey.value = null
        if (accountChanged) src.onAccountChanged()
        src.onCourse(course.code)
        return true
    }

    /**
     * Reads everything for this account and course and feeds the planner. [force] false skips it when one completed a moment
     * ago (returning to the foreground); a lesson's own signals are forced and never throttled. Returns the read, or null when
     * it was skipped.
     */
    fun refresh(userId: String?, course: Course, force: Boolean = true): Job? {
        adopt(userId, course)
        if (!RefreshThrottle.shouldRun(lastCompleted, clock(), force)) return null
        val mine = ++generation
        val key = identity
        job?.cancel()
        return viewModelScope.launch {
            src.onCourse(course.code)
            coroutineScope {
                launch {
                    val loaded = src.loadRehearsals(course.code)
                    if (mine != generation || key != identity) return@launch
                    // Off is an answer (the pending rehearsal reminders go); a failed read tells the planner nothing.
                    when (loaded) {
                        is EntryLoad.Loaded -> src.onRehearsalsLoaded(course.code, loaded.forReminders)
                        EntryLoad.Off -> src.onRehearsalsOff()
                        EntryLoad.Failed -> Unit
                    }
                    _rehearsal.value = RehearsalEntryLoader.merge(_rehearsal.value, loaded)
                }
                launch {
                    // Asked only once the learner's own journeys switch is known on; an off or unreadable one means no request at all.
                    val read = src.loadJourney(course.code)
                    if (mine == generation && key == identity) _journey.value = read
                }
            }
            if (mine == generation && key == identity) lastCompleted = clock()
        }.also { job = it }
    }

    /** A resume: a bounded retry of a failed rehearsal read or journey read, otherwise the throttled refresh. */
    fun onResume(userId: String?, course: Course): Job? {
        val retry = src.retryRehearsalsOnResume() || (_journey.value != null && src.reloadJourneyOnResume())
        return refresh(userId, course, force = retry)
    }

    /** The journey strip or card asked for a re-read (a retry line, or a journey screen closed). */
    fun reloadJourney(userId: String?, course: Course): Job? = refresh(userId, course, force = true)
}

/** Everything [RehearsalSideState] asks of the outside world, so the app's own rules can be tested without an [AppContainer]. */
internal interface SideSources {
    suspend fun loadRehearsals(course: String): EntryLoad
    suspend fun loadJourney(course: String): JourneyLearnLoad
    fun retryRehearsalsOnResume(): Boolean
    fun reloadJourneyOnResume(): Boolean
    /** The reminder planner is told which course is on screen. */
    fun onCourse(course: String)
    /** Another account signed in: nothing the planner was told for the previous one counts. */
    fun onAccountChanged()
    fun onRehearsalsLoaded(course: String, state: RehearsalState)
    fun onRehearsalsOff()
}

private class ContainerSideSources(private val container: AppContainer) : SideSources {
    private val loader = RehearsalEntryLoader({ container.rehearsalsEnabledOrNull() }, container.rehearsalClient, journeysOn = { container.journeysEnabledOrNull() })
    override suspend fun loadRehearsals(course: String) = loader.load(course)
    override suspend fun loadJourney(course: String) = container.journeyLearnLoader.load(course)
    override fun retryRehearsalsOnResume() = loader.shouldRetryOnResume()
    override fun reloadJourneyOnResume() = container.journeyLearnLoader.shouldReloadOnResume()
    override fun onCourse(course: String) = container.reminders.onRehearsalCourse(course)
    override fun onAccountChanged() = container.reminders.onRehearsalAccountChanged()
    override fun onRehearsalsLoaded(course: String, state: RehearsalState) = container.reminders.onRehearsalsLoaded(course, state)
    override fun onRehearsalsOff() = container.reminders.onRehearsalsFeature(false)
}

/**
 * Keeps the always-on state fresh from the one place that is always composed while signed in (the tab host): the rehearsal
 * and journey state (and with them the reminder planner), the path (its rest day, pinned item and goal) and the weekly
 * numbers (the Profile tab's dot). On launch and on a course or account change, on returning to the foreground, and after a
 * lesson finishes: the sync queue moving (a lesson queued, its sync ending) is a forced read, never throttled.
 */
@Composable
fun LearnSideStateKeeper(container: AppContainer, side: RehearsalSideState, learnVm: LearnViewModel, pathVm: PathViewModel) {
    val userId = container.session.userId
    val course by container.activeCourse.course.collectAsState()
    val courseNow by rememberUpdatedState(course)
    val userNow by rememberUpdatedState(userId)
    // Another account or course empties the state while composing, so no screen below this one ever draws the previous
    // learner's rehearsals for a frame. (An effect would run after those screens had already composed.)
    remember(userId, course) { side.adopt(userId, course) }
    // When the weekly numbers and the path were last read by a resume or a lesson signal.
    val lastRead = remember(userId, course) { arrayOfNulls<Long>(1) }

    // Launch and any change of account or course: read at once.
    LaunchedEffect(userId, course) {
        lastRead[0] = System.currentTimeMillis()
        // A new view-model (another account) and a new path view-model (another course) read on creation, and selectCourse reads,
        // so only the side state needs asking here.
        if (learnVm.state.value.course != course) learnVm.selectCourse(course)
        side.refresh(userId, course, force = true)
    }
    // Back to the foreground: throttled, except a failed read gets its bounded retry.
    val firstResume = remember(userId, course) { booleanArrayOf(true) }
    LifecycleResumeEffect(userId, course) {
        // The first resume is the launch itself, which the effect above reads.
        if (firstResume[0]) { firstResume[0] = false; return@LifecycleResumeEffect onPauseOrDispose { } }
        side.onResume(userId, course)
        if (RefreshThrottle.shouldRun(lastRead[0], System.currentTimeMillis(), force = false)) {
            lastRead[0] = System.currentTimeMillis()
            pathVm.reload(quiet = true)
            learnVm.refresh()
        }
        onPauseOrDispose { }
    }
    // A lesson was queued, or its sync ended: always read, never throttled.
    val syncing = container.syncCoordinator.syncing
    LaunchedEffect(Unit) {
        combine(container.syncStore.queueChanges, syncing) { queue, running -> queue to running }
            .distinctUntilChanged()
            .drop(1)
            .collect {
                side.refresh(userNow, courseNow, force = true)
                pathVm.reload(quiet = true)
                learnVm.refresh()
                lastRead[0] = System.currentTimeMillis()
            }
    }
}

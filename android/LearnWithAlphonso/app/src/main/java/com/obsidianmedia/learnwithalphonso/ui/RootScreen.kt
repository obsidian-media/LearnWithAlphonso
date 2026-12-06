package com.obsidianmedia.learnwithalphonso.ui

import com.obsidianmedia.learnwithalphonso.core.video.VideoPracticeTarget
import com.obsidianmedia.learnwithalphonso.Analytics
import com.obsidianmedia.learnwithalphonso.ui.path.PathBuildScreen
import com.obsidianmedia.learnwithalphonso.ui.path.PathMode
import com.obsidianmedia.learnwithalphonso.ui.path.PathScreen
import com.obsidianmedia.learnwithalphonso.CrashReporting
import com.obsidianmedia.learnwithalphonso.core.firstrun.CompleteProfileSkip
import com.obsidianmedia.learnwithalphonso.core.firstrun.FirstRun
import com.obsidianmedia.learnwithalphonso.core.firstrun.LearnerAnswers
import com.obsidianmedia.learnwithalphonso.firstrun.FirstRunDevice
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CompleteProfileScreen
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FirstRunFlowScreen
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FirstRunHarness
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FirstRunHelloScreen
import com.obsidianmedia.learnwithalphonso.ui.firstrun.Under13StopScreen
import com.obsidianmedia.learnwithalphonso.ui.firstrun.signOutBlockedDevice
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.snapshotFlow
import kotlinx.coroutines.flow.first
import androidx.compose.material3.TextButton
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.BuildConfig
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.ui.platform.testTag
import com.obsidianmedia.learnwithalphonso.R
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.colorResource
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.logic.DisplayNameOnboarding
import com.obsidianmedia.learnwithalphonso.core.logic.OnboardingStep
import com.obsidianmedia.learnwithalphonso.core.net.AppUpdateGate
import com.obsidianmedia.learnwithalphonso.core.net.fetchNameStatus
import com.obsidianmedia.learnwithalphonso.ui.onboarding.FirstLaunchNotificationScreen
import com.obsidianmedia.learnwithalphonso.ui.onboarding.NameOnboardingScreen
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import com.obsidianmedia.learnwithalphonso.core.auth.AuthState
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.ui.achievements.AchievementsScreen
import com.obsidianmedia.learnwithalphonso.ui.auth.AuthScreen
import com.obsidianmedia.learnwithalphonso.ui.friends.DuelsScreen
import com.obsidianmedia.learnwithalphonso.ui.hector.HectorTab
import com.obsidianmedia.learnwithalphonso.ui.practice.CampaignConversationScreen
import com.obsidianmedia.learnwithalphonso.ui.practice.PracticeScreen
import com.obsidianmedia.learnwithalphonso.ui.practice.ScenarioConversationScreen
import com.obsidianmedia.learnwithalphonso.ui.friends.FriendsScreen
import com.obsidianmedia.learnwithalphonso.ui.friends.InviteAcceptScreen
import com.obsidianmedia.learnwithalphonso.ui.referral.ReferralInviteScreen
import com.obsidianmedia.learnwithalphonso.ui.league.LeaderboardScreen
import com.obsidianmedia.learnwithalphonso.ui.league.SeasonScreen
import com.obsidianmedia.learnwithalphonso.ui.league.TeamsScreen
import com.obsidianmedia.learnwithalphonso.ui.profile.ProfileHubScreen
import com.obsidianmedia.learnwithalphonso.ui.learn.LearnScreen
import com.obsidianmedia.learnwithalphonso.ui.learn.LearnSideStateKeeper
import com.obsidianmedia.learnwithalphonso.ui.learn.LearnViewModel
import com.obsidianmedia.learnwithalphonso.ui.learn.RehearsalSideState
import com.obsidianmedia.learnwithalphonso.core.logic.WeeklyHub
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import com.obsidianmedia.learnwithalphonso.ui.lesson.LessonScreen
import com.obsidianmedia.learnwithalphonso.ui.listen.ListenFolderScreen
import com.obsidianmedia.learnwithalphonso.ui.listen.StoriesLibraryScreen
import com.obsidianmedia.learnwithalphonso.ui.listen.StoryReaderScreen
import com.obsidianmedia.learnwithalphonso.ui.listen.ListenScreen
import com.obsidianmedia.learnwithalphonso.ui.listen.ListenViewModel
import com.obsidianmedia.learnwithalphonso.ui.listen.PodcastMiniBar
import com.obsidianmedia.learnwithalphonso.ui.support.HelpChatScreen
import com.obsidianmedia.learnwithalphonso.core.logic.SupportCopy
import com.obsidianmedia.learnwithalphonso.core.logic.SupportLinkId
import androidx.compose.foundation.layout.Column
import androidx.lifecycle.viewmodel.compose.viewModel
import com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModals
import com.obsidianmedia.learnwithalphonso.core.logic.PushTapRoute
import com.obsidianmedia.learnwithalphonso.ui.nav.PushTapTargets
import com.obsidianmedia.learnwithalphonso.ui.nav.Routes
import com.obsidianmedia.learnwithalphonso.ui.placement.PlacementScreen
import com.obsidianmedia.learnwithalphonso.ui.review.ReviewScreen
import com.obsidianmedia.learnwithalphonso.ui.settings.SettingsScreen
import com.obsidianmedia.learnwithalphonso.ui.tabs.PlaceholderTab
import com.obsidianmedia.learnwithalphonso.ui.components.DsDivider
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoColor
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

private data class Tab(val route: String, val label: String, val icon: ImageVector)

private val tabs = listOf(
    Tab(Routes.LEARN, "Learn", Icons.Filled.MenuBook),
    Tab(Routes.LISTEN, "Library", Icons.Filled.Headphones),
    Tab(Routes.PRACTICE, "Practice", Icons.Filled.Mic),
    Tab(Routes.HECTOR, "Hector", Icons.Filled.AutoAwesome),
    Tab(Routes.PROFILE, "Profile", Icons.Filled.Person),
)

/** Port of RootView.swift: restore the session, then auth or the five-tab app. */
@Composable
fun RootScreen(
    container: AppContainer, pendingInviteCode: String? = null, onInviteConsumed: () -> Unit = {}, harness: String? = null,
    /** A tapped "a person replied" notification: open the Help chat once signed in (PushTap). */
    openHelp: Boolean = false, onHelpConsumed: () -> Unit = {},
) {
    val session = container.session
    // This device answered Under 13: nothing but the stop screen, and nothing sent (FirstRunDevice).
    var firstRunBlocked by remember { mutableStateOf(FirstRunDevice.isBlocked) }
    // Signed out, the first run comes first; "I already have an account" and email open the sign-in screen.
    var showSignIn by rememberSaveable { mutableStateOf(false) }
    // The first run follows the theme, Royal night included (it was pinned light with LessonLightScope). Owner, 2026-12-02:
    // "yes" to "Should first run go dark like lessons?" (after "lesson should follow the theme and go dark also"). Meadow has no night.
    val blockThisDevice: () -> Unit = {
        // Reporting may already be running: close it now. Everything else checks FirstRunDevice.isBlocked.
        CrashReporting.stop()
        Analytics.setConsent(false)
        firstRunBlocked = true
    }
    val isRestoring by session.isRestoring.collectAsState()
    val state by session.state.collectAsState()
    val suspended by session.suspended.collectAsState()
    val palette = AlphonsoColor.palette

    val signedInUserId = (state as? AuthState.SignedIn)?.session?.userId
    // The active course is the signed-in account's own (English while signed out or never chosen). It is loaded
    // while composing, before any screen reads it: `session.restore()` sets SignedIn without suspending, so an effect
    // would run after Learn had already built its view model from the default and written it back over the saved choice.
    remember(signedInUserId) { container.activeCourse.accountChanged(signedInUserId); signedInUserId }
    // Signing out drops everything onboarding held for the account.
    LaunchedEffect(signedInUserId) {
        if (state !is AuthState.SignedIn) {
            container.onboarding.reset()
            // The next account on this device must not hear, see or resume the previous account's episode.
            container.podcastPlayer.stopForAccountChange()
        }
    }
    // The account's AI consent follows whoever is signed in (a choice made on the web or iOS counts here).
    LaunchedEffect(signedInUserId) { container.aiConsent.refresh() }
    // Voice choices made on the web or iOS reach this device's cache, so a call starts with the right voice.
    LaunchedEffect(signedInUserId) { if (signedInUserId != null) runCatching { container.voicePrefs.hydrate() } }
    // The "Please update" gate: off unless the server sets a minimum, and the app opens normally on any failure.
    var updateRequired by remember { mutableStateOf<AppUpdateGate.Requirement?>(null) }
    LaunchedEffect(Unit) { updateRequired = container.checkAppUpdate() }

    val gate = updateRequired

    Box(Modifier.fillMaxSize().background(palette.surface)) {
        when {
            // Before everything else: a blocked device shows only the stop screen, signed in or not.
            firstRunBlocked -> run { Under13StopScreen() }
            // DEBUG only: one redesigned screen over made-up data, for screenshots (ScreenHarness).
            harness != null && BuildConfig.DEBUG && harness.startsWith("screen:") -> ScreenHarness(harness.removePrefix("screen:"), container)
            // DEBUG only: one first-run screen with a made-up learner, for screenshots (FirstRunHarness).
            harness != null && BuildConfig.DEBUG -> run { FirstRunHarness(harness, container) }
            // Replaces the app rather than covering it, so TalkBack cannot reach anything underneath.
            gate != null -> UpdateRequiredScreen(gate)
            // A banned account: the full-screen view, until the learner signs out of it.
            suspended && state !is AuthState.SignedIn -> SuspendedScreen(onSignOut = { session.dismissSuspension() })
            isRestoring -> LaunchRestoringView()
            state !is AuthState.SignedIn && showSignIn -> Box(Modifier.fillMaxSize()) {
                AuthScreen(container)
                TextButton(onClick = { showSignIn = false; session.clearMessages() }, modifier = Modifier.align(Alignment.TopStart).statusBarsPadding().padding(4.dp)) {
                    Text("Back to the questions", color = palette.moss)
                }
            }
            state !is AuthState.SignedIn -> run {
                FirstRunFlowScreen(
                    mode = FirstRun.Mode.NEW, store = FirstRunDevice.store, container = container,
                    onExit = { showSignIn = true }, onBlocked = blockThisDevice, onUnder13Ok = {},
                    onEmail = { showSignIn = true }, onHaveAccount = { showSignIn = true },
                )
            }
            else -> SignedInApp(container, pendingInviteCode, onInviteConsumed, blockThisDevice, openHelp, onHelpConsumed)
        }
    }
}

@Composable
private fun SignedInApp(
    container: AppContainer, pendingInviteCode: String?, onInviteConsumed: () -> Unit, onBlocked: () -> Unit,
    openHelp: Boolean, onHelpConsumed: () -> Unit,
) {
    val nav = rememberNavController()
    // The first run's cover: the answers from this device saved right after sign-in, or Complete your profile.
    var firstRunCover by remember { mutableStateOf<FirstRunCover?>(null) }
    val scope = rememberCoroutineScope()

    // A referral code captured from a link is sent to the server once the account exists (a no-op when none was kept).
    LaunchedEffect(Unit) { container.claimPendingReferral() }
    LaunchedEffect(pendingInviteCode) {
        if (pendingInviteCode != null) {
            nav.navigate(Routes.invite(pendingInviteCode))
            onInviteConsumed()
        }
    }
    // A tap on a support reply: the chat opens over whatever the learner was on, and Back returns there.
    LaunchedEffect(openHelp) {
        if (openHelp) {
            nav.navigate(Routes.HELP_REPLY) { launchSingleTop = true }
            onHelpConsumed()
        }
    }
    val ds = LocalAlphonsoTokens.current
    val backStack by nav.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route
    val showBar = currentRoute in Routes.tabs
    val userId = container.session.userId
    val flow = container.onboarding
    val namePresentation by flow.name.collectAsState()

    // A tapped notification (a friend's gift or duel, a nudge, an overtake, a streak, practice, hearts or recap reminder) opens its
    // screen once nothing else is in the way, and is shown once. A newer tap is never cleared by an older one.
    val pendingTap by container.pushTaps.pending.collectAsState()
    val modalsOpen by PushTapModals.open.collectAsState()
    val tapReady = PushTapTargets.isReady(currentRoute, firstRunCover != null, namePresentation != null, modalsOpen)
    LaunchedEffect(pendingTap?.seq, tapReady) {
        val tap = container.pushTaps.fresh(System.currentTimeMillis()) ?: return@LaunchedEffect
        if (!tapReady) return@LaunchedEffect
        val target = PushTapTargets.target(tap.route)
        // A rehearsal reminder is dropped (the app just opens) only when Rehearsals are definitely off. An unreadable switch is not
        // "off": the tap still goes, and the Rehearsals screen shows its own retry state.
        val isRehearsalTap = tap.route is PushTapRoute.Rehearsal || tap.route == PushTapRoute.Rehearsals
        val rehearsalsOn = !isRehearsalTap || container.rehearsalsEnabledOrNull() != false
        container.pushTaps.consume(tap.seq)
        if (!rehearsalsOn) return@LaunchedEffect
        if (target == null) return@LaunchedEffect
        if (target.isTab) {
            nav.navigate(target.route) {
                popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                launchSingleTop = true
                restoreState = true
            }
        } else {
            nav.navigate(target.route) { launchSingleTop = true }
        }
    }

    // The step after the name prompt: English placement, driven by OnboardingSequence so the order lives in one place.
    val advanceOnboarding: () -> Unit = {
        val id = userId
        if (id != null && flow.next(id) == OnboardingStep.PLACEMENT) {
            flow.finish(id, OnboardingStep.PLACEMENT)
            nav.navigate(Routes.placement("en"))
        }
    }

    // The last onboarding step: the one-time notification explanation screen (owner: ask at first launch, not inside a
    // feature). It waits until the name prompt and placement are behind the learner and the app is on a tab.
    val notificationsVersion by flow.version.collectAsState()
    val notificationsShownFor by flow.notifications.collectAsState()
    LaunchedEffect(userId, notificationsVersion, currentRoute, namePresentation, firstRunCover) {
        val id = userId ?: return@LaunchedEffect
        flow.presentNotificationsIfNext(id, appIsReady = currentRoute in Routes.tabs && namePresentation == null && firstRunCover == null)
    }

    LaunchedEffect(userId) {
        val id = userId ?: return@LaunchedEffect
        // Once per account per process: a rotation neither redoes the launch work nor loses the prompt. If this run is
        // cancelled before it finishes, the next composition runs it again.
        if (!flow.tryBegin(id)) return@LaunchedEffect
        try {
            coroutineScope {
                // The first run's answers (or Complete your profile) come first; the name prompt and placement follow
                // when that cover closes.
                val cover = checkFirstRun(container, id)
                if (cover != null) {
                    firstRunCover = cover
                    snapshotFlow { firstRunCover }.first { it == null }
                }
                // The onboarding checks start first, in their own coroutine, so they never wait behind sync, sign-in
                // to billing, reminders or push registration. A failed check skips its step this launch, never blocks.
                launch {
                    val status = runCatching { container.progressClient.fetchNameStatus() }.getOrNull()
                    val placed = runCatching { container.progressClient.fetchPlacementTakenAt("en") }.getOrNull()
                    val placementTaken = when {
                        placed != null -> true
                        runCatching { container.progressClient.fetchCefrLevel("en") }.isSuccess -> false
                        else -> null
                    }
                    // Whether the notification screen is due is read here, with the other checks; a failure skips it this launch.
                    val notificationsDue = runCatching { container.notificationCards.firstLaunchDue() }.getOrNull()
                    flow.record(id, nameConfirmed = status?.nameConfirmed, placementTaken = placementTaken, notificationsDue = notificationsDue)
                    if (flow.next(id) == OnboardingStep.DISPLAY_NAME) {
                        val names = container.session.fetchUserNames()
                        flow.presentName(id, status?.let { DisplayNameOnboarding.start(DisplayNameOnboarding.prefill(names, it.displayName), it.displayName) })
                    }
                    advanceOnboarding()
                }
                launch {
                    container.syncCoordinator.triggerSync()
                    runCatching { container.progressClient.fetchProfileTheme(id) }.getOrNull()?.let(container.themeManager::hydrateFromServer)
                    container.entitlements.login(container.subscriptionLoginId(id))
                    // The learner's switches first (an owed write is sent, the account's row is read), then plan from them.
                    container.notificationPrefs.refresh()
                    container.reminders.onLaunch()
                    container.pushRegistrar.registerIfAuthorized()
                }
            }
        } catch (e: CancellationException) {
            flow.abandon(id)
            throw e
        }
    }

    // While a full-screen cover (first run, name, notifications) is up, the app beneath it is hidden from TalkBack.
    val coverShown = firstRunCover != null || namePresentation?.takeIf { it.userId == userId } != null || (userId != null && notificationsShownFor == userId)

    // The always-on half of Learn's old job: the lesson numbers, the weekly numbers, the rehearsal and journey reads, the path and
    // the reminder feed. They live here, not on a tab, so they run whichever tab is open (Learn is lessons-first now, and
    // Rehearsals, Journeys and the weekly numbers have moved to Practice and Profile).
    val activeCourse by container.activeCourse.course.collectAsState()
    val learnVm: LearnViewModel = viewModel(key = "learn-" + (userId ?: "")) {
        LearnViewModel(
            container.content, container.progressClient, container.syncStore, initialCourse = container.activeCourse.course.value, userId = userId,
            freezeSavedSeen = com.obsidianmedia.learnwithalphonso.data.PrefsFreezeSavedSeen(container.prefs, userId),
        )
    }
    val sideState: RehearsalSideState = viewModel(key = "side-" + (userId ?: "")) { RehearsalSideState(container) }
    val pathVm = com.obsidianmedia.learnwithalphonso.ui.path.rememberPathViewModel(container, activeCourse)
    LearnSideStateKeeper(container, sideState, learnVm, pathVm)
    // A dot on the Profile tab while a weekly quest reward is waiting to be claimed (there is no other "new" signal).
    // Only the Boolean is read here: a derived state, so a change in Learn's state that leaves the dot alone does not recompose the
    // tab bar and the whole NavHost.
    val learnStateHolder = learnVm.state.collectAsState()
    val profileDot by remember(learnVm) { derivedStateOf { WeeklyHub.showsProfileDot(learnStateHolder.value.quests.count { it.claimable }) } }
    // Back from a Rehearsal or Journey screen: what those screens changed is read again now (not throttled).
    var previousRoute by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(currentRoute) {
        val before = previousRoute
        previousRoute = currentRoute
        val wasThere = before != null && (before.startsWith("rehearsal") || before.startsWith("journey"))
        val isThere = currentRoute != null && (currentRoute.startsWith("rehearsal") || currentRoute.startsWith("journey"))
        if (wasThere && !isThere) {
            sideState.refresh(userId, activeCourse, force = true)
            pathVm.reload(quiet = true)
        }
    }
    Box(Modifier.fillMaxSize().then(if (coverShown) Modifier.clearAndSetSemantics { } else Modifier)) {
    Scaffold(
        containerColor = ds.surface,
        bottomBar = {
            // Off the tabs the bar holds only the mini-player (or nothing): it clears the 3-button bar itself, keyed on showBar and never on the padding's size.
            Column(if (showBar) Modifier else Modifier.navigationBarsPadding()) {
            // Docked above the tab bar on every screen, as View.podcastMiniBar does per tab on iOS.
            PodcastMiniBar(container)
            if (showBar) {
                // The tab bar as iOS and web draw it: the card colour, a hairline above, the choice colour on the selected tab, no pill.
                DsDivider()
                NavigationBar(containerColor = ds.card) {
                    tabs.forEach { tab ->
                        NavigationBarItem(
                            selected = currentRoute == tab.route,
                            onClick = {
                                nav.navigate(tab.route) {
                                    popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = {
                                if (tab.route == Routes.PROFILE && profileDot) {
                                    BadgedBox(badge = { Badge() }) { Icon(tab.icon, contentDescription = "Reward ready to claim") }
                                } else {
                                    Icon(tab.icon, contentDescription = null)
                                }
                            },
                            label = { Text(tab.label, style = CaptionType) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = ds.choice,
                                selectedTextColor = ds.brand,
                                indicatorColor = androidx.compose.ui.graphics.Color.Transparent,
                                unselectedIconColor = ds.inkSoft,
                                unselectedTextColor = ds.inkSoft,
                            ),
                        )
                    }
                }
            }
            }
        },
    ) { padding ->
        // A path item opens where it lives: lessons, talks and campaign scenes directly; a podcast in the Listen tab.
        val openPathRef: (com.obsidianmedia.learnwithalphonso.core.path.PathItemRef) -> Unit = { ref ->
            when (ref.kind) {
                "lesson" -> nav.navigate(Routes.lesson(container.activeCourse.course.value.code, ref.id))
                "talk" -> nav.navigate(Routes.scenario(ref.id))
                "campaign" -> nav.navigate(Routes.campaign(ref.id, ref.sceneIndex ?: 0))
                // "Fix your weak spots" opens the existing Review flow.
                "review" -> nav.navigate(Routes.review(container.activeCourse.course.value.code))
                // A video opens its player in the Library tab: the shelf picks the id up once the videos are loaded.
                "video" -> {
                    container.pendingVideoId.value = ref.id
                    nav.navigate(Routes.LISTEN) { launchSingleTop = true }
                }
                else -> nav.navigate(Routes.LISTEN) { launchSingleTop = true }
            }
        }
        androidx.compose.runtime.CompositionLocalProvider(
            com.obsidianmedia.learnwithalphonso.ui.support.LocalOpenHelp provides { nav.navigate(Routes.HELP_REPLY) { launchSingleTop = true } },
        ) {
        // Off the tabs the bottomBar column carries the navigation-bar inset itself (see above), so the padding always clears the
        // 3-button bar, with or without the mini-player. Mark what the padding covers as consumed and lift the whole screen above the keyboard once
        // (imePadding), so no screen's field or Check/Send button sits under the keyboard or the 3-button bar.
        NavHost(
            nav, startDestination = Routes.LEARN,
            modifier = Modifier.padding(padding).consumeWindowInsets(padding)
                .imePadding(),
        ) {
            composable(Routes.LEARN) {
                LearnScreen(
                    container, learnVm, pathVm, coverUp = coverShown,
                    onOpenLesson = { course, id -> nav.navigate(Routes.lesson(course.code, id)) },
                    onOpenReview = { course -> nav.navigate(Routes.review(course.code)) },
                    onOpenPlacement = { course -> nav.navigate(Routes.placement(course.code)) },
                    onOpenSettings = { nav.navigate(Routes.SETTINGS) },
                    onOpenPath = { nav.navigate(Routes.PATH) },
                    onBuildPath = { nav.navigate(Routes.PATH_BUILD) },
                )
            }
            composable(Routes.REHEARSAL, arguments = listOf(androidx.navigation.navArgument("mode") { defaultValue = "" })) { entry ->
                com.obsidianmedia.learnwithalphonso.ui.rehearsal.RehearsalScreen(
                    container, entry.arguments?.getString("mode") ?: "", onBack = { nav.popBackStack() },
                    onOpenStage = { id, stage -> nav.navigate(Routes.rehearsalCall(id, stage.wire)) },
                    onOpenPaywall = { nav.navigate(Routes.REHEARSAL_PRO) },
                    onOpenPartnerStage = { id, stage, partner, hard -> nav.navigate(Routes.rehearsalCall(id, stage.wire, partner.wire, hard)) },
                    // Back to the journey this step belongs to: the one already underneath when there is one, else a new one pinned to the step.
                    onOpenJourney = { step -> if (!nav.popBackStack(Routes.JOURNEY, inclusive = false)) nav.navigate(Routes.journey(step)) },
                    // "Change your journey date": the journey with its date sheet already open.
                    onChangeJourneyDate = { step -> nav.navigate(Routes.journey(step, date = true)) },
                )
            }
            composable(
                Routes.JOURNEY,
                arguments = listOf(
                    androidx.navigation.navArgument("step") { defaultValue = "" },
                    androidx.navigation.navArgument("date") { type = androidx.navigation.NavType.BoolType; defaultValue = false },
                ),
            ) { entry ->
                com.obsidianmedia.learnwithalphonso.ui.journey.JourneyScreen(
                    container, step = entry.arguments?.getString("step")?.takeIf { it.isNotBlank() }, onBack = { nav.popBackStack() },
                    openDate = entry.arguments?.getBoolean("date") ?: false,
                    // The pick list has no journey yet, so no server day: the day comes from here (the one clock read, outside the journey screens).
                    today = { java.time.LocalDate.now().toString() },
                    // A step's rehearsal opens by ITS id (the plan of that rehearsal, never "the first active").
                    onOpenRehearsal = { id -> nav.navigate(Routes.rehearsal(":$id")) },
                    onOpenLesson = { course, id -> nav.navigate(Routes.lesson(course, id)) },
                    onOpenPro = { nav.navigate(Routes.REHEARSAL_PRO) },
                    onSomethingElse = { nav.navigate(Routes.rehearsal()) },
                )
            }
            composable(
                Routes.REHEARSAL_CALL,
                arguments = listOf(
                    androidx.navigation.navArgument("persona") { defaultValue = "alphonso" },
                    androidx.navigation.navArgument("hard") { type = androidx.navigation.NavType.BoolType; defaultValue = false },
                ),
            ) { entry ->
                com.obsidianmedia.learnwithalphonso.ui.rehearsal.RehearsalCallScreen(
                    container, entry.arguments?.getString("id") ?: "", entry.arguments?.getString("stage") ?: "", onBack = { nav.popBackStack() },
                    // The next stage or a repeat replaces this call, so back from it returns to the plan.
                    onOpenStage = { id, stage, partner, hard -> nav.navigate(Routes.rehearsalCall(id, stage.wire, partner.wire, hard)) { popUpTo(Routes.REHEARSAL_CALL) { inclusive = true } } },
                    onOpenMemory = { nav.navigate(Routes.MEMORY) },
                    partner = com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalPartner.fromWire(entry.arguments?.getString("persona")),
                    hardMode = entry.arguments?.getBoolean("hard") ?: false,
                    // Hector refused at the first turn (Pro lapsed or unreadable): the existing Pro screen.
                    onOpenPaywall = { nav.navigate(Routes.REHEARSAL_PRO) },
                )
            }
            composable(Routes.REHEARSAL_PRO) {
                Column(Modifier.fillMaxSize()) {
                    com.obsidianmedia.learnwithalphonso.ui.components.DsBackBar("Rehearsals", { nav.popBackStack() })
                    com.obsidianmedia.learnwithalphonso.ui.paywall.ProPaywallScreen(container, source = com.obsidianmedia.learnwithalphonso.core.logic.PaywallSource.REHEARSAL_ENTRY)
                }
            }
            composable(Routes.PATH) { PathScreen(container, PathMode.ROAD, onBack = { nav.popBackStack() }, onOpenWeek = { nav.navigate(Routes.PATH_WEEK) }, onOpenWhy = { nav.navigate(Routes.PATH_WHY) }, onBuild = { nav.navigate(Routes.PATH_BUILD) }, onOpenRef = openPathRef) }
            composable(Routes.PATH_WEEK) { PathScreen(container, PathMode.WEEK, onBack = { nav.popBackStack() }, onOpenWeek = {}, onOpenWhy = { nav.navigate(Routes.PATH_WHY) }, onBuild = { nav.navigate(Routes.PATH_BUILD) }, onOpenRef = openPathRef) }
            composable(Routes.PATH_WHY) { PathScreen(container, PathMode.WHY, onBack = { nav.popBackStack() }, onOpenWeek = {}, onOpenWhy = {}, onBuild = { nav.navigate(Routes.PATH_BUILD) }, onOpenRef = openPathRef) }
            composable(Routes.PATH_BUILD) { PathBuildScreen(container, onBack = { nav.popBackStack() }) }
            composable(Routes.LISTEN) { entry ->
                val owner = remember(entry) { nav.getBackStackEntry(Routes.LISTEN) }
                val listenVm: ListenViewModel = viewModel(owner) { ListenViewModel(container.podcastClient, { container.downloads.entries() }, { container.connectivity.isConnected.value }, { container.activeCourse.course.value.code }, { container.downloads.removeAll(it) }, { container.podcastPlayer.state.value.episode?.id }, onFolders = { container.podcastFolders.value = it }) }
                ListenScreen(
                    container, listenVm,
                    onOpenFolder = { nav.navigate(Routes.listenFolder(it)) },
                    onOpenStory = { nav.navigate(Routes.story(it)) },
                    // After a video: one tap to the matching lesson, Talk scenario or story scene.
                    onOpenPractice = { target ->
                        when (target) {
                            is VideoPracticeTarget.Lesson -> nav.navigate(Routes.lesson(container.activeCourse.course.value.code, target.id))
                            is VideoPracticeTarget.Talk -> nav.navigate(Routes.scenario(target.id))
                            is VideoPracticeTarget.Campaign -> nav.navigate(Routes.campaign(target.id, target.scene))
                        }
                    },
                )
            }
            composable(Routes.STORIES) { entry ->
                val activeCourse by container.activeCourse.course.collectAsState()
                StoriesLibraryScreen(container, entry.arguments?.getString("course") ?: activeCourse.code, onBack = { nav.popBackStack() }, onOpen = { nav.navigate(Routes.story(it)) })
            }
            composable(Routes.STORY) { entry -> StoryReaderScreen(container, entry.arguments?.getString("id") ?: "", onBack = { nav.popBackStack() }) }
            composable(Routes.LISTEN_FOLDER) { entry ->
                val owner = remember(entry) { nav.getBackStackEntry(Routes.LISTEN) }
                val listenVm: ListenViewModel = viewModel(owner) { ListenViewModel(container.podcastClient, { container.downloads.entries() }, { container.connectivity.isConnected.value }, { container.activeCourse.course.value.code }, { container.downloads.removeAll(it) }, { container.podcastPlayer.state.value.episode?.id }, onFolders = { container.podcastFolders.value = it }) }
                ListenFolderScreen(container, listenVm, entry.arguments?.getString("id") ?: "", onBack = { nav.popBackStack() }, onOpenFolder = { nav.navigate(Routes.listenFolder(it)) })
            }
            composable(Routes.PRACTICE) {
                PracticeScreen(
                    container, onOpenScenario = { id, mode -> nav.navigate(Routes.scenario(id, mode)) }, onOpenCampaign = { id, scene, mode -> nav.navigate(Routes.campaign(id, scene, mode)) }, onHector = { nav.navigate(Routes.HECTOR) },
                    plan = com.obsidianmedia.learnwithalphonso.ui.practice.PracticePlanWiring(
                        sideState, pathVm,
                        onOpenRehearsal = { mode -> nav.navigate(Routes.rehearsal(mode)) },
                        onOpenRehearsalStage = { id, stage -> nav.navigate(Routes.rehearsalCall(id, stage.wire)) },
                        onOpenRehearsalPro = { nav.navigate(Routes.REHEARSAL_PRO) },
                        onOpenJourney = { step -> nav.navigate(Routes.journey(step)) },
                    ),
                )
            }
            composable(Routes.SCENARIO) { entry -> ScenarioConversationScreen(container, entry.arguments?.getString("id") ?: "", chatMode = entry.arguments?.getString("mode") == "chat", onBack = { nav.popBackStack() }, onOpenMemory = { nav.navigate(Routes.MEMORY) }) }
            composable(Routes.CAMPAIGN) { entry -> CampaignConversationScreen(container, entry.arguments?.getString("id") ?: "", startScene = entry.arguments?.getString("scene")?.toIntOrNull() ?: 0, chatMode = entry.arguments?.getString("mode") == "chat", onBack = { nav.popBackStack() }, onOpenMemory = { nav.navigate(Routes.MEMORY) }) }
            composable(Routes.HECTOR) { HectorTab(container, onOpenPlacement = { course -> nav.navigate(Routes.placement(course.code)) }) }
            composable(Routes.PROFILE) {
                ProfileHubScreen(
                    container = container, learn = learnVm,
                    onEditAnswers = { firstRunCover = FirstRunCover.Complete(edit = true) },
                    onOpenLeague = { nav.navigate(Routes.LEAGUE) },
                    onOpenFriends = { nav.navigate(Routes.FRIENDS) },
                    onOpenInvite = { nav.navigate(Routes.REFERRAL) },
                    onOpenAchievements = { nav.navigate(Routes.ACHIEVEMENTS) },
                    onOpenSettings = { nav.navigate(Routes.SETTINGS) },
                    onOpenReview = { course -> nav.navigate(Routes.review(course.code)) },
                    onOpenPaywall = { nav.navigate(Routes.HECTOR) { launchSingleTop = true } },
                    onOpenMemory = { nav.navigate(Routes.MEMORY) },
                )
            }
            composable(Routes.LEAGUE) { LeaderboardScreen(container, onBack = { nav.popBackStack() }, onOpenTeams = { nav.navigate(Routes.TEAMS) }, onOpenSeason = { nav.navigate(Routes.SEASON) }) }
            composable(Routes.TEAMS) { TeamsScreen(container, onBack = { nav.popBackStack() }) }
            composable(Routes.SEASON) { SeasonScreen(container, onBack = { nav.popBackStack() }) }
            composable(Routes.FRIENDS) { FriendsScreen(container, onBack = { nav.popBackStack() }, onOpenDuels = { nav.navigate(Routes.DUELS) }, onEnterCode = { code -> nav.navigate(Routes.invite(code)) }) }
            composable(Routes.REFERRAL) { ReferralInviteScreen(container, onBack = { nav.popBackStack() }) }
            composable(Routes.DUELS) { DuelsScreen(container, onBack = { nav.popBackStack() }) }
            composable(Routes.ACHIEVEMENTS) { AchievementsScreen(container, onBack = { nav.popBackStack() }) }
            composable(Routes.INVITE) { entry -> InviteAcceptScreen(container, entry.arguments?.getString("code") ?: "", onDone = { nav.popBackStack() }) }
            composable(Routes.LESSON) { entry ->
                val course = Course.fromCode(entry.arguments?.getString("course") ?: "en")
                val lessonId = entry.arguments?.getString("lessonId") ?: ""
                LessonScreen(
                    container, course, lessonId, onExit = { nav.popBackStack() },
                    onReviewInstead = { nav.popBackStack(); nav.navigate(Routes.review(course.code)) },
                    onOpenAchievements = { nav.popBackStack(); nav.navigate(Routes.ACHIEVEMENTS) },
                )
            }
            composable(Routes.REVIEW) { entry ->
                ReviewScreen(container, Course.fromCode(entry.arguments?.getString("course") ?: "en"), onExit = { nav.popBackStack() })
            }
            composable(Routes.PLACEMENT) { entry ->
                PlacementScreen(container, Course.fromCode(entry.arguments?.getString("course") ?: "en"), onFinished = { nav.popBackStack() })
            }
            composable(Routes.SETTINGS) { SettingsScreen(container, onBack = { nav.popBackStack() }, onOpenHelp = { nav.navigate(Routes.HELP) }, onOpenMemory = { nav.navigate(Routes.MEMORY) }) }
            composable(Routes.MEMORY) {
                com.obsidianmedia.learnwithalphonso.ui.memory.TutorMemoryScreen(
                    container, onBack = { nav.popBackStack() },
                    onPaywall = { nav.navigate(Routes.HECTOR) { launchSingleTop = true } },
                )
            }
            composable(Routes.HELP) {
                HelpChatScreen(
                    container, parent = "Settings", onBack = { nav.popBackStack() },
                    // Each id goes to a fixed screen; the destination never comes from the answer's text.
                    onOpenLink = { link ->
                        when (link) {
                            SupportLinkId.SUBSCRIPTION -> nav.navigate(Routes.HECTOR) { launchSingleTop = true }
                            SupportLinkId.AI_FEATURES, SupportLinkId.SETTINGS -> nav.popBackStack()
                            SupportLinkId.LEAGUE -> nav.navigate(Routes.LEAGUE)
                        }
                    },
                )
            }
            // The same chat, opened by a notification tap: the back chip says Back (the learner was not in Settings),
            // and the Settings link chips leave the chat to the screen underneath.
            composable(Routes.HELP_REPLY) {
                HelpChatScreen(
                    container, parent = SupportCopy.BACK, onBack = { nav.popBackStack() },
                    onOpenLink = { link ->
                        when (link) {
                            SupportLinkId.SUBSCRIPTION -> nav.navigate(Routes.HECTOR) { launchSingleTop = true }
                            SupportLinkId.AI_FEATURES, SupportLinkId.SETTINGS -> nav.popBackStack()
                            SupportLinkId.LEAGUE -> nav.navigate(Routes.LEAGUE)
                        }
                    },
                )
            }
        }
        }
    }
    }

    firstRunCover?.let { cover ->
        val activeCourse by container.activeCourse.course.collectAsState()
        val courseCode = activeCourse.code
        val placementTaken: suspend (String) -> Boolean = { c -> runCatching { container.progressClient.fetchPlacementTakenAt(c) }.getOrNull() != null }
        val finish: (FirstRun.Destination?) -> Unit = { destination ->
            if (destination == FirstRun.Destination.HECTOR) userId?.let { container.onboarding.deferPlacementForHector(it) }
            firstRunCover = null
            when (destination) {
                FirstRun.Destination.PLACEMENT -> nav.navigate(Routes.placement(container.activeCourse.course.value.code))
                FirstRun.Destination.HECTOR -> nav.navigate(Routes.HECTOR) { launchSingleTop = true }
                else -> Unit
            }
        }
        run {
            Box(Modifier.fillMaxSize()) {
                when (cover) {
                    is FirstRunCover.Hello -> FirstRunHelloScreen(
                        container, cover.answers, FirstRunDevice.store,
                        onFinish = { destination ->
                            cover.answers.course?.let { c -> Course.entries.firstOrNull { it.code == c } }?.let(container.activeCourse::set)
                            finish(destination)
                        },
                        placementTaken = { placementTaken(cover.answers.course ?: "en") },
                    )
                    is FirstRunCover.Complete -> CompleteProfileScreen(
                        container, courseCode, cover.edit, FirstRunDevice.store,
                        onFinish = finish,
                        onBlocked = onBlocked,
                        onUnder13Ok = { firstRunCover = null; signOutBlockedDevice(container) },
                        placementTaken = { placementTaken(courseCode) },
                    )
                }
            }
        }
        return
    }

    // The one-time public-name prompt covers the app until the learner saves or skips; placement follows.
    // Only a prompt that belongs to the signed-in account is ever shown.
    namePresentation?.takeIf { it.userId == userId }?.let { presentation ->
        NameOnboardingScreen(container, presentation) {
            userId?.let { flow.finish(it, OnboardingStep.DISPLAY_NAME) }
            advanceOnboarding()
        }
    }

    // The one-time notification screen covers the app until the learner answers; only for the signed-in account.
    if (userId != null && notificationsShownFor == userId) {
        FirstLaunchNotificationScreen(container) { flow.finish(userId, OnboardingStep.NOTIFICATIONS) }
    }
}

private sealed interface FirstRunCover {
    data class Hello(val answers: LearnerAnswers) : FirstRunCover
    data class Complete(val edit: Boolean) : FirstRunCover
}

/** Picks the first-run cover for this account, if any: this device's answers first, then Complete your profile once. */
private suspend fun checkFirstRun(container: AppContainer, userId: String): FirstRunCover? {
    FirstRun.answersToSend(FirstRunDevice.store)?.let { return FirstRunCover.Hello(it) }
    if (CompleteProfileSkip.skippedThisLaunch) return null
    val profile = runCatching { container.learnerProfileClient.fetch() }.getOrNull() ?: return null
    if (container.session.userId != userId || !profile.needsCompleteProfile) return null
    return FirstRunCover.Complete(edit = false)
}

/**
 * What shows while the session restores: the launch screen again. The system splash (Theme.Alphonso.Starting) is the
 * brand colour with the app icon (launch_icon_art, 112dp) centred; this draws the same colour and the same icon in the
 * same spot, so the hand-off cannot be seen. The colour is a fixed Royal value, not the theme: the launch screen cannot
 * know the theme either.
 */
@Composable
internal fun LaunchRestoringView() {
    Box(
        Modifier.fillMaxSize().background(colorResource(R.color.launch_background))
            .testTag("launchRestoring"),
        contentAlignment = Alignment.Center,
    ) {
        Image(
            painter = painterResource(R.drawable.launch_icon_art),
            contentDescription = null,
            modifier = Modifier.size(112.dp),
        )
    }
}

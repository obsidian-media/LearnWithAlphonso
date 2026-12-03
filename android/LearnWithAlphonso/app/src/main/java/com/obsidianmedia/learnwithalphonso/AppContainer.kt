package com.obsidianmedia.learnwithalphonso

import android.content.Context
import androidx.room.Room
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import com.obsidianmedia.learnwithalphonso.core.auth.AuthState
import com.obsidianmedia.learnwithalphonso.sync.PassClients
import com.obsidianmedia.learnwithalphonso.sync.SessionStartup
import com.obsidianmedia.learnwithalphonso.firstrun.FirstRunDevice
import com.obsidianmedia.learnwithalphonso.core.net.claimReferral
import com.obsidianmedia.learnwithalphonso.core.net.LearnerProfileClient
import com.obsidianmedia.learnwithalphonso.sync.SignOutCleanup
import androidx.room.withTransaction
import com.obsidianmedia.learnwithalphonso.audio.AudioPlayback
import com.obsidianmedia.learnwithalphonso.audio.MicPermission
import com.obsidianmedia.learnwithalphonso.audio.RecordingState
import com.obsidianmedia.learnwithalphonso.audio.SoundEffectsPlayer
import com.obsidianmedia.learnwithalphonso.audio.TurnRecorder
import com.obsidianmedia.learnwithalphonso.auth.EncryptedSessionStore
import com.obsidianmedia.learnwithalphonso.billing.EntitlementStore
import com.obsidianmedia.learnwithalphonso.billing.RevenueCatBilling
import com.obsidianmedia.learnwithalphonso.core.auth.SessionManager
import com.obsidianmedia.learnwithalphonso.core.content.ContentStore
import com.obsidianmedia.learnwithalphonso.core.content.ActiveCourseStore
import com.obsidianmedia.learnwithalphonso.core.voice.VoicePrefsStore
import com.obsidianmedia.learnwithalphonso.core.goal.GoalCache
import com.obsidianmedia.learnwithalphonso.core.logic.OnboardingFlow
import com.obsidianmedia.learnwithalphonso.core.logic.AiConsentStore
import com.obsidianmedia.learnwithalphonso.core.logic.consentRefusalHook
import com.obsidianmedia.learnwithalphonso.core.logic.AiReportSender
import com.obsidianmedia.learnwithalphonso.core.net.SubscriptionLogin
import com.obsidianmedia.learnwithalphonso.core.net.AccountClient
import com.obsidianmedia.learnwithalphonso.core.net.reportAiResponse
import com.obsidianmedia.learnwithalphonso.core.net.AiConversationClient
import com.obsidianmedia.learnwithalphonso.core.net.ApiHttp
import com.obsidianmedia.learnwithalphonso.core.net.LearningGoalClient
import com.obsidianmedia.learnwithalphonso.core.net.PodcastClient
import com.obsidianmedia.learnwithalphonso.core.net.ProgressSyncClient
import com.obsidianmedia.learnwithalphonso.core.net.fetchNotificationPrefs
import com.obsidianmedia.learnwithalphonso.core.net.reportLocalPlan
import com.obsidianmedia.learnwithalphonso.core.net.saveNotificationPrefs
import com.obsidianmedia.learnwithalphonso.core.net.setMyTimeZone
import com.obsidianmedia.learnwithalphonso.core.net.SupabaseAuthClient
import com.obsidianmedia.learnwithalphonso.core.net.SupabaseHttp
import com.obsidianmedia.learnwithalphonso.core.net.TranslationGradingClient
import com.obsidianmedia.learnwithalphonso.core.net.TutorConversationClient
import com.obsidianmedia.learnwithalphonso.core.net.AppUpdateGate
import com.obsidianmedia.learnwithalphonso.data.AiConsentPrefsCache
import com.obsidianmedia.learnwithalphonso.data.AlphonsoDatabase
import com.obsidianmedia.learnwithalphonso.data.PrefsCourseStore
import com.obsidianmedia.learnwithalphonso.data.GoalPrefsStore
import com.obsidianmedia.learnwithalphonso.data.LeaderboardSnapshotCache
import com.obsidianmedia.learnwithalphonso.data.LeagueTierCache
import com.obsidianmedia.learnwithalphonso.data.NudgeCooldownCache
import com.obsidianmedia.learnwithalphonso.data.RoomSyncQueueStore
import com.obsidianmedia.learnwithalphonso.data.SessionAiConsentBackend
import com.obsidianmedia.learnwithalphonso.data.SyncQueueStore
import com.obsidianmedia.learnwithalphonso.data.WeeklyRecapCache
import com.obsidianmedia.learnwithalphonso.net.ConnectivityMonitor
import com.obsidianmedia.learnwithalphonso.notifications.NotificationPermission
import com.obsidianmedia.learnwithalphonso.notifications.ReminderHooks
import com.obsidianmedia.learnwithalphonso.notifications.PortNotificationScheduler
import com.obsidianmedia.learnwithalphonso.notifications.WorkManagerPort
import com.obsidianmedia.learnwithalphonso.podcast.MediaControllerPort
import com.obsidianmedia.learnwithalphonso.podcast.PodcastDownloadManager
import com.obsidianmedia.learnwithalphonso.podcast.PodcastPlayer
import com.obsidianmedia.learnwithalphonso.podcast.PodcastProbe
import com.obsidianmedia.learnwithalphonso.push.PushRegistrar
import com.obsidianmedia.learnwithalphonso.push.firebaseToken
import com.obsidianmedia.learnwithalphonso.sync.SyncCoordinator
import com.obsidianmedia.learnwithalphonso.ui.theme.ThemeManager
import com.obsidianmedia.learnwithalphonso.widget.WidgetPublisher
import io.ktor.client.engine.okhttp.OkHttp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient

/** Manual wiring for the whole app; one instance owned by AlphonsoApplication. */
class AppContainer(context: Context) {
    private val app = context.applicationContext
    private val okHttp = OkHttpClient()
    private val engine = OkHttp.create { preconfigured = okHttp }
    /** Hector, chat, speech and the other model calls wait longer than a normal API call (AiHttpClient). */
    private val aiEngine = OkHttp.create { preconfigured = com.obsidianmedia.learnwithalphonso.net.AiHttpClient.from(okHttp) }

    /** The daily Hector limit as the server tells it (GET /api/app-config); null when unknown (fail open). */
    suspend fun hectorDailyLimit(): Int? = com.obsidianmedia.learnwithalphonso.core.logic.HectorAllowance.fetchLimit(BuildConfig.API_BASE_URL, engine)
    /** App-lifetime work that outlives any screen: podcast saves, push registration. */
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    /** The same app-lifetime scope, for work that must outlive the screen that started it (a podcast quiz submit). */
    val appLifetimeScope: CoroutineScope get() = appScope

    /**
     * The id this account gives RevenueCat: its separate subscription identifier (never shown anywhere), or the
     * account id, which is also the fallback on any failure (SubscriptionLogin).
     */
    suspend fun subscriptionLoginId(accountId: String): String =
        SubscriptionLogin.resolve(BuildConfig.API_BASE_URL, accountId, session.freshAccessToken(), engine)

    val content: ContentStore = ContentStore { name -> app.assets.open(name).bufferedReader().use { it.readText() } }
    val prefs: android.content.SharedPreferences = app.getSharedPreferences("alphonso.prefs", Context.MODE_PRIVATE)
    val themeManager = ThemeManager(prefs)
    /** The short sound effects; loaded on first use (a lesson, a call, Settings). */
    val soundEffects by lazy { SoundEffectsPlayer(app, prefs) }
    val snapshotCache = LeaderboardSnapshotCache(prefs)
    val recapCache = WeeklyRecapCache(prefs)
    val nudgeCache = NudgeCooldownCache(prefs)
    val tierCache = LeagueTierCache(prefs)
    val connectivity = ConnectivityMonitor(app)

    val session = SessionManager(
        SupabaseAuthClient(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_PUBLISHABLE_KEY, engine),
        EncryptedSessionStore(app),
        backgroundScope = appScope,
    )

    /** Every Supabase call shares the session's token and its one-retry-on-401 refresh. */
    val supabaseHttp = SupabaseHttp(
        baseUrl = BuildConfig.SUPABASE_URL,
        anonKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY,
        accessToken = { session.freshAccessToken() },
        engine = engine,
        refresh = { session.freshAccessToken(force = true) },
    )
    val progressClient = ProgressSyncClient(supabaseHttp)
    /** Pre-recorded story narration: public bucket files, no credentials (StoryRecordings). */
    val storyRecordings = com.obsidianmedia.learnwithalphonso.core.net.StoryRecordingsClient(BuildConfig.SUPABASE_URL, engine)

    /** Sends reports of AI replies on the app's scope, so a rotation or a scrolled-away bubble cannot lose or double one. */
    val aiReports = AiReportSender({ progressClient.reportAiResponse(it) }, appScope)

    /** The learner's active course, shared by Learn, Practice and Hector and remembered per account. */
    val activeCourse = ActiveCourseStore(PrefsCourseStore(prefs))

    /** Alphonso's and Hector's voice per course (Settings > Voices): cached here, saved on the account. */
    val voicePrefs = VoicePrefsStore(
        read = { prefs.getString(VoicePrefsStore.KEY, null) },
        write = { value -> prefs.edit().apply { if (value == null) remove(VoicePrefsStore.KEY) else putString(VoicePrefsStore.KEY, value) }.apply() },
        fetch = { session.fetchVoicePrefs() },
        save = { session.saveVoicePrefs(it) },
    )
    /** What the signed-in app still asks a learner after sign-in, held for the process so a rotation does not redo it. */
    val onboarding = OnboardingFlow()
    val podcastClient = PodcastClient(supabaseHttp, { session.userId })
    val storiesClient = com.obsidianmedia.learnwithalphonso.core.net.StoriesClient(supabaseHttp)
    /** The folders the Library last read: the mini bar picks its room art from these, with no request of its own. */
    val podcastFolders = kotlinx.coroutines.flow.MutableStateFlow<List<com.obsidianmedia.learnwithalphonso.core.podcast.PodcastFolder>>(emptyList())
    /** A video a learning-path stop asked for; the Library's Watch shelf opens it once the videos are loaded, then clears it. */
    val pendingVideoId = kotlinx.coroutines.flow.MutableStateFlow<String?>(null)

    /** The account's AI consent (profiles.ai_consent_at), shared by every screen that asks. */
    val aiConsent = AiConsentStore(SessionAiConsentBackend(session, progressClient), AiConsentPrefsCache(prefs))

    private val apiHttp = ApiHttp(
        BuildConfig.API_BASE_URL, { session.freshAccessToken() }, engine,
        refresh = { session.freshAccessToken(force = true) },
        onAiConsentRequired = aiConsent.consentRefusalHook(appScope),
    )
    /** The same API, for the AI and audio routes: same token, refresh and consent hook, longer timeouts. */
    private val aiApiHttp = ApiHttp(
        BuildConfig.API_BASE_URL, { session.freshAccessToken() }, aiEngine,
        refresh = { session.freshAccessToken(force = true) },
        onAiConsentRequired = aiConsent.consentRefusalHook(appScope),
    )
    val accountClient = AccountClient(apiHttp)
    /** Where the learner stands against this month's AI limit (/api/ai-usage): a percent and a state, never a price. */
    val aiUsageClient = com.obsidianmedia.learnwithalphonso.core.net.AiUsageClient(apiHttp)
    /** A referral code captured from a link, kept (30 days, only the opaque code) until the account exists. */
    val referralStore = com.obsidianmedia.learnwithalphonso.data.ReferralPrefsStore(prefs)

    /**
     * Once the learner is signed in, sends a captured referral code to the server exactly once (the code is cleared on
     * every final answer; only an unexplained error keeps it for the next launch). The server decides: only a new
     * account, only once, never yourself. Silent: a refusal is not an error worth a screen.
     */
    suspend fun claimPendingReferral() {
        if (session.userId == null) return
        com.obsidianmedia.learnwithalphonso.core.logic.ReferralPending.claimPending(referralStore, System.currentTimeMillis()) {
            progressClient.claimReferral(it)
        }
    }
    val translationGrading = TranslationGradingClient(aiApiHttp)
    val aiClient = AiConversationClient(aiApiHttp)
    val goalClient = LearningGoalClient(apiHttp)
    /** Rehearsals (/api/rehearsal). Shown only while the server's `features.rehearsals` is true ([rehearsalsEnabled]). */
    val rehearsalClient = com.obsidianmedia.learnwithalphonso.core.net.RehearsalClient(apiHttp)
    private val configClient by lazy { io.ktor.client.HttpClient(engine) { expectSuccess = false; install(io.ktor.client.plugins.HttpTimeout) } }
    private val rehearsalsFlag = com.obsidianmedia.learnwithalphonso.core.net.RehearsalsFlag({ com.obsidianmedia.learnwithalphonso.core.net.AppConfigFeatures.readRehearsals(configClient, BuildConfig.API_BASE_URL) })
    /** The server switch, re-read every few minutes so turning it off takes effect; unreadable means hidden. */
    suspend fun rehearsalsEnabled(): Boolean = rehearsalsFlag.enabled()
    /** Like [rehearsalsEnabled], but null when the switch could not be read, so Learn can try again on resume instead of hiding the entry for good. */
    suspend fun rehearsalsEnabledOrNull(): Boolean? = rehearsalsFlag.enabledOrNull()
    /**
     * Journeys: the switch is PER ACCOUNT, so it is asked WITH the learner's sign-in and remembered per user id. ONE flag feeds Learn's
     * card, the journey screens and the rehearsal state's `?v=4`. Only a known `true` goes on to /api/journey; off, unknown or
     * unreadable means nothing is requested and nothing shows (an unreadable answer is not re-asked for a minute).
     */
    private val journeysFlag = com.obsidianmedia.learnwithalphonso.core.net.JourneysFlag(
        userId = { session.userId },
        read = { com.obsidianmedia.learnwithalphonso.core.net.JourneysFlag.read(apiHttp) },
        unknownBackoffMs = 60_000L,
    )
    /** True or false as the server says for this account, null when it could not be read: only a true goes further, and null is never an error row. */
    suspend fun journeysEnabledOrNull(): Boolean? = journeysFlag.enabledOrNull()
    val journeyClient = com.obsidianmedia.learnwithalphonso.core.net.JourneyClient(apiHttp)
    /** Learn's journey card, strip and unit chip. */
    val journeyLearnLoader = com.obsidianmedia.learnwithalphonso.core.journey.JourneyLearnLoader(flag = journeysFlag::enabledOrNull, api = journeyClient)
    /** The "Not now" memory of the journey offer on Learn, per account and course; a per-device convenience. */
    val journeyOfferDismissal = com.obsidianmedia.learnwithalphonso.core.journey.JourneyOfferDismissal(object : com.obsidianmedia.learnwithalphonso.core.journey.JourneyLocalStore {
        override fun get(key: String): String? = prefs.getString(key, null)
        override fun put(key: String, value: String) { prefs.edit().putString(key, value).apply() }
    })
    /** The personalised learning path (/api/learning-path): one server-computed plan for web, iOS and Android. */
    val pathClient = com.obsidianmedia.learnwithalphonso.core.net.LearningPathClient(apiHttp)
    /** The first-run answers on the account (/api/learner-profile), the same checked save as the web. */
    val learnerProfileClient = LearnerProfileClient(apiHttp)
    /** "Explain in my language" (BACKLOG 0.0-bc): the explain call, and the account's native language and mode. */
    val explainClient = com.obsidianmedia.learnwithalphonso.core.net.ExplainClient(aiApiHttp)
    /** The Help chat routes (the api/support routes); works whether or not the server has the support AI switched on. */
    val supportClient = com.obsidianmedia.learnwithalphonso.core.net.SupportClient(aiApiHttp)
    val explainSettings = com.obsidianmedia.learnwithalphonso.ui.explain.ExplainSettingsStore(
        fetch = { learnerProfileClient.fetch() },
        save = { learnerProfileClient.save(it) },
        userId = { session.userId },
    )
    /** The last learning goal and plan per user and course, shown only when the network is down. */
    val goalCache = GoalCache(GoalPrefsStore(prefs))
    val tutorClient = TutorConversationClient(aiApiHttp, deviceId())
    val micPermission = MicPermission(app)
    val notificationPermission = NotificationPermission(app, prefs)
    val reminderPromptStore = com.obsidianmedia.learnwithalphonso.core.logic.ReminderPromptStore(
        get = { if (prefs.contains(it)) prefs.getLong(it, 0L) else null },
        put = { k, v -> prefs.edit().putLong(k, v).apply() },
    )
    fun newRecorder() = TurnRecorder(app)
    fun newPlayback() = AudioPlayback(app)
    /** No store on a device that answered Under 13: RevenueCat is never configured there. */
    val entitlements = EntitlementStore(
        if (FirstRunDevice.isBlocked) null else RevenueCatBilling.createIfConfigured(app, BuildConfig.REVENUECAT_PUBLIC_KEY),
    )

    /** A stable per-install id for the tutor service's rate limiting; never a hardware identifier. */
    private fun deviceId(): String {
        val key = "installId"
        return prefs.getString(key, null) ?: java.util.UUID.randomUUID().toString().also { prefs.edit().putString(key, it).apply() }
    }

    private val database = Room.databaseBuilder(app, AlphonsoDatabase::class.java, "alphonso.db")
        .addMigrations(AlphonsoDatabase.MIGRATION_1_2, AlphonsoDatabase.MIGRATION_2_3, AlphonsoDatabase.MIGRATION_3_4)
        .build()
    val syncStore: SyncQueueStore = RoomSyncQueueStore(database.syncDao(), onProgressUpdated = {
        WidgetPublisher.publish(app, it, themeManager.theme.value.raw)
        // Hearts, streak and last active day all come from here: every change re-plans (a heart spent mid-lesson, a sync from another device).
        reminders.onProgressUpdated()
    }, inTransaction = { block -> database.withTransaction { block() } }, onCleared = { WidgetPublisher.clear(app) })

    /** The home-screen streak widget draws in the app's theme: a theme change (the first value, at launch, covers a snapshot an older build wrote without one) rewrites its snapshot and redraws it. */
    private val widgetThemeSync = appScope.launch { themeManager.theme.collect { WidgetPublisher.republishTheme(app, it.raw) } }

    /** When each account that left queued work on this device signed out; its rows expire 30 days after (AccountQueueRetention). */
    private val ownerClock = com.obsidianmedia.learnwithalphonso.core.sync.ForeignOwnerClock(
        read = { prefs.getString(com.obsidianmedia.learnwithalphonso.core.sync.ForeignOwnerClock.KEY, null) },
        write = { v -> prefs.edit().apply { if (v == null) remove(com.obsidianmedia.learnwithalphonso.core.sync.ForeignOwnerClock.KEY) else putString(com.obsidianmedia.learnwithalphonso.core.sync.ForeignOwnerClock.KEY, v) }.apply() },
    )

    /** Completed once the session is restored and the ownerless queue rows are resolved; no sync pass runs before. */
    private val startup = CompletableDeferred<Unit>()

    val syncCoordinator = SyncCoordinator(
        store = syncStore,
        // A client of its own for each pass, bound to the account that started it (see PassClients), closed when the pass ends.
        client = PassClients.factory(session, BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_PUBLISHABLE_KEY, engine),
        closeClient = { it.close() },
        currentUserId = { session.userId },
        isConnected = { connectivity.isConnected.value },
        scope = appScope,
        startup = startup,
        ownerClock = ownerClock,
    ).also { it.start(connectivity.isConnected) }

    init {
        // Restore here, not in a screen: a sync, a sign-out or a rejected refresh can happen with no screen composed.
        // A device that answered Under 13 restores nothing: a stored session is dropped here, never refreshed.
        appScope.launch {
            val restore: suspend () -> Unit = { if (FirstRunDevice.isBlocked) session.endLocally() else session.restore() }
            SessionStartup(restore, { session.userId }, syncStore, startup, ownerClock).run()
        }
    }

    // ---- Notifications (N2): one plan a day, decided by NotificationPolicy, from the learner's own switches ----

    private val notificationKeyValue = object : com.obsidianmedia.learnwithalphonso.core.logic.NotificationKeyValue {
        override fun get(key: String): String? = prefs.getString(key, null)
        override fun put(key: String, value: String?) = prefs.edit().apply { if (value == null) remove(key) else putString(key, value) }.apply()
    }
    private val notificationPrefsCache = com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsCache(notificationKeyValue)
    private val notificationPracticeCache = com.obsidianmedia.learnwithalphonso.core.logic.NotificationPracticeCache(notificationKeyValue)

    /** The switches and the study time: written on the phone first, then to the account; read by the planner and by Settings. */
    val notificationPrefs: com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsStore = com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsStore(
        notificationPrefsCache,
        remote = {
            if (FirstRunDevice.isBlocked || session.currentAccessToken() == null) null
            else object : com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsStore.Remote {
                override suspend fun fetch() = progressClient.fetchNotificationPrefs()
                override suspend fun save(patch: com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsPatch) = progressClient.saveNotificationPrefs(patch)
            }
        },
        onChange = { reminders.replan() },
    )

    /** The phone's local reminders: every trigger below calls replan, which makes the pending `np-` notifications match the plan. */
    val reminders: ReminderHooks = ReminderHooks(
        scheduler = PortNotificationScheduler(
            WorkManagerPort(app),
            legacyDone = { prefs.getBoolean(PortNotificationScheduler.LEGACY_CANCELLED_KEY, false) },
            markLegacyDone = { prefs.edit().putBoolean(PortNotificationScheduler.LEGACY_CANCELLED_KEY, true).apply() },
        ),
        prefsStore = notificationPrefs,
        practice = notificationPracticeCache,
        progress = { syncStore.lastKnownProgress() },
        proState = { entitlements.state.value.let { com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.of(it.known, it.isPro) } },
        permission = { notificationPermission.gate() },
        report = { days ->
            if (FirstRunDevice.isBlocked || session.currentAccessToken() == null) {
                false
            } else {
                try {
                    // The server checks each day against the zone it has stored for the learner, so send the zone first.
                    progressClient.setMyTimeZone(java.time.ZoneId.systemDefault().id)
                    progressClient.reportLocalPlan(days)
                    true
                } catch (e: kotlinx.coroutines.CancellationException) {
                    throw e
                } catch (e: Exception) {
                    // Best effort: a refusal (22023) or no network just means the server's count stays as it was; the next plan tries again.
                    false
                }
            }
        },
        scope = appScope,
        // Where the last moment the rehearsals were known is kept (the unknown-rehearsals hold is bounded to 24 h).
        kv = notificationKeyValue,
    )

    /** A tapped notification (not a support reply) waiting to open its screen; dropped when the account signs out or changes. */
    val pushTaps = com.obsidianmedia.learnwithalphonso.core.logic.PushTapQueue()
    private val pushTapSessionWatch = appScope.launch {
        session.state.map { (it as? AuthState.SignedIn)?.session?.userId }.distinctUntilChanged().collect { pushTaps.onSessionChanged(it) }
    }

    /** Pro becoming known (or changing) moves the hearts notification: plan again. */
    private val proStateReplan = appScope.launch {
        entitlements.state.map { com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.of(it.known, it.isPro) }.distinctUntilChanged().drop(1).collect { reminders.replan() }
    }

    /**
     * The ONE owner of "Pro is still unread" (no per-screen loop): asks again, repeating the login, while online and
     * with an account, with a growing pause, and at once when the network returns or an account signs in. It stops
     * by itself when Pro becomes known or after a sign-out (no account), and never attempts a login while offline.
     */
    private val proStateRetry = appScope.launch {
        combine(connectivity.isConnected, entitlements.identity, entitlements.state.map { it.known }.distinctUntilChanged()) { online, id, known -> Triple(online, id, known) }
            .collectLatest { (online, _, known) ->
                if (!online || known) return@collectLatest
                var attempt = 0
                while (entitlements.shouldRetry()) {
                    entitlements.retryIfUnknown()
                    if (!entitlements.shouldRetry()) break
                    delay(com.obsidianmedia.learnwithalphonso.core.logic.ProStatusRetry.delayMs(attempt++))
                }
            }
    }

    /** A new time zone moves every wall-clock time: plan again. */
    private val timeZoneReceiver = object : android.content.BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: android.content.Intent?) = reminders.replan()
    }.also {
        androidx.core.content.ContextCompat.registerReceiver(app, it, android.content.IntentFilter(android.content.Intent.ACTION_TIMEZONE_CHANGED), androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    /**
     * Cached progress belongs to the account that was signed in; its queued work is kept for its next sign-in here
     * (SyncCoordinator.endSession), and the store is logged out so its Pro does not carry to the next account.
     */
    private val signOutCleanup = SignOutCleanup(appScope, session.state.map { (it as? AuthState.SignedIn)?.session?.userId }.distinctUntilChanged()) { ended ->
        // First, and on its own job: Pro is off at once, and nothing below (endSession waits for a running pass) can
        // delay the store's logout until after the next account has signed in. It skips itself once someone is.
        appScope.launch { entitlements.reset(isSignedOut = { session.userId == null }) }
        voicePrefs.clear()
        // Their notification choices and reminders go too: the next account starts from the defaults.
        notificationPrefs.clear()
        reminders.onSignedOut()
        syncCoordinator.endSession(ended)
        // Sign-out or a deleted account: no first-run answers or "Not now for this launch" carry to the next account.
        // The under-13 block is never cleared.
        FirstRunDevice.store.clearDraft()
        com.obsidianmedia.learnwithalphonso.core.firstrun.CompleteProfileSkip.reset()
    }

    // ---- Plan 4: podcasts, reminders, push ----

    val downloads = PodcastDownloadManager(app, database.podcastDownloadDao(), okHttp, isOnline = { connectivity.isConnected.value }).also { d -> appScope.launch { d.reconcile() } }
    val podcastPlayer = PodcastPlayer(
        MediaControllerPort(app, appScope),
        { if (session.currentAccessToken() != null) podcastClient else null },
        RecordingState.isRecording,
        appScope,
        isOnline = { connectivity.isConnected.value },
        probe = PodcastProbe(okHttp)::invoke,
    )
    val pushRegistrar = PushRegistrar(
        tokenSource = { firebaseToken() },
        permissionGranted = { notificationPermission.isGranted() },
        isSignedIn = { session.currentAccessToken() != null },
        client = { if (session.currentAccessToken() != null) progressClient else null },
        prefs = prefs,
        scope = appScope,
        retryDelaysMs = listOf(30_000L, 120_000L, 600_000L),
        onFailure = { stage, error ->
            // Never the token or the response body: the class name is enough to tell a refusal from no network.
            android.util.Log.w("PushRegistrar", "push registration failed at $stage: ${error::class.java.simpleName}")
            CrashReporting.captureNonFatal("push_registration_$stage", error)
        },
    )

    /** The in-context cards that ask for notifications (hearts, friends, lesson complete): the one place the system permission is requested. */
    val notificationCards = com.obsidianmedia.learnwithalphonso.notifications.NotificationCards(
        permission = notificationPermission,
        prefsStore = notificationPrefs,
        pushRegistrar = pushRegistrar,
        kv = notificationKeyValue,
        userId = { session.userId },
        replan = { reminders.replan() },
        lessonCardDismissals = { reminderPromptStore.load().dismissals },
    )

    /** The "Please update" gate (AppUpdateGate). Release builds only: a local debug build's versionCode is 1. */
    suspend fun checkAppUpdate(): AppUpdateGate.Requirement? =
        if (BuildConfig.DEBUG || FirstRunDevice.isBlocked) null else AppUpdateGate.check(BuildConfig.API_BASE_URL, BuildConfig.VERSION_CODE, engine)
}

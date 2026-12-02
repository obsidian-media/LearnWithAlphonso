package com.obsidianmedia.learnwithalphonso

import com.obsidianmedia.learnwithalphonso.firstrun.FirstRunDevice
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.graphics.toArgb
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.obsidianmedia.learnwithalphonso.core.logic.InviteLink
import com.obsidianmedia.learnwithalphonso.core.logic.PushTap
import com.obsidianmedia.learnwithalphonso.core.logic.PushTapRoute
import com.obsidianmedia.learnwithalphonso.core.logic.ReferralLink
import com.obsidianmedia.learnwithalphonso.core.auth.AuthState
import com.obsidianmedia.learnwithalphonso.core.logic.ReferralPending
import com.obsidianmedia.learnwithalphonso.core.net.TimeZoneReporter
import com.obsidianmedia.learnwithalphonso.core.net.setMyTimeZone
import com.obsidianmedia.learnwithalphonso.ui.RootScreen
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoPalettes
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTheme
import com.obsidianmedia.learnwithalphonso.ui.theme.SystemBars
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val container get() = (application as AlphonsoApplication).container
    private var pendingInviteCode by mutableStateOf<String?>(null)
    /** A tapped "a person replied" notification waiting to open the Help chat (PushTap). */
    private var pendingHelp by mutableStateOf(false)

    /** The launch intent's notification tap (if any) has been handled; kept across recreation. Applies to support taps too. */
    private var tapIntentHandled = false

    override fun onCreate(savedInstanceState: Bundle?) {
        // The launch screen (Theme.Alphonso.Starting): the brand colour and the app icon. It stays up while the saved
        // session restores, so a signed-in learner never sees a blank frame, then hands off to RootScreen's
        // LaunchRestoringView (identical) if restoring runs long. Never held past LAUNCH_HOLD_MAX_MS.
        val launchedAt = android.os.SystemClock.elapsedRealtime()
        installSplashScreen().setKeepOnScreenCondition {
            container.session.isRestoring.value &&
                android.os.SystemClock.elapsedRealtime() - launchedAt < LAUNCH_HOLD_MAX_MS
        }
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        container.micPermission.register(this)
        container.notificationPermission.register(this)
        handleOAuthCallback(intent)
        handleInviteLink(intent)
        handleReferralLink(intent)
        // A recreation replays the launch intent. Whether this launch's tap was already handled is kept in the saved state, so a
        // tap the activity never got to handle (destroyed with the task alive) is still handled, and a handled one never twice.
        tapIntentHandled = savedInstanceState?.getBoolean(STATE_TAP_HANDLED, false) ?: false
        if (!tapIntentHandled) handlePushTap(intent)
        startTimeZoneSync()
        setContent {
            val themeId by container.themeManager.theme.collectAsState()
            val paletteId by container.themeManager.palette.collectAsState()
            val systemDark = isSystemInDarkTheme()
            // Meadow stays light in dark mode: light system bars (dark icons) so the status bar never turns dark on it.
            DisposableEffect(themeId, systemDark) {
                if (AlphonsoPalettes.systemBars(themeId) == SystemBars.LIGHT) {
                    enableEdgeToEdge(
                        statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
                        navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
                    )
                } else {
                    enableEdgeToEdge()
                }
                onDispose {}
            }
            // The window behind the app is the active theme's own surface (Meadow stays light in system dark), never a flash of another colour.
            val windowSurface = AlphonsoTokens.colors(paletteId, systemDark).surface
            // Only when the colour changes, not on every recomposition.
            LaunchedEffect(windowSurface) { window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(windowSurface.toArgb())) }
            AlphonsoTheme(themeId, systemDark, paletteId) {
                RootScreen(
                    container, pendingInviteCode, onInviteConsumed = { pendingInviteCode = null },
                    openHelp = pendingHelp, onHelpConsumed = { pendingHelp = false },
                    // DEBUG screenshots only: `adb shell am start -n ... --es firstRunHarness hector` (FirstRunHarness).
                    harness = if (BuildConfig.DEBUG) intent?.getStringExtra("firstRunHarness") else null,
                )
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean(STATE_TAP_HANDLED, tapIntentHandled)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleOAuthCallback(intent)
        handleInviteLink(intent)
        handleReferralLink(intent)
        handlePushTap(intent)
    }

    /**
     * A tap on a notification: the type (and kind, id) travels in the launch intent (a closed or background app, or a push
     * from the system tray) or on the notification the foreground handler or a local reminder posts. A support reply opens
     * the Help chat as before; every other destination waits in [AppContainer.pushTaps] until the app can show it (PushTap).
     */
    private fun handlePushTap(intent: Intent?) {
        if (intent == null) return
        tapIntentHandled = true
        // Launched from the recents list: Android replays the ORIGINAL launch intent, which is not a new tap.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        // The extras come from outside the app: reading them can fail, and a wrong type is nothing, not a crash.
        val extras = runCatching { intent.extras }.getOrNull() ?: return
        @Suppress("DEPRECATION")
        fun extra(key: String): Any? = runCatching { extras.get(key) }.getOrNull()
        val route = runCatching { PushTap.route(extra(PushTap.EXTRA_TYPE), extra(PushTap.EXTRA_KIND), extra(PushTap.EXTRA_ID)) }.getOrNull()
        // Consumed: a rotation or a later onNewIntent must not act on the same tap a second time.
        runCatching {
            intent.removeExtra(PushTap.EXTRA_TYPE)
            intent.removeExtra(PushTap.EXTRA_KIND)
            intent.removeExtra(PushTap.EXTRA_ID)
        }
        when (route) {
            null -> Unit
            PushTapRoute.Help -> pendingHelp = true
            else -> container.pushTaps.post(route, System.currentTimeMillis())
        }
    }

    /** https://learnwithalphonso.com/invite/{code}, opened as an App Link or from a share. */
    private fun handleInviteLink(intent: Intent?) {
        val uri = intent?.data ?: return
        if (intent.action != Intent.ACTION_VIEW || uri.scheme != "https") return
        val code = InviteLink.codeFrom(uri.pathSegments) ?: return
        pendingInviteCode = code
        intent.action = null
    }

    /**
     * https://learnwithalphonso.com/r/<code> (an App Link; the older /?ref=<code> is read too): kept until the account
     * exists (the first code wins). The manual code field is the fallback.
     */
    private fun handleReferralLink(intent: Intent?) {
        val uri = intent?.data ?: return
        if (intent.action != Intent.ACTION_VIEW) return
        val code = ReferralLink.codeFromUrl(uri.toString()) ?: return
        ReferralPending.capture(code, container.referralStore, System.currentTimeMillis())
        intent.action = null
    }

    /**
     * Tells the server the device's time zone (so streaks and daily goals follow the learner's local day): on every
     * foreground and whenever a sign-in lands while the app is open, but only when it differs from the last zone sent
     * for this account (TimeZoneReporter). Forgotten on sign-out. Silent on any failure.
     */
    private fun startTimeZoneSync() {
        val prefs = container.prefs
        val reporter = TimeZoneReporter(
            read = { prefs.getString(TimeZoneReporter.KEY, null) },
            write = { v -> prefs.edit().apply { if (v == null) remove(TimeZoneReporter.KEY) else putString(TimeZoneReporter.KEY, v) }.apply() },
        )
        lifecycleScope.launch {
            // The state starts SignedOut until the stored session is restored; only a real sign-out forgets.
            var wasSignedIn = false
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                container.session.state.collect { state ->
                    if (FirstRunDevice.isBlocked) return@collect
                    if (state is AuthState.SignedIn) {
                        wasSignedIn = true
                        reporter.syncIfChanged(state.session.userId, java.time.ZoneId.systemDefault().id) {
                            container.progressClient.setMyTimeZone(it)
                        }
                    } else if (state is AuthState.SignedOut && wasSignedIn) {
                        wasSignedIn = false
                        reporter.forget()
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (FirstRunDevice.isBlocked) return
        // A tap nobody could show while the app was away must not surprise the learner later.
        container.pushTaps.expireStale(System.currentTimeMillis())
        // Plan again once the sync lands, not on the hearts the phone had before it (the store also re-plans on any progress it takes in).
        lifecycleScope.launch {
            container.syncCoordinator.triggerSync()
            container.reminders.onLaunch()
        }
        lifecycleScope.launch { container.aiConsent.refresh() }
        // The permission or the zone may have changed while the app was away: plan now too, offline or not.
        container.reminders.onLaunch()
    }

    override fun onStop() {
        super.onStop()
        container.podcastPlayer.onBackground()
    }

    private fun handleOAuthCallback(intent: Intent?) {
        if (intent?.action != ACTION_OAUTH_CALLBACK) return
        val uri = intent.data?.toString() ?: return
        intent.action = null
        lifecycleScope.launch { container.session.completeGoogleSignIn(uri) }
    }

    companion object {
        const val ACTION_OAUTH_CALLBACK = "com.obsidianmedia.learnwithalphonso.OAUTH_CALLBACK"
        private const val STATE_TAP_HANDLED = "pushTapHandled"
    }
}

/** The longest the system launch screen is held for the session to restore; after that the app's own identical view takes over. */
private const val LAUNCH_HOLD_MAX_MS = 1500L

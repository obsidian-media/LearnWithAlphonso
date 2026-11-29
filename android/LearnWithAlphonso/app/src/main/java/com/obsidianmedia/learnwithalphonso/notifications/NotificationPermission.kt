package com.obsidianmedia.learnwithalphonso.notifications

import android.Manifest
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.ReminderPermission
import com.obsidianmedia.learnwithalphonso.core.logic.SystemAsk
import kotlinx.coroutines.CompletableDeferred

/**
 * POST_NOTIFICATIONS (API 33+), requested only from the lesson-complete reminder card's "Remind me" (never
 * cold after a lesson) and only while undetermined, so a prior decline is never re-prompted. Android does not
 * expose "never asked" directly, so a preference records that the prompt was shown once.
 */
class NotificationPermission(private val context: Context, private val prefs: SharedPreferences) {
    private var launcher: ActivityResultLauncher<String>? = null
    private var pending: CompletableDeferred<Boolean>? = null

    fun register(activity: ComponentActivity) {
        launcher = activity.registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            pending?.complete(granted)
            pending = null
        }
    }

    fun isGranted(): Boolean =
        Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    /** The reminder card's view of the permission: granted, asked-and-refused, or never asked. */
    fun status(): ReminderPermission = when {
        isGranted() -> ReminderPermission.GRANTED
        isUndetermined() -> ReminderPermission.UNDETERMINED
        else -> ReminderPermission.DENIED
    }

    /**
     * The gate the planner and the Settings screen read. Granted only when the permission is held AND the learner has not
     * switched the app's notifications off in the system settings (on any API level); asked-and-refused is denied; never
     * asked is not determined.
     */
    fun gate(): NotificationPolicy.Permission {
        return when (status()) {
            ReminderPermission.UNDETERMINED -> NotificationPolicy.Permission.NOT_DETERMINED
            ReminderPermission.DENIED -> NotificationPolicy.Permission.DENIED
            ReminderPermission.GRANTED ->
                if (androidx.core.app.NotificationManagerCompat.from(context).areNotificationsEnabled()) NotificationPolicy.Permission.GRANTED else NotificationPolicy.Permission.DENIED
        }
    }

    fun isUndetermined(): Boolean = !isGranted() && !prefs.getBoolean(ASKED_KEY, false)

    /** Shows the system dialog once. Held already: GRANTED. Asked before, or no launcher to show it with: NOT_SHOWN, which is not a refusal. */
    suspend fun requestIfUndetermined(): SystemAsk {
        if (isGranted()) return SystemAsk.GRANTED
        if (!isUndetermined()) return SystemAsk.NOT_SHOWN
        val l = launcher ?: return SystemAsk.NOT_SHOWN
        prefs.edit().putBoolean(ASKED_KEY, true).apply()
        pending?.let { return if (it.await()) SystemAsk.GRANTED else SystemAsk.REFUSED }
        val deferred = CompletableDeferred<Boolean>()
        pending = deferred
        l.launch(Manifest.permission.POST_NOTIFICATIONS)
        return if (deferred.await()) SystemAsk.GRANTED else SystemAsk.REFUSED
    }

    companion object {
        const val ASKED_KEY = "notificationsAsked"
    }
}

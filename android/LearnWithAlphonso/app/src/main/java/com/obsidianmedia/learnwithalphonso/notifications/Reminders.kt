package com.obsidianmedia.learnwithalphonso.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.work.CoroutineWorker
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.obsidianmedia.learnwithalphonso.MainActivity
import com.obsidianmedia.learnwithalphonso.R
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationCopy
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPracticeCache
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsStore
import com.obsidianmedia.learnwithalphonso.core.logic.PushTap
import com.obsidianmedia.learnwithalphonso.core.logic.dueReviewCount
import com.obsidianmedia.learnwithalphonso.core.logic.localDateString
import com.obsidianmedia.learnwithalphonso.core.logic.utcDateString
import com.obsidianmedia.learnwithalphonso.core.net.LessonCompletionProgress
import com.obsidianmedia.learnwithalphonso.core.net.ReviewItem
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.ZoneId
import java.util.Locale
import java.util.concurrent.TimeUnit

/** One notification the plan wants on the phone, with its words already resolved. */
data class ScheduledNotification(val id: String, val type: String, val fireAtMillis: Long, val title: String, val body: String)

/** The scheduler's only job: make the pending `np-` notifications match a list exactly. */
interface NotificationScheduler {
    /** Cancels every pending `np-` notification not in [items], and schedules the ones that are (the same id replaces). */
    suspend fun replace(items: List<ScheduledNotification>)

    /** Cancels everything of ours (sign-out, account deletion). */
    suspend fun cancelAll()

    /** Cancels the four fixed-id reminders of earlier builds, once. */
    fun cancelLegacyOnce()
}

/**
 * The phone's local notifications: ONE plan, re-made whenever something that can move it changes.
 *
 * The decisions are core's [NotificationPolicy.plan] (a port of src/lib/notification-policy.ts, pinned to the same
 * fixtures): which types are on, the one study slot a day, quiet hours 21:30-08:00, at most 2 a day. This class only
 * gathers the inputs (preferences, the OS permission, the last known progress, the practice facts), then has the
 * scheduler make the `np-` notifications match the plan exactly. Nothing else in the app schedules local reminders.
 *
 * The four fixed-id kinds of earlier builds (streak-reminder, due-review-nudge, weekly-recap, weakness-practice-nudge)
 * are cancelled once at the first run of this build and never used again; the streak moves to the study slot, and the
 * due-review and weak-spot nudges are now one "practice ready" notification.
 */
class ReminderHooks(
    private val scheduler: NotificationScheduler,
    private val prefsStore: NotificationPrefsStore,
    private val practice: NotificationPracticeCache,
    /** The last known progress of the signed-in account, or null when signed out (or nothing is known yet). */
    private val progress: suspend () -> LessonCompletionProgress?,
    private val isPro: () -> Boolean,
    private val permission: () -> NotificationPolicy.Permission,
    /** Tells the server how many are planned for today and tomorrow (best effort: a failure is ignored). */
    private val report: suspend (List<Pair<String, Int>>) -> Unit,
    private val scope: CoroutineScope,
    private val zone: () -> ZoneId = { ZoneId.systemDefault() },
    private val language: () -> String = { NotificationCopy.language(Locale.getDefault().language) },
    private val now: () -> Long = System::currentTimeMillis,
    private val copy: () -> NotificationCopy? = { NotificationCopy.bundled },
) {
    private var running = false
    private var queued = false
    private var lastReported: List<String> = emptyList()

    /** Progress handed over by a lesson that just finished: newer than the stored copy until the next launch or resume. */
    private var fresher: LessonCompletionProgress? = null

    /** Every launch (and resume): plan from the stored progress. */
    fun onLaunch() {
        fresher = null
        replan()
    }

    /** A lesson finished: its result is the newest progress there is. */
    fun onLessonFinished(result: LessonCompletionProgress) {
        fresher = result
        replan()
    }

    /** The review queue loaded: how many items are due on or before today (UTC dates, as the server counts them). */
    fun onQueueLoaded(items: List<ReviewItem>) {
        practice.setDueReviewCount(dueReviewCount(items, utcDateString(now())))
        replan()
    }

    /** The weakness trend loaded: the categories still open, most relevant first. */
    fun onWeaknessTrend(openCategories: List<String>) {
        practice.setOpenCategories(openCategories)
        replan()
    }

    /** Sign-out and account deletion: the previous account's reminders must not fire for whoever signs in next. */
    fun onSignedOut() {
        fresher = null
        lastReported = emptyList()
        practice.clear()
        scope.launch { scheduler.cancelAll() }
    }

    /** Plans again. Safe to call from anywhere, as often as needed: calls made while a plan is running fold into one more run. */
    fun replan() {
        if (running) {
            queued = true
            return
        }
        running = true
        scope.launch {
            try {
                do {
                    queued = false
                    try {
                        applyPlan()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        // A failed plan leaves the previous one in place; the next trigger makes a new one.
                    }
                } while (queued)
            } finally {
                running = false
            }
        }
    }

    private suspend fun applyPlan() {
        scheduler.cancelLegacyOnce()
        val known = fresher ?: progress()
        if (known == null) {
            // Signed out (or nothing known yet): nothing of ours should be waiting.
            scheduler.replace(emptyList())
            return
        }
        val facts = practice.load()
        val nowMs = now()
        val tz = zone()
        val state = NotificationPolicy.PlanState(
            lastActiveDay = known.lastActiveDate?.takeIf { it.isNotEmpty() },
            streak = known.streak,
            freezes = known.streakFreezes,
            hearts = known.hearts,
            heartsRefillAtMillis = known.heartsRefillAt?.toLong(),
            isPro = isPro(),
            dueReviewCount = facts.dueReviewCount,
            weakCategory = facts.weakCategory,
            rehearsals = emptyList(), // the rehearsal reminder is a later slice (N5)
            restDay = null,
        )
        val planned = NotificationPolicy.plan(
            NotificationPolicy.PlanInput(nowMs, tz.id, prefsStore.prefs.value, permission(), state),
        )
        val table = copy()
        if (table == null) {
            scheduler.replace(emptyList())
            return
        }
        val lang = language()
        val items = planned.mapNotNull { p ->
            val title = table.title(p, lang) ?: return@mapNotNull null
            val body = table.body(p, lang) ?: return@mapNotNull null
            ScheduledNotification(p.id, p.type.wire, p.fireAtMillis(tz), title, body)
        }
        scheduler.replace(items)
        reportPlan(planned.filter { p -> items.any { it.id == p.id } }, nowMs, tz)
    }

    /** After a plan: how many are planned for the learner's today and tomorrow, so the server's daily cap counts them. Only when the numbers changed. */
    private suspend fun reportPlan(scheduled: List<NotificationPolicy.PlannedNotification>, nowMs: Long, tz: ZoneId) {
        val today = localDateString(nowMs, tz)
        val tomorrow = localDateString(nowMs + 86_400_000L, tz)
        val days = listOf(today, tomorrow).map { day -> day to minOf(NotificationPolicy.DAILY_CAP, scheduled.count { it.fireAt.startsWith(day) }) }
        val stamp = days.map { "${it.first}:${it.second}" }
        if (stamp == lastReported) return
        lastReported = stamp
        report(days)
    }
}

object NotificationChannels {
    const val REMINDERS = "reminders"
    const val SOCIAL = "social"
    const val HEARTS = "hearts"
    const val RECAP = "recap"
    const val SUPPORT = "support"

    /**
     * The five channels. Ids that existed before (reminders, social) are kept so a learner's own mute survives; creating a
     * channel again with a new name only updates its label. The rehearsal channel arrives with the rehearsal reminder.
     */
    fun ensure(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        for (channel in channels()) {
            manager.createNotificationChannel(
                NotificationChannel(channel.id, channel.label, NotificationManager.IMPORTANCE_DEFAULT).apply { description = channel.description },
            )
        }
    }

    data class Spec(val id: String, val label: String, val description: String)

    fun channels(): List<Spec> = listOf(
        Spec(REMINDERS, "Study reminders", "Your streak and practice reminders"),
        Spec(HEARTS, "Hearts", "When a heart is back and you can play again"),
        Spec(RECAP, "Weekly recap", "Your week, once a week"),
        Spec(SOCIAL, "Friends", "Gifts, duels, nudges and leaderboard updates"),
        Spec(SUPPORT, "Support replies", "Replies from support"),
    )

    /** The channel a planned type posts to. */
    fun forType(type: String): String = when (type) {
        NotificationPolicy.Type.HEARTS.wire -> HEARTS
        NotificationPolicy.Type.RECAP.wire -> RECAP
        else -> REMINDERS
    }

    /** Posts a notification that opens the app; silently does nothing without POST_NOTIFICATIONS. */
    fun post(context: Context, channel: String, id: Int, title: String, body: String, type: String? = null) {
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        val open = PendingIntent.getActivity(
            context, id,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
                // The push's type word, so a tap on a support reply opens the Help chat (PushTap).
                .apply { if (type != null) putExtra(PushTap.EXTRA_TYPE, type) },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val notification = NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        runCatching { NotificationManagerCompat.from(context).notify(id, notification) }
    }
}

/**
 * One unique WorkManager job per planned id, all tagged [TAG], so "cancel everything of ours that is not in the plan" is
 * one query. Scheduling an id again replaces the pending job.
 */
class WorkManagerNotificationScheduler(
    private val context: Context,
    private val prefs: SharedPreferences,
    private val now: () -> Long = System::currentTimeMillis,
) : NotificationScheduler {
    private val work get() = WorkManager.getInstance(context)

    override suspend fun replace(items: List<ScheduledNotification>) {
        val keep = items.map { it.id }.toSet()
        for (id in pendingIds()) if (id !in keep) work.cancelUniqueWork(id)
        for (item in items) {
            val request = OneTimeWorkRequestBuilder<ReminderWorker>()
                .setInitialDelay((item.fireAtMillis - now()).coerceAtLeast(0L), TimeUnit.MILLISECONDS)
                .addTag(TAG)
                .addTag(item.id)
                .setInputData(
                    Data.Builder()
                        .putString(ReminderWorker.ID, item.id)
                        .putString(ReminderWorker.TYPE, item.type)
                        .putString(ReminderWorker.TITLE, item.title)
                        .putString(ReminderWorker.BODY, item.body)
                        .putLong(ReminderWorker.FIRE_AT, item.fireAtMillis)
                        .build(),
                )
                .build()
            work.enqueueUniqueWork(item.id, ExistingWorkPolicy.REPLACE, request)
        }
    }

    override suspend fun cancelAll() {
        work.cancelAllWorkByTag(TAG)
    }

    override fun cancelLegacyOnce() {
        if (prefs.getBoolean(LEGACY_CANCELLED_KEY, false)) return
        for (id in NotificationPolicy.LEGACY_IDS) work.cancelUniqueWork(id)
        prefs.edit().putBoolean(LEGACY_CANCELLED_KEY, true).apply()
    }

    /** The ids of our jobs that have not run yet (their tag is the id). */
    private suspend fun pendingIds(): Set<String> = withContext(Dispatchers.IO) {
        work.getWorkInfosByTag(TAG).get()
            .filter { it.state == WorkInfo.State.ENQUEUED || it.state == WorkInfo.State.BLOCKED }
            .flatMap { it.tags }
            .filter { it.startsWith(NotificationPolicy.ID_PREFIX) }
            .toSet()
    }

    companion object {
        const val TAG = "np"
        const val LEGACY_CANCELLED_KEY = "np.legacyIdentifiersCancelled.v1"
    }
}

class ReminderWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val id = inputData.getString(ID) ?: return Result.failure()
        val type = inputData.getString(TYPE) ?: return Result.failure()
        val title = inputData.getString(TITLE) ?: return Result.failure()
        val body = inputData.getString(BODY) ?: return Result.failure()
        val fireAt = inputData.getLong(FIRE_AT, 0L)
        val nowMs = System.currentTimeMillis()
        // WorkManager is inexact and Doze can hold a job for hours. A reminder that arrives in quiet hours, or long after
        // its time, is worse than none: drop it (the next plan makes the next one).
        if (NotificationPolicy.inQuietHours(NotificationPolicy.localMinute(nowMs, ZoneId.systemDefault()))) return Result.success()
        if (fireAt > 0L && nowMs - fireAt > MAX_LATE_MS) return Result.success()
        NotificationChannels.post(applicationContext, NotificationChannels.forType(type), notificationId(id), title, body, type)
        return Result.success()
    }

    companion object {
        const val ID = "id"
        const val TYPE = "type"
        const val TITLE = "title"
        const val BODY = "body"
        const val FIRE_AT = "fireAt"

        /** A reminder later than this after its time is dropped. */
        const val MAX_LATE_MS = 3 * 60 * 60 * 1000L

        /** A stable notification id per planned id (so a repeat replaces, not stacks). */
        fun notificationId(plannedId: String): Int = plannedId.hashCode() and 0x7fffffff
    }
}

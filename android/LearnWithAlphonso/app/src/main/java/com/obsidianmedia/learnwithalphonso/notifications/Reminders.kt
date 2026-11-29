package com.obsidianmedia.learnwithalphonso.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.obsidianmedia.learnwithalphonso.AlphonsoApplication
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
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.core.net.ReviewItem
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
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
 *
 * Plans run one at a time (a lock), so a sign-out's cancel can never be overtaken by a plan that was already under way:
 * [onSignedOut] bumps an epoch, and a plan that began under an earlier one schedules and reports nothing.
 */
class ReminderHooks(
    private val scheduler: NotificationScheduler,
    private val prefsStore: NotificationPrefsStore,
    private val practice: NotificationPracticeCache,
    /** The last known progress of the signed-in account, or null when signed out (or nothing is known yet). */
    private val progress: suspend () -> LessonCompletionProgress?,
    /** Pro, free, or not known yet (entitlements still loading, or the read failed). Hearts are planned only for a learner known to be free. */
    private val proState: () -> ProState,
    private val permission: () -> NotificationPolicy.Permission,
    /** Tells the server how many are planned for today and tomorrow. True only when it landed; a failure is retried at the next plan. */
    private val report: suspend (List<Pair<String, Int>>) -> Boolean,
    private val scope: CoroutineScope,
    private val zone: () -> ZoneId = { ZoneId.systemDefault() },
    private val language: () -> String = { NotificationCopy.language(Locale.getDefault().language) },
    private val now: () -> Long = System::currentTimeMillis,
    private val copy: () -> NotificationCopy? = { NotificationCopy.bundled },
) {
    private var running = false
    private var queued = false
    private val lock = Mutex()

    /** Bumped at sign-out: work that began under an earlier epoch is stale and writes nothing. */
    @Volatile private var epoch = 0
    private var lastReported: List<String> = emptyList()
    private var reporting: List<String>? = null

    /** Progress handed over by a lesson that just finished: newer than the stored copy until the store catches up. */
    private var fresher: LessonCompletionProgress? = null

    /** Every launch (and resume): plan from the stored progress. */
    fun onLaunch() {
        fresher = null
        replan()
    }

    /** The stored progress changed (a sync landed, a lesson spent a heart): it is the newest there is. */
    fun onProgressUpdated() {
        fresher = null
        replan()
    }

    /** A lesson finished: its result is the newest progress there is until the store catches up. */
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
        epoch++
        fresher = null
        lastReported = emptyList()
        reporting = null
        practice.clear()
        // Under the same lock as a plan: a plan already inside the scheduler finishes first, then this cancels it.
        scope.launch { lock.withLock { scheduler.cancelAll() } }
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

    private suspend fun applyPlan() = lock.withLock {
        val mine = epoch
        scheduler.cancelLegacyOnce()
        val known = fresher ?: progress()
        if (mine != epoch) return@withLock
        if (known == null) {
            // Signed out (or nothing known yet): nothing of ours should be waiting.
            scheduler.replace(emptyList())
            return@withLock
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
            // Unknown counts as Pro here: "a heart is back" must never reach someone who may have unlimited hearts.
            isPro = proState() != ProState.FREE,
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
            return@withLock
        }
        val lang = language()
        val items = planned.mapNotNull { p ->
            val title = table.title(p, lang) ?: return@mapNotNull null
            val body = table.body(p, lang) ?: return@mapNotNull null
            ScheduledNotification(p.id, p.type.wire, p.fireAtMillis(tz), title, body)
        }
        if (mine != epoch) return@withLock
        scheduler.replace(items)
        reportPlan(planned.filter { p -> items.any { it.id == p.id } }, nowMs, tz, mine)
    }

    /**
     * After a plan: how many are planned for the learner's today and tomorrow, so the server's daily cap counts them. Only
     * when the numbers changed, and never inside the plan loop (the network must not delay the next re-plan). The numbers
     * count as reported only once the server took them.
     */
    private fun reportPlan(scheduled: List<NotificationPolicy.PlannedNotification>, nowMs: Long, tz: ZoneId, mine: Int) {
        val today = localDateString(nowMs, tz)
        val tomorrow = localDateString(nowMs + 86_400_000L, tz)
        val days = listOf(today, tomorrow).map { day -> day to minOf(NotificationPolicy.DAILY_CAP, scheduled.count { it.fireAt.startsWith(day) }) }
        val stamp = days.map { "${it.first}:${it.second}" }
        if (stamp == lastReported || stamp == reporting) return
        reporting = stamp
        scope.launch {
            try {
                if (report(days) && mine == epoch) lastReported = stamp
            } finally {
                if (reporting == stamp) reporting = null
            }
        }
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
    fun post(context: Context, channel: String, id: Int, title: String, body: String, type: String? = null, kind: String? = null, tapId: String? = null) {
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        val open = PendingIntent.getActivity(
            context, id,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
                // The type word (and kind, id) so a tap opens the right screen (PushTap).
                .apply {
                    if (type != null) putExtra(PushTap.EXTRA_TYPE, type)
                    // A friends push also says which kind (gift, duel, nudge, overtake) and, for a duel, which one.
                    if (kind != null) putExtra(PushTap.EXTRA_KIND, kind)
                    if (tapId != null) putExtra(PushTap.EXTRA_ID, tapId)
                },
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

/** The few WorkManager calls the scheduler needs, so its rules can be tested without a device. */
interface WorkPort {
    /** Every tag carried by a job of ours that has not run yet. */
    suspend fun pendingTags(): Set<String>

    fun enqueue(item: ScheduledNotification, delayMs: Long)

    fun cancelUnique(id: String)

    /** Everything carrying our tag, pending or not. */
    fun cancelAllOurs()
}

/**
 * One unique job per planned id, all tagged [TAG], so "cancel everything of ours that is not in the plan" is one query.
 * Scheduling an id again replaces the pending job. The rules live here; [WorkManagerPort] is the real adapter.
 */
class PortNotificationScheduler(
    private val port: WorkPort,
    private val legacyDone: () -> Boolean,
    private val markLegacyDone: () -> Unit,
    private val now: () -> Long = System::currentTimeMillis,
) : NotificationScheduler {
    override suspend fun replace(items: List<ScheduledNotification>) {
        val keep = items.map { it.id }.toSet()
        for (tag in port.pendingTags()) {
            if (tag.startsWith(NotificationPolicy.ID_PREFIX) && tag !in keep) port.cancelUnique(tag)
        }
        for (item in items) port.enqueue(item, (item.fireAtMillis - now()).coerceAtLeast(0L))
    }

    override suspend fun cancelAll() = port.cancelAllOurs()

    override fun cancelLegacyOnce() {
        if (legacyDone()) return
        for (id in NotificationPolicy.LEGACY_IDS) port.cancelUnique(id)
        markLegacyDone()
    }

    companion object {
        const val TAG = "np"
        const val LEGACY_CANCELLED_KEY = "np.legacyIdentifiersCancelled.v1"
    }
}

class WorkManagerPort(private val context: Context) : WorkPort {
    private val work get() = WorkManager.getInstance(context)

    override suspend fun pendingTags(): Set<String> = withContext(Dispatchers.IO) {
        work.getWorkInfosByTag(PortNotificationScheduler.TAG).get()
            .filter { it.state == WorkInfo.State.ENQUEUED || it.state == WorkInfo.State.BLOCKED }
            .flatMap { it.tags }
            .toSet()
    }

    override fun enqueue(item: ScheduledNotification, delayMs: Long) {
        val request = OneTimeWorkRequestBuilder<ReminderWorker>()
            .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
            .addTag(PortNotificationScheduler.TAG)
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

    override fun cancelUnique(id: String) {
        work.cancelUniqueWork(id)
    }

    override fun cancelAllOurs() {
        work.cancelAllWorkByTag(PortNotificationScheduler.TAG)
    }
}

/** What a job does when it finally runs. WorkManager is inexact and Doze can hold a job for hours. */
object ReminderDelivery {
    enum class Decision { POST, DROP_QUIET, DROP_LATE }

    /** A reminder later than this after its time is dropped (except hearts: a heart that is back is still true hours later). */
    const val MAX_LATE_MS = 3 * 60 * 60 * 1000L

    fun decide(type: String, fireAtMillis: Long, nowMs: Long, zone: ZoneId): Decision = when {
        NotificationPolicy.inQuietHours(NotificationPolicy.localMinute(nowMs, zone)) -> Decision.DROP_QUIET
        type != NotificationPolicy.Type.HEARTS.wire && fireAtMillis > 0L && nowMs - fireAtMillis > MAX_LATE_MS -> Decision.DROP_LATE
        else -> Decision.POST
    }
}

class ReminderWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val id = inputData.getString(ID) ?: return Result.failure()
        val type = inputData.getString(TYPE) ?: return Result.failure()
        val title = inputData.getString(TITLE) ?: return Result.failure()
        val body = inputData.getString(BODY) ?: return Result.failure()
        val decision = ReminderDelivery.decide(type, inputData.getLong(FIRE_AT, 0L), System.currentTimeMillis(), ZoneId.systemDefault())
        if (decision != ReminderDelivery.Decision.POST) {
            // A reminder that arrives in quiet hours, or long after its time, is worse than none. Drop it, then plan
            // again so the next one is scheduled and nothing waits on this one.
            withContext(Dispatchers.Main) { (applicationContext as? AlphonsoApplication)?.container?.reminders?.replan() }
            return Result.success()
        }
        NotificationChannels.post(applicationContext, NotificationChannels.forType(type), notificationId(id), title, body, type)
        return Result.success()
    }

    companion object {
        const val ID = "id"
        const val TYPE = "type"
        const val TITLE = "title"
        const val BODY = "body"
        const val FIRE_AT = "fireAt"

        /** A stable notification id per planned id (so a repeat replaces, not stacks). */
        fun notificationId(plannedId: String): Int = plannedId.hashCode() and 0x7fffffff
    }
}

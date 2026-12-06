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
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationKeyValue
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPracticeCache
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsStore
import com.obsidianmedia.learnwithalphonso.core.logic.PushTap
import com.obsidianmedia.learnwithalphonso.core.logic.RehearsalReminderCopy
import com.obsidianmedia.learnwithalphonso.core.logic.RehearsalReminderFeed
import com.obsidianmedia.learnwithalphonso.core.logic.RehearsalReminderHold
import com.obsidianmedia.learnwithalphonso.core.logic.rehearsalId
import com.obsidianmedia.learnwithalphonso.core.logic.dueReviewCount
import com.obsidianmedia.learnwithalphonso.core.logic.localDateString
import com.obsidianmedia.learnwithalphonso.core.logic.utcDateString
import com.obsidianmedia.learnwithalphonso.core.net.LessonCompletionProgress
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState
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
data class ScheduledNotification(
    val id: String,
    val type: String,
    val fireAtMillis: Long,
    val title: String,
    val body: String,
    /** The rehearsal a rehearsal reminder is about (an id, never a word of the learner's), so a tap opens THAT plan; null for every other kind. */
    val rehearsalId: String? = null,
)

/** The scheduler's only job: make the pending `np-` notifications match a list exactly. */
interface NotificationScheduler {
    /** Cancels every pending `np-` notification not in [items], and schedules the ones that are (the same id replaces). */
    suspend fun replace(items: List<ScheduledNotification>)

    /** Like [replace], but the pending notifications named in [keep] are left alone as well (rehearsals not known: their reminders stay). */
    suspend fun replace(items: List<ScheduledNotification>, keep: Set<String>) = replace(items)

    /** The ids of the pending rehearsal reminders. */
    suspend fun pendingRehearsalIds(): Set<String> = emptySet()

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
    /** The reviewed per-kind rehearsal reminder words; a rehearsal reminder is worded from this, not from [copy]. */
    private val rehearsalCopy: () -> RehearsalReminderCopy? = { RehearsalReminderCopy.bundled },
    /** Where the last moment the rehearsals were known is kept across launches (the hold is bounded, see [RehearsalReminderHold]). */
    private val kv: NotificationKeyValue = object : NotificationKeyValue {
        private val map = HashMap<String, String>()
        override fun get(key: String) = map[key]
        override fun put(key: String, value: String?) { if (value == null) map.remove(key) else map[key] = value }
    },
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

    /**
     * What the screens last told the planner about rehearsals, as one immutable snapshot (so a plan reads a consistent set).
     * A null state is UNKNOWN, never "none": while it is null the rehearsal reminders already pending are left alone.
     */
    data class RehearsalInputs(
        /** Whether Rehearsals are on: null until the app config has answered (a failed ask is null too). OFF is an answer. */
        val featureOn: Boolean? = null,
        /** The course [state] belongs to. */
        val course: String? = null,
        val state: RehearsalState? = null,
        /** The course whose path (and so rest day) has loaded; [restDay] is that path's, null for no rest day. */
        val pathCourse: String? = null,
        val restDay: Int? = null,
    ) {
        /** Both the rehearsals and this course's path have loaded: the one condition for planning rehearsals. */
        val known: Boolean get() = state != null && course != null && course == pathCourse
    }

    @Volatile private var rehearsalInputs = RehearsalInputs()

    /** The app config answered: Rehearsals are on or off. Off is known-empty (the pending rehearsal reminders go); on with nothing loaded is still unknown. */
    fun onRehearsalsFeature(on: Boolean) {
        val before = rehearsalInputs
        if (before.featureOn == on) return
        // Off forgets the rehearsals but keeps the path: a later flip back on plans as soon as the rehearsals load, with no path re-emit.
        rehearsalInputs = if (on) before.copy(featureOn = true) else before.copy(featureOn = false, course = null, state = null)
        if (!on) markRehearsalsKnown(now())
        replan()
    }

    /** Another account signed in: nothing told to the planner for the previous one counts (a same-named course would not clear it). */
    fun onRehearsalAccountChanged() {
        rehearsalInputs = RehearsalInputs()
    }

    /** The learner is on another course: what was known of the old one stops counting, and the reminders already pending stay until this course has loaded. */
    fun onRehearsalCourse(course: String) {
        val before = rehearsalInputs
        if ((before.course != null && before.course != course) || (before.pathCourse != null && before.pathCourse != course)) {
            rehearsalInputs = before.copy(course = null, state = null, pathCourse = null, restDay = null)
        }
    }

    /**
     * The current course's rehearsals loaded or changed (a create, a close, a moved date, a finished run, a delete): plan again
     * from them. Only the course on screen is ever fed; a read that failed is NOT this call (it feeds nothing).
     */
    fun onRehearsalsLoaded(course: String, state: RehearsalState) {
        val before = rehearsalInputs
        val sameCourse = before.pathCourse == course
        val next = before.copy(
            featureOn = true, course = course, state = state,
            // Another course's path says nothing about this one's rest day.
            pathCourse = before.pathCourse.takeIf { sameCourse }, restDay = before.restDay.takeIf { sameCourse },
        )
        if (next == before) return
        rehearsalInputs = next
        replan()
    }

    /**
     * This course's path loaded (or it has none): [restDay] is 0 (Sunday) to 6, or null for no rest day. Not called while the path
     * is loading or failed, so a reminder never lands on a rest day because the path had not loaded.
     */
    fun onRehearsalPathLoaded(course: String, restDay: Int?) {
        val before = rehearsalInputs
        val sameCourse = before.course == course
        val next = before.copy(
            pathCourse = course, restDay = RehearsalReminderFeed.restDay(restDay),
            // The rehearsals of another course are not this course's.
            course = before.course.takeIf { sameCourse }, state = before.state.takeIf { sameCourse },
        )
        if (next == before) return
        rehearsalInputs = next
        replan()
    }

    private fun markRehearsalsKnown(nowMs: Long) = kv.put(REHEARSAL_KNOWN_KEY, nowMs.toString())

    /** The last moment the rehearsals were known; now when none was ever recorded, so a first run holds from now. */
    private fun rehearsalsLastKnown(nowMs: Long): Long = kv.get(REHEARSAL_KNOWN_KEY)?.toLongOrNull() ?: nowMs

    companion object {
        const val REHEARSAL_KNOWN_KEY = "np.rehearsalLastKnown.v1"
    }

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
        rehearsalInputs = RehearsalInputs()
        kv.put(REHEARSAL_KNOWN_KEY, null)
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
        // The rehearsals as the planner reads them: only when they are KNOWN. Unknown plans nothing for rehearsals and leaves
        // the pending reminders alone (below).
        val inputs = rehearsalInputs
        val hold = RehearsalReminderHold.decide(inputs.featureOn, inputs.known, rehearsalsLastKnown(nowMs), nowMs)
        // The last-known stamp is written only once this plan is still current (below): a plan that sign-out overtook writes nothing.
        val stamp = hold == RehearsalReminderHold.Decision.PLAN || kv.get(REHEARSAL_KNOWN_KEY) == null
        val loaded = inputs.state
        val rehearsals = if (hold == RehearsalReminderHold.Decision.PLAN && loaded != null) {
            RehearsalReminderFeed.states(loaded, localDateString(nowMs, tz), tz)
        } else emptyList()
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
            rehearsals = rehearsals,
            restDay = if (hold == RehearsalReminderHold.Decision.PLAN) inputs.restDay else null,
        )
        val prefs = prefsStore.prefs.value
        val osPermission = permission()
        val planned = NotificationPolicy.plan(NotificationPolicy.PlanInput(nowMs, tz.id, prefs, osPermission, state))
        // Unknown rehearsals (nothing loaded, or the read failed): the reminders already waiting for their day stay, and no
        // other kind takes their day. Only while the switch is on and the system allows notifications.
        val held = if (hold == RehearsalReminderHold.Decision.HOLD && prefs.rehearsal && osPermission == NotificationPolicy.Permission.GRANTED) {
            scheduler.pendingRehearsalIds()
        } else emptySet()
        val table = copy()
        if (table == null) {
            scheduler.replace(emptyList())
            return@withLock
        }
        val lang = language()
        val rehearsalWords = rehearsalCopy()
        val items = planned.filter { it.id !in held }.mapNotNull { p ->
            // A rehearsal reminder is worded from the reviewed per-kind table; everything else from the key table.
            val words = rehearsalWords?.text(p, lang)
                ?: table.title(p, lang)?.let { t -> table.body(p, lang)?.let { b -> t to b } }
                ?: return@mapNotNull null
            ScheduledNotification(p.id, p.type.wire, p.fireAtMillis(tz), words.first, words.second, p.rehearsalId)
        }
        if (mine != epoch) return@withLock
        if (stamp) markRehearsalsKnown(nowMs)
        scheduler.replace(items, held)
        // A held reminder still takes its day's slot, so the server's daily cap counts it. The policy itself never saw it, so
        // (as on the iPhone) it does not count against the policy's own cap of 2 a day; the report to the server does.
        val scheduledDays = planned.filter { p -> items.any { it.id == p.id } }.map { it.fireAt.substring(0, 10) } + held.map { it.removePrefix("np-study-") }
        reportPlan(scheduledDays, nowMs, tz, mine)
    }

    /**
     * After a plan: how many are planned for the learner's today and tomorrow, so the server's daily cap counts them. Only
     * when the numbers changed, and never inside the plan loop (the network must not delay the next re-plan). The numbers
     * count as reported only once the server took them.
     */
    private fun reportPlan(scheduledDays: List<String>, nowMs: Long, tz: ZoneId, mine: Int) {
        val today = localDateString(nowMs, tz)
        val tomorrow = localDateString(nowMs + 86_400_000L, tz)
        val days = listOf(today, tomorrow).map { day -> day to minOf(NotificationPolicy.DAILY_CAP, scheduledDays.count { it == day }) }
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
    const val REHEARSALS = "rehearsals"
    const val REMINDERS = "reminders"
    const val SOCIAL = "social"
    const val HEARTS = "hearts"
    const val RECAP = "recap"
    const val SUPPORT = "support"

    /**
     * The six channels. Ids that existed before (reminders, social) are kept so a learner's own mute survives; creating a
     * channel again with a new name only updates its label.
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
        Spec(REHEARSALS, "Rehearsal reminders", "A reminder about your nearest event, one a day at most"),
        Spec(SOCIAL, "Friends", "Gifts, duels, nudges and leaderboard updates"),
        Spec(SUPPORT, "Support replies", "Replies from support"),
    )

    /** The channel a planned type posts to. */
    fun forType(type: String): String = when (type) {
        NotificationPolicy.Type.HEARTS.wire -> HEARTS
        NotificationPolicy.Type.RECAP.wire -> RECAP
        NotificationPolicy.Type.REHEARSAL.wire -> REHEARSALS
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

    /** The ids of the pending jobs that are rehearsal reminders. */
    suspend fun pendingRehearsalIds(): Set<String> = emptySet()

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
    override suspend fun replace(items: List<ScheduledNotification>) = replace(items, emptySet())

    override suspend fun replace(items: List<ScheduledNotification>, keep: Set<String>) {
        val wanted = items.map { it.id }.toSet() + keep
        for (tag in port.pendingTags()) {
            if (tag.startsWith(NotificationPolicy.ID_PREFIX) && tag !in wanted) port.cancelUnique(tag)
        }
        for (item in items) port.enqueue(item, (item.fireAtMillis - now()).coerceAtLeast(0L))
    }

    override suspend fun pendingRehearsalIds(): Set<String> = port.pendingRehearsalIds()

    override suspend fun cancelAll() = port.cancelAllOurs()

    override fun cancelLegacyOnce() {
        if (legacyDone()) return
        for (id in NotificationPolicy.LEGACY_IDS) port.cancelUnique(id)
        markLegacyDone()
    }

    companion object {
        const val TAG = "np"

        /** Carried by the pending jobs that are rehearsal reminders, so they can be found while the rehearsals are unknown. */
        const val TYPE_REHEARSAL_TAG = "type:rehearsal"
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

    override suspend fun pendingRehearsalIds(): Set<String> = withContext(Dispatchers.IO) {
        work.getWorkInfosByTag(PortNotificationScheduler.TYPE_REHEARSAL_TAG).get()
            .filter { it.state == WorkInfo.State.ENQUEUED || it.state == WorkInfo.State.BLOCKED }
            .flatMap { it.tags }
            .filter { it.startsWith(NotificationPolicy.ID_PREFIX) }
            .toSet()
    }

    override fun enqueue(item: ScheduledNotification, delayMs: Long) {
        val request = OneTimeWorkRequestBuilder<ReminderWorker>()
            .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
            .addTag(PortNotificationScheduler.TAG)
            .addTag(item.id)
            .apply { if (item.type == NotificationPolicy.Type.REHEARSAL.wire) addTag(PortNotificationScheduler.TYPE_REHEARSAL_TAG) }
            .setInputData(
                Data.Builder()
                    .putString(ReminderWorker.ID, item.id)
                    .putString(ReminderWorker.TYPE, item.type)
                    .putString(ReminderWorker.TITLE, item.title)
                    .putString(ReminderWorker.BODY, item.body)
                    .putLong(ReminderWorker.FIRE_AT, item.fireAtMillis)
                    .apply { item.rehearsalId?.let { putString(ReminderWorker.REHEARSAL_ID, it) } }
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
        NotificationChannels.post(applicationContext, NotificationChannels.forType(type), notificationId(id), title, body, type, tapId = inputData.getString(REHEARSAL_ID))
        return Result.success()
    }

    companion object {
        const val ID = "id"
        const val TYPE = "type"
        const val TITLE = "title"
        const val BODY = "body"
        const val FIRE_AT = "fireAt"
        const val REHEARSAL_ID = "rehearsalId"

        /** A stable notification id per planned id (so a repeat replaces, not stacks). */
        fun notificationId(plannedId: String): Int = plannedId.hashCode() and 0x7fffffff
    }
}

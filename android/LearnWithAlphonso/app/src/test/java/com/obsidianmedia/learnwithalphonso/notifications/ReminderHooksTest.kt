package com.obsidianmedia.learnwithalphonso.notifications

import com.obsidianmedia.learnwithalphonso.core.logic.NotificationKeyValue
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPracticeCache
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefs
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsCache
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsPatch
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsStore
import com.obsidianmedia.learnwithalphonso.core.net.LessonCompletionProgress
import com.obsidianmedia.learnwithalphonso.core.net.ReviewItem
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

/** The scheduler's contract: it gathers the inputs, asks the policy, and hands the scheduler exactly the plan. */
class ReminderHooksTest {
    private class FakeScheduler : NotificationScheduler {
        var last: List<ScheduledNotification>? = null
        var replaces = 0
        var cancelAlls = 0
        var legacyCalls = 0
        val events = ArrayList<String>()
        /** When set, [replace] waits here (a plan that is mid-flight). */
        var replaceGate: kotlinx.coroutines.CompletableDeferred<Unit>? = null
        override suspend fun replace(items: List<ScheduledNotification>) { events += "replace"; replaceGate?.await(); last = items; replaces++ }
        /** The pending rehearsal reminders the scheduler would report, and what the last plan asked to keep. */
        var pendingRehearsal: Set<String> = emptySet()
        var lastKeep: Set<String> = emptySet()
        override suspend fun replace(items: List<ScheduledNotification>, keep: Set<String>) { lastKeep = keep; replace(items) }
        override suspend fun pendingRehearsalIds(): Set<String> = pendingRehearsal
        override suspend fun cancelAll() { events += "cancelAll"; last = emptyList(); cancelAlls++ }
        override fun cancelLegacyOnce() { events += "legacy"; legacyCalls++ }
    }

    private class MemoryKv : NotificationKeyValue {
        val map = HashMap<String, String>()
        override fun get(key: String) = map[key]
        override fun put(key: String, value: String?) { if (value == null) map.remove(key) else map[key] = value }
    }

    private val paris: ZoneId = ZoneId.of("Europe/Paris")
    private val now = Instant.parse("2026-12-02T09:00:00Z").toEpochMilli() // Wednesday 10:00 in Paris

    private fun learner(streak: Int = 5, lastActive: String? = "2026-12-01", hearts: Int = 5, refillAt: Double? = null, freezes: Int = 0) =
        LessonCompletionProgress(xp = 100, streak = streak, longestStreak = streak, lastActiveDate = lastActive, hearts = hearts, heartsRefillAt = refillAt, streakFreezes = freezes, leagueTier = "bronze")

    private class Rig(
        val scheduler: FakeScheduler,
        val kv: MemoryKv,
        val store: NotificationPrefsStore,
        val practice: NotificationPracticeCache,
        val hooks: ReminderHooks,
        val reports: MutableList<List<Pair<String, Int>>>,
        val reportOk: () -> Boolean,
    )

    private fun rig(
        progress: () -> LessonCompletionProgress? = { learner() },
        permission: NotificationPolicy.Permission = NotificationPolicy.Permission.GRANTED,
        pro: com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState = com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.FREE,
        language: String = "en",
        recap: Boolean = false,
        reportsLand: () -> Boolean = { true },
        progressGate: kotlinx.coroutines.CompletableDeferred<Unit>? = null,
        proNow: (() -> com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState)? = null,
        rehearsal: Boolean = false,
        clock: () -> Long = { now },
    ): Rig {
        val scheduler = FakeScheduler()
        val kv = MemoryKv()
        // The recap is off here so each test sees only what it is about; its own test turns it on.
        NotificationPrefsCache(kv).save(NotificationPrefs(recap = recap, rehearsal = rehearsal))
        lateinit var hooks: ReminderHooks
        val store = NotificationPrefsStore(NotificationPrefsCache(kv), { null }) { hooks.replan() }
        val practice = NotificationPracticeCache(kv)
        val reports = ArrayList<List<Pair<String, Int>>>()
        hooks = ReminderHooks(
            scheduler = scheduler, prefsStore = store, practice = practice,
            progress = { progressGate?.await(); progress() }, proState = { proNow?.invoke() ?: pro }, permission = { permission },
            report = { reports += it; reportsLand() }, scope = CoroutineScope(Dispatchers.Unconfined),
            zone = { paris }, language = { language }, now = clock, kv = kv,
        )
        return Rig(scheduler, kv, store, practice, hooks, reports, reportsLand)
    }

    @Test
    fun `signed out plans nothing and clears whatever was waiting`() {
        val r = rig(progress = { null })
        r.hooks.onLaunch()
        assertEquals(emptyList<ScheduledNotification>(), r.scheduler.last)
        assertEquals(1, r.scheduler.replaces)
    }

    @Test
    fun `an open streak plans one study notification at 6 pm local with the streak copy`() {
        val r = rig()
        r.hooks.onLaunch()
        val items = r.scheduler.last!!
        assertEquals(1, items.size)
        assertEquals("np-study-2026-12-02", items[0].id)
        assertEquals("streak", items[0].type)
        assertEquals(Instant.parse("2026-12-02T17:00:00Z").toEpochMilli(), items[0].fireAtMillis)
        assertEquals("Your 5-day streak", items[0].title)
        assertEquals("It is still open today. A short lesson keeps it going.", items[0].body)
    }

    @Test
    fun `the copy follows the device language`() {
        val r = rig(language = "fr")
        r.hooks.onLaunch()
        assertEquals("Ta série de 5 jours", r.scheduler.last!![0].title)
    }

    @Test
    fun `no permission plans nothing`() {
        val r = rig(permission = NotificationPolicy.Permission.DENIED)
        r.hooks.onLaunch()
        assertEquals(emptyList<ScheduledNotification>(), r.scheduler.last)
    }

    @Test
    fun `switching the streak off re-plans at once and removes it`() = runBlocking {
        val r = rig()
        r.hooks.onLaunch()
        assertEquals(1, r.scheduler.last!!.size)
        r.store.update(NotificationPrefsPatch(streak = false))
        assertFalse(r.scheduler.last!!.any { it.type == "streak" })
    }

    @Test
    fun `a custom study time moves the notification`() = runBlocking {
        val r = rig()
        r.store.update(NotificationPrefsPatch(studyMinute = 19 * 60 + 30))
        r.hooks.onLaunch()
        assertEquals(Instant.parse("2026-12-02T18:30:00Z").toEpochMilli(), r.scheduler.last!![0].fireAtMillis)
    }

    @Test
    fun `a due review queue becomes one practice notification, the old two are gone`() {
        val r = rig(progress = { learner(streak = 1, lastActive = "2026-12-01") })
        r.hooks.onQueueLoaded(listOf(ReviewItem("k1", "l", "A1", 2.3, 1, 1, "2026-12-01"), ReviewItem("k2", "l", "A1", 2.3, 1, 1, "2026-12-02"), ReviewItem("k3", "l", "A1", 2.3, 1, 1, "2026-12-30")))
        val items = r.scheduler.last!!
        // Today and tomorrow, one practice notification each (the due items are counted once, not twice).
        assertEquals(listOf("np-study-2026-12-02", "np-study-2026-12-03"), items.map { it.id })
        assertTrue(items.all { it.type == "practice" })
        assertEquals("2 reviews are ready. About 2 minutes.", items[0].body)
        assertTrue(items.none { it.id in NotificationPolicy.LEGACY_IDS })
    }

    @Test
    fun `an open weakness plans practice when nothing is due`() {
        val r = rig(progress = { learner(streak = 1) })
        r.hooks.onWeaknessTrend(listOf("articles", "plurals"))
        assertEquals("practice", r.scheduler.last!![0].type)
        assertEquals("A quick practice is ready on articles.", r.scheduler.last!![0].body)
    }

    @Test
    fun `practice facts survive a restart through the cache`() {
        val r = rig(progress = { learner(streak = 1) })
        r.hooks.onWeaknessTrend(listOf("articles"))
        // A fresh planner over the same storage plans the same practice reminder before any screen reloads.
        val again = NotificationPracticeCache(r.kv).load()
        assertEquals("articles", again.weakCategory)
    }

    @Test
    fun `a lesson that just finished is the newest progress until the next launch`() {
        var stored: LessonCompletionProgress? = learner(streak = 5, lastActive = "2026-12-01")
        val r = rig(progress = { stored })
        r.hooks.onLessonFinished(learner(streak = 6, lastActive = "2026-12-02"))
        // Studied today: no streak today, one for tomorrow (6 pm Thursday).
        assertEquals(listOf("np-study-2026-12-03"), r.scheduler.last!!.map { it.id })
        stored = learner(streak = 6, lastActive = "2026-12-02")
        r.hooks.onLaunch()
        assertEquals(listOf("np-study-2026-12-03"), r.scheduler.last!!.map { it.id })
    }

    @Test
    fun `hearts at zero for a free learner plan one at the refill, never for Pro`() = runBlocking {
        val refill = Instant.parse("2026-12-02T14:00:00Z").toEpochMilli().toDouble()
        val free = rig(progress = { learner(hearts = 0, refillAt = refill) })
        // The default is off: a new kind never opts anyone in.
        assertFalse(free.store.prefs.value.hearts)
        free.hooks.onLaunch()
        assertTrue(free.scheduler.last!!.none { it.id == "np-hearts" })
        free.store.update(NotificationPrefsPatch(hearts = true))
        assertTrue(free.scheduler.last!!.any { it.id == "np-hearts" && it.type == "hearts" })
        // The same learner, same switch, but Pro: nothing. Only the Pro flag differs.
        val pro = rig(progress = { learner(hearts = 0, refillAt = refill) }, pro = com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.PRO)
        pro.store.update(NotificationPrefsPatch(hearts = true))
        assertTrue(pro.store.prefs.value.hearts)
        pro.hooks.onLaunch()
        assertTrue(pro.scheduler.last!!.none { it.id == "np-hearts" })
    }

    @Test
    fun `no heart notification while Pro is still unknown, one once the learner is known to be free`() = runBlocking {
        val refill = Instant.parse("2026-12-02T14:00:00Z").toEpochMilli().toDouble()
        var pro = com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.UNKNOWN
        val r = rig(progress = { learner(hearts = 0, refillAt = refill) }, proNow = { pro })
        r.store.update(NotificationPrefsPatch(hearts = true))
        r.hooks.onLaunch()
        assertTrue("entitlements still loading or failed: nothing", r.scheduler.last!!.none { it.id == "np-hearts" })
        pro = com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.FREE
        r.hooks.replan()
        assertTrue(r.scheduler.last!!.any { it.id == "np-hearts" })
        pro = com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.UNKNOWN
        r.hooks.replan()
        assertTrue("a failed re-read takes it back out", r.scheduler.last!!.none { it.id == "np-hearts" })
    }

    @Test
    fun `a heart spent mid-lesson plans the refill because the stored progress re-plans`() = runBlocking {
        val refill = Instant.parse("2026-12-02T14:00:00Z").toEpochMilli().toDouble()
        var stored = learner(hearts = 1)
        val r = rig(progress = { stored })
        r.store.update(NotificationPrefsPatch(hearts = true))
        r.hooks.onLaunch()
        assertTrue(r.scheduler.last!!.none { it.id == "np-hearts" })
        // The lesson spends the last heart and writes the progress; the store's callback calls onProgressUpdated.
        stored = learner(hearts = 0, refillAt = refill)
        r.hooks.onProgressUpdated()
        assertTrue(r.scheduler.last!!.any { it.id == "np-hearts" })
    }

    @Test
    fun `a stored update replaces a lesson result that is now older`() {
        var stored = learner(streak = 5, lastActive = "2026-12-01")
        val r = rig(progress = { stored })
        r.hooks.onLessonFinished(learner(streak = 6, lastActive = "2026-12-02"))
        assertEquals(listOf("np-study-2026-12-03"), r.scheduler.last!!.map { it.id })
        // Another device's progress arrives through the store: the planner follows the store, not the old result.
        stored = learner(streak = 5, lastActive = "2026-12-01")
        r.hooks.onProgressUpdated()
        assertEquals(listOf("np-study-2026-12-02"), r.scheduler.last!!.map { it.id })
    }

    @Test
    fun `sign-out cancels everything and forgets the practice facts`() {
        val r = rig(progress = { learner(streak = 1) })
        r.hooks.onWeaknessTrend(listOf("articles"))
        r.hooks.onSignedOut()
        assertEquals(1, r.scheduler.cancelAlls)
        assertEquals(NotificationPracticeCache.Facts(), r.practice.load())
    }

    @Test
    fun `the plan is reported once and again only when it changes`() = runBlocking {
        val r = rig()
        r.hooks.onLaunch()
        r.hooks.onLaunch()
        assertEquals(1, r.reports.size)
        // Today at 6 pm is still ahead; the streak is not open tomorrow, so tomorrow reports none.
        assertEquals(listOf("2026-12-02" to 1, "2026-12-03" to 0), r.reports[0])
        r.store.update(NotificationPrefsPatch(streak = false))
        assertEquals(2, r.reports.size)
        assertEquals(listOf("2026-12-02" to 0, "2026-12-03" to 0), r.reports[1])
    }

    @Test
    fun `the weekly recap is Monday 10 am local and counts in the plan`() {
        val r = rig(recap = true)
        r.hooks.onLaunch()
        val recap = r.scheduler.last!!.single { it.type == "recap" }
        assertEquals("np-recap-2026-12-07", recap.id)
        assertEquals(Instant.parse("2026-12-07T09:00:00Z").toEpochMilli(), recap.fireAtMillis)
        assertEquals("Your week", recap.title)
    }

    @Test
    fun `the old fixed ids are cancelled before the first plan is scheduled`() {
        val r = rig()
        r.hooks.onLaunch()
        assertEquals(listOf("legacy", "replace"), r.scheduler.events.take(2))
    }

    @Test
    fun `a sign-out while a plan is gathering its inputs schedules nothing and cancels everything`() {
        val gate = kotlinx.coroutines.CompletableDeferred<Unit>()
        val r = rig(progressGate = gate)
        r.hooks.onLaunch() // suspended reading the progress, holding the plan lock
        r.hooks.onSignedOut()
        gate.complete(Unit)
        assertEquals("the stale plan scheduled nothing", 0, r.scheduler.replaces)
        assertEquals(1, r.scheduler.cancelAlls)
        assertEquals(emptyList<ScheduledNotification>(), r.scheduler.last)
        assertEquals("and reported nothing", 0, r.reports.size)
    }

    @Test
    fun `a sign-out while the scheduler is mid-replace cancels after it finishes, so nothing is left behind`() {
        val r = rig()
        r.scheduler.replaceGate = kotlinx.coroutines.CompletableDeferred()
        r.hooks.onLaunch() // inside replace, waiting
        r.hooks.onSignedOut()
        assertEquals("the cancel waits for the plan under way", 0, r.scheduler.cancelAlls)
        r.scheduler.replaceGate!!.complete(Unit)
        assertEquals(listOf("legacy", "replace", "cancelAll"), r.scheduler.events)
        assertEquals(emptyList<ScheduledNotification>(), r.scheduler.last)
    }

    @Test
    fun `a report that did not land is tried again at the next plan, one that did is not`() = runBlocking {
        var lands = false
        val r = rig(reportsLand = { lands })
        r.hooks.onLaunch()
        assertEquals(1, r.reports.size)
        r.hooks.onLaunch()
        assertEquals("a failure is not recorded as reported", 2, r.reports.size)
        lands = true
        r.hooks.onLaunch()
        assertEquals(3, r.reports.size)
        r.hooks.onLaunch()
        assertEquals("a success is", 3, r.reports.size)
    }

    @Test
    fun `the report never holds up the next plan`() = runBlocking {
        val gate = kotlinx.coroutines.CompletableDeferred<Unit>()
        val scheduler = FakeScheduler()
        val kv = MemoryKv()
        lateinit var hooks: ReminderHooks
        val store = NotificationPrefsStore(NotificationPrefsCache(kv).also { it.save(NotificationPrefs(recap = false)) }, { null }) { hooks.replan() }
        hooks = ReminderHooks(
            scheduler = scheduler, prefsStore = store, practice = NotificationPracticeCache(kv),
            progress = { learner() }, proState = { com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.FREE }, permission = { NotificationPolicy.Permission.GRANTED },
            report = { gate.await(); true }, scope = CoroutineScope(Dispatchers.Unconfined),
            zone = { paris }, language = { "en" }, now = { now },
        )
        hooks.onLaunch() // the report is now stuck on the network
        store.update(NotificationPrefsPatch(streak = false))
        assertEquals("the toggle re-planned while the report was still waiting", 2, scheduler.replaces)
        assertTrue(scheduler.last!!.none { it.type == "streak" })
        gate.complete(Unit)
        Unit
    }

    @Test
    fun `the six channels keep the old ids`() {
        val ids = NotificationChannels.channels().map { it.id }
        assertEquals(listOf("reminders", "hearts", "recap", "rehearsals", "social", "support"), ids)
        assertTrue(ids.containsAll(listOf("reminders", "social")))
        assertEquals("Study reminders", NotificationChannels.channels().first { it.id == "reminders" }.label)
        assertEquals("Friends", NotificationChannels.channels().first { it.id == "social" }.label)
        assertEquals("hearts", NotificationChannels.forType("hearts"))
        assertEquals("recap", NotificationChannels.forType("recap"))
        assertEquals("reminders", NotificationChannels.forType("streak"))
        assertEquals("reminders", NotificationChannels.forType("practice"))
    }

    @Test
    fun `a planned id maps to a stable positive notification id`() {
        val a = ReminderWorker.notificationId("np-study-2026-12-02")
        assertEquals(a, ReminderWorker.notificationId("np-study-2026-12-02"))
        assertTrue(a >= 0)
    }

    // ---- the rehearsal reminder (N5) ----

    private fun entry(id: String, date: String?, kind: String = "interview", runs: List<String> = emptyList(), done: Int = 0) =
        com.obsidianmedia.learnwithalphonso.core.rehearsal.ActiveRehearsal(
            rehearsal = com.obsidianmedia.learnwithalphonso.core.rehearsal.Rehearsal(
                id = id, course = "en", eventKind = kind, eventDate = date, counterpart = "a hiring manager", status = "active", createdAt = "2026-11-20T10:00:00Z",
            ),
            progress = com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage.entries.mapIndexed { i, s -> s.wire to if (i < done) "done" else "todo" }.toMap(),
            runs = runs.map { com.obsidianmedia.learnwithalphonso.core.rehearsal.RunMemory(stage = "warmup", finishedAt = it) },
        )

    private fun rehearsals(vararg entries: com.obsidianmedia.learnwithalphonso.core.rehearsal.ActiveRehearsal) =
        com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState(actives = entries.toList(), active = entries.firstOrNull()?.rehearsal)

    /** A learner whose streak is already done today, so the only thing that can take the study slot is the rehearsal. */
    private fun quietLearner() = learner(streak = 5, lastActive = "2026-12-02")

    private fun rehearsalItems(r: Rig) = r.scheduler.last!!.filter { it.type == "rehearsal" }

    @Test
    fun `a known rehearsal plans its reminder with the reviewed words and its id`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.hooks.onRehearsalsFeature(true)
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("near", "2026-12-06")))
        val today = rehearsalItems(r).first { it.id == "np-study-2026-12-02" }
        assertEquals("near", today.rehearsalId)
        assertEquals("Alphonso (AI tutor)", today.title)
        assertEquals("Your interview is in 4 days. Want 5 minutes of practice?", today.body)
        assertEquals(Instant.parse("2026-12-02T17:00:00Z").toEpochMilli(), today.fireAtMillis)
        assertEquals(emptySet<String>(), r.scheduler.lastKeep)
    }

    @Test
    fun `the words follow the device language`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true, language = "fr")
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("near", "2026-12-06")))
        assertEquals("Alphonso (tuteur IA)", rehearsalItems(r).first().title)
    }

    @Test
    fun `the nearest dated event is the one reminded, not the first the server lists`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("undated", null), entry("far", "2026-12-08"), entry("near", "2026-12-04")))
        assertEquals("near", rehearsalItems(r).first { it.id == "np-study-2026-12-02" }.rehearsalId)
        // And at most one a day.
        assertEquals(rehearsalItems(r).map { it.id }.distinct(), rehearsalItems(r).map { it.id })
    }

    @Test
    fun `nothing is planned until this course's path has loaded, and the reminders already waiting stay`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.scheduler.pendingRehearsal = setOf("np-study-2026-12-02")
        r.hooks.onRehearsalsFeature(true)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("near", "2026-12-06")))
        assertEquals(emptyList<ScheduledNotification>(), rehearsalItems(r))
        assertEquals(setOf("np-study-2026-12-02"), r.scheduler.lastKeep)
        // The path arrives: now it plans.
        r.hooks.onRehearsalPathLoaded("en", null)
        assertEquals("near", rehearsalItems(r).first().rehearsalId)
        assertEquals(emptySet<String>(), r.scheduler.lastKeep)
    }

    @Test
    fun `another course's path is not this course's rest day`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.hooks.onRehearsalPathLoaded("fr", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("near", "2026-12-06")))
        assertEquals(emptyList<ScheduledNotification>(), rehearsalItems(r))
    }

    @Test
    fun `unknown holds the pending reminders and no other kind takes their day`() {
        // The streak is open today, so it would take today's slot if the held reminder did not.
        val r = rig(progress = { learner() }, rehearsal = true)
        r.scheduler.pendingRehearsal = setOf("np-study-2026-12-02")
        r.hooks.onLaunch()
        assertEquals(setOf("np-study-2026-12-02"), r.scheduler.lastKeep)
        assertTrue(r.scheduler.last!!.none { it.id == "np-study-2026-12-02" })
    }

    @Test
    fun `the hold is only while the switch is on and the system allows notifications`() {
        val switchedOff = rig(progress = { learner() }, rehearsal = false)
        switchedOff.scheduler.pendingRehearsal = setOf("np-study-2026-12-02")
        switchedOff.hooks.onLaunch()
        assertEquals(emptySet<String>(), switchedOff.scheduler.lastKeep)
        val denied = rig(progress = { learner() }, rehearsal = true, permission = NotificationPolicy.Permission.DENIED)
        denied.scheduler.pendingRehearsal = setOf("np-study-2026-12-02")
        denied.hooks.onLaunch()
        assertEquals(emptySet<String>(), denied.scheduler.lastKeep)
    }

    @Test
    fun `the feature off is an answer so the pending rehearsal reminders go`() {
        val r = rig(progress = { learner() }, rehearsal = true)
        r.scheduler.pendingRehearsal = setOf("np-study-2026-12-02")
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("near", "2026-12-06")))
        r.hooks.onRehearsalsFeature(false)
        assertEquals(emptySet<String>(), r.scheduler.lastKeep)
        assertEquals(emptyList<ScheduledNotification>(), rehearsalItems(r))
    }

    @Test
    fun `unknown for 24 hours cancels what was held`() {
        var clock = now
        val r = rig(progress = { learner() }, rehearsal = true, clock = { clock })
        r.scheduler.pendingRehearsal = setOf("np-study-2026-12-02")
        r.hooks.onLaunch() // records "last known" as now and holds
        assertEquals(setOf("np-study-2026-12-02"), r.scheduler.lastKeep)
        clock = now + 23 * 3_600_000L
        r.hooks.replan()
        assertEquals(setOf("np-study-2026-12-02"), r.scheduler.lastKeep)
        clock = now + 24 * 3_600_000L
        r.hooks.replan()
        assertEquals(emptySet<String>(), r.scheduler.lastKeep)
    }

    @Test
    fun `a closed or deleted rehearsal plans nothing and does not hold`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.scheduler.pendingRehearsal = setOf("np-study-2026-12-02")
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals())
        assertEquals(emptyList<ScheduledNotification>(), rehearsalItems(r))
        assertEquals(emptySet<String>(), r.scheduler.lastKeep)
    }

    @Test
    fun `moving the date re-plans from the new date`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("a", "2026-12-04")))
        assertTrue(rehearsalItems(r).any { it.id == "np-study-2026-12-03" })
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("a", "2026-12-03")))
        assertTrue(rehearsalItems(r).none { it.id == "np-study-2026-12-04" })
        assertEquals("Your interview is tomorrow. A short practice if you like.", rehearsalItems(r).first { it.id == "np-study-2026-12-02" }.body)
    }

    @Test
    fun `the rest day is skipped but not the event day`() {
        // 2026-12-03 is a Thursday (4).
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.hooks.onRehearsalPathLoaded("en", 4)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("a", "2026-12-06")))
        assertTrue(rehearsalItems(r).none { it.id == "np-study-2026-12-03" })
        assertTrue(rehearsalItems(r).any { it.id == "np-study-2026-12-04" })
        // 2026-12-06 is a Sunday (0): the event day still reminds.
        r.hooks.onRehearsalPathLoaded("en", 0)
        assertTrue(rehearsalItems(r).any { it.id == "np-study-2026-12-06" })
    }

    @Test
    fun `a run finished today means no reminder today`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("a", "2026-12-03", runs = listOf("2026-12-02T07:30:00Z"))))
        assertTrue(rehearsalItems(r).none { it.id == "np-study-2026-12-02" })
        assertTrue(rehearsalItems(r).any { it.id == "np-study-2026-12-03" })
    }

    @Test
    fun `another course stops counting what was known of the old one`() {
        val r = rig(progress = { learner() }, rehearsal = true)
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("a", "2026-12-06")))
        r.scheduler.pendingRehearsal = setOf("np-study-2026-12-02")
        r.hooks.onRehearsalCourse("fr")
        r.hooks.replan()
        // Unknown now, not "none": the pending reminder stays.
        assertEquals(emptyList<ScheduledNotification>(), rehearsalItems(r))
        assertEquals(setOf("np-study-2026-12-02"), r.scheduler.lastKeep)
    }

    @Test
    fun `signing out forgets the rehearsals and when they were last known`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("a", "2026-12-06")))
        assertTrue(r.kv.map.containsKey(ReminderHooks.REHEARSAL_KNOWN_KEY))
        r.hooks.onSignedOut()
        assertFalse(r.kv.map.containsKey(ReminderHooks.REHEARSAL_KNOWN_KEY))
        // The next account starts unknown.
        r.hooks.replan()
        assertEquals(emptyList<ScheduledNotification>(), rehearsalItems(r))
    }

    @Test
    fun `the feature flipping off and back on plans again without the path being re-sent`() {
        val r = rig(progress = { quietLearner() }, rehearsal = true)
        r.hooks.onRehearsalPathLoaded("en", null)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("a", "2026-12-06")))
        r.hooks.onRehearsalsFeature(false)
        assertEquals(emptyList<ScheduledNotification>(), rehearsalItems(r))
        r.hooks.onRehearsalsFeature(true)
        r.hooks.onRehearsalsLoaded("en", rehearsals(entry("a", "2026-12-06")))
        assertEquals("a", rehearsalItems(r).first().rehearsalId)
    }

    @Test
    fun `the rehearsal reminder has its own channel`() {
        assertEquals("rehearsals", NotificationChannels.forType("rehearsal"))
    }
}

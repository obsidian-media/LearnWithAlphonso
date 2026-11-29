package com.obsidianmedia.learnwithalphonso.notifications

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

/** The scheduler's rules and the worker's delivery rules, with no device: a fake stands in for WorkManager. */
class NotificationSchedulerTest {
    private class FakeWork(var pending: Set<String> = emptySet()) : WorkPort {
        val enqueued = ArrayList<Pair<String, Long>>()
        val cancelled = ArrayList<String>()
        var cancelAll = 0
        override suspend fun pendingTags(): Set<String> = pending
        override fun enqueue(item: ScheduledNotification, delayMs: Long) { enqueued += item.id to delayMs }
        override fun cancelUnique(id: String) { cancelled += id }
        override fun cancelAllOurs() { cancelAll++ }
    }

    private val now = 1_000_000L
    private fun item(id: String, at: Long) = ScheduledNotification(id, "streak", at, "t", "b")

    private class Flag { var done = false }

    private fun scheduler(work: FakeWork, flag: Flag = Flag()) =
        PortNotificationScheduler(work, { flag.done }, { flag.done = true }, { now })

    @Test
    fun `replace schedules each planned id after its delay and cancels pending np ids that are not in the plan`() = runBlocking {
        val work = FakeWork(pending = setOf("np", "np-study-2026-12-01", "np-study-2026-12-02", "np-hearts"))
        scheduler(work).replace(listOf(item("np-study-2026-12-02", now + 5_000), item("np-recap-2026-12-07", now + 9_000)))
        assertEquals(listOf("np-study-2026-12-01", "np-hearts").sorted(), work.cancelled.sorted())
        assertEquals(listOf("np-study-2026-12-02" to 5_000L, "np-recap-2026-12-07" to 9_000L), work.enqueued)
    }

    @Test
    fun `the notifications named to keep are left pending, the rest of the unplanned are cancelled`() = runBlocking {
        val work = FakeWork(pending = setOf("np", "np-study-2026-12-01", "np-study-2026-12-02", "np-study-2026-12-03"))
        scheduler(work).replace(listOf(item("np-study-2026-12-03", now + 5_000)), keep = setOf("np-study-2026-12-02"))
        assertEquals(listOf("np-study-2026-12-01"), work.cancelled)
        assertEquals(listOf("np-study-2026-12-03" to 5_000L), work.enqueued)
    }

    @Test
    fun `the tag filter leaves tags that are not ours alone`() = runBlocking {
        // "np" is the common tag; the others are WorkManager's own class tag and a foreign job.
        val work = FakeWork(pending = setOf("np", "com.obsidianmedia.learnwithalphonso.notifications.ReminderWorker", "sync-wakeup", "xnp-study-2026-12-01"))
        scheduler(work).replace(emptyList())
        assertEquals(emptyList<String>(), work.cancelled)
    }

    @Test
    fun `an empty plan cancels everything pending of ours`() = runBlocking {
        val work = FakeWork(pending = setOf("np", "np-study-2026-12-02", "np-hearts"))
        scheduler(work).replace(emptyList())
        assertEquals(setOf("np-study-2026-12-02", "np-hearts"), work.cancelled.toSet())
        assertTrue(work.enqueued.isEmpty())
    }

    @Test
    fun `a time already past is enqueued with no delay, never a negative one`() = runBlocking {
        val work = FakeWork()
        scheduler(work).replace(listOf(item("np-study-2026-12-02", now - 60_000)))
        assertEquals(listOf("np-study-2026-12-02" to 0L), work.enqueued)
    }

    @Test
    fun `cancelAll cancels by the common tag`() = runBlocking {
        val work = FakeWork()
        scheduler(work).cancelAll()
        assertEquals(1, work.cancelAll)
    }

    @Test
    fun `the four old ids are cancelled once and only once`() {
        val work = FakeWork()
        val flag = Flag()
        val s = scheduler(work, flag)
        s.cancelLegacyOnce()
        assertEquals(listOf("streak-reminder", "due-review-nudge", "weekly-recap", "weakness-practice-nudge"), work.cancelled)
        assertTrue(flag.done)
        s.cancelLegacyOnce()
        assertEquals("a second call cancels nothing more", 4, work.cancelled.size)
    }

    @Test
    fun `a build that already migrated cancels no old ids`() {
        val work = FakeWork()
        scheduler(work, Flag().also { it.done = true }).cancelLegacyOnce()
        assertEquals(emptyList<String>(), work.cancelled)
    }

    // ---- what a job does when it runs ----

    private val paris: ZoneId = ZoneId.of("Europe/Paris")
    private fun at(iso: String) = Instant.parse(iso).toEpochMilli()

    @Test
    fun `a job on time is posted`() {
        assertEquals(
            ReminderDelivery.Decision.POST,
            ReminderDelivery.decide("streak", at("2026-12-02T17:00:00Z"), at("2026-12-02T17:05:00Z"), paris),
        )
    }

    @Test
    fun `a job that runs in quiet hours is dropped, whatever its type`() {
        // 22:00 Paris, an hour after a 6 pm slot (or a delayed hearts one).
        val late = at("2026-12-02T21:00:00Z")
        assertEquals(ReminderDelivery.Decision.DROP_QUIET, ReminderDelivery.decide("streak", at("2026-12-02T17:00:00Z"), late, paris))
        assertEquals(ReminderDelivery.Decision.DROP_QUIET, ReminderDelivery.decide("hearts", at("2026-12-02T17:00:00Z"), late, paris))
    }

    @Test
    fun `a study job more than 3 hours late is dropped, but a hearts one is not`() {
        val fire = at("2026-12-02T08:00:00Z") // 09:00 Paris
        val fourHoursLater = at("2026-12-02T12:00:00Z") // 13:00 Paris, outside quiet hours
        assertEquals(ReminderDelivery.Decision.DROP_LATE, ReminderDelivery.decide("streak", fire, fourHoursLater, paris))
        assertEquals(ReminderDelivery.Decision.DROP_LATE, ReminderDelivery.decide("practice", fire, fourHoursLater, paris))
        assertEquals(ReminderDelivery.Decision.POST, ReminderDelivery.decide("hearts", fire, fourHoursLater, paris))
        // Exactly at the limit is still on time.
        assertEquals(ReminderDelivery.Decision.POST, ReminderDelivery.decide("streak", fire, fire + ReminderDelivery.MAX_LATE_MS, paris))
    }
}

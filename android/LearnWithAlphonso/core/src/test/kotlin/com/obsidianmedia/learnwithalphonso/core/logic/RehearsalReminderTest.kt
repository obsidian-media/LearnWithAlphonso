package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.rehearsal.ActiveRehearsal
import com.obsidianmedia.learnwithalphonso.core.rehearsal.EventKind
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Rehearsal
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RunMemory
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.ZoneId

/**
 * The rehearsal reminder's own pieces (the fixture cases through the policy are RehearsalReminderCasesTest): the feed from the
 * loaded state, the hold decision, the reviewed words, the card's moment, and where a tap goes.
 */
class RehearsalReminderTest {
    private val paris: ZoneId = ZoneId.of("Europe/Paris")

    private fun active(
        id: String, date: String?, kind: String = "interview", doneStages: Int = 0, runs: List<String> = emptyList(),
    ): ActiveRehearsal = ActiveRehearsal(
        rehearsal = Rehearsal(id = id, course = "en", eventKind = kind, eventDate = date, counterpart = "a hiring manager", status = "active", createdAt = "2026-11-20T10:00:00Z"),
        progress = Stage.entries.mapIndexed { i, s -> s.wire to if (i < doneStages) "done" else "todo" }.toMap(),
        runs = runs.map { RunMemory(stage = "warmup", finishedAt = it) },
    )

    private fun state(vararg actives: ActiveRehearsal) = RehearsalState(actives = actives.toList(), active = actives.firstOrNull()?.rehearsal)

    private fun plan(
        today: String, actives: List<NotificationPolicy.RehearsalState>, restDay: Int? = null, enabled: Boolean = true,
        permission: NotificationPolicy.Permission = NotificationPolicy.Permission.GRANTED,
    ): List<NotificationPolicy.PlannedNotification> = NotificationPolicy.plan(
        NotificationPolicy.PlanInput(
            nowMillis = Instant.parse("${today}T08:00:00Z").toEpochMilli(), timeZone = "UTC",
            prefs = NotificationPrefs(streak = false, practice = false, rehearsal = enabled, hearts = false, recap = false, friends = false, studyMinute = 18 * 60),
            permission = permission,
            state = NotificationPolicy.PlanState(null, 0, 0, 5, null, false, 0, null, actives, restDay),
        ),
    )

    // ---- the feed ----

    @Test
    fun `the feed keeps the server's order and never reorders`() {
        val fed = RehearsalReminderFeed.states(state(active("a", "2026-12-10"), active("b", null), active("c", "2026-12-04")), "2026-12-01", paris)
        assertEquals(listOf("a", "b", "c"), fed.map { it.id })
        assertEquals(listOf("2026-12-10", null, "2026-12-04"), fed.map { it.eventDate })
    }

    @Test
    fun `the reminder is about the nearest dated event, never the first in the list`() {
        // The server's first active is undated, then a far one, then the nearest: the first by position would be wrong twice.
        val fed = RehearsalReminderFeed.states(state(active("undated", null), active("far", "2026-12-20"), active("near", "2026-12-04")), "2026-12-01", paris)
        val planned = plan("2026-12-01", fed)
        assertEquals(listOf("rehearsal:near"), planned.take(1).map { it.deepLink })
        assertTrue(planned.all { it.rehearsalId == "near" || it.fireAt.substring(0, 10) > "2026-12-04" })
        assertEquals("near", planned.first().rehearsalId)
    }

    @Test
    fun `a fully practised nearest event only wins on its own day, the next unfinished one takes the others`() {
        val fed = RehearsalReminderFeed.states(
            state(active("done", "2026-12-03", doneStages = 3), active("open", "2026-12-06")), "2026-12-01", paris,
        )
        assertTrue(fed[0].allStagesDone)
        assertFalse(fed[1].allStagesDone)
        val byDay = plan("2026-12-01", fed).associate { it.fireAt.substring(0, 10) to it.rehearsalId }
        assertEquals("open", byDay["2026-12-01"])
        assertEquals("open", byDay["2026-12-02"])
        assertEquals("done", byDay["2026-12-03"])
        assertEquals("open", byDay["2026-12-04"])
    }

    @Test
    fun `at most one reminder a day, even with several events`() {
        val fed = RehearsalReminderFeed.states(state(active("a", "2026-12-02"), active("b", "2026-12-02"), active("c", "2026-12-03")), "2026-12-01", paris)
        val days = plan("2026-12-01", fed).map { it.fireAt.substring(0, 10) }
        assertEquals(days.distinct(), days)
    }

    @Test
    fun `a closed or deleted rehearsal is not in the state, so nothing is planned for it`() {
        val none = RehearsalReminderFeed.states(state(), "2026-12-01", paris)
        assertEquals(emptyList<NotificationPolicy.RehearsalState>(), none)
        assertEquals(emptyList<NotificationPolicy.PlannedNotification>(), plan("2026-12-01", none))
    }

    @Test
    fun `an unknown event kind reads as other, and a known one keeps its word`() {
        val fed = RehearsalReminderFeed.states(state(active("a", "2026-12-05", kind = "wedding_toast"), active("b", "2026-12-06", kind = "housing")), "2026-12-01", paris)
        assertEquals(listOf("other", "housing"), fed.map { it.kind })
        assertTrue(EventKind.entries.all { RehearsalReminderCopy.bundled!!.body(it.wire, "today", null, "en") != null })
    }

    @Test
    fun `practised today is the learner's LOCAL day, not the UTC one`() {
        // 23:30 UTC on Dec 1 is 00:30 on Dec 2 in Paris.
        val run = "2026-12-01T23:30:00Z"
        val s = state(active("a", "2026-12-05", runs = listOf(run)))
        assertTrue(RehearsalReminderFeed.states(s, "2026-12-02", paris)[0].practisedToday)
        assertFalse(RehearsalReminderFeed.states(s, "2026-12-01", paris)[0].practisedToday)
        assertNull(RehearsalReminderFeed.localDayOfInstant("not a date", paris))
    }

    @Test
    fun `the rest day is 0 to 6 or nothing`() {
        assertEquals(0, RehearsalReminderFeed.restDay(0))
        assertEquals(6, RehearsalReminderFeed.restDay(6))
        assertNull(RehearsalReminderFeed.restDay(-1))
        assertNull(RehearsalReminderFeed.restDay(7))
        assertNull(RehearsalReminderFeed.restDay(null))
    }

    // ---- the hold decision ----

    private val t0 = 1_800_000_000_000L
    private val hour = 3_600_000L

    private fun hold(featureOn: Boolean?, known: Boolean, sinceMs: Long) =
        RehearsalReminderHold.decide(featureOn, known, t0, t0 + sinceMs)

    @Test
    fun `the feature off cancels at once, known or not, however recent`() {
        assertEquals(RehearsalReminderHold.Decision.CANCEL, hold(false, known = true, sinceMs = 0))
        assertEquals(RehearsalReminderHold.Decision.CANCEL, hold(false, known = false, sinceMs = 0))
    }

    @Test
    fun `on and known plans`() {
        assertEquals(RehearsalReminderHold.Decision.PLAN, hold(true, known = true, sinceMs = 0))
        // Known is known however long ago the last mark was.
        assertEquals(RehearsalReminderHold.Decision.PLAN, hold(true, known = true, sinceMs = 100 * hour))
    }

    @Test
    fun `on but unknown, or the feature not answered yet, holds for 24 hours since last known`() {
        for (feature in listOf<Boolean?>(true, null)) {
            assertEquals(RehearsalReminderHold.Decision.HOLD, hold(feature, known = false, sinceMs = 0))
            assertEquals(RehearsalReminderHold.Decision.HOLD, hold(feature, known = false, sinceMs = 24 * hour - 1))
        }
    }

    @Test
    fun `unknown for 24 hours or more cancels, so a failing read cannot keep a closed event's reminder forever`() {
        for (feature in listOf<Boolean?>(true, null)) {
            assertEquals(RehearsalReminderHold.Decision.CANCEL, hold(feature, known = false, sinceMs = 24 * hour))
            assertEquals(RehearsalReminderHold.Decision.CANCEL, hold(feature, known = false, sinceMs = 30 * hour))
        }
        // The feature answering "on" with nothing loaded is still unknown, not known.
        assertEquals(RehearsalReminderHold.Decision.HOLD, hold(true, known = false, sinceMs = hour))
        assertEquals(RehearsalReminderHold.MAX_HOLD_MS, 24 * hour)
    }

    // ---- the words ----

    private val copy = checkNotNull(RehearsalReminderCopy.bundled)

    @Test
    fun `every kind and moment has words in every language, within the rules the fixture states`() {
        for (language in listOf("en", "fr", "es")) {
            assertTrue(copy.title(language)!!.let { it.contains("AI") || it.contains("IA") }, language)
            for (kind in EventKind.entries) {
                for (moment in listOf("days", "tomorrow", "today")) {
                    val body = checkNotNull(copy.body(kind.wire, moment, if (moment == "days") 5 else null, language)) { "$language/${kind.wire}/$moment" }
                    assertTrue(body.length <= 100, body)
                    assertFalse(body.contains("!"), body)
                    assertFalse(body.contains("{"), body)
                    if (moment == "days") assertTrue(body.contains("5"), body)
                }
            }
        }
    }

    @Test
    fun `an unknown kind reads as other, an unknown moment or a missing day count gives nothing, and a language falls back to English`() {
        assertEquals(copy.body("other", "today", null, "en"), copy.body("wedding_toast", "today", null, "en"))
        assertNull(copy.body("interview", "next week", null, "en"))
        assertNull(copy.body("interview", "days", null, "en"))
        assertEquals(copy.body("interview", "today", null, "en"), copy.body("interview", "today", null, "de"))
        assertEquals(copy.title("en"), copy.title("de"))
    }

    @Test
    fun `a planned reminder is worded from the table, and any other type is not`() {
        val fed = RehearsalReminderFeed.states(state(active("a", "2026-12-06", kind = "presentation")), "2026-12-01", paris)
        val first = plan("2026-12-01", fed).first()
        val (title, body) = checkNotNull(copy.text(first, "fr"))
        assertEquals(copy.title("fr"), title)
        assertEquals(copy.body("presentation", "days", 5, "fr"), body)
        // A streak notification is not this table's business.
        val streak = first.copy(type = NotificationPolicy.Type.STREAK, bodyKey = "streak.body.open")
        assertNull(copy.text(streak, "en"))
        assertNull(streak.rehearsalId)
    }

    // ---- the card's moment ----

    @Test
    fun `the card is due for a dated event today or ahead, never undated or over`() {
        assertTrue(RehearsalReminderCard.isDue("2026-12-01", "2026-12-01"))
        assertTrue(RehearsalReminderCard.isDue("2026-12-09", "2026-12-01"))
        assertFalse(RehearsalReminderCard.isDue("2026-11-30", "2026-12-01"))
        assertFalse(RehearsalReminderCard.isDue(null, "2026-12-01"))
    }

    // ---- where a tap goes ----

    @Test
    fun `a tap on a reminder opens that rehearsal's plan, pinned by its id`() {
        val s = state(active("a", "2026-12-04"), active("b", "2026-12-09"))
        assertEquals(RehearsalReminderTap.ToPlan("b"), RehearsalReminderTap.resolve("b", s))
        assertEquals(RehearsalReminderTap.ToPlan("a"), RehearsalReminderTap.resolve("a", s))
    }

    @Test
    fun `a closed, deleted or empty id opens the list, never another plan`() {
        val s = state(active("a", "2026-12-04"))
        assertEquals(RehearsalReminderTap.ToList, RehearsalReminderTap.resolve("gone", s))
        assertEquals(RehearsalReminderTap.ToList, RehearsalReminderTap.resolve(null, s))
        assertEquals(RehearsalReminderTap.ToList, RehearsalReminderTap.resolve("", s))
        assertEquals(RehearsalReminderTap.ToList, RehearsalReminderTap.resolve("a", state()))
    }

    @Test
    fun `the screen's tap mode is parsed and resolved against the loaded state`() {
        val s = state(active("a", "2026-12-04"), active("b", "2026-12-09"))
        assertTrue(RehearsalReminderTap.isTapMode(":b"))
        assertFalse(RehearsalReminderTap.isTapMode("outcome:b"))
        assertFalse(RehearsalReminderTap.isTapMode("list"))
        assertEquals("b", RehearsalReminderTap.idOfMode(":b"))
        assertEquals("", RehearsalReminderTap.idOfMode("outcome:b"))
        // Active id: that plan, pinned, even though it is not the server's first.
        assertEquals(Launch("", "b", false), RehearsalReminderTap.launch(":b", s))
        // Unknown or closed id: the list, never another rehearsal's plan (not the nearest, not the first).
        assertEquals(Launch("list", "", true), RehearsalReminderTap.launch(":gone", s))
        assertEquals(Launch("list", "", true), RehearsalReminderTap.launch(":", s))
        // Nothing active at all: no list to show, but still no plan.
        assertEquals(Launch("", "", true), RehearsalReminderTap.launch(":a", state()))
    }

    // ---- the card, through the policy ----

    @Test
    fun `the rehearsal card follows the same rules as the others, on its own switch`() {
        val off = NotificationPrefs(rehearsal = false)
        val on = NotificationPrefs(rehearsal = true)
        fun decide(permission: ReminderPermission?, prefs: NotificationPrefs?, inContext: Boolean = true, state: ReminderPromptState = ReminderPromptState()) =
            NotificationCardPolicy.decide(NotificationCard.REHEARSAL, permission, prefs, com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState.UNKNOWN, state, 1_800_000_000_000L, inContext)
        assertEquals(NotificationCardDecision.TURN_ON, decide(ReminderPermission.UNDETERMINED, off))
        assertEquals(NotificationCardDecision.HIDDEN, decide(ReminderPermission.GRANTED, on))
        assertEquals(NotificationCardDecision.TURN_ON, decide(ReminderPermission.UNDETERMINED, on))
        assertEquals(NotificationCardDecision.OPEN_SETTINGS, decide(ReminderPermission.DENIED, off))
        // Never outside its moment, and never while anything is unknown. Pro is irrelevant to this card.
        assertEquals(NotificationCardDecision.HIDDEN, decide(ReminderPermission.UNDETERMINED, off, inContext = false))
        assertEquals(NotificationCardDecision.HIDDEN, decide(null, off))
        assertEquals(NotificationCardDecision.HIDDEN, decide(ReminderPermission.UNDETERMINED, null))
        assertEquals(NotificationCardDecision.HIDDEN, decide(ReminderPermission.UNDETERMINED, off, state = ReminderPromptState(dismissals = NotificationCardPolicy.MAX_DISMISSALS)))
        assertEquals(NotificationPrefsPatch(rehearsal = true), NotificationCardPolicy.patch(NotificationCard.REHEARSAL))
    }

    @Test
    fun `the card says the tutor is an AI and names only a fixed kind word`() {
        assertTrue(NotificationCardCopy.rehearsalBody("interview").contains("your interview"))
        assertTrue(NotificationCardCopy.rehearsalBody("interview").contains("Your tutor is an AI"))
        assertEquals(NotificationCardCopy.REHEARSAL_BODY, NotificationCardCopy.rehearsalBody(null))
        assertEquals(NotificationCardCopy.REHEARSAL_BODY, NotificationCardCopy.rehearsalBody(""))
    }
}

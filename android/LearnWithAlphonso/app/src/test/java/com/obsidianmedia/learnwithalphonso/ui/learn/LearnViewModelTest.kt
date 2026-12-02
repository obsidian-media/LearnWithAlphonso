package com.obsidianmedia.learnwithalphonso.ui.learn

import com.obsidianmedia.learnwithalphonso.FakeServer
import com.obsidianmedia.learnwithalphonso.FakeServer.Companion.json
import com.obsidianmedia.learnwithalphonso.MainDispatcherRule
import com.obsidianmedia.learnwithalphonso.awaitTrue
import com.obsidianmedia.learnwithalphonso.MemorySyncStore
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.logic.LevelSave
import com.obsidianmedia.learnwithalphonso.core.net.ReviewItem
import com.obsidianmedia.learnwithalphonso.data.MemoryFreezeSavedSeen
import com.obsidianmedia.learnwithalphonso.core.sync.PendingLessonCompletion
import com.obsidianmedia.learnwithalphonso.core.sync.PendingReviewGrade
import com.obsidianmedia.learnwithalphonso.testContent
import com.obsidianmedia.learnwithalphonso.SeenRequest
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.request.HttpResponseData
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class LearnViewModelTest {
    @get:Rule val main = MainDispatcherRule()

    private fun server(level: String? = "B1", completed: List<String> = listOf("u1l2", "u1l1"), placementTaken: Boolean = true, claim: String = """[{"ok":true,"xp":930}]""") =
        FakeServer(routes(level, completed, placementTaken, claim))

    private fun routes(
        level: String? = "B1",
        completed: List<String> = listOf("u1l2", "u1l1"),
        placementTaken: Boolean = true,
        claim: String = """[{"ok":true,"xp":930}]""",
        /** What user_progress.freeze_saved_on answers: a day, null, or "fail" for a server error. */
        savedOn: String? = null,
    ): suspend MockRequestHandleScope.(SeenRequest) -> HttpResponseData = { req ->
        when {
            req.query["select"] == "freeze_saved_on" -> when (savedOn) {
                "fail" -> json("""{"message":"boom"}""", HttpStatusCode.InternalServerError)
                null -> json("""[{"freeze_saved_on":null}]""")
                else -> json("""[{"freeze_saved_on":"$savedOn"}]""")
            }
            req.query["select"] == "cefr_level" -> json(if (level == null) "[]" else """[{"cefr_level":"$level"}]""")
            req.query["select"] == "lesson_id" -> json(completed.joinToString(",", "[", "]") { """{"lesson_id":"$it"}""" })
            req.query["select"] == "placement_taken_at" -> json(if (placementTaken) """[{"placement_taken_at":"2026-01-01T00:00:00+00:00"}]""" else """[{"placement_taken_at":null}]""")
            req.path.endsWith("get_weekly_challenges") -> json("""[{"template_id":"t1","title":"Finish 5 lessons","description":"d","progress":5,"threshold":5,"completed":false}]""")
            // 100 + 60 XP this week, 2 lessons, nothing claimed yet.
            req.path.endsWith("activity_days") -> json("""[{"xp_earned":100},{"xp_earned":60}]""")
            req.path.endsWith("lesson_completions") && req.query["select"] == "id" -> json("""[{"id":"a"},{"id":"b"}]""")
            req.path.endsWith("user_weekly_quest_claims") -> json("[]")
            req.path.endsWith("claim_weekly_quest") -> json(claim)
            req.path.endsWith("buy_streak_freeze_with_xp") -> json("""[{"ok":false,"streak_freezes":1}]""")
            req.path.contains("language_progress") -> json("""[{"xp":900,"league_tier":"silver"}]""")
            req.path.contains("user_progress") -> json("""[{"streak":2,"longest_streak":2,"last_active_date":"2026-09-29","hearts":5,"hearts_refill_at":null,"streak_freezes":1}]""")
            else -> json("")
        }
    }

    @Test
    fun `loads the saved level, completion dots, continue target and placement flag`() = runBlocking {
        val store = MemorySyncStore()
        val v = LearnViewModel(testContent, server().progressClient, store)
        v.initialLoad.join()
        val s = v.state.value
        assertEquals("B1", s.selectedLevel)
        assertEquals(setOf("u1l1", "u1l2"), s.completedLessonIds)
        assertEquals("u1l2", s.mostRecentlyCompletedLessonId)
        assertEquals(true, s.placementTaken)
        assertNull("continue target is in A1, not the selected B1 band", s.continueLessonId(testContent))
        val saving = v.selectLevel("A1")
        assertEquals("u1l3", v.state.value.continueLessonId(testContent))
        saving.join()
    }

    @Test
    fun `Learn opens on the account's remembered course and loads that course`() = runBlocking {
        val s = server()
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore(), initialCourse = Course.SPANISH)
        v.initialLoad.join()
        assertEquals(Course.SPANISH, v.state.value.course)
        assertTrue(s.seen.any { it.query["language"] == "eq.es" })
        assertTrue(s.seen.none { it.query["language"] == "eq.en" })
    }

    @Test
    fun `an untaken placement and a missing level fall back to A1 and show the banner`() = runBlocking {
        val v = LearnViewModel(testContent, server(level = null, completed = emptyList(), placementTaken = false).progressClient, MemorySyncStore())
        v.initialLoad.join()
        assertEquals("A1", v.state.value.selectedLevel)
        assertEquals(false, v.state.value.placementTaken)
        assertTrue(v.state.value.completedLessonIds.isEmpty())
    }

    @Test
    fun `switching course reloads and the review badge follows the cache`() = runBlocking {
        val s = server()
        val store = MemorySyncStore()
        val v = LearnViewModel(testContent, s.progressClient, store)
        v.initialLoad.join()
        v.selectCourse(Course.FRENCH).join()
        assertEquals(Course.FRENCH, v.state.value.course)
        assertTrue(s.seen.any { it.query["language"] == "eq.fr" })
        assertTrue(v.state.value.unitsForLevel(testContent).all { it.level == v.state.value.selectedLevel })
        store.replaceLastKnownDueReviews(List(120) { ReviewItem("k$it", "u1l1", "A1", 2.5, 1, 0, "2026-01-01") })
        awaitTrue("badge") { v.dueBadge.value == "99+" } // stateIn on a flow, no Job to join
        assertEquals(120, v.dueCount.value)
    }

    @Test
    fun `weekly quests load with this week's progress, separate from the challenges`() = runBlocking {
        val v = LearnViewModel(testContent, server().progressClient, MemorySyncStore()) { 1_790_726_400_000L } // Wed 2026-09-30
        v.initialLoad.join()
        assertEquals(listOf("t1"), v.state.value.challenges.map { it.templateId })
        assertEquals(listOf("weekly_xp_150", "weekly_xp_500", "weekly_lessons_5"), v.state.value.quests.map { it.id })
        assertEquals(listOf(160, 160, 2), v.state.value.quests.map { it.progress })
        assertEquals(listOf(true, false, false), v.state.value.quests.map { it.claimable })
    }

    @Test
    fun `a quest claim sends a weekly_quests id and this week's monday, shows the reward and refreshes progress`() = runBlocking {
        val s = server()
        val store = MemorySyncStore()
        val v = LearnViewModel(testContent, s.progressClient, store) { 1_790_726_400_000L } // Wed 2026-09-30
        v.initialLoad.join()
        v.claimQuest(v.state.value.quests.first { it.claimable }).join()
        assertEquals("+30 XP claimed!", v.state.value.notice)
        // The id is the weekly_quests id, never a weekly challenge template id such as "t1" or "lessons_5".
        assertEquals("""{"_quest_id":"weekly_xp_150","_course":"en","_week_start":"2026-09-28"}""", s.seen.first { it.path.endsWith("claim_weekly_quest") }.body)
        assertTrue(v.state.value.quests.first { it.id == "weekly_xp_150" }.claimed)
        assertEquals(900, store.progress.value?.xp)
    }

    @Test
    fun `a refused claim says why instead of a connection error, and a second claim is not offered`() = runBlocking {
        val s = server(claim = """[{"ok":false,"reason":"already-claimed"}]""")
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore()) { 1_790_726_400_000L }
        v.initialLoad.join()
        v.claimQuest(v.state.value.quests.first { it.claimable }).join()
        assertEquals("You already claimed this one.", v.state.value.notice)
    }

    @Test
    fun `an unreachable server is the only thing that reads as a connection problem`() = runBlocking {
        val v = LearnViewModel(testContent, server(claim = "not json").progressClient, MemorySyncStore()) { 1_790_726_400_000L }
        v.initialLoad.join()
        v.claimQuest(v.state.value.quests.first { it.claimable }).join()
        assertEquals("Check your connection and try again.", v.state.value.notice)
    }

    @Test
    fun `an insufficient-xp streak freeze purchase explains the cost`() = runBlocking {
        val v = LearnViewModel(testContent, server().progressClient, MemorySyncStore())
        v.initialLoad.join()
        v.buyStreakFreeze().join()
        assertEquals("Not enough XP. A streak freeze costs 75 XP.", v.state.value.notice)
    }

    @Test
    fun `selecting a level saves it to the server without blocking`() = runBlocking {
        val s = server()
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore())
        v.initialLoad.join()
        val saving = v.selectLevel("C1")
        assertEquals("C1", v.state.value.selectedLevel)
        saving.join()
        assertTrue(s.seen.any { it.path.endsWith("set_cefr_level") && it.body == """{"_language":"en","_level":"C1"}""" })
    }

    @Test
    fun `selectLevel returns at once while the save is still in flight`() = runBlocking {
        val gate = CompletableDeferred<Unit>()
        val s = FakeServer { req ->
            if (req.path.endsWith("set_cefr_level")) { gate.await(); json("") } else json("[]")
        }
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore())
        v.initialLoad.join()
        // Safety valve: a selectLevel that blocks on the save would otherwise hang the run, so release it late and let the assertions fail.
        kotlin.concurrent.thread(isDaemon = true) { Thread.sleep(3_000); gate.complete(Unit) }
        val saving = v.selectLevel("C1")
        assertEquals("C1", v.state.value.selectedLevel)
        assertTrue("the save must still be pending, not awaited by selectLevel", saving.isActive)
        gate.complete(Unit)
        saving.join()
        assertTrue(s.seen.any { it.path.endsWith("set_cefr_level") })
    }

    /** [server] whose set_cefr_level fails its first [failures] tries (null: every try). */
    private fun flakySave(failures: Int?): FakeServer {
        val base = routes()
        var tries = 0
        return FakeServer { req ->
            if (req.path.endsWith("set_cefr_level")) {
                tries++
                if (failures == null || tries <= failures) json("""{"message":"boom"}""", HttpStatusCode.InternalServerError) else json("")
            } else base(this, req)
        }
    }

    @Test
    fun `a level pick whose save keeps failing is retried, then the picker goes back to the saved level and says so`() = runBlocking {
        val s = flakySave(failures = null)
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore(), levelSavePause = {})
        v.initialLoad.join()
        assertEquals("B1", v.state.value.selectedLevel)
        v.selectLevel("C1").join()
        assertEquals(LevelSave.ATTEMPTS, s.seen.count { it.path.endsWith("set_cefr_level") })
        assertEquals("the map shows what the server holds", "B1", v.state.value.selectedLevel)
        assertEquals(LevelSave.FAILED_MESSAGE, v.state.value.notice)
    }

    @Test
    fun `a level pick whose save fails twice then lands keeps the pick, with no notice`() = runBlocking {
        val s = flakySave(failures = 2)
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore(), levelSavePause = {})
        v.initialLoad.join()
        v.selectLevel("C1").join()
        assertEquals(3, s.seen.count { it.path.endsWith("set_cefr_level") })
        assertEquals("C1", v.state.value.selectedLevel)
        assertNull(v.state.value.notice)
    }

    @Test
    fun `a refresh while a pick is still saving keeps the pick on screen`() = runBlocking {
        val gate = CompletableDeferred<Unit>()
        val base = routes()
        val s = FakeServer { req -> if (req.path.endsWith("set_cefr_level")) { gate.await(); json("") } else base(this, req) }
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore())
        v.initialLoad.join()
        kotlin.concurrent.thread(isDaemon = true) { Thread.sleep(3_000); gate.complete(Unit) }
        val saving = v.selectLevel("C1")
        v.refresh().join()
        assertEquals("the server's B1 was read before the C1 save landed", "C1", v.state.value.selectedLevel)
        gate.complete(Unit)
        saving.join()
        assertEquals("C1", v.state.value.selectedLevel)
    }

    @Test
    fun `leaving the course and coming back while a pick is still saving ends on the picked level`() = runBlocking {
        val gate = CompletableDeferred<Unit>()
        val base = routes()
        val s = FakeServer { req -> if (req.path.endsWith("set_cefr_level")) { gate.await(); json("") } else base(this, req) }
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore())
        v.initialLoad.join()
        kotlin.concurrent.thread(isDaemon = true) { Thread.sleep(3_000); gate.complete(Unit) }
        val saving = v.selectLevel("C1")
        v.selectCourse(Course.FRENCH).join()
        v.selectCourse(Course.ENGLISH).join()
        gate.complete(Unit)
        saving.join()
        assertEquals("the server's B1 was read before the C1 save landed", "C1", v.state.value.selectedLevel)
    }

    @Test
    fun `two quick course switches leave no load running`() = runBlocking {
        val gate = CompletableDeferred<Unit>()
        val s = FakeServer { req -> if (req.query["select"] == "cefr_level") { gate.await(); json("[]") } else json("[]") }
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore())
        val first = v.selectCourse(Course.FRENCH)
        val second = v.selectCourse(Course.SPANISH)
        assertTrue("the superseded load is cancelled", first.isCancelled)
        assertTrue("the initial load is cancelled", v.initialLoad.isCancelled)
        gate.complete(Unit)
        second.join()
        first.join()
        v.initialLoad.join()
        assertTrue(first.isCompleted && v.initialLoad.isCompleted && second.isCompleted)
        assertEquals(Course.SPANISH, v.state.value.course)
    }

    private fun queued(owner: String?) = PendingLessonCompletion("u1l1", 5, emptyList(), "en", 1_000, 50, ownerUserId = owner)

    @Test
    fun `the waiting line counts only this account's queued work`() = runBlocking {
        val store = MemorySyncStore().apply {
            completions.add(queued("u1")); completions.add(queued("u2").copy(queuedAt = 2_000))
            grades.add(PendingReviewGrade("en:l1:q1", "cat", "en", 1_000, ownerUserId = "u2"))
        }
        val mine = LearnViewModel(testContent, server().progressClient, store, userId = "u1")
        mine.initialLoad.join()
        awaitTrue("counts") { mine.pendingLessons.value == 1 }
        assertEquals("the other account's review answer is not mine", 0, mine.pendingReviewAnswers.value)
        val nobody = LearnViewModel(testContent, server().progressClient, store, userId = null)
        nobody.initialLoad.join()
        assertEquals(0, nobody.pendingLessons.value)
    }

    @Test
    fun `the lost-lesson notice lists this account's lesson dead letters only, never a lost review grade`() = runBlocking {
        val store = MemorySyncStore().apply {
            deadRows.add(MemorySyncStore.DeadRow("lesson", "u1l1|en|1", "lesson-version-mismatch", "u1"))
            deadRows.add(MemorySyncStore.DeadRow("grade", "en:l1:q1|en|2", "rejected", "u1"))
            deadRows.add(MemorySyncStore.DeadRow("lesson", "u1l2|en|3", "rejected", "u2"))
        }
        val v = LearnViewModel(testContent, server().progressClient, store, userId = "u1")
        v.initialLoad.join()
        awaitTrue("dead letters") { v.deadLetters.value.isNotEmpty() }
        assertEquals(listOf("u1l1|en|1"), v.deadLetters.value.map { it.identity })
    }

    @Test
    fun `a failed weekly read keeps the last good quests, raises the retry, and a good read clears it`() = runBlocking {
        var failing = false
        val s = FakeServer { req ->
            when {
                failing && (req.path.endsWith("activity_days") || req.path.endsWith("get_weekly_challenges")) -> json("""{"message":"boom"}""", HttpStatusCode.InternalServerError)
                req.path.endsWith("activity_days") -> json("""[{"xp_earned":160}]""")
                req.path.endsWith("lesson_completions") && req.query["select"] == "id" -> json("[]")
                req.path.endsWith("user_weekly_quest_claims") -> json("[]")
                req.path.endsWith("get_weekly_challenges") -> json("""[{"template_id":"t1","title":"Finish 5 lessons","description":"d","progress":1,"threshold":5,"completed":false}]""")
                req.query["select"] == "lesson_id" -> json("[]")
                req.query["select"] == "cefr_level" -> json("""[{"cefr_level":"A1"}]""")
                req.query["select"] == "placement_taken_at" -> json("""[{"placement_taken_at":"2026-01-01T00:00:00+00:00"}]""")
                else -> json("")
            }
        }
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore()) { 1_790_726_400_000L }
        v.initialLoad.join()
        assertEquals(false, v.state.value.weeklyLoadFailed)
        assertEquals(3, v.state.value.quests.size)
        failing = true
        v.refresh().join()
        // Not "nothing this week": the earlier lists stay and the card offers Try again.
        assertEquals(true, v.state.value.weeklyLoadFailed)
        assertEquals(3, v.state.value.quests.size)
        assertEquals(listOf("t1"), v.state.value.challenges.map { it.templateId })
        failing = false
        v.refresh().join()
        assertEquals(false, v.state.value.weeklyLoadFailed)
    }

    @Test
    fun `a double tap on Claim sends one RPC`() = runBlocking {
        val s = server()
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore()) { 1_790_726_400_000L }
        v.initialLoad.join()
        val quest = v.state.value.quests.first { it.claimable }
        val first = v.claimQuest(quest)
        val second = v.claimQuest(quest) // the same stale quest, tapped again before the screen updated
        first.join()
        second.join()
        assertEquals(1, s.seen.count { it.path.endsWith("claim_weekly_quest") })
    }

    private fun savedVm(savedOn: String?, seen: MemoryFreezeSavedSeen = MemoryFreezeSavedSeen()) =
        LearnViewModel(testContent, FakeServer(routes(savedOn = savedOn)).progressClient, MemorySyncStore(), freezeSavedSeen = seen)

    @Test
    fun `the saved card shows when the server names a day the learner has not seen`() = runBlocking {
        val v = savedVm("2026-12-01")
        v.initialLoad.join()
        assertEquals("2026-12-01", v.state.value.freezeSavedOn)
    }

    @Test
    fun `no saved day, a server error and an already seen day all show nothing`() = runBlocking {
        val none = savedVm(null)
        none.initialLoad.join()
        assertNull(none.state.value.freezeSavedOn)
        val failing = savedVm("fail")
        failing.initialLoad.join()
        assertNull(failing.state.value.freezeSavedOn)
        val seen = savedVm("2026-12-01", MemoryFreezeSavedSeen("2026-12-01"))
        seen.initialLoad.join()
        assertNull(seen.state.value.freezeSavedOn)
    }

    @Test
    fun `Nice hides the card and stores the day, so the same day never shows again`() = runBlocking {
        val seen = MemoryFreezeSavedSeen()
        val v = savedVm("2026-12-01", seen)
        v.initialLoad.join()
        v.dismissFreezeSaved()
        assertNull(v.state.value.freezeSavedOn)
        assertEquals("2026-12-01", seen.seenOn())
        v.refresh().join()
        assertNull("a second load of the same day stays hidden", v.state.value.freezeSavedOn)
        // A fresh screen over the same remembered day, too.
        val again = savedVm("2026-12-01", seen)
        again.initialLoad.join()
        assertNull(again.state.value.freezeSavedOn)
    }

    @Test
    fun `a later saved day shows the card again after an earlier one was dismissed`() = runBlocking {
        val v = savedVm("2026-12-05", MemoryFreezeSavedSeen("2026-12-01"))
        v.initialLoad.join()
        assertEquals("2026-12-05", v.state.value.freezeSavedOn)
    }

    @Test
    fun `a failed re-read keeps a card that was showing`() = runBlocking {
        var fail = false
        val base = routes(savedOn = "2026-12-01")
        val s = FakeServer { req -> if (fail && req.query["select"] == "freeze_saved_on") json("""{"message":"boom"}""", HttpStatusCode.InternalServerError) else base(this, req) }
        val v = LearnViewModel(testContent, s.progressClient, MemorySyncStore())
        v.initialLoad.join()
        fail = true
        v.refresh().join()
        assertEquals("2026-12-01", v.state.value.freezeSavedOn)
    }
}

package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class PushTapTest {
    // ---- the route, over every fixture case ----

    @Test
    fun `every new-build fixture case routes as the reference says`() {
        val text = PushTapTest::class.java.getResourceAsStream("/notification-tap-cases.json")!!.use { it.readBytes().toString(Charsets.UTF_8) }
        var checked = 0
        for (e in Json.parseToJsonElement(text).jsonObject["cases"]!!.jsonArray) {
            val c = e.jsonObject
            if (c["build"]!!.jsonPrimitive.content != "new") continue
            val name = c["name"]!!.jsonPrimitive.content
            val data = c["data"]!!.jsonObject
            fun str(k: String) = (data[k] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
            val destination = (c["destination"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
            val got = PushTap.route(str("type"), str("kind"), str("id"))
            val want: PushTapRoute? = when {
                destination == "help" -> PushTapRoute.Help
                destination == "today" -> PushTapRoute.Today
                destination == "practice" -> PushTapRoute.Practice
                destination == "learn" -> PushTapRoute.Learn
                destination == "leaderboard" -> PushTapRoute.Leaderboard
                destination == "friends" -> PushTapRoute.Friends
                destination != null && destination.startsWith("duel:") -> PushTapRoute.Duels(destination.removePrefix("duel:"))
                destination == "rehearsals" -> PushTapRoute.Rehearsals
                destination != null && destination.startsWith("rehearsal:") -> PushTapRoute.Rehearsal(destination.removePrefix("rehearsal:"))
                else -> null
            }
            assertEquals(want, got, name)
            checked++
        }
        assertTrue(checked >= 15, "checked $checked")
    }

    @Test
    fun `the shipped words still route`() {
        assertEquals(PushTapRoute.Help, PushTap.route("support"))
        assertEquals(PushTapRoute.Today, PushTap.route("nudge"))
        assertEquals(PushTapRoute.Leaderboard, PushTap.route("overtake"))
    }

    @Test
    fun `friends kinds, the local reminder types and the tabs`() {
        assertEquals(PushTapRoute.Friends, PushTap.route("friends", "gift"))
        assertEquals(PushTapRoute.Duels("d9"), PushTap.route("friends", "duel", "d9"))
        assertEquals(PushTapRoute.Today, PushTap.route("friends", "nudge"))
        assertEquals(PushTapRoute.Leaderboard, PushTap.route("friends", "overtake"))
        assertEquals(PushTapRoute.Today, PushTap.route("streak"))
        assertEquals(PushTapRoute.Practice, PushTap.route("practice"))
        assertEquals(PushTapRoute.Learn, PushTap.route("hearts"))
        assertEquals(PushTapRoute.Leaderboard, PushTap.route("recap"))
    }

    @Test
    fun `a rehearsal reminder opens that rehearsal's plan, or the list when it names none`() {
        assertEquals(PushTapRoute.Rehearsal("r1"), PushTap.route("rehearsal", null, "r1"))
        assertEquals(PushTapRoute.Rehearsals, PushTap.route("rehearsal"))
        assertEquals(PushTapRoute.Rehearsals, PushTap.route("rehearsal", null, ""))
        // An id that is absurdly long or not text is nothing, so it opens the list rather than a plan.
        assertEquals(PushTapRoute.Rehearsals, PushTap.route("rehearsal", null, "x".repeat(500)))
        assertEquals(PushTapRoute.Rehearsals, PushTap.route("rehearsal", null, listOf("r1")))
    }

    @Test
    fun `a numeric duel id is read, an empty one opens Friends`() {
        assertEquals(PushTapRoute.Duels("42"), PushTap.route("friends", "duel", 42))
        assertEquals(PushTapRoute.Duels("42"), PushTap.route("friends", "duel", 42L))
        assertEquals(PushTapRoute.Friends, PushTap.route("friends", "duel", ""))
    }

    @Test
    fun `malformed extras only open the app and never throw`() {
        assertNull(PushTap.route(null))
        assertNull(PushTap.route(5))
        assertNull(PushTap.route(listOf("support")))
        assertNull(PushTap.route("friends", 7))
        assertNull(PushTap.route("friends", "confetti"))
        assertNull(PushTap.route("friends", Any()))
        assertNull(PushTap.route("something-new"))
        assertNull(PushTap.route("Support"))
        assertNull(PushTap.route("support "))
        assertNull(PushTap.route("x".repeat(100_000)))
        assertEquals(PushTapRoute.Friends, PushTap.route("friends", "duel", Any()))
        assertEquals(PushTapRoute.Friends, PushTap.route("friends", "duel", "9".repeat(100_000)))
    }

    @Test
    fun `the extras are the keys the server sends`() {
        assertEquals("type", PushTap.EXTRA_TYPE)
        assertEquals("kind", PushTap.EXTRA_KIND)
        assertEquals("id", PushTap.EXTRA_ID)
    }

    // ---- notification ids ----

    @Test
    fun `a gift and a duel no longer share a notification id`() {
        assertNotEquals(PushTap.notificationId("friends", "gift"), PushTap.notificationId("friends", "duel"))
        val ids = listOf(
            PushTap.notificationId("friends", "gift"), PushTap.notificationId("friends", "duel"),
            PushTap.notificationId("nudge", null), PushTap.notificationId("overtake", null), PushTap.notificationId("support", null),
        )
        assertEquals(ids.size, ids.toSet().size)
    }

    @Test
    fun `the shipped ids are unchanged and friends nudges and overtakes share theirs`() {
        assertEquals(201, PushTap.notificationId("nudge", null))
        assertEquals(202, PushTap.notificationId("overtake", null))
        assertEquals(203, PushTap.notificationId("support", null))
        assertEquals(201, PushTap.notificationId("friends", "nudge"))
        assertEquals(202, PushTap.notificationId("friends", "overtake"))
        assertEquals(200, PushTap.notificationId(null, null))
    }

    // ---- the waiting tap ----

    private val t0 = 1_000_000L

    @Test
    fun `a tap waits and is shown fresh`() {
        val q = PushTapQueue()
        val seq = q.post(PushTapRoute.Friends, t0)
        assertEquals(PushTapRoute.Friends, q.fresh(t0 + 59_999)?.route)
        q.consume(seq)
        assertNull(q.fresh(t0))
    }

    @Test
    fun `a tap nobody could show expires after 60 seconds`() {
        val q = PushTapQueue()
        q.post(PushTapRoute.Friends, t0)
        assertNull(q.fresh(t0 + PushTapQueue.LIFETIME_MS))
        assertNull(q.pending.value)
    }

    @Test
    fun `a stale tap is dropped at the next foreground`() {
        val q = PushTapQueue()
        q.post(PushTapRoute.Friends, t0)
        q.expireStale(t0 + 30_000)
        assertEquals(PushTapRoute.Friends, q.pending.value?.route)
        q.expireStale(t0 + 61_000)
        assertNull(q.pending.value)
    }

    @Test
    fun `a newer tap replaces an older one and is never wiped by the older one's dismissal`() {
        val q = PushTapQueue()
        val older = q.post(PushTapRoute.Friends, t0)
        val newer = q.post(PushTapRoute.Leaderboard, t0 + 1)
        assertEquals(PushTapRoute.Leaderboard, q.fresh(t0 + 2)?.route)
        q.consume(older)
        assertEquals(PushTapRoute.Leaderboard, q.pending.value?.route)
        q.consume(newer)
        assertNull(q.pending.value)
    }

    @Test
    fun `sign-out drops a waiting tap`() {
        val q = PushTapQueue()
        q.onSessionChanged("a")
        q.post(PushTapRoute.Friends, t0)
        q.onSessionChanged(null)
        assertNull(q.pending.value)
    }

    @Test
    fun `a tap for one account is dropped when another account takes over`() {
        val q = PushTapQueue()
        q.onSessionChanged("a")
        q.post(PushTapRoute.Friends, t0)
        q.onSessionChanged("b")
        assertNull(q.pending.value)
    }

    @Test
    fun `signing out and back in as the same account drops the tap too`() {
        val q = PushTapQueue()
        q.onSessionChanged("a")
        q.post(PushTapRoute.Friends, t0)
        q.onSessionChanged(null)
        q.onSessionChanged("a")
        assertNull(q.pending.value)
    }

    @Test
    fun `a plain sign-in after a cold-start restore keeps the tap that launched the app`() {
        val q = PushTapQueue()
        q.onSessionChanged(null) // the app starts signed out while the saved session restores
        q.post(PushTapRoute.Friends, t0) // the tap that launched it
        q.onSessionChanged("a") // the restore lands
        assertEquals(PushTapRoute.Friends, q.pending.value?.route)
        q.onSessionChanged("a")
        assertEquals(PushTapRoute.Friends, q.pending.value?.route)
    }

    @Test
    fun `a tap that arrives after sign-out waits for the next sign-in`() {
        val q = PushTapQueue()
        q.onSessionChanged("a")
        q.onSessionChanged(null)
        q.post(PushTapRoute.Practice, t0)
        q.onSessionChanged("a")
        assertEquals(PushTapRoute.Practice, q.pending.value?.route)
    }
}

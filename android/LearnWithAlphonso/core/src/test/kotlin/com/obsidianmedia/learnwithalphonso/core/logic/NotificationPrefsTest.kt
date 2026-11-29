package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** The prefs contract (notification-prefs.json, a byte-for-byte copy of the server's) and the write-locally-first sync. */
class NotificationPrefsTest {
    private class MemoryStore : NotificationKeyValue {
        val map = HashMap<String, String>()
        override fun get(key: String) = map[key]
        override fun put(key: String, value: String?) { if (value == null) map.remove(key) else map[key] = value }
    }

    private val doc: JsonObject = Json.parseToJsonElement(
        NotificationPrefsTest::class.java.getResourceAsStream("/notification-prefs.json")!!.use { it.readBytes().toString(Charsets.UTF_8) },
    ).jsonObject

    @Test
    fun `the defaults are the fixture's defaults`() {
        val d = doc["defaults"]!!.jsonObject
        assertEquals(NotificationPrefs.fromJson(d), NotificationPrefs.DEFAULTS)
        assertEquals(1080, NotificationPrefs.DEFAULTS.studyMinute)
        assertEquals(false, NotificationPrefs.DEFAULTS.rehearsal)
        assertEquals(false, NotificationPrefs.DEFAULTS.hearts)
    }

    @Test
    fun `the study picker range is the fixture's`() {
        val range = doc["keys"]!!.jsonObject["studyMinute"]!!.jsonObject
        val options = NotificationPrefs.studyMinuteOptions()
        assertEquals(range["min"]!!.jsonPrimitive.int, options.first())
        assertEquals(range["max"]!!.jsonPrimitive.int, options.last())
        assertEquals(range["step"]!!.jsonPrimitive.int, options[1] - options[0])
        assertEquals(53, options.size)
        assertTrue(NotificationPrefs.isValidStudyMinute(1155))
        assertFalse(NotificationPrefs.isValidStudyMinute(1275))
        assertFalse(NotificationPrefs.isValidStudyMinute(470))
        assertFalse(NotificationPrefs.isValidStudyMinute(1081))
    }

    @Test
    fun `a no-row response parses and every valid patch response parses`() {
        assertEquals(NotificationPrefs.DEFAULTS, NotificationPrefs.fromJson(doc["get"]!!.jsonObject["responseForLearnerWithNoRow"]!!))
        for (e in doc["validPatches"]!!.jsonArray) {
            val c = e.jsonObject
            val name = c["name"]!!.jsonPrimitive.content
            val patch = c["patch"]!!.jsonObject
            val parsed = NotificationPrefs.fromJson(c["response"]!!)
            // A patch applied to the defaults is the response: the local rule agrees with the database.
            val local = NotificationPrefs.DEFAULTS.applying(NotificationPrefsPatch.parse(patch.toString()))
            assertEquals(parsed, local, name)
        }
    }

    @Test
    fun `a malformed row is refused, never partly accepted`() {
        fun parse(json: String) = NotificationPrefs.parse(json)
        val good = """{"streak":true,"practice":true,"rehearsal":false,"hearts":false,"recap":true,"friends":true,"study_minute":1080}"""
        assertEquals(NotificationPrefs.DEFAULTS, parse(good))
        assertEquals(NotificationPrefs.DEFAULTS, parse("[$good]"), "PostgREST may answer a one-row array")
        assertNull(parse(good.replace("\"streak\":true", "\"streak\":\"yes\"")))
        assertNull(parse(good.replace("\"streak\":true,", "")))
        assertNull(parse(good.replace("1080", "1275")))
        assertNull(parse(good.replace("1080", "1081")))
        assertNull(parse("[]"))
        assertNull(parse("not json"))
    }

    @Test
    fun `a row with extra keys such as updated_at still parses`() {
        val row = """{"streak":false,"practice":true,"rehearsal":false,"hearts":true,"recap":true,"friends":true,"study_minute":1200,"updated_at":"2026-12-04T10:00:00Z"}"""
        assertEquals(NotificationPrefs(streak = false, hearts = true, studyMinute = 1200), NotificationPrefs.parse(row))
    }

    @Test
    fun `a patch carries only the keys that are set, under the database names`() {
        assertEquals("{}", NotificationPrefsPatch().toJson().toString())
        assertEquals("""{"streak":false,"study_minute":1200}""", NotificationPrefsPatch(streak = false, studyMinute = 1200).toJson().toString())
        val merged = NotificationPrefsPatch(streak = false, hearts = true).merged(NotificationPrefsPatch(streak = true, friends = false))
        assertEquals(NotificationPrefsPatch(streak = true, hearts = true, friends = false), merged)
    }

    // ---- the cache and the sync ----

    @Test
    fun `an empty cache reads as the defaults, and a saved value round-trips`() {
        val cache = NotificationPrefsCache(MemoryStore())
        assertEquals(NotificationPrefs.DEFAULTS, cache.load())
        cache.save(NotificationPrefs(streak = false, studyMinute = 1230))
        assertEquals(NotificationPrefs(streak = false, studyMinute = 1230), cache.load())
        cache.setPending(NotificationPrefsPatch(hearts = true))
        assertEquals(NotificationPrefsPatch(hearts = true), cache.pending())
        cache.setPending(NotificationPrefsPatch())
        assertTrue(cache.pending().isEmpty)
    }

    @Test
    fun `clear forgets the prefs and what is owed`() {
        val store = MemoryStore()
        val cache = NotificationPrefsCache(store)
        cache.save(NotificationPrefs(streak = false))
        cache.setPending(NotificationPrefsPatch(streak = false))
        NotificationPracticeCache(store).setDueReviewCount(4)
        cache.clear()
        NotificationPracticeCache(store).clear()
        assertTrue(store.map.isEmpty(), "nothing of the previous account stays: ${store.map.keys}")
    }

    @Test
    fun `a toggle is written locally first and stays owed when the server write fails`() = runTest {
        val cache = NotificationPrefsCache(MemoryStore())
        val result = NotificationPrefsSync.apply(NotificationPrefsPatch(streak = false), cache) { throw java.io.IOException("offline") }
        assertFalse(result.streak, "the local value stands")
        assertFalse(cache.load().streak)
        assertEquals(NotificationPrefsPatch(streak = false), cache.pending(), "still owed to the server")
    }

    @Test
    fun `a confirmed write settles what was owed and takes the server row`() = runTest {
        val cache = NotificationPrefsCache(MemoryStore())
        var sent: NotificationPrefsPatch? = null
        val result = NotificationPrefsSync.apply(NotificationPrefsPatch(hearts = true), cache) { owed ->
            sent = owed
            NotificationPrefs(hearts = true, friends = false)
        }
        assertEquals(NotificationPrefsPatch(hearts = true), sent)
        assertTrue(cache.pending().isEmpty)
        assertEquals(NotificationPrefs(hearts = true, friends = false), result)
    }

    @Test
    fun `a newer change made while a write runs stays owed`() = runTest {
        val cache = NotificationPrefsCache(MemoryStore())
        val result = NotificationPrefsSync.apply(NotificationPrefsPatch(streak = false), cache) { owed ->
            // The learner flips another switch while this write is in flight.
            cache.save(cache.load().copy(recap = false))
            cache.setPending(cache.pending().merged(NotificationPrefsPatch(recap = false)))
            NotificationPrefs(streak = false)
        }
        assertFalse(result.recap, "the newer local choice is not overwritten by the older confirmation")
        assertEquals(NotificationPrefsPatch(streak = false, recap = false), cache.pending())
    }

    @Test
    fun `refresh sends what is owed first then reads, and offline the cache stands`() = runTest {
        val cache = NotificationPrefsCache(MemoryStore())
        cache.save(NotificationPrefs(hearts = true))
        cache.setPending(NotificationPrefsPatch(hearts = true))
        var fetched = 0
        // Offline: neither works. The cached copy and the debt both remain.
        var result = NotificationPrefsSync.refresh(cache, { fetched++; throw java.io.IOException() }, { throw java.io.IOException() })
        assertEquals(NotificationPrefs(hearts = true), result)
        assertEquals(NotificationPrefsPatch(hearts = true), cache.pending())
        assertEquals(0, fetched, "an owed write is retried before any read")
        // Online: the owed write goes, and the debt is settled.
        result = NotificationPrefsSync.refresh(cache, { fetched++; NotificationPrefs.DEFAULTS }, { NotificationPrefs(hearts = true, recap = false) })
        assertEquals(NotificationPrefs(hearts = true, recap = false), result)
        assertTrue(cache.pending().isEmpty)
        // Nothing owed: the server's row is read and cached.
        result = NotificationPrefsSync.refresh(cache, { NotificationPrefs(streak = false) }, { error("nothing is owed") })
        assertEquals(NotificationPrefs(streak = false), result)
        assertEquals(NotificationPrefs(streak = false), cache.load())
    }

    @Test
    fun `practice facts keep the due count and the top weakness`() {
        val cache = NotificationPracticeCache(MemoryStore())
        assertEquals(NotificationPracticeCache.Facts(), cache.load())
        cache.setDueReviewCount(7)
        cache.setOpenCategories(listOf("articles", "plurals"))
        assertEquals(NotificationPracticeCache.Facts(7, "articles"), cache.load())
        cache.setOpenCategories(emptyList())
        cache.setDueReviewCount(-3)
        assertEquals(NotificationPracticeCache.Facts(0, null), cache.load())
    }
}

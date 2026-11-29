package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class NotificationPrefsStoreTest {
    private class MemoryStore : NotificationKeyValue {
        val map = HashMap<String, String>()
        override fun get(key: String) = map[key]
        override fun put(key: String, value: String?) { if (value == null) map.remove(key) else map[key] = value }
    }

    private class FakeRemote(var online: Boolean = true, var row: NotificationPrefs = NotificationPrefs.DEFAULTS) : NotificationPrefsStore.Remote {
        val saved = ArrayList<NotificationPrefsPatch>()
        override suspend fun fetch(): NotificationPrefs = if (online) row else throw java.io.IOException()
        override suspend fun save(patch: NotificationPrefsPatch): NotificationPrefs {
            if (!online) throw java.io.IOException()
            saved += patch
            row = row.applying(patch)
            return row
        }
    }

    @Test
    fun `a change is visible and re-plans at once, before and without the network`() = runTest {
        val remote = FakeRemote(online = false)
        var changes = 0
        val store = NotificationPrefsStore(NotificationPrefsCache(MemoryStore()), { remote }) { changes++ }
        store.update(NotificationPrefsPatch(streak = false))
        assertFalse(store.prefs.value.streak)
        assertTrue(changes >= 1)
    }

    @Test
    fun `an owed write is sent on the next refresh`() = runTest {
        val remote = FakeRemote(online = false)
        val cache = NotificationPrefsCache(MemoryStore())
        val store = NotificationPrefsStore(cache, { remote })
        store.update(NotificationPrefsPatch(hearts = true))
        assertEquals(NotificationPrefsPatch(hearts = true), cache.pending())
        remote.online = true
        store.refresh()
        assertEquals(listOf(NotificationPrefsPatch(hearts = true)), remote.saved)
        assertTrue(cache.pending().isEmpty)
        assertTrue(store.prefs.value.hearts)
    }

    @Test
    fun `signed out only the phone's copy changes and nothing is owed`() = runTest {
        val cache = NotificationPrefsCache(MemoryStore())
        val store = NotificationPrefsStore(cache, { null })
        store.update(NotificationPrefsPatch(recap = false))
        assertFalse(store.prefs.value.recap)
        assertTrue(cache.pending().isEmpty)
    }

    @Test
    fun `clear returns to the defaults and forgets everything`() = runTest {
        val kv = MemoryStore()
        val cache = NotificationPrefsCache(kv)
        val store = NotificationPrefsStore(cache, { FakeRemote() })
        store.update(NotificationPrefsPatch(friends = false, studyMinute = 1200))
        store.clear()
        assertEquals(NotificationPrefs.DEFAULTS, store.prefs.value)
        assertTrue(kv.map.isEmpty())
    }

    @Test
    fun `a refresh still reading when the account signs out writes nothing afterwards`() = runTest {
        val kv = MemoryStore()
        val gate = CompletableDeferred<Unit>()
        val remote = object : NotificationPrefsStore.Remote {
            override suspend fun fetch(): NotificationPrefs { gate.await(); return NotificationPrefs(streak = false, hearts = true) }
            override suspend fun save(patch: NotificationPrefsPatch) = NotificationPrefs.DEFAULTS
        }
        var changes = 0
        val store = NotificationPrefsStore(NotificationPrefsCache(kv), { remote }) { changes++ }
        val job = CoroutineScope(Dispatchers.Unconfined).launch { store.refresh() }
        // The previous account signs out while its read is still on the wire.
        store.clear()
        gate.complete(Unit)
        job.join()
        assertEquals(NotificationPrefs.DEFAULTS, store.prefs.value, "the next account does not inherit the old row")
        assertTrue(kv.map.isEmpty(), "and nothing of it was cached: ${kv.map.keys}")
        assertEquals(0, changes, "and no re-plan was triggered from it")
    }

    @Test
    fun `a write still in flight when the account signs out settles nothing afterwards`() = runTest {
        val kv = MemoryStore()
        val gate = CompletableDeferred<Unit>()
        val remote = object : NotificationPrefsStore.Remote {
            override suspend fun fetch() = NotificationPrefs.DEFAULTS
            override suspend fun save(patch: NotificationPrefsPatch): NotificationPrefs { gate.await(); return NotificationPrefs(hearts = true) }
        }
        val store = NotificationPrefsStore(NotificationPrefsCache(kv), { remote })
        val job = CoroutineScope(Dispatchers.Unconfined).launch { store.update(NotificationPrefsPatch(hearts = true)) }
        store.clear()
        gate.complete(Unit)
        job.join()
        assertEquals(NotificationPrefs.DEFAULTS, store.prefs.value)
        assertTrue(kv.map.isEmpty(), "nothing of the old account is written back: ${kv.map.keys}")
    }

    @Test
    fun `the support line is the web's final wording`() {
        assertEquals("Replies from support are always sent.", NotificationSettingsCopy.SUPPORT)
        assertTrue(NotificationSettingsCopy.QUIET.startsWith("Quiet hours: 9:30 pm to 8 am. No reminders then."))
    }
}

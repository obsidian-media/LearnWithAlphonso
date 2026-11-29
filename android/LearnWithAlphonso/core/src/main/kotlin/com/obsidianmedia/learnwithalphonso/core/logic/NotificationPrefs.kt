package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

/**
 * The learner's notification wishes: one switch per type and the "time to study" minute. The same keys as the
 * `notification_prefs` row and src/lib/notification-prefs.ts (the contract is notification-prefs.json). A switch on
 * does not override the operating system: no OS permission, no notification.
 */
data class NotificationPrefs(
    val streak: Boolean = true,
    val practice: Boolean = true,
    val rehearsal: Boolean = false,
    val hearts: Boolean = false,
    val recap: Boolean = true,
    val friends: Boolean = true,
    /** Minutes after local midnight: 08:00 to 21:00 in quarter hours. */
    val studyMinute: Int = NotificationPolicy.DEFAULT_STUDY_MINUTE,
) {
    fun applying(patch: NotificationPrefsPatch): NotificationPrefs = copy(
        streak = patch.streak ?: streak,
        practice = patch.practice ?: practice,
        rehearsal = patch.rehearsal ?: rehearsal,
        hearts = patch.hearts ?: hearts,
        recap = patch.recap ?: recap,
        friends = patch.friends ?: friends,
        studyMinute = patch.studyMinute ?: studyMinute,
    )

    fun toJson(): JsonObject = buildJsonObject {
        put("streak", streak)
        put("practice", practice)
        put("rehearsal", rehearsal)
        put("hearts", hearts)
        put("recap", recap)
        put("friends", friends)
        put("study_minute", studyMinute)
    }

    companion object {
        /** What the database returns for a learner with no row (a test pins it to the fixture). */
        val DEFAULTS = NotificationPrefs()

        fun isValidStudyMinute(minute: Int): Boolean =
            minute in NotificationPolicy.STUDY_MIN..NotificationPolicy.STUDY_MAX && minute % NotificationPolicy.STUDY_STEP == 0

        /** Every allowed picker value, in order. */
        fun studyMinuteOptions(): List<Int> =
            (NotificationPolicy.STUDY_MIN..NotificationPolicy.STUDY_MAX step NotificationPolicy.STUDY_STEP).toList()

        /**
         * Strict, like the web's parsePrefsRow: every switch must be a boolean and the time a valid picker value, so a
         * malformed response never overwrites what the learner chose. Null when it is not a row.
         */
        fun fromJson(element: JsonElement): NotificationPrefs? {
            val row = (if (element is kotlinx.serialization.json.JsonArray) element.firstOrNull() else element) as? JsonObject ?: return null
            fun flag(key: String): Boolean? = (row[key] as? JsonPrimitive)?.takeIf { !it.isString }?.booleanOrNull
            val minute = (row["study_minute"] as? JsonPrimitive)?.takeIf { !it.isString }?.intOrNull ?: return null
            if (!isValidStudyMinute(minute)) return null
            return NotificationPrefs(
                streak = flag("streak") ?: return null,
                practice = flag("practice") ?: return null,
                rehearsal = flag("rehearsal") ?: return null,
                hearts = flag("hearts") ?: return null,
                recap = flag("recap") ?: return null,
                friends = flag("friends") ?: return null,
                studyMinute = minute,
            )
        }

        fun parse(text: String): NotificationPrefs? = runCatching { fromJson(Json.parseToJsonElement(text)) }.getOrNull()
    }
}

/** Only the keys to change; a null key is left alone. */
data class NotificationPrefsPatch(
    val streak: Boolean? = null,
    val practice: Boolean? = null,
    val rehearsal: Boolean? = null,
    val hearts: Boolean? = null,
    val recap: Boolean? = null,
    val friends: Boolean? = null,
    val studyMinute: Int? = null,
) {
    val isEmpty: Boolean get() = this == NotificationPrefsPatch()

    /** The RPC's `_patch` object: only the keys that are set, under the database's names. */
    fun toJson(): JsonObject = buildJsonObject {
        streak?.let { put("streak", it) }
        practice?.let { put("practice", it) }
        rehearsal?.let { put("rehearsal", it) }
        hearts?.let { put("hearts", it) }
        recap?.let { put("recap", it) }
        friends?.let { put("friends", it) }
        studyMinute?.let { put("study_minute", it) }
    }

    /** Later keys win: what is still owed to the server after two quick changes. */
    fun merged(later: NotificationPrefsPatch) = NotificationPrefsPatch(
        streak = later.streak ?: streak,
        practice = later.practice ?: practice,
        rehearsal = later.rehearsal ?: rehearsal,
        hearts = later.hearts ?: hearts,
        recap = later.recap ?: recap,
        friends = later.friends ?: friends,
        studyMinute = later.studyMinute ?: studyMinute,
    )

    companion object {
        fun parse(text: String): NotificationPrefsPatch {
            val o = runCatching { Json.parseToJsonElement(text).jsonObject }.getOrNull() ?: return NotificationPrefsPatch()
            fun flag(key: String) = (o[key] as? JsonPrimitive)?.booleanOrNull
            return NotificationPrefsPatch(
                flag("streak"), flag("practice"), flag("rehearsal"), flag("hearts"), flag("recap"), flag("friends"),
                (o["study_minute"] as? JsonPrimitive)?.intOrNull,
            )
        }
    }
}

/** A string key-value store, so the cache needs no Android types; the app backs it with SharedPreferences. */
interface NotificationKeyValue {
    fun get(key: String): String?

    /** A null value removes the key. */
    fun put(key: String, value: String?)
}

/**
 * The last preferences this phone saw, kept so the planner runs offline, and the changes still owed to the server.
 * Both keys are cleared on sign-out and account deletion ([clear]).
 */
class NotificationPrefsCache(private val store: NotificationKeyValue) {
    /** The cached preferences, or the defaults when nothing is cached (or it cannot be read). */
    fun load(): NotificationPrefs = store.get(KEY)?.let { NotificationPrefs.parse(it) } ?: NotificationPrefs.DEFAULTS

    fun save(prefs: NotificationPrefs) = store.put(KEY, prefs.toJson().toString())

    /** What the server has not been told yet. */
    fun pending(): NotificationPrefsPatch = store.get(PENDING_KEY)?.let { NotificationPrefsPatch.parse(it) } ?: NotificationPrefsPatch()

    fun setPending(patch: NotificationPrefsPatch) = store.put(PENDING_KEY, if (patch.isEmpty) null else patch.toJson().toString())

    fun clear() {
        store.put(KEY, null)
        store.put(PENDING_KEY, null)
    }

    companion object {
        const val KEY = "notificationPrefs.v1"
        const val PENDING_KEY = "notificationPrefsPending.v1"
    }
}

/** What is still owed after [sent] went through: the keys whose owed value is exactly what was sent are settled. */
internal fun NotificationPrefsPatch.minus(sent: NotificationPrefsPatch) = NotificationPrefsPatch(
    streak = if (streak == sent.streak) null else streak,
    practice = if (practice == sent.practice) null else practice,
    rehearsal = if (rehearsal == sent.rehearsal) null else rehearsal,
    hearts = if (hearts == sent.hearts) null else hearts,
    recap = if (recap == sent.recap) null else recap,
    friends = if (friends == sent.friends) null else friends,
    studyMinute = if (studyMinute == sent.studyMinute) null else studyMinute,
)

/** The server refused this write and will refuse it again (22023, another 4xx): keeping it owed would only retry for ever. A network failure, a 5xx, a timeout, a rate limit or an auth hiccup is not permanent. */
fun isPermanentRefusal(e: Throwable): Boolean =
    e is com.obsidianmedia.learnwithalphonso.core.net.ProgressSyncError.Server && e.status in 400..499 && e.status !in RETRYABLE_4XX

private val RETRYABLE_4XX = setOf(401, 403, 408, 425, 429)

/** The write-locally-first rule: a toggle never waits for the network, and a failed write is kept and retried. */
object NotificationPrefsSync {
    /**
     * A change from the Settings screen. The local copy changes first and is what the planner uses at once; the server
     * write follows. A write that failed for a reason that may pass (offline, 5xx) stays owed and is retried by [refresh];
     * one the server refuses for good is dropped. [stillCurrent] is false once the account has gone: nothing is written
     * to the cache after that. Returns the local value.
     */
    suspend fun apply(
        patch: NotificationPrefsPatch,
        cache: NotificationPrefsCache,
        stillCurrent: () -> Boolean = { true },
        save: suspend (NotificationPrefsPatch) -> NotificationPrefs,
    ): NotificationPrefs {
        cache.save(cache.load().applying(patch))
        val owed = cache.pending().merged(patch)
        cache.setPending(owed)
        settle(owed, cache, stillCurrent, save)
        return cache.load()
    }

    /**
     * At launch and sign-in: first send what is still owed (a permanent refusal drops it, a transient failure keeps it),
     * then ALWAYS read the server's row, keeping whatever is still owed on top of it. Offline the cached copy stands.
     * Returns the preferences the planner should use.
     */
    suspend fun refresh(
        cache: NotificationPrefsCache,
        fetch: suspend () -> NotificationPrefs,
        stillCurrent: () -> Boolean = { true },
        save: suspend (NotificationPrefsPatch) -> NotificationPrefs,
    ): NotificationPrefs {
        val owed = cache.pending()
        if (!owed.isEmpty) settle(owed, cache, stillCurrent, save)
        val row = try {
            fetch()
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            null
        }
        if (row != null && stillCurrent()) cache.save(row.applying(cache.pending()))
        return cache.load()
    }

    /** Sends [owed] once. Success or a permanent refusal settles those keys; anything else leaves them owed. */
    private suspend fun settle(
        owed: NotificationPrefsPatch,
        cache: NotificationPrefsCache,
        stillCurrent: () -> Boolean,
        save: suspend (NotificationPrefsPatch) -> NotificationPrefs,
    ) {
        val confirmed = try {
            save(owed)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            if (isPermanentRefusal(e) && stillCurrent()) cache.setPending(cache.pending().minus(owed))
            return
        }
        if (!stillCurrent()) return
        // Only what was sent is settled: a newer change made while the write ran stays owed and stays on top.
        val remaining = cache.pending().minus(owed)
        cache.setPending(remaining)
        cache.save(confirmed.applying(remaining))
    }
}

/**
 * The two practice facts only a screen can read (the review queue's due count, the top open weakness), kept so a
 * restart plans the practice reminder from what was last seen instead of forgetting it until that screen is opened
 * again. Cleared with the other account caches.
 */
class NotificationPracticeCache(private val store: NotificationKeyValue) {
    data class Facts(val dueReviewCount: Int = 0, val weakCategory: String? = null)

    fun load(): Facts {
        val o = store.get(KEY)?.let { runCatching { Json.parseToJsonElement(it).jsonObject }.getOrNull() } ?: return Facts()
        val due = (o["due"] as? JsonPrimitive)?.intOrNull ?: 0
        val weak = (o["weak"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.contentOrNull
        return Facts(maxOf(0, due), weak)
    }

    private fun save(facts: Facts) = store.put(
        KEY,
        buildJsonObject {
            put("due", facts.dueReviewCount)
            facts.weakCategory?.let { put("weak", it) }
        }.toString(),
    )

    fun setDueReviewCount(count: Int) = save(load().copy(dueReviewCount = maxOf(0, count)))

    /** The most relevant open category (callers pass them most-relevant first), or null once none is open. */
    fun setOpenCategories(categories: List<String>) = save(load().copy(weakCategory = categories.firstOrNull()))

    fun clear() = store.put(KEY, null)

    companion object {
        const val KEY = "notificationPractice.v1"
    }
}

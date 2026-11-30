package com.obsidianmedia.learnwithalphonso.core.net

import io.ktor.client.statement.bodyAsText
import kotlinx.coroutines.CancellationException

/**
 * The journeys switch for the signed-in account. Unlike the rehearsals switch it is PER ACCOUNT on the server (the preview list and
 * the rehearsals switch both count), so it is asked WITH the learner's sign-in and remembered per user id: a different account
 * never inherits the last one's answer. Only a real `true` says on; false, a failed read and a missing sign-in all say "not on",
 * and the caller then shows nothing and sends nothing to /api/journey.
 */
class JourneysFlag(
    private val userId: () -> String?,
    /** True or false as the server says; null when it could not be read. */
    private val read: suspend () -> Boolean?,
    private val now: () -> Long = System::currentTimeMillis,
    private val ttlMs: Long = 5 * 60_000L,
    /** After an unreadable answer, answer null for this long without asking again (so opening a screen never re-asks a down server every time). */
    private val unknownBackoffMs: Long = 0L,
) {
    private var failedAt: Long? = null
    private var failedFor: String? = null
    private var cachedFor: String? = null
    private var value = false
    private var readAt: Long? = null

    /** True or false as the server says for this account; null when it could not be told (no sign-in, or an unreadable answer). */
    suspend fun enabledOrNull(): Boolean? {
        val user = userId() ?: return null
        val at = readAt
        if (cachedFor == user && at != null && now() - at < ttlMs) return value
        val failed = failedAt
        if (failed != null && failedFor == user && now() - failed < unknownBackoffMs) return null
        val fresh = read()
        if (fresh == null) { cachedFor = null; readAt = null; value = false; failedAt = now(); failedFor = user; return null }
        failedAt = null
        // The account may have changed while the read was out: that answer belongs to the one who asked.
        if (userId() != user) return null
        cachedFor = user
        value = fresh
        readAt = now()
        return fresh
    }

    companion object {
        /** `GET /api/app-config` with the learner's token (ApiHttp adds it and does the one refresh-and-retry). */
        suspend fun read(http: ApiHttp): Boolean? = try {
            val response = http.get("api/app-config")
            if (response.status.value == 200) AppConfigFeatures.journeys(response.bodyAsText()) else null
        } catch (e: CancellationException) {
            throw e
        } catch (_: Throwable) {
            null
        }
    }
}

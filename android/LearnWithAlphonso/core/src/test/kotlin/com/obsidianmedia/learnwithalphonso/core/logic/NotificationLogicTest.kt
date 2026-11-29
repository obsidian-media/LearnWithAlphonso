package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.net.ReviewItem
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.ZoneId

/** The review count the practice reminder uses, and the widget snapshot (UTC calendar). The plan itself is NotificationPolicyTest. */
class NotificationLogicTest {
    private val utc: ZoneId = ZoneId.of("UTC")
    private fun at(iso: String): Long = Instant.parse(iso).toEpochMilli()
    private fun item(dueOn: String) = ReviewItem("en:lesson-1:q1", "lesson-1", "A1", 2.3, 1, 1, dueOn)

    @Test
    fun `due review count`() {
        assertEquals(2, dueReviewCount(listOf(item("2026-09-13"), item("2026-09-13")), "2026-09-13"))
        assertEquals(1, dueReviewCount(listOf(item("2026-09-10")), "2026-09-13"))
        assertEquals(0, dueReviewCount(listOf(item("2026-09-14")), "2026-09-13"))
        assertEquals(0, dueReviewCount(emptyList(), "2026-09-13"))
    }

    @Test
    fun `widget snapshot studiedToday follows the learner's local day and round-trips through JSON`() {
        val now = at("2026-09-13T23:30:00Z")
        assertTrue(makeStreakWidgetSnapshot(4, 12, "2026-09-13", now, utc).studiedToday)
        assertFalse(makeStreakWidgetSnapshot(4, 12, "2026-09-12", now, utc).studiedToday)
        assertFalse(makeStreakWidgetSnapshot(4, 12, null, now, utc).studiedToday)
        // 23:30 UTC on the 13th is already the 14th in Sydney: the learner's own day decides.
        val sydney = java.time.ZoneId.of("Australia/Sydney")
        assertTrue(makeStreakWidgetSnapshot(4, 12, "2026-09-14", now, sydney).studiedToday)
        assertFalse(makeStreakWidgetSnapshot(4, 12, "2026-09-14", now, utc).studiedToday)
        val snapshot = makeStreakWidgetSnapshot(4, 12, "2026-09-13", now, utc)
        val encoded = ContentJson.json.encodeToString(StreakWidgetSnapshot.serializer(), snapshot)
        assertEquals(snapshot, ContentJson.json.decodeFromString(StreakWidgetSnapshot.serializer(), encoded))
    }
}

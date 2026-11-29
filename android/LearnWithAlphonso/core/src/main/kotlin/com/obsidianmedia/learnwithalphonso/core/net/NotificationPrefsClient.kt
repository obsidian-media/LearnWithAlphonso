package com.obsidianmedia.learnwithalphonso.core.net

import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefs
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsPatch
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * The three notification RPCs (migration 20261204110000_notification_prefs.sql). Port of the iOS
 * ProgressSyncClient notification extension.
 */

/** The caller's preferences; the defaults when the learner has never saved any (the database answers that). */
suspend fun ProgressSyncClient.fetchNotificationPrefs(): NotificationPrefs =
    parsePrefsOrThrow(http.requireSuccess(http.rpc("get_my_notification_prefs", buildJsonObject {})))

/** Saves a patch and returns the full row. The database refuses unknown keys and out-of-range times (22023). */
suspend fun ProgressSyncClient.saveNotificationPrefs(patch: NotificationPrefsPatch): NotificationPrefs =
    parsePrefsOrThrow(http.requireSuccess(http.rpc("set_my_notification_prefs", buildJsonObject { put("_patch", patch.toJson()) })))

/**
 * The phone's report of how many local notifications it has planned for today and tomorrow, so the server's daily cap
 * counts them. Best effort: the server refuses a day that is not the learner's today or tomorrow in the stored zone
 * (22023), so callers send the zone first and ignore a refusal.
 */
suspend fun ProgressSyncClient.reportLocalPlan(days: List<Pair<String, Int>>) {
    http.requireSuccess(
        http.rpc(
            "report_local_plan",
            buildJsonObject {
                put(
                    "_days",
                    buildJsonArray {
                        for ((day, planned) in days) add(buildJsonObject { put("day", day); put("planned", planned) })
                    },
                )
            },
        ),
    )
}

private fun parsePrefsOrThrow(body: String): NotificationPrefs =
    NotificationPrefs.parse(body) ?: throw ProgressSyncError.InvalidPayload()

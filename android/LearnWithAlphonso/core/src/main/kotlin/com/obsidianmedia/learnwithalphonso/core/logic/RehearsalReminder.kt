package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.rehearsal.EventKind
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Stage
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import java.time.Instant
import java.time.ZoneId

/**
 * The rehearsal reminder, on the phone (mirrors iOS RehearsalReminder.swift). The DECISION (which day, which rehearsal,
 * which words) is [NotificationPolicy.plan], the one planner for every local notification (a rehearsal competes for the one
 * study slot a day). This file is what feeds it and what words it: the loaded rehearsal state turned into the policy's
 * rehearsal inputs, the reviewed per-kind reminder copy, and where a tap on a reminder goes.
 *
 * Three rules these pieces hold, because the v3 audit found each of them broken once:
 *  - The reminder is about the NEAREST dated event. The feed keeps the server's order and the policy picks the nearest dated
 *    one by its date; nothing here ever takes "the first active" by position.
 *  - Unknown is not "none". A state that has not loaded (or whose read failed) is a null [RehearsalState]; the planner keeps
 *    what is already pending for it instead of planning an empty list that would cancel a valid reminder.
 *  - A reminder says the event KIND only ("Your interview is in 5 days"), never a word of the learner's own.
 */
object RehearsalReminderFeed {
    /**
     * The loaded state as the policy's rehearsal inputs, in the server's order. [today] is the learner's local day
     * (yyyy-MM-dd) at the moment of planning: "practised today" is any finished run whose LOCAL day is today. Only the course
     * the state belongs to is ever fed (the caller loads one course at a time).
     */
    fun states(state: RehearsalState, today: String, zone: ZoneId): List<NotificationPolicy.RehearsalState> =
        state.actives.map { entry ->
            NotificationPolicy.RehearsalState(
                id = entry.rehearsal.id,
                // An event kind this build does not know reads as the generic one: its copy exists in every language.
                kind = EventKind.fromWire(entry.rehearsal.eventKind)?.wire ?: EventKind.OTHER.wire,
                eventDate = entry.rehearsal.eventDate,
                allStagesDone = entry.doneCount() >= Stage.entries.size,
                practisedToday = entry.runs.any { localDayOfInstant(it.finishedAt, zone) == today },
            )
        }

    /** The local calendar day (yyyy-MM-dd) of an ISO 8601 instant, or null when the text is not one. */
    fun localDayOfInstant(text: String, zone: ZoneId): String? =
        runCatching { Instant.parse(text).atZone(zone).toLocalDate().toString() }.getOrNull()

    /** The path's rest day for the planner: 0 (Sunday) to 6, null for "no rest day" or when no path is known. */
    fun restDay(fromPath: Int?): Int? = fromPath?.takeIf { it in 0..6 }
}

/**
 * What the planner does with the rehearsal reminders already waiting, given what is known right now. Pure, so the three
 * states that used to blur together are tested apart:
 *  - OFF is an answer: Rehearsals are switched off (kill switch or app config), so there are no rehearsals and the pending
 *    reminders are cancelled.
 *  - UNKNOWN is not an answer: the feature check has not come back, or the course's rehearsals / path have not loaded, or a
 *    read failed. The pending reminders stay (a failed read must never cancel a valid reminder) ...
 *  - ... but only for a bounded time since the last time everything WAS known, so a read that keeps failing cannot keep a
 *    reminder for an event that was closed from another device forever.
 */
object RehearsalReminderHold {
    /** How long the reminders already pending are kept while the rehearsals stay unknown. */
    const val MAX_HOLD_MS: Long = 24L * 60 * 60 * 1000

    enum class Decision {
        /** Everything is known and the feature is on: plan from the loaded rehearsals. */
        PLAN,

        /** Unknown: plan nothing for rehearsals, keep the pending reminders, let no other kind take their day. */
        HOLD,

        /** Known-empty (the feature is off) or unknown for too long: plan no rehearsals and drop the pending reminders. */
        CANCEL,
    }

    /**
     * @param featureOn the app config's answer, null until it has answered. A failed ask is null too, never "off".
     * @param known this course's rehearsals AND its rest day are both loaded.
     * @param lastKnownMs the last moment the feature was answered off or the rehearsals were known.
     */
    fun decide(featureOn: Boolean?, known: Boolean, lastKnownMs: Long, nowMs: Long): Decision {
        if (featureOn == false) return Decision.CANCEL
        if (featureOn == true && known) return Decision.PLAN
        return if (nowMs - lastKnownMs < MAX_HOLD_MS) Decision.HOLD else Decision.CANCEL
    }
}

/**
 * The reviewed reminder words (core/src/main/resources/rehearsal-reminder-copy.json, a byte-for-byte copy of
 * tests/fixtures/rehearsal-reminder-copy.json, guarded by src/lib/rehearsal-native-fixtures.test.ts): one title and a body per
 * event kind and moment, per language, written by hand so the gender and the grammar are right in French and Spanish. A
 * rehearsal reminder is worded from this table rather than from the generic key table, which fills one `{kind}` slot into
 * one sentence.
 */
class RehearsalReminderCopy private constructor(
    private val titles: Map<String, String>,
    private val bodies: Map<String, Map<String, Map<String, String>>>,
) {
    /** The title in a language (English when the language has none). The tutor is labelled as an AI in every language. */
    fun title(language: String): String? = titles[language] ?: titles["en"]

    /**
     * The body for an event kind and a moment ("days", "tomorrow" or "today") with `{days}` filled in. An unknown kind reads as
     * "other"; null when the moment is unknown, so nothing empty is ever scheduled.
     */
    fun body(kind: String, moment: String, days: Int?, language: String): String? {
        val table = bodies[language] ?: bodies["en"] ?: return null
        val perKind = table[kind] ?: table["other"] ?: return null
        var text = perKind[moment] ?: return null
        if (moment == "days") {
            if (days == null) return null
            text = text.replace("{days}", days.toString())
        }
        return text
    }

    /**
     * The words for a planned rehearsal notification. Null for any other type, or when the table has no words for it (the
     * caller then falls back to the generic table).
     */
    fun text(planned: NotificationPolicy.PlannedNotification, language: String): Pair<String, String>? {
        if (planned.type != NotificationPolicy.Type.REHEARSAL) return null
        val kind = planned.params["kind"] ?: return null
        if (!planned.bodyKey.startsWith(BODY_PREFIX)) return null
        val moment = planned.bodyKey.removePrefix(BODY_PREFIX)
        val title = title(language) ?: return null
        val body = body(kind, moment, planned.params["days"]?.toIntOrNull(), language) ?: return null
        return title to body
    }

    companion object {
        private const val BODY_PREFIX = "rehearsal.body."
        const val RESOURCE = "/rehearsal-reminder-copy.json"

        fun parse(json: String): RehearsalReminderCopy? {
            val root = runCatching { Json.parseToJsonElement(json).jsonObject }.getOrNull() ?: return null

            fun strings(o: JsonObject?): Map<String, String> =
                o?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.takeIf { it.isString }?.let { k to it.content } }?.toMap() ?: emptyMap()

            val titles = strings(root["title"] as? JsonObject)
            val bodies = (root["bodies"] as? JsonObject)?.mapValues { (_, perLanguage) ->
                (perLanguage as? JsonObject)?.mapValues { (_, perKind) -> strings(perKind as? JsonObject) } ?: emptyMap()
            } ?: return null
            if (titles["en"] == null || bodies["en"] == null) return null
            return RehearsalReminderCopy(titles, bodies)
        }

        /** The table shipped in the core jar; null only if the resource is missing or unreadable. */
        val bundled: RehearsalReminderCopy? by lazy {
            RehearsalReminderCopy::class.java.getResourceAsStream(RESOURCE)?.use { parse(it.readBytes().toString(Charsets.UTF_8)) }
        }
    }
}

/** The rehearsal a planned reminder is about (its deep link is `rehearsal:<id>`); null for any other kind. */
val NotificationPolicy.PlannedNotification.rehearsalId: String?
    get() = if (type == NotificationPolicy.Type.REHEARSAL && deepLink.startsWith("rehearsal:")) deepLink.removePrefix("rehearsal:").ifEmpty { null } else null

object RehearsalReminderCard {
    /**
     * The moment the plan screen's reminder card belongs to: the rehearsal has an event date that is today or ahead. An undated
     * rehearsal never reminds, and one that is over has nothing to remind about. The Rehearse list never shows the card, and
     * nothing asks at launch.
     */
    fun isDue(eventDate: String?, today: String): Boolean = eventDate != null && eventDate >= today
}

/** Where a tap on a rehearsal reminder goes, once the rehearsal state is known. */
sealed interface RehearsalReminderTap {
    /** That rehearsal's plan: pinned by its id, so a list that reorders meanwhile never swaps it for another. */
    data class ToPlan(val id: String) : RehearsalReminderTap

    /** The Rehearse list: the reminder named no rehearsal, or its rehearsal is no longer active. Never another rehearsal's plan. */
    data object ToList : RehearsalReminderTap

    companion object {
        /** [id] is the rehearsal the reminder was about, null for a plain `rehearsals` tap; [state] is the loaded state. */
        fun resolve(id: String?, state: RehearsalState): RehearsalReminderTap =
            if (id.isNullOrEmpty() || state.actives.none { it.rehearsal.id == id }) ToList else ToPlan(id)

        /** The screen's `mode` argument of a tapped reminder: ":<id>" (a plan, pinned by id). Other modes ("", "list", "outcome:<id>") are not taps. */
        fun isTapMode(mode: String): Boolean = mode.startsWith(":")

        /** The rehearsal id of a tap mode (":<id>"), or "" for any other mode. */
        fun idOfMode(mode: String): String = if (isTapMode(mode)) mode.substringAfter(':', "") else ""

        /**
         * What the Rehearsals screen shows for a tapped reminder once the state is loaded: that plan, pinned, when the id is
         * still active; otherwise the list (never another plan, whatever the server's order).
         */
        fun launch(mode: String, state: RehearsalState): Launch = when (val t = resolve(idOfMode(mode), state)) {
            is ToPlan -> Launch(screen = "", selectedId = t.id, backToList = false)
            ToList -> Launch(screen = if (state.actives.isNotEmpty()) "list" else "", selectedId = "", backToList = true)
        }
    }
}

/** The Rehearsals screen's starting point for a tapped reminder: the screen key, the pinned rehearsal id ("" for none) and whether Back returns to the list. */
data class Launch(val screen: String, val selectedId: String, val backToList: Boolean)

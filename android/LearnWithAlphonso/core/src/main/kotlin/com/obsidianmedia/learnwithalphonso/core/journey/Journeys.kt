package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Rehearsal
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalDecoding
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.nullable
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * Journeys: a hand-written list of rehearsals planned against one real date. The twin of `src/lib/journeys.server.ts` (the
 * shapes) and of the shared contract `tests/fixtures/journey-api.json`, copied byte for byte into this module's test
 * resources (guarded by `src/lib/rehearsal-native-fixtures.test.ts`). Wire values stay plain strings, so a status or access a
 * newer server adds decodes fine and is drawn generically instead of failing the whole answer.
 *
 * Three rules this file keeps (each pinned by a test):
 *  - `pro` is `true | false | null`; null is UNKNOWN and is never read as free ([JourneyState.proState], [JourneyGate]).
 *  - A failed or unreadable load is a failure, never "no journey" ([JourneyDecoding.state] needs the `journey` key present).
 *  - No "first" journey or step is ever implied: a step is found by its key, a rehearsal by its own id.
 */
@Serializable
data class JourneyAvailable(
    val id: String,
    val title: String,
    val blurb: String,
    val steps: Int,
    val variety: String,
    val dateLabel: String,
    /** True or false as the server says; null when it cannot be told (never "no"). */
    val firstStepFree: Boolean? = null,
    val draft: Boolean,
)

@Serializable data class StepPhrase(val text: String, val meaning: String)

/** What a step not yet started shows: hand-written words only. */
@Serializable
data class StepPreview(
    val note: String,
    val counterpart: String,
    val phrases: List<StepPhrase> = emptyList(),
    val stageGoals: List<String> = emptyList(),
)

@Serializable data class StepLessons(val done: Int, val total: Int, val nextLessonId: String? = null)

@Serializable
data class JourneyStep(
    val key: String,
    val position: Int,
    val title: String,
    /** "rehearsal" or "lesson". */
    val kind: String,
    /** "done", "current", "later" or "skipped". */
    val status: String,
    val stagesDone: Int = 0,
    val stagesTotal: Int = 3,
    /** YYYY-MM-DD: the day of the real thing; null with no date, or once it has passed. */
    val around: String? = null,
    /** YYYY-MM-DD: practice starts here; null with no date. */
    val from: String? = null,
    val due: Boolean = false,
    /** "free", "pro" or "open" (the server decides; see [JourneyGate]). */
    val access: String,
    /** The id of THIS step's own rehearsal (found by journey and step on the server); null when none is open. */
    val rehearsalId: String? = null,
    val eventKind: String? = null,
    val preview: StepPreview? = null,
    val lessons: StepLessons? = null,
) {
    val isLesson: Boolean get() = kind == "lesson"
    val isDone: Boolean get() = status == "done"
    val isSkipped: Boolean get() = status == "skipped"

    /** A step that can be opened: the current or a later one. Pro never decides this (a locked step still opens the paywall). */
    val canStart: Boolean get() = !isLesson && (status == "current" || status == "later")
}

@Serializable data class JourneyProgress(val done: Int, val total: Int)

/** `state` is "due", "not_due" or "complete"; `stepKey` is null when complete. */
@Serializable data class JourneyNext(val stepKey: String? = null, val state: String)

@Serializable data class JourneySituation(val stepKey: String, val title: String, val from: String? = null, val helpsUnits: List<String> = emptyList())

@Serializable data class ShareInclude(val stages: Boolean, val phrases: Boolean, val dates: Boolean)

/** The share link as the learner's own screen sees it: label, what it shows, when it lapses. Never the link or its token. */
@Serializable data class JourneyShare(val label: String, val include: ShareInclude, val expiresAt: String)

@Serializable
data class Journey(
    val id: String,
    val templateId: String,
    val course: String,
    val title: String,
    /** "fr-CA" or "es-ES". */
    val variety: String,
    val dateLabel: String,
    /** YYYY-MM-DD, or null for "not sure yet". */
    val anchorDate: String? = null,
    /** The learner's own calendar day, as the server read it. */
    val today: String,
    val compressed: Boolean,
    val progress: JourneyProgress,
    val steps: List<JourneyStep>,
    val next: JourneyNext,
    val situations: List<JourneySituation> = emptyList(),
    /** Unit id to the step titles it helps with. */
    val helpsWith: Map<String, List<String>> = emptyMap(),
    val share: JourneyShare? = null,
    /** What a share link would list with phrases on: the server's own choice (the public page's builder), five at most. Empty from an older server. */
    val sharePhrases: List<String> = emptyList(),
    val draft: Boolean,
) {
    /** A step by its key. There is no "first step": a caller always names one. */
    fun step(key: String): JourneyStep? = steps.firstOrNull { it.key == key }

    /** The step the server says is next; null when the journey is complete or the key is not in the list. */
    val nextStep: JourneyStep? get() = next.stepKey?.let { step(it) }

    val isComplete: Boolean get() = next.state == "complete"
}

@Serializable data class OtherCourseJourney(val course: String, val title: String)

@Serializable
data class JourneyState(
    val enabled: Boolean,
    /** `true | false | null`; null is UNKNOWN and never means free. */
    val pro: Boolean? = null,
    val otherCourseJourney: OtherCourseJourney? = null,
    val available: List<JourneyAvailable> = emptyList(),
    val journey: Journey? = null,
) {
    val proState: ProState get() = resolvePro(justPaid = false)

    /**
     * What the phone may believe about Pro. A server `false` right after checkout (`justPaid`: the entitlement has not landed yet)
     * is unknown too, so nobody is locked out of what they just paid for. Unknown is never free (web `journeyProKnown`).
     */
    fun resolvePro(justPaid: Boolean): ProState = when (pro) {
        true -> ProState.PRO
        false -> if (justPaid) ProState.UNKNOWN else ProState.FREE
        null -> ProState.UNKNOWN
    }

    /** The pick-a-journey offer: only with nothing going, nothing in another course, and something to offer. */
    val showsOffer: Boolean get() = enabled && journey == null && otherCourseJourney == null && available.isNotEmpty()
}

/** The `journey` an open journey rehearsal carries (the banner and "Back to journey" read it, never "the first active"). */
@Serializable
data class RehearsalJourney(
    val id: String,
    val stepKey: String,
    val position: Int,
    val total: Int,
    val title: String,
    /** The partner voice the journey asks for ("alphonso" or "hector"); null leaves the learner's own choice. */
    val defaultVoice: String? = null,
)

/**
 * Reads a rehearsal's `journey` leniently: one that cannot be read is null (an ordinary rehearsal), so a malformed journey on one
 * row never fails that rehearsal or the list around it.
 */
object LossyRehearsalJourney : KSerializer<RehearsalJourney?> {
    private val inner = RehearsalJourney.serializer().nullable
    override val descriptor: SerialDescriptor = inner.descriptor

    override fun deserialize(decoder: Decoder): RehearsalJourney? {
        val element = (decoder as? JsonDecoder)?.decodeJsonElement() ?: return inner.deserialize(decoder)
        return runCatching { decoder.json.decodeFromJsonElement(inner, element) }.getOrNull()
    }

    override fun serialize(encoder: Encoder, value: RehearsalJourney?) = inner.serialize(encoder, value)
}

/** What a step's chip and Start do for the learner's Pro state. */
enum class StepGate {
    /** No chip, no lock; Start opens the step. */
    OPEN,
    /** The one free step: "Free" chip, Start opens it. */
    FREE_STEP,
    /** A KNOWN free account on a Pro step: "Pro" chip, Start opens the paywall (`journey_pro`). */
    PRO_LOCKED,
}

object JourneyGate {
    /**
     * Only a KNOWN free account is ever locked or labelled. Unknown Pro (a slow read, an outage, a purchase that has not settled)
     * shows no chip, no lock and an enabled Start; the server's 402 then decides. The server already answers `open` for a null
     * `pro`; this keeps a "pro" step from locking on a guess all the same.
     */
    fun of(step: JourneyStep, pro: ProState): StepGate = when {
        pro != ProState.FREE -> StepGate.OPEN
        step.access == "pro" -> StepGate.PRO_LOCKED
        step.access == "free" -> StepGate.FREE_STEP
        else -> StepGate.OPEN
    }
}

/** What a refused journey request means to the learner (the same table as the fixture's `errors[].means`). */
enum class JourneyError(val means: String) {
    /** 401: the session is gone. The app asks the learner to sign in; it is not a failure to retry. */
    AUTH("auth"),
    INVALID_DATE("invalid_date"),
    /** A share label the rule refuses (400 `invalid_label`). */
    INVALID_LABEL("invalid_label"),
    /** A share label the server's blocked-term check refuses (400 `blocked_text`). */
    BLOCKED_TEXT("blocked_text"),
    INVALID("invalid"),
    PAYWALL_JOURNEY_PRO("paywall_journey_pro"),
    PAYWALL_JOURNEY_FREE_USED("paywall_journey_free_used"),
    UNKNOWN_TEMPLATE("unknown_template"),
    NOT_FOUND("not_found"),
    NOT_ENABLED("not_enabled"),
    JOURNEY_EXISTS("journey_exists"),
    STEP_NOT_NEXT("step_not_next"),
    STEP_ALREADY_OPEN("step_already_open"),
    UNFINISHED_STEP("unfinished_step"),
    RETRY("retry"),
    /** Anything else, including no answer at all: a retry, never "nothing there". */
    FAILED("failed");

    companion object {
        /** The same table as the web's `errorOf` (src/lib/journey-api.ts). */
        fun of(status: Int, code: String?, reason: String?): JourneyError = when (status) {
            401 -> AUTH
            400 -> when (code) { "invalid_date" -> INVALID_DATE; "invalid_label" -> INVALID_LABEL; "blocked_text" -> BLOCKED_TEXT; else -> INVALID }
            402 -> if (reason == "journey_free_used") PAYWALL_JOURNEY_FREE_USED else PAYWALL_JOURNEY_PRO
            404 -> when (code) { "unknown_template" -> UNKNOWN_TEMPLATE; "not_enabled" -> NOT_ENABLED; else -> NOT_FOUND }
            409 -> when (code) {
                "journey_exists" -> JOURNEY_EXISTS
                "step_not_next" -> STEP_NOT_NEXT
                "step_already_open" -> STEP_ALREADY_OPEN
                "unfinished_step" -> UNFINISHED_STEP
                else -> FAILED
            }
            503 -> RETRY
            else -> FAILED
        }

        /** The key in journey-copy.json for the words of this error (the paywalls have their own sheet, so no line here). */
        fun copyKey(error: JourneyError): String? = when (error) {
            INVALID_DATE -> "error_invalid_date"
            INVALID_LABEL -> "error_invalid_label"
            BLOCKED_TEXT -> "error_blocked_text"
            UNKNOWN_TEMPLATE -> "error_unknown_template"
            NOT_FOUND -> "error_not_found"
            NOT_ENABLED -> "error_off"
            JOURNEY_EXISTS -> "error_journey_exists"
            STEP_NOT_NEXT -> "error_step_not_next"
            STEP_ALREADY_OPEN -> "error_step_already_open"
            UNFINISHED_STEP -> "error_unfinished_step"
            RETRY, INVALID, FAILED -> "error_retry"
            AUTH -> null
            PAYWALL_JOURNEY_PRO, PAYWALL_JOURNEY_FREE_USED -> null
        }
    }
}

sealed interface JourneyResult<out T> {
    data class Ok<T>(val value: T) : JourneyResult<T>
    data class Failed(val error: JourneyError) : JourneyResult<Nothing>
}

/** The journey calls a screen makes. [com.obsidianmedia.learnwithalphonso.core.net.JourneyClient] is the real one. */
interface JourneyApi {
    suspend fun state(course: String): JourneyResult<JourneyState>
    suspend fun start(templateId: String, anchorDate: String?): JourneyResult<JourneyState>
    suspend fun setDate(id: String, anchorDate: String?): JourneyResult<JourneyState>
    suspend fun startStep(id: String, stepKey: String): JourneyResult<Rehearsal>
    suspend fun skip(id: String, stepKey: String): JourneyResult<JourneyState>
    suspend fun unskip(id: String, stepKey: String): JourneyResult<JourneyState>
    suspend fun end(id: String): JourneyResult<JourneyState>
    suspend fun delete(id: String): JourneyResult<JourneyState>
    /** Makes the learner's link (replacing any earlier one). The answer holds the address, the ONLY time the server sends it. */
    suspend fun createShare(id: String, label: String, include: ShareInclude): JourneyResult<JourneyShareMade>
    /** "Stop sharing". Safe to repeat; answers the state after it. */
    suspend fun revokeShare(id: String): JourneyResult<JourneyState>
}

object JourneyDecoding {
    /**
     * The state, or null when the answer is not one. `enabled`, `available` and `journey` must all be present: a body without a
     * `journey` key is a broken answer (the server never sends one with a failed read), not "no journey". `pro` is read as a real
     * boolean or null; a string or a number there makes the whole answer unreadable rather than guessing free.
     */
    fun state(text: String): JourneyState? = runCatching {
        val root = ContentJson.json.parseToJsonElement(text) as? JsonObject ?: return null
        if (!root.containsKey("enabled") || !root.containsKey("available") || !root.containsKey("journey")) return null
        // Only a real boolean says anything about Pro. A quoted "false", 0 or 1 is not an answer: Pro is UNKNOWN (null), never
        // free, and the state still loads (the web and iOS read it the same way).
        val pro = root["pro"]
        val real = pro is JsonPrimitive && !pro.isString && pro.booleanOrNull != null
        val body = if (real || pro == null) root else JsonObject(root + ("pro" to JsonNull))
        ContentJson.json.decodeFromJsonElement(JourneyState.serializer(), body)
    }.getOrNull()

    /** `{ url, expiresAt }` from `share_create`: both strings, the address not empty. Anything else is null (a failure). */
    fun shareMade(text: String): JourneyShareMade? = runCatching {
        val root = ContentJson.json.parseToJsonElement(text) as? JsonObject ?: return null
        val url = (root["url"] as? JsonPrimitive)?.takeIf { it.isString }?.content?.takeIf { it.isNotEmpty() } ?: return null
        val expiresAt = (root["expiresAt"] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return null
        JourneyShareMade(url, expiresAt)
    }.getOrNull()

    /** `{ rehearsal }` from `start_step`. */
    fun rehearsal(text: String): Rehearsal? = RehearsalDecoding.rehearsal(text)

    fun error(status: Int, text: String): JourneyError {
        val refusal = RehearsalDecoding.refusal(text)
        return JourneyError.of(status, refusal.code, refusal.reason)
    }
}

/** The request bodies, one place each (the web's route reads exactly these). A date is always sent: null is "not sure yet". */
object JourneyBodies {
    fun start(templateId: String, anchorDate: String?): JsonObject = buildJsonObject {
        put("action", "start")
        put("templateId", templateId)
        put("anchorDate", anchorDate)
    }

    fun setDate(id: String, anchorDate: String?): JsonObject = buildJsonObject {
        put("action", "set_date")
        put("id", id)
        put("anchorDate", anchorDate)
    }

    fun step(action: String, id: String, stepKey: String): JsonObject = buildJsonObject {
        put("action", action)
        put("id", id)
        put("stepKey", stepKey)
    }

    fun journey(action: String, id: String): JsonObject = buildJsonObject {
        put("action", action)
        put("id", id)
    }

    fun shareCreate(id: String, label: String, include: ShareInclude): JsonObject = buildJsonObject {
        put("action", "share_create")
        put("id", id)
        put("label", label)
        put("include", buildJsonObject {
            put("stages", include.stages)
            put("phrases", include.phrases)
            put("dates", include.dates)
        })
    }
}

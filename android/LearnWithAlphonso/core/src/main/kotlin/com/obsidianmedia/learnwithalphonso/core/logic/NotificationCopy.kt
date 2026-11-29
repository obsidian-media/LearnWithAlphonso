package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject

/**
 * Resolves a planned notification's copy KEYS into words in EN, FR or ES. The table is notification-copy.json, a
 * byte-for-byte copy of tests/fixtures/notification-copy.json (guarded by src/lib/rehearsal-native-fixtures.test.ts),
 * so all three platforms say the same words. A notification carries a key plus parameters, never a string, and never a
 * learner's own words or a friend's name.
 */
class NotificationCopy private constructor(
    private val keys: Map<String, Map<String, String>>,
    private val kinds: Map<String, Map<String, String>>,
    private val categories: Map<String, Map<String, String>>,
) {
    /** The words for a key with its `{name}` slots filled; English when the language has none; null for an unknown key. */
    fun text(key: String, params: Map<String, String>, language: String): String? {
        val entry = keys[key] ?: return null
        var text = entry[language] ?: entry["en"] ?: return null
        for ((name, value) in params) {
            val words = when (name) {
                "kind" -> word(kinds[value], language) ?: value
                "category" -> word(categories[value], language) ?: value.replace("-", " ")
                else -> value
            }
            text = text.replace("{$name}", words)
        }
        return text
    }

    private fun word(entry: Map<String, String>?, language: String): String? = entry?.let { it[language] ?: it["en"] }

    /** Every title and body key the table holds (for the tests that read the table itself). */
    val allKeys: Set<String> get() = keys.keys

    fun title(p: NotificationPolicy.PlannedNotification, language: String): String? = text(p.titleKey, p.params, language)

    fun body(p: NotificationPolicy.PlannedNotification, language: String): String? = text(p.bodyKey, p.params, language)

    companion object {
        /** The resource the app reads at run time (core/src/main/resources/notification-copy.json). */
        const val RESOURCE = "/notification-copy.json"

        fun parse(json: String): NotificationCopy? {
            val root = runCatching { Json.parseToJsonElement(json).jsonObject }.getOrNull() ?: return null
            val keysObject = root["keys"] as? JsonObject ?: return null

            fun words(element: Any?): Map<String, Map<String, String>> =
                (element as? JsonObject)?.mapValues { (_, entry) ->
                    (entry as? JsonObject)?.mapNotNull { (lang, v) -> (v as? JsonPrimitive)?.takeIf { it.isString }?.let { lang to it.content } }?.toMap() ?: emptyMap()
                } ?: emptyMap()

            return NotificationCopy(words(keysObject), words(root["kinds"]), words(root["weaknessCategories"]))
        }

        /** The table shipped in the core jar; null only if the resource is missing or unreadable. */
        val bundled: NotificationCopy? by lazy {
            NotificationCopy::class.java.getResourceAsStream(RESOURCE)?.use { parse(it.readBytes().toString(Charsets.UTF_8)) }
        }

        /** "fr" or "es" when the language is French or Spanish, else "en". */
        fun language(preferred: String?): String {
            val first = (preferred ?: "en").lowercase()
            return when {
                first.startsWith("fr") -> "fr"
                first.startsWith("es") -> "es"
                else -> "en"
            }
        }
    }
}

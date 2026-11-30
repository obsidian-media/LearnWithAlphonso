package com.obsidianmedia.learnwithalphonso.core.journey

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject

/**
 * The reviewed journey words (core/src/main/resources/journey-copy.json, a byte-for-byte copy of tests/fixtures/journey-copy.json,
 * guarded by src/lib/rehearsal-native-fixtures.test.ts): a flat map of key to sentence with `{name}` slots. English only for now;
 * the screens look a line up by key and never write one of their own.
 */
class JourneyCopy private constructor(private val lines: Map<String, String>) {
    /** The line for a key, or null when the table has none (a screen then shows nothing rather than a key). */
    fun line(key: String): String? = lines[key]

    /** The line with each `{name}` replaced; a slot with no value is left as written, so a missing value is visible in a test. */
    fun fill(key: String, vararg values: Pair<String, String>): String? {
        var text = lines[key] ?: return null
        for ((name, value) in values) text = text.replace("{$name}", value)
        return text
    }

    val keys: Set<String> get() = lines.keys

    companion object {
        const val RESOURCE = "/journey-copy.json"

        fun parse(json: String): JourneyCopy? {
            val root = runCatching { Json.parseToJsonElement(json).jsonObject }.getOrNull() ?: return null
            val lines = root.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.takeIf { it.isString }?.let { k to it.content } }.toMap()
            return lines.takeIf { it.isNotEmpty() }?.let(::JourneyCopy)
        }

        /** The table shipped in the core jar; null only if the resource is missing or unreadable. */
        val bundled: JourneyCopy? by lazy {
            JourneyCopy::class.java.getResourceAsStream(RESOURCE)?.use { parse(it.readBytes().toString(Charsets.UTF_8)) }
        }
    }
}

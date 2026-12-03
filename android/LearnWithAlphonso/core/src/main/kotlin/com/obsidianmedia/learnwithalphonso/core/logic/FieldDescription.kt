package com.obsidianmedia.learnwithalphonso.core.logic

/**
 * What TalkBack reads for a text field. A bare contentDescription on a BasicTextField REPLACES the field's own text, so
 * "Your answer" hid what the learner had typed (audit Android A-13). The name and the typed value are read together.
 */
object FieldDescription {
    fun describe(name: String, value: String): String = if (value.isEmpty()) name else "$name, $value"
}

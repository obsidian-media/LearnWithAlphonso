package com.obsidianmedia.learnwithalphonso.core.logic

/**
 * Which 3D icon a lesson's node wears on the Learn climbing map (Learn tab "Option A"): the lesson's topic, read from its
 * title by keyword, with the books icon when nothing matches. The slugs are the Fluent 3D set bundled in the app's assets
 * (assets/icons3d/<slug>.png) and in the web's public/icons3d. The same table as the iOS Kit's LessonTopicIcon.
 *
 * The curriculum titles are English in every course (the French and Spanish courses teach with English titles), so one
 * English keyword table covers all three. The first rule that matches wins, so the order below is part of the behaviour.
 */
object LessonTopicIcon {
    const val FALLBACK_SLUG = "books"
    /** The unit-reward chest, the check on a done node and the lock on a locked node. */
    const val CHEST_SLUG = "trophy"
    const val DONE_BADGE_SLUG = "check_mark_button"
    const val LOCK_BADGE_SLUG = "locked"

    private class Rule(val slug: String, val keywords: List<String>)

    private val rules: List<Rule> = listOf(
        Rule("waving_hand", listOf("hello", "greeting", "introduc", "about me", "goodbye")),
        Rule("headphone", listOf("listening", "free time", "hobb", "music")),
        Rule("studio_microphone", listOf("speaking", "say it your way", "pronunciation", "presentation", "rhetoric", "persuasion")),
        Rule("hot_beverage", listOf("café", "cafe", "coffee", "morning", "breakfast")),
        Rule("spaghetti", listOf("restaurant", "food", "cooking", "drink", "meal", "dinner", "lunch", "kitchen")),
        Rule("shopping_bags", listOf("shop", "supermarket", "store", "money", "price", "market", "clothes")),
        Rule("briefcase", listOf("work", "job", "occupation", "meeting", "email", "business", "office", "career", "interview", "negotiat", "correspondence")),
        Rule("airplane", listOf("travel", "airport", "transport", "trip", "holiday", "flight")),
        Rule("handshake", listOf("polite", "please", "diplomatic", "request")),
        Rule("compass", listOf("direction", "out & about", "town", "places", "neighborhood", "neighbourhood")),
        Rule("hotel", listOf("house", "home", "hotel", "apartment")),
        Rule("world_map", listOf("weather", "season", "world", "countr", "geography", "nationalit")),
        Rule("stethoscope", listOf("body", "health", "doctor", "medical", "illness")),
        Rule("busts_in_silhouette", listOf("family", "people", "friend", "character")),
        Rule("red_heart", listOf("emotion", "feeling", "love")),
        Rule("file_folder", listOf("legal", "document", "post office", "bank", "report")),
        Rule("bullseye", listOf("plan", "goal", "future", "precision", "target")),
        Rule("high_voltage", listOf("sport", "energy")),
        Rule("speech_balloon", listOf("small talk", "saying", "opinion", "conversation", "idiom", "phrase", "story", "sentences", "expressions", "slang")),
        Rule("sparkles", listOf("describ", "adjective", "opposite", "colo", "shape", "nuance")),
        Rule("star", listOf("evening", "sleep", "night", "routine", "days", "time", "number")),
        Rule(
            "gear",
            listOf(
                "verb", "tense", "past", "present", "modal", "conditional", "comparative", "superlative", "passive", "adverb", "preposition",
                "plural", "question", "article", "pronoun", "nominalis", "cleft", "inversion", "hedging", "collocation", "connector", "linking",
                "cohesion", "contrast", "concession", "register", "academic", "scientific", "technical", "formal", "wish",
            ),
        ),
    )

    /** The icon slug for a lesson title; [FALLBACK_SLUG] when no rule matches. */
    fun slugForTitle(title: String): String {
        val lowered = title.lowercase()
        for (rule in rules) if (rule.keywords.any { lowered.contains(it) }) return rule.slug
        return FALLBACK_SLUG
    }

    /** The asset path of an icon, e.g. "icons3d/hot_beverage.png". */
    fun assetPath(slug: String): String = "icons3d/$slug.png"

    /** Every slug this mapping can return, so a test can prove each exists in the bundled icon set. */
    val allSlugs: Set<String> get() = rules.map { it.slug }.toSet() + setOf(FALLBACK_SLUG, CHEST_SLUG, DONE_BADGE_SLUG, LOCK_BADGE_SLUG)
}

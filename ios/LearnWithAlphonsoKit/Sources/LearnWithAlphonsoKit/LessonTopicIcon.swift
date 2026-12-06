import Foundation

/// Which 3D icon a lesson's node wears on the Learn climbing map (Learn tab "Option A"): the lesson's topic, read from its
/// title by keyword, with the books icon when nothing matches. The slugs are the Fluent 3D set that ships in the app's
/// asset catalog ("Icon3D/<slug>", see Icon3DCatalog) and in the web's public/icons3d.
///
/// The curriculum titles are English in every course (the French and Spanish courses teach with English titles), so one
/// English keyword table covers all three. First rule that matches wins, so the order below is part of the behaviour.
public enum LessonTopicIcon {
    public static let fallbackSlug = "books"
    /// The unit-reward chest, the check on a done node and the lock on a locked node.
    public static let chestSlug = "trophy"
    public static let doneBadgeSlug = "check_mark_button"
    public static let lockBadgeSlug = "locked"

    private static let rules: [(slug: String, keywords: [String])] = [
        ("waving_hand", ["hello", "greeting", "introduc", "about me", "goodbye"]),
        ("headphone", ["listening", "free time", "hobb", "music"]),
        ("studio_microphone", ["speaking", "say it your way", "pronunciation", "presentation", "rhetoric", "persuasion"]),
        ("hot_beverage", ["caf\u{00E9}", "cafe", "coffee", "morning", "breakfast"]),
        ("spaghetti", ["restaurant", "food", "cooking", "drink", "meal", "dinner", "lunch", "kitchen"]),
        ("shopping_bags", ["shop", "supermarket", "store", "money", "price", "market", "clothes"]),
        ("briefcase", ["work", "job", "occupation", "meeting", "email", "business", "office", "career", "interview", "negotiat", "correspondence"]),
        ("airplane", ["travel", "airport", "transport", "trip", "holiday", "flight"]),
        ("handshake", ["polite", "please", "diplomatic", "request"]),
        ("compass", ["direction", "out & about", "town", "places", "neighborhood", "neighbourhood"]),
        ("hotel", ["house", "home", "hotel", "apartment"]),
        ("world_map", ["weather", "season", "world", "countr", "geography", "nationalit"]),
        ("stethoscope", ["body", "health", "doctor", "medical", "illness"]),
        ("busts_in_silhouette", ["family", "people", "friend", "character"]),
        ("red_heart", ["emotion", "feeling", "love"]),
        ("file_folder", ["legal", "document", "post office", "bank", "report"]),
        ("bullseye", ["plan", "goal", "future", "precision", "target"]),
        ("high_voltage", ["sport", "energy"]),
        ("speech_balloon", ["small talk", "saying", "opinion", "conversation", "idiom", "phrase", "story", "sentences", "expressions", "slang"]),
        ("sparkles", ["describ", "adjective", "opposite", "colo", "shape", "nuance"]),
        ("star", ["evening", "sleep", "night", "routine", "days", "time", "number"]),
        ("gear", ["verb", "tense", "past", "present", "modal", "conditional", "comparative", "superlative", "passive", "adverb", "preposition", "plural", "question", "article", "pronoun", "nominalis", "cleft", "inversion", "hedging", "collocation", "connector", "linking", "cohesion", "contrast", "concession", "register", "academic", "scientific", "technical", "formal", "wish"]),
    ]

    /// The icon slug for a lesson title; `fallbackSlug` when no rule matches.
    public static func slug(forTitle title: String) -> String {
        let lowered = title.lowercased()
        for rule in rules where rule.keywords.contains(where: { lowered.contains($0) }) {
            return rule.slug
        }
        return fallbackSlug
    }

    /// The asset-catalog name for a lesson title, e.g. "Icon3D/hot_beverage".
    public static func assetName(forTitle title: String) -> String { "Icon3D/\(slug(forTitle: title))" }

    /// Every slug this mapping can return, so a test can prove each exists in the shared icon set.
    public static var allSlugs: Set<String> {
        Set(rules.map(\.slug)).union([fallbackSlug, chestSlug, doneBadgeSlug, lockBadgeSlug])
    }
}

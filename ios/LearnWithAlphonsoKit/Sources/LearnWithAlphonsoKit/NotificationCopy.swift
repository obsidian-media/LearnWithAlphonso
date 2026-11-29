import Foundation

/// Resolves a planned notification's copy KEYS into words in EN, FR or ES. The table is Resources/notification-copy.json,
/// a byte-for-byte copy of tests/fixtures/notification-copy.json (guarded by src/lib/rehearsal-native-fixtures.test.ts),
/// so all three platforms say the same words. A notification carries a key plus parameters, never a string, and never
/// a learner's own words or a friend's name.
public struct NotificationCopy: Sendable {
    private let keys: [String: [String: String]]
    private let kinds: [String: [String: String]]
    private let categories: [String: [String: String]]

    /// Reads the table's JSON; nil when it is not the expected shape.
    public init?(json: Data) {
        guard let root = try? JSONSerialization.jsonObject(with: json) as? [String: Any],
              let keysObject = root["keys"] as? [String: [String: Any]] else { return nil }
        func words(_ object: Any?) -> [String: [String: String]] {
            guard let table = object as? [String: [String: Any]] else { return [:] }
            return table.mapValues { entry in entry.compactMapValues { $0 as? String } }
        }
        self.keys = words(keysObject)
        self.kinds = words(root["kinds"])
        self.categories = words(root["weaknessCategories"])
    }

    /// The table shipped in the Kit bundle; nil only if the resource is missing or unreadable.
    public static let bundled: NotificationCopy? = {
        guard let url = Bundle.module.url(forResource: "notification-copy", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return NotificationCopy(json: data)
    }()

    /// "fr" or "es" when the first preferred language is French or Spanish, else "en".
    public static func language(preferred: [String]) -> String {
        let first = (preferred.first ?? "en").lowercased()
        if first.hasPrefix("fr") { return "fr" }
        if first.hasPrefix("es") { return "es" }
        return "en"
    }

    /// The words for a key, with `{name}` slots filled from `params` (a `kind` or `category` id is replaced by its word
    /// in the language). Falls back to English; nil when the key is unknown, so nothing empty is ever scheduled.
    public func text(key: String, params: [String: String], language: String) -> String? {
        guard let entry = keys[key], var text = entry[language] ?? entry["en"] else { return nil }
        for (name, value) in params {
            let words: String
            switch name {
            case "kind": words = word(kinds[value], language) ?? value
            case "category": words = word(categories[value], language) ?? value.replacingOccurrences(of: "-", with: " ")
            default: words = value
            }
            text = text.replacingOccurrences(of: "{\(name)}", with: words)
        }
        return text
    }

    private func word(_ entry: [String: String]?, _ language: String) -> String? {
        guard let entry else { return nil }
        return entry[language] ?? entry["en"]
    }

    /// Every title and body key the table holds (for the tests that read the table itself).
    public var allKeys: [String] { Array(keys.keys) }

    public func title(for planned: NotificationPolicy.PlannedNotification, language: String) -> String? {
        text(key: planned.titleKey, params: planned.params, language: language)
    }

    public func body(for planned: NotificationPolicy.PlannedNotification, language: String) -> String? {
        text(key: planned.bodyKey, params: planned.params, language: language)
    }
}

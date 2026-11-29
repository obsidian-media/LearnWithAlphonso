import Foundation
import XCTest
@testable import LearnWithAlphonsoKit

/// Reads the SAME fixtures the TypeScript reference is pinned to (Fixtures/notification-policy-cases.json,
/// notification-copy.json, notification-tap-cases.json: byte-for-byte copies guarded by
/// src/lib/rehearsal-native-fixtures.test.ts). Change the policy in src/lib/notification-policy.ts first.
final class NotificationPolicyTests: XCTestCase {
    // MARK: - Fixture plumbing

    private func fixture(_ name: String) throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private func instant(_ text: String) throws -> Date {
        try XCTUnwrap(ISO8601DateFormatter().date(from: text), text)
    }

    /// The case's input: `defaults` with `override` merged in. `now`, `timeZone` and `permission` replace; `prefs` and
    /// `state` replace field by field.
    private func input(defaults: [String: Any], override: [String: Any]) throws -> NotificationPolicy.PlanInput {
        var merged = defaults
        for (key, value) in override {
            if key == "prefs" || key == "state", let base = merged[key] as? [String: Any], let patch = value as? [String: Any] {
                merged[key] = base.merging(patch) { _, new in new }
            } else {
                merged[key] = value
            }
        }
        let prefs = try XCTUnwrap(merged["prefs"] as? [String: Any])
        let state = try XCTUnwrap(merged["state"] as? [String: Any])
        let rehearsals = (state["rehearsals"] as? [[String: Any]] ?? []).map { r in
            NotificationPolicy.RehearsalState(
                id: r["id"] as? String ?? "", kind: r["kind"] as? String ?? "", eventDate: r["eventDate"] as? String,
                allStagesDone: r["allStagesDone"] as? Bool ?? false, practisedToday: r["practisedToday"] as? Bool ?? false)
        }
        let refill = try (state["heartsRefillAt"] as? String).map { try instant($0) }
        return NotificationPolicy.PlanInput(
            now: try instant(try XCTUnwrap(merged["now"] as? String)),
            timeZone: try XCTUnwrap(merged["timeZone"] as? String),
            prefs: NotificationPrefs(
                streak: prefs["streak"] as? Bool ?? false, practice: prefs["practice"] as? Bool ?? false,
                rehearsal: prefs["rehearsal"] as? Bool ?? false, hearts: prefs["hearts"] as? Bool ?? false,
                recap: prefs["recap"] as? Bool ?? false, friends: prefs["friends"] as? Bool ?? false,
                studyMinute: prefs["study_minute"] as? Int ?? 0),
            permission: try XCTUnwrap(NotificationPolicy.Permission(rawValue: try XCTUnwrap(merged["permission"] as? String))),
            state: NotificationPolicy.PlanState(
                lastActiveDay: state["lastActiveDay"] as? String, streak: state["streak"] as? Int ?? 0,
                freezes: state["freezes"] as? Int ?? 0, hearts: state["hearts"] as? Int ?? 0, heartsRefillAt: refill,
                isPro: state["isPro"] as? Bool ?? false, dueReviewCount: state["dueReviewCount"] as? Int ?? 0,
                weakCategory: state["weakCategory"] as? String, rehearsals: rehearsals, restDay: state["restDay"] as? Int))
    }

    /// A param as the policy reports it: a number is its decimal text.
    private func textParams(_ raw: [String: Any]) -> [String: String] {
        raw.mapValues { value in
            if let s = value as? String { return s }
            if let n = value as? NSNumber { return n.stringValue }
            return "\(value)"
        }
    }

    private func cases() throws -> (defaults: [String: Any], cases: [[String: Any]]) {
        let doc = try fixture("notification-policy-cases")
        return (try XCTUnwrap(doc["defaults"] as? [String: Any]), try XCTUnwrap(doc["cases"] as? [[String: Any]]))
    }

    // MARK: - plan()

    func testEveryPolicyCaseMatchesTheReference() throws {
        let (defaults, list) = try cases()
        XCTAssertGreaterThanOrEqual(list.count, 60)
        for c in list {
            let name = try XCTUnwrap(c["name"] as? String)
            let planned = NotificationPolicy.plan(try input(defaults: defaults, override: c["override"] as? [String: Any] ?? [:]))
            let expected = try XCTUnwrap(c["expected"] as? [[String: Any]])
            XCTAssertEqual(planned.count, expected.count, name)
            for (got, want) in zip(planned, expected) {
                XCTAssertEqual(got.id, want["id"] as? String, name)
                XCTAssertEqual(got.type.rawValue, want["type"] as? String, name)
                XCTAssertEqual(got.fireAt, want["fireAt"] as? String, name)
                XCTAssertEqual(got.titleKey, want["titleKey"] as? String, name)
                XCTAssertEqual(got.bodyKey, want["bodyKey"] as? String, name)
                XCTAssertEqual(got.params, textParams(want["params"] as? [String: Any] ?? [:]), name)
                XCTAssertEqual(got.deepLink, want["deepLink"] as? String, name)
            }
        }
    }

    func testNoHeartsNotificationWhileProIsUnknown() throws {
        let (defaults, list) = try cases()
        var plannedHeartsWhenKnown = false
        for c in list {
            let known = try input(defaults: defaults, override: c["override"] as? [String: Any] ?? [:])
            var state = known.state
            state.isProKnown = false
            let unknown = NotificationPolicy.PlanInput(
                now: known.now, timeZone: known.timeZone, prefs: known.prefs, permission: known.permission, state: state)
            if NotificationPolicy.plan(known).contains(where: { $0.type.rawValue == "hearts" }) { plannedHeartsWhenKnown = true }
            XCTAssertFalse(
                NotificationPolicy.plan(unknown).contains(where: { $0.type.rawValue == "hearts" }), c["name"] as? String ?? "")
        }
        XCTAssertTrue(plannedHeartsWhenKnown, "the fixtures must contain a hearts case, or this proves nothing")
    }

    func testPlanIsAFunctionOfItsInputsOnly() throws {
        let (defaults, list) = try cases()
        for c in list {
            let one = try input(defaults: defaults, override: c["override"] as? [String: Any] ?? [:])
            XCTAssertEqual(NotificationPolicy.plan(one), NotificationPolicy.plan(one), c["name"] as? String ?? "")
        }
    }

    func testEveryPlannedNotificationHonoursTheFourHardRules() throws {
        let (defaults, list) = try cases()
        for c in list {
            let name = c["name"] as? String ?? ""
            let planned = NotificationPolicy.plan(try input(defaults: defaults, override: c["override"] as? [String: Any] ?? [:]))
            var perDay: [String: Int] = [:]
            var studyPerDay: [String: Int] = [:]
            for p in planned {
                XCTAssertTrue(p.id.hasPrefix(NotificationPolicy.idPrefix), name)
                let day = String(p.fireAt.prefix(10))
                perDay[day, default: 0] += 1
                let hour = Int(p.fireAt.dropFirst(11).prefix(2)) ?? 0
                let minute = Int(p.fireAt.dropFirst(14).prefix(2)) ?? 0
                let minuteOfDay = hour * 60 + minute
                XCTAssertFalse(NotificationPolicy.inQuietHours(minuteOfDay), "\(name): \(p.id) at \(p.fireAt) is in quiet hours")
                if p.id.hasPrefix("np-study-") { studyPerDay[day, default: 0] += 1 }
            }
            for (day, count) in perDay { XCTAssertLessThanOrEqual(count, NotificationPolicy.dailyCap, "\(name) \(day)") }
            for (day, count) in studyPerDay { XCTAssertEqual(count, 1, "\(name) \(day)") }
        }
    }

    func testTheConstantsAreTheReferences() {
        XCTAssertEqual(NotificationPolicy.dailyCap, 2)
        XCTAssertEqual(NotificationPolicy.quietStart, 21 * 60 + 30)
        XCTAssertEqual(NotificationPolicy.quietEnd, 8 * 60)
        XCTAssertEqual(NotificationPolicy.defaultStudyMinute, 18 * 60)
        XCTAssertEqual(NotificationPolicy.clampStudyMinute(500 * 3), 21 * 60)
        XCTAssertEqual(NotificationPolicy.clampStudyMinute(0), 8 * 60)
        XCTAssertEqual(NotificationPolicy.practiceMinutes(1), 2)
        XCTAssertEqual(NotificationPolicy.practiceMinutes(5), 3)
        XCTAssertEqual(NotificationPolicy.practiceMinutes(40), 20)
    }

    func testCalendarArithmeticAcrossMonthsAndLeapYears() {
        XCTAssertEqual(NotificationPolicy.addDays("2026-12-31", 1), "2027-01-01")
        XCTAssertEqual(NotificationPolicy.addDays("2028-02-28", 1), "2028-02-29")
        XCTAssertEqual(NotificationPolicy.addDays("2027-03-01", -1), "2027-02-28")
        XCTAssertEqual(NotificationPolicy.daysBetween("2026-12-02", "2026-12-09"), 7)
        XCTAssertEqual(NotificationPolicy.weekday(of: "2026-12-07"), 1)  // a Monday
        XCTAssertEqual(NotificationPolicy.weekday(of: "2026-12-06"), 0)  // a Sunday
    }

    // MARK: - tapDestination()

    func testEveryTapCaseMatchesTheReference() throws {
        let doc = try fixture("notification-tap-cases")
        let list = try XCTUnwrap(doc["cases"] as? [[String: Any]])
        XCTAssertGreaterThanOrEqual(list.count, 20)
        for c in list {
            let name = c["name"] as? String ?? ""
            let data = c["data"] as? [String: Any] ?? [:]
            let build = try XCTUnwrap(NotificationPolicy.Build(rawValue: try XCTUnwrap(c["build"] as? String)), name)
            let got = NotificationPolicy.tapDestination(
                type: data["type"] as? String, kind: data["kind"] as? String, id: data["id"] as? String, build: build)
            XCTAssertEqual(got, c["destination"] as? String, name)
        }
    }

    // MARK: - Copy

    private func copyTable() throws -> NotificationCopy {
        let url = try XCTUnwrap(Bundle.module.url(forResource: "notification-copy", withExtension: "json", subdirectory: "Fixtures"))
        return try XCTUnwrap(NotificationCopy(json: Data(contentsOf: url)))
    }

    func testTheShippedCopyIsTheFixture() throws {
        // The Kit resource the app reads at run time and the test fixture are one file.
        let shipped = try XCTUnwrap(NotificationCopy.bundled)
        let fixtureTable = try copyTable()
        XCTAssertEqual(Set(shipped.allKeys), Set(fixtureTable.allKeys))
        XCTAssertGreaterThanOrEqual(shipped.allKeys.count, 20)
        for key in fixtureTable.allKeys {
            for language in ["en", "fr", "es"] {
                XCTAssertEqual(
                    shipped.text(key: key, params: [:], language: language), fixtureTable.text(key: key, params: [:], language: language), key)
            }
        }
    }

    func testEveryPlannedKeyResolvesInEveryLanguageWithNoSlotLeft() throws {
        let table = try copyTable()
        let (defaults, list) = try cases()
        var resolved = 0
        for c in list {
            for p in NotificationPolicy.plan(try input(defaults: defaults, override: c["override"] as? [String: Any] ?? [:])) {
                for language in ["en", "fr", "es"] {
                    let title = try XCTUnwrap(table.title(for: p, language: language), "\(p.titleKey) \(language)")
                    let body = try XCTUnwrap(table.body(for: p, language: language), "\(p.bodyKey) \(language)")
                    XCTAssertFalse(title.contains("{"), title)
                    XCTAssertFalse(body.contains("{"), body)
                    resolved += 1
                }
            }
        }
        XCTAssertGreaterThan(resolved, 50)
    }

    func testCopyFillsTheKnownSlots() throws {
        let table = try copyTable()
        XCTAssertEqual(
            table.text(key: "rehearsal.body.days", params: ["kind": "interview", "days": "5"], language: "en"),
            "Your interview is in 5 days. Want 5 minutes of practice?")
        XCTAssertEqual(
            table.text(key: "rehearsal.body.days", params: ["kind": "interview", "days": "5"], language: "fr"),
            "Ton entretien est dans 5 jours. Envie de 5 minutes d'entraînement ?")
        XCTAssertEqual(
            table.text(key: "practice.body.weak", params: ["category": "articles"], language: "es"),
            "Hay una práctica rápida lista sobre los artículos.")
        XCTAssertEqual(table.text(key: "streak.title", params: ["streak": "40"], language: "en"), "Your 40-day streak")
        XCTAssertEqual(table.text(key: "friends.nudge.title", params: [:], language: "en"), "A friend is cheering you on")
        XCTAssertNil(table.text(key: "no.such.key", params: [:], language: "en"))
    }

    func testCopyLanguageFollowsThePreferredList() {
        XCTAssertEqual(NotificationCopy.language(preferred: ["fr-FR", "en"]), "fr")
        XCTAssertEqual(NotificationCopy.language(preferred: ["es-MX"]), "es")
        XCTAssertEqual(NotificationCopy.language(preferred: ["de-DE"]), "en")
        XCTAssertEqual(NotificationCopy.language(preferred: []), "en")
    }

    /// The lock-screen rules from the fixture's own `rules`: length, no `!`, no countdown or guilt words, no emoji, no banned params.
    func testCopyObeysItsOwnLockScreenRules() throws {
        let doc = try fixture("notification-copy")
        let rules = try XCTUnwrap(doc["rules"] as? [String: Any])
        let maxTitle = try XCTUnwrap(rules["maxTitleLength"] as? Int)
        let maxBody = try XCTUnwrap(rules["maxBodyLength"] as? Int)
        let forbiddenChars = try XCTUnwrap(rules["forbiddenCharacters"] as? [String])
        let forbiddenWords = try XCTUnwrap(rules["forbiddenWords"] as? [String: [String]])
        let banned = try XCTUnwrap(rules["bannedParams"] as? [String])
        let keys = try XCTUnwrap(doc["keys"] as? [String: [String: Any]])
        XCTAssertFalse(keys.isEmpty)
        for (key, entry) in keys {
            let params = entry["params"] as? [String] ?? []
            for p in params { XCTAssertFalse(banned.contains(p), "\(key) {\(p)}") }
            for language in ["en", "fr", "es"] {
                let text = try XCTUnwrap(entry[language] as? String, "\(key) \(language)")
                XCTAssertLessThanOrEqual(text.count, key.hasSuffix(".title") ? maxTitle : maxBody, "\(key) \(language)")
                for ch in forbiddenChars { XCTAssertFalse(text.contains(ch), "\(key) \(language) has \(ch)") }
                // Whole words only, like the reference's lint: not preceded or followed by a letter.
                for word in forbiddenWords[language] ?? [] {
                    let pattern = "(^|[^\\p{L}])\(NSRegularExpression.escapedPattern(for: word))([^\\p{L}]|$)"
                    let regex = try NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
                    let hit = regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text))
                    XCTAssertNil(hit, "\(key) \(language) says \"\(word)\"")
                }
                for scalar in text.unicodeScalars { XCTAssertFalse(scalar.properties.isEmojiPresentation, "\(key) \(language)") }
            }
        }
    }
}

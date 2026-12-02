import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import XCTest
@testable import LearnWithAlphonsoKit

/// The journey share link on iPhone (Rehearsals v4): the preview is the page (the shared cases), dates start OFF, the
/// label rule, the link is shown once and kept nowhere (not after "Stop sharing", not after the sheet closes, not in any
/// printed form), and a failed call says so without pretending. The model is driven through the real client with a
/// stubbed network, so the requests it makes are read.
@MainActor
final class JourneyShareTests: XCTestCase {
    // MARK: Fixtures

    private func fixtureData(_ name: String) throws -> Data {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
        return try Data(contentsOf: url)
    }

    private func fixtureObject(_ name: String) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: fixtureData(name)) as? [String: Any])
    }

    private func apiBody(_ key: String) throws -> Data {
        let value = try XCTUnwrap(try fixtureObject("journey-api")[key], "journey-api.json has no \(key)")
        return try JSONSerialization.data(withJSONObject: value)
    }

    private func journey(_ key: String) throws -> JourneyOut {
        let state = try XCTUnwrap(JourneyDecoding.state(from: apiBody(key)), "\(key) did not decode")
        return try XCTUnwrap(state.journey, "\(key) has no journey")
    }

    /// The placeholder template the shared cases are written against (src/data/journeys/test-journey.ts): three
    /// rehearsal steps with six phrases each, and one lesson step that is never shown.
    private let testTemplate: JourneyShareTemplate = {
        let phrases = (1...6).map { "Phrase \($0)" }
        return JourneyShareTemplate(
            title: "Test journey",
            steps: [
                .init(key: "testa", title: "Test step A", isRehearsal: true, keyPhrases: phrases),
                .init(key: "testb", title: "Test step B", isRehearsal: true, keyPhrases: phrases),
                .init(key: "testc", title: "Test step C", isRehearsal: false),
                .init(key: "testd", title: "Test step D", isRehearsal: true, keyPhrases: phrases),
            ])
    }()

    private func expectedView(_ e: [String: Any]) throws -> JourneyShareView {
        func stages(_ list: [[String: Any]]) -> [JourneyShareView.StepBar] {
            list.map {
                JourneyShareView.StepBar(
                    title: $0["title"] as? String ?? "", stagesDone: $0["stagesDone"] as? Int ?? -1,
                    stagesTotal: $0["stagesTotal"] as? Int ?? -1)
            }
        }
        let total = (e["total"] as? [String: Any]).map {
            JourneyShareView.Total(
                stagesDone: $0["stagesDone"] as? Int ?? -1, stepsTouched: $0["stepsTouched"] as? Int ?? -1,
                stepsTotal: $0["stepsTotal"] as? Int ?? -1)
        }
        return JourneyShareView(
            title: try XCTUnwrap(e["title"] as? String), label: try XCTUnwrap(e["label"] as? String),
            date: e["date"] as? String, steps: (e["steps"] as? [[String: Any]]).map(stages), total: total,
            phrases: e["phrases"] as? [String] ?? [])
    }

    // MARK: The preview is what the page shows (the shared cases)

    func testBuilderMatchesEverySharedCase() throws {
        let fixture = try fixtureObject("journey-share-cases")
        XCTAssertEqual(fixture["template"] as? String, "test-journey")
        let list = try XCTUnwrap(fixture["cases"] as? [[String: Any]])
        XCTAssertGreaterThanOrEqual(list.count, 10, "the cases were not read")
        for item in list {
            let name = item["name"] as? String ?? "?"
            let row = JourneyShareRow(json: try XCTUnwrap(item["row"] as? [String: Any]))
            let expected = try expectedView(try XCTUnwrap(item["expected"] as? [String: Any]))
            XCTAssertEqual(JourneyShareViewBuilder.build(row, template: testTemplate), expected, name)
        }
    }

    func testNeverIncludedRowViewEqualsTheCleanRowView() throws {
        let fixture = try fixtureObject("journey-share-cases")
        let list = try XCTUnwrap(fixture["cases"] as? [[String: Any]])
        let dirty = try XCTUnwrap(list.first { ($0["name"] as? String ?? "").hasPrefix("never included") })
        var row = try XCTUnwrap(dirty["row"] as? [String: Any])
        let withWords = JourneyShareViewBuilder.build(JourneyShareRow(json: row), template: testTemplate)
        for key in ["said", "corrections", "email", "durationMs", "streak", "outcome"] { row.removeValue(forKey: key) }
        var steps = try XCTUnwrap(row["steps"] as? [[String: Any]])
        for index in steps.indices {
            for key in ["said", "corrections", "durationMs", "outcome"] { steps[index].removeValue(forKey: key) }
        }
        row["steps"] = steps
        let clean = JourneyShareViewBuilder.build(JourneyShareRow(json: row), template: testTemplate)
        XCTAssertEqual(withWords, clean)
        let printed = String(describing: withWords)
        for word in ["50k", "secret", "learner@example.com", "91000", "hard"] {
            XCTAssertFalse(printed.contains(word), "\(word) reached the view")
        }
    }

    func testPhrasesAreFiveAtMostInPlanOrderFromStartedStepsAndNeverMeanings() {
        let distinct = JourneyShareTemplate(
            title: "T",
            steps: ["a", "b", "d"].map { key in
                JourneyShareTemplate.Step(
                    key: "test\(key)", title: key, isRehearsal: true, keyPhrases: (0..<6).map { "\(key)-p\($0)" })
            })
        func phrases(_ steps: [JourneyShareRow.Step], include: Bool = true) -> [String] {
            JourneyShareViewBuilder.build(
                JourneyShareRow(label: "Sam", anchorDate: nil, includeStages: true, includePhrases: include, steps: steps),
                template: distinct).phrases
        }
        XCTAssertEqual(
            phrases([.init(key: "testb", stagesDone: 0, started: true), .init(key: "testd", stagesDone: 0, started: true)]),
            ["b-p0", "b-p1", "b-p2", "b-p3", "b-p4"])
        XCTAssertEqual(phrases([]), [], "an untouched step contributes nothing")
        XCTAssertEqual(
            phrases([.init(key: "testd", stagesDone: 1, started: false)]), ["d-p0", "d-p1", "d-p2", "d-p3", "d-p4"],
            "a step with a stage done counts as started")
        XCTAssertEqual(phrases([.init(key: "testa", stagesDone: 3, started: true)], include: false), [])
    }

    // MARK: Dates start OFF

    func testDatesAreOffByDefault() throws {
        XCTAssertEqual(JourneyShareInclude.initial, JourneyShareInclude(stages: true, phrases: true, dates: false))
        let dated = try journey("active_dated")
        XCTAssertEqual(dated.anchorDate, "2026-12-20")
        let model = makeModel(journey: dated, wire: ShareWire())
        XCTAssertFalse(model.include.dates, "a new link starts with dates off")
        XCTAssertTrue(model.include.stages)
        XCTAssertTrue(model.include.phrases)
        XCTAssertNil(model.preview(for: dated).date, "the preview shows no date until the switch is on")
        model.include.dates = true
        XCTAssertEqual(model.preview(for: dated).date, "2026-12-20")
    }

    func testAFreshSheetSendsDatesOffUntilTheLearnerTurnsThemOn() async throws {
        let wire = ShareWire()
        wire.answer = { _ in (Data(madeJSON.utf8), 200) }
        let dated = try journey("active_dated")
        let model = makeModel(journey: dated, wire: wire)
        await model.create()
        var include = try XCTUnwrap(try body(wire.shareRequests.first)["include"] as? [String: Any])
        XCTAssertEqual(include["dates"] as? Bool, false)
        model.include.dates = true
        await model.create()
        include = try XCTUnwrap(try body(wire.shareRequests.last)["include"] as? [String: Any])
        XCTAssertEqual(include["dates"] as? Bool, true)
    }

    func testAnExistingLinkBringsItsLabelAndSwitchesBack() throws {
        let existing = try journey("share_active")
        let model = makeModel(journey: existing, wire: ShareWire())
        XCTAssertEqual(model.label, "Mum")
        XCTAssertEqual(model.include, JourneyShareInclude(stages: true, phrases: true, dates: false))
        XCTAssertNil(model.made, "the address is never known after a relaunch")
        XCTAssertTrue(model.hasLink(in: existing))
        XCTAssertEqual(model.lapse(in: existing), "2026-12-30T10:00:00Z")
    }

    // MARK: The preview over a real journey

    func testPreviewOverTheJourneyShowsStepsTotalsAndTheLabel() throws {
        let dated = try journey("active_dated")
        let model = makeModel(journey: dated, wire: ShareWire())
        var view = model.preview(for: dated)
        XCTAssertEqual(view.title, dated.title)
        XCTAssertEqual(view.label, "A learner")
        XCTAssertEqual(view.steps?.map(\.title), [
            "Find a place to live", "Open a bank account", "Visit a service counter", "Book a clinic appointment",
            "First day at work",
        ])
        XCTAssertEqual(view.steps?.map(\.stagesDone), [3, 3, 1, 0, 0], "the lesson step is not shown")
        model.label = "Sam"
        XCTAssertEqual(model.preview(for: dated).label, "Sam")
        model.label = "<b>"
        XCTAssertEqual(model.preview(for: dated).label, "A learner", "a refused label is not previewed")
        model.include.stages = false
        view = model.preview(for: dated)
        XCTAssertNil(view.steps)
        XCTAssertEqual(view.total, JourneyShareView.Total(stagesDone: 7, stepsTouched: 3, stepsTotal: 5))
    }

    func testPreviewListsTheServersSharePhrasesExactly() throws {
        let fixture = try fixtureObject("journey-api")
        for name in ["active_dated", "lapsed_step3_started", "complete", "share_active", "not_sure_yet"] {
            let raw = try XCTUnwrap(((fixture[name] as? [String: Any])?["journey"] as? [String: Any])?["sharePhrases"] as? [String], name)
            let state = try journey(name)
            XCTAssertEqual(state.sharePhrases, raw, "\(name): the field decodes as sent")
            let model = makeModel(journey: state, wire: ShareWire())
            XCTAssertEqual(model.preview(for: state).phrases, raw, "\(name): the preview lists what the server chose")
            model.include.phrases = false
            XCTAssertEqual(model.preview(for: state).phrases, [], "\(name): phrases off lists none")
        }
        let dated = try journey("active_dated")
        XCTAssertEqual(dated.sharePhrases.count, 5, "five at most, in plan order")
        XCTAssertEqual(try journey("share_active").sharePhrases, [], "nothing started, nothing to list")
    }

    func testTheTemplateReadFromAJourneyHasItsRehearsalStepsAndNoLessons() throws {
        let dated = try journey("active_dated")
        let template = JourneyShareTemplate(journey: dated)
        XCTAssertEqual(template.title, dated.title)
        XCTAssertEqual(template.steps.map(\.key), dated.steps.map(\.key))
        XCTAssertEqual(template.steps.filter(\.isRehearsal).count, 5)
        XCTAssertFalse(try XCTUnwrap(template.steps.first { $0.key == "chat" }).isRehearsal, "the lesson step is never shown")
        // The page and the preview agree on the bars and the total for this journey.
        let model = makeModel(journey: dated, wire: ShareWire())
        let row = JourneyShareRow(
            label: "", anchorDate: nil, includeStages: true, includePhrases: false,
            steps: dated.steps.filter { $0.kind == "rehearsal" }.map {
                JourneyShareRow.Step(
                    key: $0.key, stagesDone: $0.stagesDone,
                    started: $0.rehearsalId != nil || $0.stagesDone > 0 || $0.status == .done)
            })
        XCTAssertEqual(JourneyShareViewBuilder.build(row, template: template).steps, model.preview(for: dated).steps)
    }

    func testAJourneyFromAnOlderServerHasNoSharePhrases() throws {
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: apiBody("active_dated")) as? [String: Any])
        var journey = try XCTUnwrap(object["journey"] as? [String: Any])
        journey.removeValue(forKey: "sharePhrases")
        object["journey"] = journey
        let state = try XCTUnwrap(JourneyDecoding.state(from: JSONSerialization.data(withJSONObject: object)))
        XCTAssertEqual(state.journey?.sharePhrases, [])
    }

    // MARK: The label rule

    func testLabelRuleOverTheSharedCases() throws {
        let fixture = try fixtureObject("journey-share-cases")
        let labels = try XCTUnwrap(fixture["labels"] as? [String: Any])
        let valid = try XCTUnwrap(labels["valid"] as? [String])
        let invalid = try XCTUnwrap(labels["invalid"] as? [String])
        XCTAssertFalse(valid.isEmpty)
        XCTAssertFalse(invalid.isEmpty)
        for label in valid {
            XCTAssertEqual(
                JourneyShareLabel.check(label), .valid(label.trimmingCharacters(in: .whitespacesAndNewlines)), "\(label)")
        }
        for label in invalid { XCTAssertEqual(JourneyShareLabel.check(label), .invalid, "\(label)") }
        let counts = try XCTUnwrap(fixture["labelCounts"] as? [String: String])
        XCTAssertEqual(counts["24"]?.count, 24)
        XCTAssertNotEqual(JourneyShareLabel.check(try XCTUnwrap(counts["24"])), .invalid)
        XCTAssertEqual(JourneyShareLabel.check(try XCTUnwrap(counts["25"])), .invalid)
    }

    func testTrimMatchesJavaScript() {
        XCTAssertEqual(JourneyShareLabel.check("\u{FEFF}Sam\u{FEFF}"), .valid("Sam"), "a byte-order mark is trimmed, as on the web")
        XCTAssertEqual(JourneyShareLabel.check("\u{A0}Sam\u{2028}"), .valid("Sam"))
        XCTAssertEqual(JourneyShareLabel.check("\u{FEFF}"), .valid(""))
        XCTAssertEqual(JourneyShareLabel.check("\u{85}Sam"), .invalid, "U+0085 is not trimmed on the web, so it is refused")
    }

    func testLabelCountsCharactersTrimsAndTreatsBlankAsEmpty() {
        XCTAssertNotEqual(JourneyShareLabel.check(String(repeating: "\u{00E9}", count: 24)), .invalid)
        XCTAssertEqual(JourneyShareLabel.check(String(repeating: "\u{00E9}", count: 25)), .invalid)
        XCTAssertEqual(JourneyShareLabel.check("   "), .valid(""))
        XCTAssertEqual(JourneyShareLabel.check("  Sam "), .valid("Sam"))
        XCTAssertEqual(JourneyShareLabel.check("O\u{2019}Neil"), .valid("O\u{2019}Neil"))
        XCTAssertEqual(JourneyShareLabel.check("<"), .invalid)
    }

    func testARefusedLabelSendsNothing() async throws {
        let wire = ShareWire()
        wire.answer = { _ in (Data(madeJSON.utf8), 200) }
        let dated = try journey("active_dated")
        let model = makeModel(journey: dated, wire: wire)
        model.label = "<b>x</b>"
        XCTAssertFalse(model.labelIsValid)
        XCTAssertFalse(model.canCreate())
        await model.create()
        XCTAssertEqual(wire.shareRequests.count, 0)
        XCTAssertNil(model.made)
    }

    // MARK: Creating, shown once, kept nowhere

    func testCreateSendsTheChoicesShowsTheLinkOnceAndReadsTheJourneyAgain() async throws {
        let wire = ShareWire()
        wire.answer = { _ in (Data(madeJSON.utf8), 200) }
        var refreshed = 0
        let dated = try journey("active_dated")
        let model = makeModel(journey: dated, wire: wire, refresh: { refreshed += 1 })
        model.label = " Sam "
        await model.create()
        let sent = try body(wire.shareRequests.first)
        XCTAssertEqual(sent["action"] as? String, "share_create")
        XCTAssertEqual(sent["id"] as? String, dated.id)
        XCTAssertEqual(sent["label"] as? String, "Sam", "the trimmed label is sent")
        XCTAssertEqual(sent["include"] as? [String: Bool], ["stages": true, "phrases": true, "dates": false])
        XCTAssertEqual(model.made?.url, tokenURL)
        XCTAssertEqual(model.addressToCopy(), tokenURL)
        XCTAssertEqual(refreshed, 1)
        XCTAssertNil(model.error)
        XCTAssertFalse(model.busy)
        XCTAssertEqual(wire.shareRequests.first?.cachePolicy, .reloadIgnoringLocalCacheData, "the answer is not cached")
    }

    func testTheLinkIsGoneAfterStopSharing() async throws {
        let wire = ShareWire()
        let stateAfter = try apiBody("active_dated")
        wire.answer = { request in
            let action = (try? shareRequestBody(request))?["action"] as? String
            if action == "share_revoke" { return (stateAfter, 200) }
            return (Data(madeJSON.utf8), 200)
        }
        let dated = try journey("active_dated")
        let model = makeModel(journey: dated, wire: wire)
        await model.create()
        XCTAssertNotNil(model.made)
        model.didCopy()
        await model.stop()
        XCTAssertNil(model.made, "Stop sharing forgets the address as well")
        XCTAssertNil(model.addressToCopy())
        XCTAssertFalse(model.copied)
        let revoke = try XCTUnwrap(wire.shareRequests.last)
        XCTAssertEqual(try body(revoke)["action"] as? String, "share_revoke")
    }

    func testASheetThatOpensAgainCanMakeALinkAgain() async throws {
        let wire = ShareWire()
        wire.answer = { _ in (Data(madeJSON.utf8), 200) }
        let model = makeModel(journey: try journey("active_dated"), wire: wire)
        model.close()
        await model.create()
        XCTAssertNil(model.made, "closed: nothing is made")
        model.open()
        await model.create()
        XCTAssertEqual(model.made?.url, tokenURL, "open again: it works")
        model.close()
        XCTAssertNil(model.made, "and closing clears it again")
    }

    func testTheLinkIsGoneAfterTheSheetCloses() async throws {
        let wire = ShareWire()
        wire.answer = { _ in (Data(madeJSON.utf8), 200) }
        let model = makeModel(journey: try journey("active_dated"), wire: wire)
        await model.create()
        model.didCopy()
        XCTAssertNotNil(model.made)
        model.close()
        XCTAssertNil(model.made, "the address does not outlive the sheet")
        XCTAssertNil(model.addressToCopy())
        XCTAssertFalse(model.copied)
        // A closed sheet is finished: it cannot make another link nobody will see.
        let before = wire.shareRequests.count
        await model.create()
        XCTAssertEqual(wire.shareRequests.count, before)
        XCTAssertNil(model.made)
    }

    func testALinkThatArrivesAfterTheSheetClosedIsDropped() async throws {
        let wire = ShareWire()
        let holder = ModelHolder()
        wire.answer = { _ in (Data(madeJSON.utf8), 200) }
        wire.beforeAnswer = { await MainActor.run { holder.model?.close() } }
        let model = makeModel(journey: try journey("active_dated"), wire: wire)
        holder.model = model
        await model.create()
        XCTAssertEqual(wire.shareRequests.count, 1, "the request was already on its way")
        XCTAssertNil(model.made, "an answer for a sheet that is gone is not kept")
        XCTAssertFalse(model.busy)
    }

    func testTheLinkNeverPrintsOrDumpsItsAddress() {
        let made = JourneyShareMade(url: tokenURL, expiresAt: "2026-12-31T12:00:00.000Z")
        var dumped = ""
        dump(made, to: &dumped)
        var wrapped = ""
        dump([made], to: &wrapped)
        for text in [
            String(describing: made), String(reflecting: made), "\(made)", dumped, wrapped,
            String(describing: Optional(made)),
        ] {
            XCTAssertFalse(text.contains(tokenValue), "the address leaked into: \(text)")
        }
        XCTAssertTrue(String(describing: made).contains("2026-12-31"), "the lapse is not a secret")
    }

    // MARK: Failures say so

    func testAFailedCreateShowsTheWordsAndNoLink() async throws {
        let cases: [(Int, String?, String)] = [
            (400, "invalid_label", JourneyText.text(.errorInvalidLabel)),
            (400, "blocked_text", JourneyText.text(.errorBlockedText)),
            (503, "retry", JourneyText.text(.errorRetry)),
            (401, nil, JourneyText.signIn),
            (500, nil, JourneyText.text(.errorRetry)),
        ]
        for (status, code, words) in cases {
            let wire = ShareWire()
            wire.answer = { _ in (Data("{\"error\":\"\(code ?? "x")\"}".utf8), status) }
            var refreshed = 0
            let model = makeModel(journey: try journey("active_dated"), wire: wire, refresh: { refreshed += 1 })
            model.label = "Sam"
            await model.create()
            XCTAssertNil(model.made, "\(status) \(code ?? "")")
            XCTAssertEqual(model.error, words, "\(status) \(code ?? "")")
            XCTAssertFalse(words.isEmpty)
            // A refusal changed nothing; a bare 500 is an unknown outcome (the link may have been made), so it is re-read.
            XCTAssertEqual(refreshed, status == 500 ? 1 : 0, "\(status) re-read only when the outcome is unknown")
            XCTAssertFalse(model.busy)
        }
    }

    func testAnAnswerWithoutAnAddressIsAFailureNotALink() async throws {
        for text in ["{}", "{\"url\":\"\",\"expiresAt\":\"x\"}", "{\"url\":\"https://x.test/j/a\"}", "not json"] {
            let wire = ShareWire()
            wire.answer = { _ in (Data(text.utf8), 200) }
            let model = makeModel(journey: try journey("active_dated"), wire: wire)
            await model.create()
            XCTAssertNil(model.made, text)
            XCTAssertEqual(model.error, JourneyText.text(.errorRetry), text)
        }
    }

    func testAFailedStopDoesNotPretendTheLinkIsGone() async throws {
        let wire = ShareWire()
        wire.answer = { request in
            let action = (try? shareRequestBody(request))?["action"] as? String
            if action == "share_revoke" { return (Data("{\"error\":\"retry\"}".utf8), 503) }
            return (Data(madeJSON.utf8), 200)
        }
        let model = makeModel(journey: try journey("active_dated"), wire: wire)
        await model.create()
        await model.stop()
        XCTAssertNotNil(model.made, "the server did not say it stopped")
        XCTAssertEqual(model.error, JourneyText.text(.errorRetry))
    }

    func testNothingRunsWhileJourneysAreOff() async throws {
        let wire = ShareWire()
        wire.answer = { _ in (Data(madeJSON.utf8), 200) }
        let model = makeModel(journey: try journey("active_dated"), wire: wire, isOn: false)
        await model.create()
        XCTAssertEqual(wire.shareRequests.count, 0)
        XCTAssertNil(model.made)
    }

    func testErrorCodesMapToTheirWords() {
        XCTAssertEqual(JourneyError.from(status: 400, code: "invalid_label", reason: nil), .invalidLabel)
        XCTAssertEqual(JourneyError.from(status: 400, code: "blocked_text", reason: nil), .blockedText)
        XCTAssertEqual(JourneyError.from(status: 400, code: "invalid_date", reason: nil), .invalidDate)
        XCTAssertEqual(JourneyError.from(status: 400, code: "other", reason: nil), .invalid)
        XCTAssertEqual(JourneyText.error(.invalidLabel), JourneyText.text(.errorInvalidLabel))
        XCTAssertEqual(JourneyText.error(.blockedText), JourneyText.text(.errorBlockedText))
    }

    // MARK: Words and dates

    func testTheSheetWordsAreInTheSharedTable() throws {
        let table = try XCTUnwrap(JourneyCopy.bundled).table
        XCTAssertEqual(table["share_default_label"], JourneyShareRules.defaultLabel)
        XCTAssertEqual(JourneyText.text(.shareCreate), "Create link")
        XCTAssertEqual(JourneyText.text(.shareOnce), "Copy the link now. For your safety it is shown only once.")
        for key in JourneyKey.allCases { XCTAssertFalse(JourneyText.text(key).isEmpty, key.rawValue) }
    }

    func testDatesReadAsADay() {
        XCTAssertEqual(JourneyShareDates.day("2027-03-01"), "1 March 2027")
        XCTAssertNil(JourneyShareDates.day("2027-02-30"))
        XCTAssertEqual(
            JourneyShareDates.lapse("2026-12-30T10:00:00Z", timeZone: TimeZone(identifier: "UTC")!), "30 December 2026")
        XCTAssertEqual(
            JourneyShareDates.lapse("2026-12-31T12:00:00.000Z", timeZone: TimeZone(identifier: "UTC")!), "31 December 2026")
        XCTAssertNil(JourneyShareDates.lapse("soon"))
    }

    func testTheRequestsAreTheServersShape() {
        let create = JourneyRequests.shareCreate(
            id: "j1", label: "Sam", include: JourneyShareInclude(stages: false, phrases: true, dates: true))
        XCTAssertEqual(create["action"] as? String, "share_create")
        XCTAssertEqual(create["id"] as? String, "j1")
        XCTAssertEqual(create["label"] as? String, "Sam")
        XCTAssertEqual(create["include"] as? [String: Bool], ["stages": false, "phrases": true, "dates": true])
        XCTAssertEqual(JourneyRequests.shareRevoke(id: "j1")["action"] as? String, "share_revoke")
    }

    func testTheButtonsAreFreeBeforeTheRefreshStartsSoASlowRefreshCannotHoldThemDown() async throws {
        let wire = ShareWire()
        let stateAfter = try apiBody("active_dated")
        wire.answer = { request in
            let action = (try? shareRequestBody(request))?["action"] as? String
            if action == "share_revoke" { return (stateAfter, 200) }
            return (Data(madeJSON.utf8), 200)
        }
        var busyDuringRefresh: [Bool] = []
        var modelRef: JourneyShareModel?
        let model = makeModel(journey: try journey("active_dated"), wire: wire, refresh: {
            busyDuringRefresh.append(modelRef?.busy ?? true)
        })
        modelRef = model
        await model.create()
        await model.stop()
        XCTAssertEqual(busyDuringRefresh, [false, false], "each refresh began with the buttons already free")
    }

    func testAStaleRefreshAfterAConfirmedStopNeverOffersStopAgain() async throws {
        let wire = ShareWire()
        let stateAfter = try apiBody("active_dated")
        wire.answer = { _ in (stateAfter, 200) }
        let withLink = try journey("share_active")
        let model = makeModel(journey: withLink, wire: wire)
        XCTAssertTrue(model.hasLink(in: withLink))
        await model.stop()
        XCTAssertFalse(model.hasLink(in: withLink), "the same old link described again by a stale read is still stopped")
        XCTAssertNil(model.lapse(in: withLink))
        XCTAssertNil(model.knownShare(in: withLink))
    }

    func testACreateThatNeverAnswersEndsInTheErrorWordsAndRefreshes() async throws {
        let wire = ShareWire()
        wire.beforeAnswer = { try? await Task.sleep(nanoseconds: 60_000_000_000) } // never, within the wait
        var refreshed = 0
        let model = makeModel(journey: try journey("active_dated"), wire: wire, waitSeconds: 0.2, refresh: { refreshed += 1 })
        await model.create()
        XCTAssertFalse(model.busy, "the buttons are free after the wait ran out")
        XCTAssertEqual(model.error, JourneyText.error(.failed))
        XCTAssertNil(model.made, "no address is shown for a call reported as failed")
        XCTAssertEqual(refreshed, 1, "the journey is re-read: the server may have made the link")
    }

    func testAServerRefusalDoesNotRefresh() async throws {
        let wire = ShareWire()
        wire.answer = { _ in (Data(), 503) }
        var refreshed = 0
        let model = makeModel(journey: try journey("active_dated"), wire: wire, refresh: { refreshed += 1 })
        await model.create() // a 503 is the server saying no: nothing changed, nothing to re-read
        XCTAssertEqual(refreshed, 0)
    }

    // MARK: Helpers

    private func body(_ request: URLRequest?) throws -> [String: Any] { try shareRequestBody(request) }

    private func makeModel(
        journey: JourneyOut, wire: ShareWire, isOn: Bool = true, waitSeconds: Double = JourneyShareModel.waitSeconds,
        refresh: @escaping @MainActor () -> Void = {}
    ) -> JourneyShareModel {
        let client = JourneyClient(baseURL: URL(string: "https://example.test")!, accessToken: { "t" }, requester: { try await wire.respond($0) })
        return JourneyShareModel(
            journeyID: journey.id, existing: journey.share, clientProvider: { client }, isOn: { isOn },
            refresh: { refresh() }, waitSeconds: waitSeconds)
    }
}

/// A made-up address with the shape of a real one (43 URL-safe characters). Not a real link.
private let tokenValue = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-aBcDe"
private let tokenURL = "https://learnwithalphonso.com/j/\(tokenValue)"
private let madeJSON = "{\"url\":\"\(tokenURL)\",\"expiresAt\":\"2026-12-31T12:00:00.000Z\"}"

private func shareRequestBody(_ request: URLRequest?) throws -> [String: Any] {
    let data = try XCTUnwrap(request?.httpBody)
    return try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
}

/// Holds the model a stub answer needs to reach back to.
private final class ModelHolder: @unchecked Sendable {
    @MainActor var model: JourneyShareModel?
}

/// A stub network: records every request and answers with `answer`.
private final class ShareWire: @unchecked Sendable {
    private let lock = NSLock()
    private var log: [URLRequest] = []
    var answer: @Sendable (URLRequest) -> (Data, Int) = { _ in (Data(), 500) }
    var beforeAnswer: (@Sendable () async -> Void)?

    var shareRequests: [URLRequest] {
        lock.lock(); defer { lock.unlock() }
        return log.filter { $0.url?.path == "/api/journey" && $0.httpMethod == "POST" }
    }

    func respond(_ request: URLRequest) async throws -> (Data, URLResponse) {
        lock.lock(); log.append(request); lock.unlock()
        if let beforeAnswer { await beforeAnswer() }
        let (data, status) = answer(request)
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
        return (data, response)
    }
}

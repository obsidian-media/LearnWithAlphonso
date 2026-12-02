import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
#if canImport(Combine)
import Combine
#endif

// The journey share link on iPhone (Rehearsals v4, "share a summary by link"). A port of the web's share sheet:
// src/lib/journey-share.ts (the view builder and the label rule), src/lib/journey-share-preview.ts (the preview) and
// src/components/journey/ShareSheet.tsx (the sheet's behaviour), against the shared cases in
// tests/fixtures/journey-share-cases.json (a byte-for-byte copy sits in this package's test Fixtures).
//
// The privacy promises this file exists to keep:
//  - The link is shown ONCE. The only place it ever exists is `JourneyShareModel.made`, which lives while the sheet is open
//    and is cleared by `close()` and by "Stop sharing". It is never written to disk (no UserDefaults, no Keychain), never
//    logged, never put in an analytics event, an error, a crash report or a `print` (the value redacts itself), and it
//    reaches the pasteboard only when the learner taps Copy.
//  - What the preview shows is what the public page shows: the SAME pure function (`JourneyShareViewBuilder.build`) runs
//    over the counts and flags the screen already holds. Dates start OFF; at most five phrases; an optional label.
//  - Nothing the learner said is anywhere in here: the builder copies fields by name from counts and flags.

// MARK: - Rules

public enum JourneyShareRules {
    public static let phraseMax = 5
    public static let labelMax = 24
    /// What a link with no label says ("A learner is working on: ..."). The same words as journey-copy.json's `share_default_label`.
    public static let defaultLabel = "A learner"

    /// JavaScript's `String.prototype.trim` (what the web label rule uses): spaces, tabs, line breaks and the byte-order
    /// mark U+FEFF, but not U+0085.
    private static let jsWhitespace: CharacterSet = {
        var set = CharacterSet.whitespaces  // Unicode Zs and the tab
        set.insert(charactersIn: "\u{0A}\u{0B}\u{0C}\u{0D}\u{2028}\u{2029}\u{FEFF}")
        set.remove(charactersIn: "\u{85}")
        return set
    }()

    public static func jsTrim(_ text: String) -> String { text.trimmingCharacters(in: jsWhitespace) }
}

/// What the learner chooses to include. Stages and phrases start on; dates start OFF.
public struct JourneyShareInclude: Equatable, Sendable {
    public var stages: Bool
    public var phrases: Bool
    public var dates: Bool

    public init(stages: Bool, phrases: Bool, dates: Bool) {
        self.stages = stages
        self.phrases = phrases
        self.dates = dates
    }

    /// A new link: stages on, phrases on, dates OFF.
    public static let initial = JourneyShareInclude(stages: true, phrases: true, dates: false)

    public init(_ existing: JourneyShare.Include) {
        self.init(stages: existing.stages, phrases: existing.phrases, dates: existing.dates)
    }
}

/// The label a learner may give a link: empty (shown as "A learner") or 1 to 24 characters of letters, numbers, spaces,
/// hyphen and apostrophe, starting with a letter or number. Nothing that could be markup passes. (The blocked-term check
/// is a separate, server-side step: `blocked_text`.) Mirrors `validShareLabel`.
public enum JourneyShareLabel {
    public enum Check: Equatable, Sendable {
        case valid(String)
        case invalid
    }

    public static func check(_ raw: String) -> Check {
        let value = JourneyShareRules.jsTrim(raw)
        // Characters (code points), not UTF-16 units: the same count the web makes.
        let scalars = Array(value.unicodeScalars)
        if scalars.count > JourneyShareRules.labelMax { return .invalid }
        if scalars.isEmpty { return .valid(value) }
        guard isLetterOrNumber(scalars[0]) else { return .invalid }
        for scalar in scalars.dropFirst() {
            if isLetterOrNumber(scalar) || scalar == " " || scalar == "'" || scalar == "\u{2019}" || scalar == "-" { continue }
            return .invalid
        }
        return .valid(value)
    }

    /// `\p{L}` or `\p{N}`.
    private static func isLetterOrNumber(_ scalar: Unicode.Scalar) -> Bool {
        switch scalar.properties.generalCategory {
        case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter,
             .decimalNumber, .letterNumber, .otherNumber:
            return true
        default:
            return false
        }
    }
}

// MARK: - The view the public page shows

/// What `read_journey_share` returns, reduced to counts and flags. Extra keys in a source object are ignored: every field
/// is read by name, so a row that carries anything else (a word the learner said, an email, a duration) cannot reach the
/// view.
public struct JourneyShareRow: Equatable, Sendable {
    public struct Step: Equatable, Sendable {
        public let key: String
        public let stagesDone: Int
        public let started: Bool

        public init(key: String, stagesDone: Int, started: Bool) {
            self.key = key
            self.stagesDone = stagesDone
            self.started = started
        }
    }

    public let label: String?
    public let anchorDate: String?
    public let includeStages: Bool
    public let includePhrases: Bool
    public let steps: [Step]

    public init(label: String?, anchorDate: String?, includeStages: Bool, includePhrases: Bool, steps: [Step]) {
        self.label = label
        self.anchorDate = anchorDate
        self.includeStages = includeStages
        self.includePhrases = includePhrases
        self.steps = steps
    }

    /// Reads a loosely typed row (the shared fixture's, or the server's) the way the web reads a `ShareRow`: a field of
    /// the wrong type is "not set", never an error and never a guess.
    public init(json row: [String: Any]) {
        label = row["label"] as? String
        anchorDate = row["anchor_date"] as? String
        includeStages = (row["include_stages"] as? Bool) == true
        includePhrases = (row["include_phrases"] as? Bool) == true
        var steps: [Step] = []
        if let list = row["steps"] as? [Any] {
            for case let item as [String: Any] in list {
                guard let key = item["key"] as? String else { continue }
                // A number, cut to a whole and kept in a small range before it becomes an Int (the builder clamps to 0...3).
                let number = (item["stages_done"] as? NSNumber)?.doubleValue
                let stages = number.map { $0.isFinite ? Int(max(-1000, min(1000, $0.rounded(.towardZero)))) : 0 } ?? 0
                steps.append(Step(key: key, stagesDone: stages, started: (item["started"] as? Bool) == true))
            }
        }
        self.steps = steps
    }
}

/// The part of a journey template the view reads: its title and each step's key, title, kind and key phrases.
public struct JourneyShareTemplate: Equatable, Sendable {
    public struct Step: Equatable, Sendable {
        public let key: String
        public let title: String
        public let isRehearsal: Bool
        public let retired: Bool
        /// The step's plan phrases, in plan order (the text only: never the meanings).
        public let keyPhrases: [String]

        public init(key: String, title: String, isRehearsal: Bool, retired: Bool = false, keyPhrases: [String] = []) {
            self.key = key
            self.title = title
            self.isRehearsal = isRehearsal
            self.retired = retired
            self.keyPhrases = keyPhrases
        }
    }

    public let title: String
    public let steps: [Step]

    public init(title: String, steps: [Step]) {
        self.title = title
        self.steps = steps
    }

    /// The template as the journey state describes it: its title and each step's key, title and kind. The state holds no
    /// plan phrases for a started step; the journey's `sharePhrases` (chosen by the server with the page's own builder)
    /// are applied by `JourneyShareViewBuilder.preview`.
    public init(journey: JourneyOut) {
        self.init(
            title: journey.title,
            steps: journey.steps.map { Step(key: $0.key, title: $0.title, isRehearsal: $0.kind == "rehearsal") })
    }
}

/// The summary a viewer sees. Mirrors `JourneyShareView`.
public struct JourneyShareView: Equatable, Sendable {
    public struct StepBar: Equatable, Sendable {
        public let title: String
        public let stagesDone: Int
        public let stagesTotal: Int
    }

    public struct Total: Equatable, Sendable {
        public let stagesDone: Int
        public let stepsTouched: Int
        public let stepsTotal: Int
    }

    public let title: String
    public let label: String
    /// The real-event date (YYYY-MM-DD), only when the learner turned dates on; nil otherwise.
    public let date: String?
    /// Each rehearsal step with its stage bar; nil when stages are off (then `total` is shown).
    public let steps: [StepBar]?
    public let total: Total?
    /// Up to five phrases from the plan of steps the learner started.
    public let phrases: [String]
}

public enum JourneyShareViewBuilder {
    private static func clamp(_ stages: Int) -> Int { min(3, max(0, stages)) }

    /// The pure builder: the same rules, in the same order, as `buildShareView`.
    public static func build(_ row: JourneyShareRow, template: JourneyShareTemplate) -> JourneyShareView {
        let trimmed = row.label.map(JourneyShareRules.jsTrim) ?? ""
        let label = trimmed.isEmpty ? JourneyShareRules.defaultLabel : (row.label ?? JourneyShareRules.defaultLabel)
        var byKey: [String: (stagesDone: Int, started: Bool)] = [:]
        for step in row.steps { byKey[step.key] = (clamp(step.stagesDone), step.started) }
        let rows = template.steps.filter { !$0.retired && $0.isRehearsal }.map { step -> (step: JourneyShareTemplate.Step, stagesDone: Int, touched: Bool) in
            let got = byKey[step.key]
            return (step, got?.stagesDone ?? 0, got.map { $0.started || $0.stagesDone > 0 } ?? false)
        }
        var phrases: [String] = []
        if row.includePhrases {
            for item in rows where item.touched {
                for phrase in item.step.keyPhrases where phrases.count < JourneyShareRules.phraseMax { phrases.append(phrase) }
            }
        }
        let date = row.anchorDate.flatMap { RehearsalDates.isCalendarDate($0) ? $0 : nil }
        if row.includeStages {
            return JourneyShareView(
                title: template.title, label: label, date: date,
                steps: rows.map { JourneyShareView.StepBar(title: $0.step.title, stagesDone: $0.stagesDone, stagesTotal: 3) },
                total: nil, phrases: phrases)
        }
        return JourneyShareView(
            title: template.title, label: label, date: date, steps: nil,
            total: JourneyShareView.Total(
                stagesDone: rows.reduce(0) { $0 + $1.stagesDone }, stepsTouched: rows.filter { $0.touched }.count,
                stepsTotal: rows.count),
            phrases: phrases)
    }

    /// What a viewer would see right now, for the sheet's preview: the builder over the journey the screen already holds.
    /// The date is passed only when its switch is on (the page applies the same rule). A step counts as started once it
    /// has a rehearsal, has stages, or is done (the server reads the same facts). The phrases are the server's
    /// `sharePhrases` (exactly what the page lists, five at most), shown only while the phrases switch is on.
    public static func preview(journey: JourneyOut, label: String, include: JourneyShareInclude) -> JourneyShareView {
        let steps = journey.steps.filter { $0.kind == "rehearsal" }.map { step in
            JourneyShareRow.Step(
                key: step.key, stagesDone: step.stagesDone,
                started: step.rehearsalId != nil || step.stagesDone > 0 || step.status == .done)
        }
        let built = build(
            JourneyShareRow(
                label: label, anchorDate: include.dates ? journey.anchorDate : nil, includeStages: include.stages,
                includePhrases: false, steps: steps),
            template: JourneyShareTemplate(journey: journey))
        return JourneyShareView(
            title: built.title, label: built.label, date: built.date, steps: built.steps, total: built.total,
            phrases: include.phrases ? Array(journey.sharePhrases.prefix(JourneyShareRules.phraseMax)) : [])
    }
}

// MARK: - Dates for the sheet's words

public enum JourneyShareDates {
    private static let months = [
        "January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
        "November", "December",
    ]

    /// "1 March 2027" for a calendar day (YYYY-MM-DD, read as that day wherever the phone is).
    public static func day(_ iso: String) -> String? {
        let bits = iso.split(separator: "-", omittingEmptySubsequences: false)
        guard RehearsalDates.isCalendarDate(iso), bits.count == 3, let y = Int(bits[0]), let m = Int(bits[1]), let d = Int(bits[2]) else { return nil }
        return "\(d) \(months[m - 1]) \(y)"
    }

    /// "30 December 2026" for the moment a link lapses (an ISO timestamp), as the learner's calendar reads it.
    public static func lapse(_ timestamp: String, timeZone: TimeZone = .current) -> String? {
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let plain = ISO8601DateFormatter()
        plain.formatOptions = [.withInternetDateTime]
        guard let date = withFraction.date(from: timestamp) ?? plain.date(from: timestamp) else { return nil }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        guard let y = c.year, let m = c.month, let d = c.day else { return nil }
        return "\(d) \(months[m - 1]) \(y)"
    }
}

// MARK: - The link, once

/// The answer to "Create link": the address and when it lapses. The address is the ONLY place the token exists on the
/// phone. It prints, dumps and describes itself without the address, so a log line, a crash report or a debugger dump of
/// a surrounding value cannot carry it. Not `Codable` on purpose: there is nothing to persist.
public struct JourneyShareMade: Equatable, Sendable, CustomStringConvertible, CustomDebugStringConvertible, CustomReflectable {
    public let url: String
    public let expiresAt: String

    public init(url: String, expiresAt: String) {
        self.url = url
        self.expiresAt = expiresAt
    }

    public var description: String { "JourneyShareMade(address withheld, expiresAt: \(expiresAt))" }
    public var debugDescription: String { description }
    public var customMirror: Mirror { Mirror(self, children: ["expiresAt": expiresAt], displayStyle: .struct) }
}

public extension JourneyDecoding {
    /// `{ url, expiresAt }` from `share_create`: both strings, the address not empty. Anything else is nil (a failure).
    static func shareMade(from data: Data) -> JourneyShareMade? {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let url = object["url"] as? String, !url.isEmpty, let expiresAt = object["expiresAt"] as? String
        else { return nil }
        return JourneyShareMade(url: url, expiresAt: expiresAt)
    }
}

public extension JourneyRequests {
    static func shareCreate(id: String, label: String, include: JourneyShareInclude) -> [String: Any] {
        [
            "action": "share_create", "id": id, "label": label,
            "include": ["stages": include.stages, "phrases": include.phrases, "dates": include.dates],
        ]
    }

    static func shareRevoke(id: String) -> [String: Any] { ["action": "share_revoke", "id": id] }
}

public extension JourneyClient {
    /// Makes the learner's link (replacing any earlier one). The answer holds the address, the ONLY time the server sends
    /// it: the caller shows it once and keeps it nowhere.
    func createShare(id: String, label: String, include: JourneyShareInclude) async -> Result<JourneyShareMade, JourneyError> {
        switch await post(JourneyRequests.shareCreate(id: id, label: label, include: include), noStore: true) {
        case .failure(let e): return .failure(e)
        case .success(let data):
            guard let made = JourneyDecoding.shareMade(from: data) else { return .failure(.failed) }
            return .success(made)
        }
    }

    /// "Stop sharing". Safe to repeat; answers the state after it.
    func revokeShare(id: String) async -> Result<JourneyState, JourneyError> {
        await action(JourneyRequests.shareRevoke(id: id))
    }
}

// MARK: - The sheet's model

/// One open share sheet. Make a new one for each time the sheet opens, and call `close()` when it goes away: the link
/// then does not outlive the sheet. After a relaunch the screen knows only that a link exists (`journey.share`), never
/// its address, so the sheet offers "New link" (which replaces it) and "Stop sharing".
///
/// `refresh` re-reads the journey after a change. A failed write shows its words and changes nothing; a link is never
/// shown as made, or as stopped, unless the server said so.
@MainActor
public final class JourneyShareModel {
    public let journeyID: String

    public var label: String { willSet { notifyWillChange() } }
    public var include: JourneyShareInclude { willSet { notifyWillChange() } }
    /// The link, while the sheet is open. Nowhere else.
    public private(set) var made: JourneyShareMade? { willSet { notifyWillChange() } }
    public private(set) var busy = false { willSet { notifyWillChange() } }
    public private(set) var error: String? { willSet { notifyWillChange() } }
    public private(set) var copied = false { willSet { notifyWillChange() } }
    /// Lapse moments of the links this sheet knows the server stopped: a stale re-read bringing one back never re-offers Stop.
    public private(set) var stoppedLapses: Set<String> = [] { willSet { notifyWillChange() } }
    private var ownLapses: Set<String> = []
    private var closed = false
    /// The longest the sheet waits on the server before it says so.
    public static let waitSeconds: Double = 15
    private let waitSeconds: Double

    private let clientProvider: JourneyModel.ClientProvider
    private let isOn: @MainActor () -> Bool
    private let refresh: @MainActor () async -> Void

    /// `existing` is the learner's current link as the journey describes it (never its address), if any: its label and
    /// switches come back into the sheet. Without one the switches start at stages on, phrases on, dates OFF.
    public init(
        journeyID: String, existing: JourneyShare?, clientProvider: @escaping JourneyModel.ClientProvider,
        isOn: @escaping @MainActor () -> Bool, refresh: @escaping @MainActor () async -> Void,
        waitSeconds: Double = JourneyShareModel.waitSeconds
    ) {
        self.waitSeconds = waitSeconds
        if let lapse = existing?.expiresAt { ownLapses.insert(lapse) }
        self.journeyID = journeyID
        self.label = existing?.label ?? ""
        self.include = existing.map { JourneyShareInclude($0.include) } ?? .initial
        self.clientProvider = clientProvider
        self.isOn = isOn
        self.refresh = refresh
    }

    public var labelCheck: JourneyShareLabel.Check { JourneyShareLabel.check(label) }

    /// Whether the label may be sent (the field shows the hint, or the refusal).
    public var labelIsValid: Bool { labelCheck != .invalid }

    /// What a viewer would see right now.
    public func preview(for journey: JourneyOut) -> JourneyShareView {
        var value = ""
        if case .valid(let v) = labelCheck { value = v }
        return JourneyShareViewBuilder.preview(journey: journey, label: value, include: include)
    }

    /// The journey's link, unless this sheet already stopped it (a stale re-read may still describe it).
    public func knownShare(in journey: JourneyOut) -> JourneyShare? {
        guard let share = journey.share, !stoppedLapses.contains(share.expiresAt) else { return nil }
        return share
    }

    public func hasLink(in journey: JourneyOut) -> Bool { made != nil || knownShare(in: journey) != nil }

    /// When the current link lapses: the new one's, else the one the journey describes.
    public func lapse(in journey: JourneyOut) -> String? { made?.expiresAt ?? knownShare(in: journey)?.expiresAt }

    /// Runs `work` for at most `waitSeconds`; nil when the wait ran out (the work is cancelled, so a late answer is dropped).
    private func bounded<T>(_ work: @escaping () async -> T) async -> T? {
        let seconds = waitSeconds
        return await withTaskGroup(of: T?.self) { group in
            group.addTask { await work() }
            group.addTask {
                try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
                return nil
            }
            let first = await group.next() ?? nil
            group.cancelAll()
            return first
        }
    }

    public func canCreate() -> Bool { !busy && !closed && labelIsValid }

    // MARK: Actions

    /// "Create link" / "New link". Nothing is sent for a label the rule refuses.
    public func create() async {
        guard !busy, !closed, isOn(), case .valid(let value) = labelCheck else { return }
        busy = true
        error = nil
        copied = false
        let result: Result<JourneyShareMade, JourneyError>
        if let client = await clientProvider() {
            // The sheet closed while the session was being read: nothing is sent, so no link is made that nobody sees.
            if closed { busy = false; return }
            let id = journeyID, chosen = include
            if let answered = await bounded({ await client.createShare(id: id, label: value, include: chosen) }) {
                result = answered
            } else {
                // The wait ran out: the server may have made the link. Say so, drop any late address, and re-read so a
                // link that was made shows up with Stop.
                busy = false
                if !closed { error = JourneyText.error(.failed) }
                await refresh()
                return
            }
        } else {
            result = .failure(.auth)
        }
        switch result {
        case .failure(let e):
            busy = false
            if !closed { error = e == .auth ? JourneyText.signIn : JourneyText.error(e) }
            if e == .failed { await refresh() }
        case .success(let link):
            ownLapses.insert(link.expiresAt)
            // A sheet that closed while this was in flight has no place to show the address: it is dropped, not kept.
            if !closed { made = link }
            // The buttons are freed BEFORE the refresh: a refresh that is slow must never leave them held down.
            busy = false
            await refresh()
        }
    }

    /// "Stop sharing": the link is revoked, and the address is forgotten too.
    public func stop() async {
        guard !busy, !closed else { return }
        busy = true
        error = nil
        let result: Result<JourneyState, JourneyError>
        if let client = await clientProvider() {
            let id = journeyID
            if let answered = await bounded({ await client.revokeShare(id: id) }) {
                result = answered
            } else {
                busy = false
                if !closed { error = JourneyText.error(.failed) }
                await refresh()
                return
            }
        } else {
            result = .failure(.auth)
        }
        switch result {
        case .failure(let e):
            busy = false
            if !closed { error = e == .auth ? JourneyText.signIn : JourneyText.error(e) }
            if e == .failed { await refresh() }
        case .success:
            stoppedLapses.formUnion(ownLapses)
            made = nil
            copied = false
            busy = false
            await refresh()
        }
    }

    /// The address for the Copy button (the only way it reaches the pasteboard). nil when there is none.
    public func addressToCopy() -> String? { made?.url }

    public func didCopy() { copied = true }

    /// The sheet is showing (again): it may make a link. Each presentation gets its own model, and this makes a reused one
    /// safe too: `close()` is not a one-way door.
    public func open() { closed = false }

    /// The sheet is going away: the address goes with it.
    public func close() {
        closed = true
        made = nil
        copied = false
        error = nil
    }

    private func notifyWillChange() {
        #if canImport(Combine)
        objectWillChange.send()
        #endif
    }
}

#if canImport(Combine)
extension JourneyShareModel: ObservableObject {}
#endif

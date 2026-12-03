import SwiftUI
import UIKit
import UniformTypeIdentifiers
import LearnWithAlphonsoKit

// "Share your progress" on iPhone (Rehearsals v4): a preview of exactly what a teacher, mentor or recruiter would see,
// three switches (stages, phrases, dates; dates start OFF), a label, and the link. Every decision (the preview, the label
// rule, what Create and Stop do) lives in the Kit's JourneyShareModel, tested against the shared cases; this file lays it
// out. Every word comes from journey-copy.json through JourneyText.
//
// The link is shown ONCE and kept nowhere: it lives in the Kit model for as long as this sheet is open, and the model is
// cleared when the sheet goes. It is never written to defaults, the Keychain, a log or an analytics event, and it reaches
// the pasteboard only when the learner taps Copy (local to this device, so Universal Clipboard does not carry it). "Send
// link" is the system share sheet. Compiled by CI's ios-app-build; not run on a device by the change that added it.

struct JourneyShareSheet: View {
    @ObservedObject var journeyModel: JourneyModel
    @StateObject private var share: JourneyShareModel
    /// The journey as it was when the sheet opened; the live one (re-read after a change) is used while it exists.
    private let opened: JourneyOut
    let onClose: () -> Void

    @Environment(\.alphonsoDS) private var ds
    @Environment(\.scenePhase) private var scenePhase
    /// A screen recording or mirroring is running: the address is hidden while it is (a screenshot cannot be refused
    /// on iOS, but it can be kept off a recording).
    @State private var screenCaptured = UIScreen.main.isCaptured
    /// The pasteboard's change count right after Copy wrote the address: if it is still that number when the sheet
    /// closes, nothing else has written since, so the address is ours to take back (Android's `clearOurClip`).
    @State private var ourClipChangeCount: Int?
    /// Stopping a share kills the link for everyone who has it, so it asks first.
    @State private var confirmingStop = false

    init(journeyModel: JourneyModel, journey: JourneyOut, onClose: @escaping () -> Void) {
        self.journeyModel = journeyModel
        self.opened = journey
        self.onClose = onClose
        _share = StateObject(wrappedValue: journeyModel.makeShareModel(journey: journey))
    }

    /// The address shows only while the app is in front and nothing is recording the screen.
    private var addressVisible: Bool { scenePhase == .active && !screenCaptured }

    private var journey: JourneyOut {
        if let live = journeyModel.state?.journey, live.id == opened.id { return live }
        return opened
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
                Text(JourneyText.text(.shareTitle)).dsText(.title).foregroundStyle(ds.ink).accessibilityAddTraits(.isHeader)
                Text(JourneyText.text(.shareIntro)).dsText(.footnote).foregroundStyle(ds.inkSoft)
                previewCard
                chooseCard
                Text(JourneyText.text(.shareNeverIncluded)).dsText(.footnote).foregroundStyle(ds.inkSoft)
                    .padding(.horizontal, AlphonsoDS.Space.s3).padding(.vertical, AlphonsoDS.Space.s2)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.choiceTint))
                Text(JourneyText.text(.shareAnyone)).dsText(.footnote).foregroundStyle(ds.inkSoft)
                Text(JourneyText.text(.shareLapse)).dsText(.footnote).foregroundStyle(ds.inkSoft)
                if let made = share.made { linkBlock(made) }
                activeLine
                if let error = share.error {
                    Text(error).dsText(.footnote).foregroundStyle(ds.wrongInk).accessibilityAddTraits(.updatesFrequently)
                }
                actions
            }
            .padding(AlphonsoDS.Space.gutter)
        }
        .background(ds.surface)
        .onAppear { share.open() }
        // However the sheet goes (the button, a swipe down), the address goes with it.
        .onDisappear { clearOurClip(); share.close() }
        .onReceive(NotificationCenter.default.publisher(for: UIScreen.capturedDidChangeNotification)) { _ in
            screenCaptured = UIScreen.main.isCaptured
        }
        // The whole question is one copy line (a language that spaces its question mark spaces it there); the buttons are
        // the sheet's own two.
        .alphonsoChoiceDialog(JourneyText.text(.shareStopConfirm), isPresented: $confirmingStop) {
            Button(JourneyText.text(.shareStop), role: .destructive) { Task { await share.stop() } }
            Button(JourneyText.text(.pickNotNow), role: .cancel) {}
        }
    }

    // MARK: Preview

    private var previewCard: some View {
        let view = share.preview(for: journey)
        return VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            Text(JourneyText.text(.sharePreviewHeading)).dsText(.overline).foregroundStyle(ds.inkSoft)
                .accessibilityAddTraits(.isHeader)
            Text(JourneyText.text(.shareViewWorkingOn, ["label": view.label, "title": view.title]))
                .dsText(.headline).foregroundStyle(ds.ink)
            if let date = view.date.flatMap(JourneyShareDates.day) {
                Text(JourneyText.text(.shareViewDate, ["date": date])).dsText(.footnote).foregroundStyle(ds.inkSoft)
            }
            if let steps = view.steps {
                ForEach(Array(steps.enumerated()), id: \.offset) { _, step in
                    let count = JourneyText.text(.shareViewStageCount, ["n": String(step.stagesDone)])
                    HStack(spacing: AlphonsoDS.Space.s2) {
                        HStack(spacing: 4) {
                            ForEach(1...3, id: \.self) { n in
                                Circle().fill(step.stagesDone >= n ? ds.right : ds.line).frame(width: 10, height: 10)
                            }
                        }
                        .accessibilityHidden(true)
                        Text(step.title).dsText(.footnote).foregroundStyle(ds.ink)
                        Spacer(minLength: 0)
                        Text(count).dsText(.footnote).foregroundStyle(ds.inkSoft)
                    }
                    .accessibilityElement(children: .combine)
                }
            } else if let total = view.total {
                Text(JourneyText.text(.shareViewTotal, [
                    "stages": String(total.stagesDone), "steps": String(total.stepsTouched), "total": String(total.stepsTotal),
                ]))
                .dsText(.footnote).foregroundStyle(ds.ink)
            }
            if !view.phrases.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    Text(JourneyText.text(.sharePhrasesHeading)).dsText(.footnote).foregroundStyle(ds.ink)
                    ForEach(Array(view.phrases.enumerated()), id: \.offset) { _, phrase in
                        Text(phrase).dsText(.footnote).foregroundStyle(ds.inkSoft)
                    }
                    Text(JourneyText.text(.sharePhrasesNote)).dsText(.caption).foregroundStyle(ds.inkSoft)
                }
            }
        }
        .padding(AlphonsoDS.Space.s3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
        .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
        .accessibilityElement(children: .contain)
    }

    // MARK: Choices

    private var chooseCard: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            Text(JourneyText.text(.shareChoose)).dsText(.headline).foregroundStyle(ds.ink).accessibilityAddTraits(.isHeader)
            Text(JourneyText.text(.shareLabelTitle)).dsText(.footnote).foregroundStyle(ds.ink)
            TextField(JourneyText.text(.shareLabelTitle), text: Binding(get: { share.label }, set: { share.label = $0 }))
                .dsField()
                .textInputAutocapitalization(.words)
                .autocorrectionDisabled()
                .accessibilityLabel(JourneyText.text(.shareLabelTitle))
            if share.labelIsValid {
                Text(JourneyText.text(.shareLabelHint)).dsText(.footnote).foregroundStyle(ds.inkSoft)
            } else {
                Text(JourneyText.text(.errorInvalidLabel)).dsText(.footnote).foregroundStyle(ds.wrongInk)
                    .accessibilityAddTraits(.updatesFrequently)
            }
            switchRow(.shareIncludeStages, isOn: Binding(get: { share.include.stages }, set: { share.include.stages = $0 }))
            switchRow(.shareIncludePhrases, isOn: Binding(get: { share.include.phrases }, set: { share.include.phrases = $0 }))
            switchRow(.shareIncludeDates, isOn: Binding(get: { share.include.dates }, set: { share.include.dates = $0 }))
        }
        .padding(AlphonsoDS.Space.s3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
        .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
    }

    private func switchRow(_ key: JourneyKey, isOn: Binding<Bool>) -> some View {
        Toggle(isOn: isOn) {
            Text(JourneyText.text(key)).dsText(.footnote).foregroundStyle(ds.ink)
        }
        .tint(ds.choice)
        .frame(minHeight: AlphonsoDS.Space.minTouch)
    }

    // MARK: The link, once

    private func linkBlock(_ made: JourneyShareMade) -> some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s2) {
            // Not selectable (Copy is the one way out), and hidden whenever the app is not in front, so the app switcher's
            // snapshot never shows the address.
            Text(addressVisible ? made.url : String(repeating: "\u{2022}", count: 24))
                .dsText(.footnote).foregroundStyle(ds.ink)
                .privacySensitive()
                .accessibilityLabel(addressVisible ? made.url : JourneyText.text(.shareOnce))
                .padding(AlphonsoDS.Space.s3)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.sunk))
                .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
            Text(JourneyText.text(.shareOnce)).dsText(.footnote).foregroundStyle(ds.inkSoft)
            // Copy is the one way out. Owner decision 2026-12-02 ("2. yes"): the iPhone share is copy-only like Android, for
            // privacy parity, so there is no share sheet to hand the address to another app.
            Button(JourneyText.text(.shareCopy)) { copy() }
                .buttonStyle(.dsButton())
            Text(share.copied ? JourneyText.text(.shareCopied) : "")
                .dsText(.footnote).foregroundStyle(ds.rightInk)
                .accessibilityAddTraits(.updatesFrequently)
        }
    }

    /// The only way the address reaches the pasteboard: the learner tapped Copy. Local to this device (no Universal
    /// Clipboard) and gone from the pasteboard after two minutes.
    private func copy() {
        guard let address = share.addressToCopy() else { return }
        UIPasteboard.general.setItems(
            [[UTType.utf8PlainText.identifier: address]],
            options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(120)])
        ourClipChangeCount = UIPasteboard.general.changeCount
        share.didCopy()
    }

    /// Empties the pasteboard when it still holds what Copy put there. The change count is compared, not the text, so
    /// nothing is read (reading another app's copy would raise the paste prompt) and something the learner copied
    /// afterwards is never touched.
    private func clearOurClip() {
        guard let count = ourClipChangeCount else { return }
        ourClipChangeCount = nil
        if UIPasteboard.general.changeCount == count { UIPasteboard.general.items = [] }
    }

    // MARK: Existing link and the buttons

    @ViewBuilder
    private var activeLine: some View {
        if share.made == nil, share.knownShare(in: journey) != nil, let lapse = share.lapse(in: journey).flatMap({ JourneyShareDates.lapse($0) }) {
            Text(JourneyText.text(.shareActive, ["date": lapse])).dsText(.footnote).foregroundStyle(ds.ink)
        }
    }

    private var actions: some View {
        let hasLink = share.hasLink(in: journey)
        return VStack(spacing: AlphonsoDS.Space.s2) {
            Button(JourneyText.text(hasLink ? .shareNewLink : .shareCreate)) { Task { await share.create() } }
                .buttonStyle(.dsButton())
                .disabled(share.busy || !share.labelIsValid)
            if hasLink {
                Button(JourneyText.text(.shareStop)) { confirmingStop = true }
                    .buttonStyle(.dsButton(.danger))
                    .disabled(share.busy)
            }
            Button(JourneyText.text(.commonClose)) { clearOurClip(); share.close(); onClose() }
                .buttonStyle(.dsButton(.secondary))
            if hasLink {
                Text(JourneyText.text(.shareStopNote)).dsText(.footnote).foregroundStyle(ds.inkSoft)
            }
        }
    }
}

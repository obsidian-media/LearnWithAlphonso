import SwiftUI
import LearnWithAlphonsoKit

/// Hands-free on the one-shot exercises (Say it right, Say the picture, the lesson speaking card, the phrasebook).
/// Owner decisions 2026-12-02, verbatim: "the next word come by itself after 2 seconds"; "all one-shot screens share
/// ONE hands-free setting, shown as the switch on each screen: turning it on in one place turns it on everywhere,
/// remembered per device, with the same once-per-device safety note. Separate from calls' hands-free."
///
/// The setting is one `@AppStorage` value (`OneShotHandsFreePreference.key`), so every screen's switch is the same
/// switch. It never touches calls' own choice.

/// Keeps the voice controller's hands-free in step with the screen: it listens only while the learner has it on, the
/// screen is waiting for an answer and the word is not being played (half-duplex), and the next word comes by itself
/// two seconds after a result (Reduce Motion waits for the learner's Next).
struct OneShotHandsFreeSync: ViewModifier {
    let voice: VoiceSessionController
    /// The screen is waiting for an answer and the word is not playing.
    let listening: Bool
    /// A result is showing and there is a word to go on to.
    let advanceWhen: Bool
    let onAdvance: () -> Void

    @AppStorage(OneShotHandsFreePreference.key) private var on = false
    @AppStorage(HandsFreeCopy.noteSeenKey) private var noteSeen = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase

    /// Screen on only: when the app is not in front the loop stops (and the auto-advance with it).
    private var shouldListen: Bool {
        scenePhase == .active
            && OneShotHandsFreeRule.shouldListen(switchOn: on && noteSeen, waitingForAnswer: listening, modelPlaying: false)
    }
    private var autoAdvance: Bool { scenePhase == .active && advanceWhen && on && noteSeen && !reduceMotion }

    func body(content: Content) -> some View {
        content
            .onChange(of: shouldListen) { _, listen in voice.setHandsFree(listen) }
            .onAppear { if shouldListen { voice.setHandsFree(true) } }
            .task(id: autoAdvance) {
                guard autoAdvance else { return }
                try? await Task.sleep(for: .seconds(OneShotHandsFreeRule.autoAdvanceSeconds))
                if !Task.isCancelled { onAdvance() }
            }
    }
}

extension View {
    /// See `OneShotHandsFreeSync`.
    func oneShotHandsFree(voice: VoiceSessionController, listening: Bool, advanceWhen: Bool = false, onAdvance: @escaping () -> Void = {}) -> some View {
        modifier(OneShotHandsFreeSync(voice: voice, listening: listening, advanceWhen: advanceWhen, onAdvance: onAdvance))
    }
}

/// The switch row of a one-shot exercise: the shared switch (with the once-per-device safety note), what it is doing, a
/// Pause or Resume, and between a result and the next word how soon the next word comes.
struct OneShotHandsFreeBar: View {
    let voice: VoiceSessionController
    /// Who the note names ("Alphonso").
    let partner: String
    /// The screen is waiting for an answer (so the status line and Pause apply).
    let listening: Bool
    /// Seconds until the next word comes by itself, or nil when it is not counting.
    var nextIn: Int?
    var onNextNow: (() -> Void)?
    /// Reduce Motion (or the app was in the background): no countdown, a Next button instead (phrasebook rows).
    var waitingNext = false

    @AppStorage(OneShotHandsFreePreference.key) private var on = false
    @AppStorage(HandsFreeCopy.noteSeenKey) private var noteSeen = false
    @State private var showNote = false
    /// The seconds shown while counting down to the next word (2, then 1).
    @State private var secondsLeft: Int?
    @Environment(\.alphonsoDS) private var ds

    private var paused: Bool {
        if case .paused = voice.handsFreeStatus { return true }
        return false
    }

    var body: some View {
        VStack(spacing: AlphonsoDS.Space.s2) {
            Toggle(HandsFreeCopy.toggle, isOn: Binding(
                get: { on && noteSeen },
                set: { next in
                    if next, !noteSeen { showNote = true } else { on = next }
                }
            ))
            .dsText(.footnote)
            .tint(ds.choice)
            .accessibilityIdentifier("oneShotHandsFreeToggle")
            Text(on && noteSeen ? (paused ? OneShotHandsFreeCopy.subtitlePaused : OneShotHandsFreeCopy.subtitleOn) : OneShotHandsFreeCopy.subtitleOff)
                .dsText(.caption).foregroundStyle(ds.inkSoft)
                .frame(maxWidth: .infinity, alignment: .leading)
            if on && noteSeen && listening {
                if let line = OneShotHandsFreeCopy.statusLine(voice.handsFreeStatus) {
                    Text(line)
                        .dsText(.footnote).foregroundStyle(ds.choice)
                        .accessibilityAddTraits(.updatesFrequently)
                }
                Button(paused ? HandsFreeCopy.resume : HandsFreeCopy.pause) { voice.toggleHandsFreePause() }
                    .buttonStyle(.dsButton(.secondary, compact: true, fullWidth: false))
                    .accessibilityIdentifier("oneShotHandsFreePause")
            }
            if on && noteSeen && waitingNext, let onNextNow {
                Button(OneShotHandsFreeCopy.nextNow, action: onNextNow)
                    .buttonStyle(.dsButton(.primary, compact: true, fullWidth: false))
                    .accessibilityIdentifier("oneShotHandsFreeNext")
            }
            if on && noteSeen, let nextIn {
                HStack(spacing: AlphonsoDS.Space.s2) {
                    Text(OneShotHandsFreeCopy.nextIn(secondsLeft ?? nextIn)).dsText(.footnote)
                    if let onNextNow { Button(OneShotHandsFreeCopy.nextNow, action: onNextNow).dsText(.footnote) }
                }
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.updatesFrequently)
            }
        }
        .task(id: nextIn) {
            secondsLeft = nextIn
            guard let start = nextIn, start > 1 else { return }
            try? await Task.sleep(for: .seconds(1))
            if !Task.isCancelled { secondsLeft = start - 1 }
        }
        .padding(AlphonsoDS.Space.s3)
        .background(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).fill(ds.card))
        .overlay(RoundedRectangle(cornerRadius: AlphonsoDS.Radius.control, style: .continuous).strokeBorder(ds.line, lineWidth: 1))
        .alert(HandsFreeCopy.firstUseTitle, isPresented: $showNote) {
            Button(HandsFreeCopy.firstUseConfirm) {
                noteSeen = true
                on = true
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(OneShotHandsFreeCopy.firstUseBody(partner: partner))
        }
    }
}

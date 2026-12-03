import SwiftUI
import AVFoundation
import LearnWithAlphonsoKit

private let speakCardSynthesizer = AVSpeechSynthesizer()

/// The answer control for a "speak" question, shared by LessonPlayerView's
/// QuestionCard and ReviewQueueView's ReviewQuestionCard -- the two players are
/// separate renderers, and a question type wired into only one of them shows up
/// in the other as a card the learner cannot answer.
///
/// Mirrors the web's SpeakAnswer.tsx, including its two deliberate decisions:
/// the transcript is shown back and graded only on Check (speech-to-text
/// mishears things, and a learner who reads "we heard X" first says it again
/// instead of losing a heart to the microphone), and where speech cannot be
/// captured the control degrades to typing the phrase.
///
/// That fallback matters more here than on the web, because it also covers
/// being offline: transcription is a network call, and a lesson with a question
/// the learner cannot answer is a lesson they cannot complete -- no XP, no
/// streak, no unlock, and nothing on screen explaining why.
struct SpeakQuestionCard: View {
    let question: Question.Speak
    let course: Course
    let session: Session
    let isConnected: Bool
    let checked: Bool
    @Binding var picked: String?

    /// The shared voice engine (permission, recorder, interruptions, stale callbacks after this card leaves).
    @State private var voice = VoiceSessionController()
    @State private var errorMessage: String?
    /// A capture came back empty. With `voice.microphoneUnavailable` this keeps typing open for the rest of the
    /// question, so a learner is never stuck on a mic that cannot produce an answer (no XP, no streak, no unlock).
    @State private var captureFailed = false
    private var micUnavailable: Bool { captureFailed || voice.microphoneUnavailable }
    /// Voice sends audio to Deepgram, so it needs the learner's AI consent.
    /// Without it the card shows the typing fallback (which sends nothing to
    /// any AI provider) and offers voice as an opt-in -- it must NOT replace
    /// the card or pop the lesson, or declining blocks every lesson that has
    /// a speak question (BACKLOG 0.0-z #2).
    @EnvironmentObject private var aiConsent: AIConsentStore
    @State private var showDisclosure = false
    /// The phrase is being said to the learner ("Hear it"): hands-free keeps the microphone closed under it.
    @State private var hearing = false
    @State private var hearingTask: Task<Void, Never>?

    private var hasAIConsent: Bool { aiConsent.isGranted }
    /// Hands-free (the one setting shared by the one-shot exercises) listens while the phrase waits for an answer. Check
    /// stays the learner's to press: the transcript shows back as before.
    private var handsFreeListening: Bool { canCapture && !checked && (picked ?? "").isEmpty && !hearing }

    private var canCapture: Bool { isConnected && !micUnavailable && hasAIConsent }
    /// Voice would work if the learner opted in -- worth offering the choice.
    private var voiceNeedsConsent: Bool { isConnected && !micUnavailable && !hasAIConsent }

    @Environment(\.alphonsoDS) private var ds

    var body: some View {
        // In the lesson's room: Alphonso's bubble shows the prompt and the verdict sheet the reason, so this card is
        // the phrase, the microphone and the typing fallback, in the lesson's style (LessonStageViews).
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s3) {
            LessonSpeakPhraseCard(phrase: question.answer, onHear: hearPhrase)
                .oneShotHandsFree(voice: voice, listening: handsFreeListening)

            if canCapture {
                captureControls
            } else {
                if voiceNeedsConsent {
                    Button {
                        showDisclosure = true
                    } label: {
                        Label("Use your voice instead", systemImage: "mic")
                    }
                    .buttonStyle(.dsButton(.secondary, compact: true, fullWidth: false))
                }
                typingFallback
            }

            if let errorMessage = visibleErrorMessage {
                Text(errorMessage)
                    .dsText(.footnote)
                    .foregroundStyle(ds.wrongInk)
            }
        }
        // Consent is asked only if the learner chooses voice, and never by
        // blocking the lesson (see hasAIConsent above).
        .aiDisclosureSheet(isPresented: $showDisclosure) {}
        .onAppear {
            voice.onCapture = { capture in await handle(capture) }
            voice.appeared()
        }
        .onDisappear {
            voice.disappeared()
            voice.onCapture = nil
        }
    }

    /// The red line under the controls. A consent refusal has none: the typing fallback already says why voice is
    /// off, the store follows the account, and a line left over from before would outlive the learner opting back in.
    private var visibleErrorMessage: String? {
        if voice.failure == .aiConsentRequired { return nil }
        return voice.failure?.cardMessage()
            ?? (voice.recorderStartFailed ? VoiceCopy.microphoneCouldNotStart : nil) ?? errorMessage
    }

    private func hearPhrase() {
        speakCardSynthesizer.stopSpeaking(at: .immediate)
        let utterance = AVSpeechUtterance(string: question.answer)
        utterance.voice = SpeechVoice.voice(for: course)
        speakCardSynthesizer.speak(utterance)
        // The device voice reports no end; give the phrase its time before the mic may open again.
        hearing = true
        // A second tap restarts the time, and leaving the screen cancels it, so it never clears early or late.
        hearingTask?.cancel()
        hearingTask = Task {
            try? await Task.sleep(for: .seconds(2.5))
            if !Task.isCancelled { hearing = false }
        }
    }

    private var captureControls: some View {
        VStack(spacing: AlphonsoDS.Space.s2) {
            if voice.isBusy {
                ProgressView("Checking what you said...").tint(ds.choice)
                    .dsText(.footnote).foregroundStyle(ds.inkSoft)
            } else {
                // Hold to talk, release to send: the same control as the conversation screens.
                HoldToTalkButton(
                    isRecording: voice.isRecording,
                    idleColor: ds.choice,
                    recordingColor: ds.wrong,
                    iconColor: ds.onChoice,
                    recordingIconColor: ds.onWrong,
                    accessibilityLabel: "Hold to say the phrase",
                    onPress: { if voice.pressBegan() { errorMessage = nil } },
                    onRelease: { voice.pressEnded() }
                )
                .disabled(checked)
            }
            Text(captureHint)
                .dsText(.footnote)
                .foregroundStyle(ds.inkSoft)
            OneShotHandsFreeBar(voice: voice, partner: "Alphonso", listening: handsFreeListening)

            if let said = picked, !said.isEmpty {
                LessonCard {
                    Text("We heard").dsText(.overline).foregroundStyle(ds.inkSoft)
                    Text(said).dsText(.answer).foregroundStyle(ds.ink)
                }
            }
        }
        .frame(maxWidth: .infinity)
    }

    private var captureHint: String {
        if voice.isRecording { return TalkInput.recordingLine }
        if voice.isBusy { return "Checking what you said..." }
        return TalkInput.idleLine
    }

    private var typingFallback: some View {
        VStack(alignment: .leading, spacing: AlphonsoDS.Space.s1) {
            Text(AIConsentCopy.speakFallback(
                micUnavailable: micUnavailable, isConnected: isConnected, hasAIConsent: hasAIConsent))
            .dsText(.footnote)
            .foregroundStyle(ds.inkSoft)
            LessonTextField(placeholder: "Type the phrase", text: Binding(get: { picked ?? "" }, set: { picked = $0 }))
                .disabled(checked)
        }
    }

    private func handle(_ capture: VoiceCapture) async {
        switch capture {
        case .tooShort:
            // Nothing captured is not a wrong answer: `picked` stays, so Check cannot submit silence. Typing opens
            // up too. With hands-free on it pauses instead (noise is not a broken microphone) and Resume tries again.
            if voice.isHandsFreeOn {
                errorMessage = "Didn't catch that. Try again."
                voice.handsFreeHeardNoWords()
                return
            }
            errorMessage = "Didn't catch that. Try again, or type the phrase."
            captureFailed = true
        case let .audio(audio, generation, debugTiming):
            await transcribe(audio: audio, generation: generation, debugTiming: debugTiming)
        }
    }

    private func transcribe(audio: Data, generation: Int, debugTiming: String) async {
        guard let accessToken = await session.freshAccessToken() else {
            captureFailed = true
            voice.fail(generation, session.accessToken == nil ? .signedOut : .network)
            return
        }
        let client = AIConversationClient(
            baseURL: AppConfig.apiBaseURL,
            accessToken: { accessToken },
            refreshAccessToken: { await session.freshAccessToken(forceRefresh: true) }
        )
        do {
            let result = try await client.transcribe(
                audio: audio, mimeType: "audio/m4a", course: course.sttCourseCode, debugTiming: debugTiming)
            // The lesson moved on while this was in flight: don't write into a card that is gone.
            guard voice.isCurrent(generation) else { return }
            let text = result.text.trimmingCharacters(in: .whitespaces)
            // Gate on the NORMALISED text: hesitation noise ("Um.") must not become an answer that costs a heart.
            if SpokenAnswer.normalise(text).isEmpty {
                errorMessage = "Didn't catch that. Try again."
                if voice.isHandsFreeOn { voice.handsFreeHeardNoWords() }
            } else {
                picked = text
            }
        } catch {
            let tutorError = TutorError.from(error)
            // A consent refusal is announced by the client, so the store (and with it this card) follows the account:
            // back to typing, with voice offered as an opt-in.
            // Any other failure (a quota 429, repeated server errors) must not leave the card with no way to answer:
            // typing opens, so the lesson can still be finished.
            if tutorError != .aiConsentRequired { captureFailed = true }
            voice.fail(generation, tutorError)
        }
    }
}

extension Course {
    /// Bare course code for api/stt.ts's `course` field -- matches
    /// `isCourse`'s web-side validator exactly ("en"/"fr"/"es"), a
    /// different format from the speech locales in Course.speechLocale.
    var sttCourseCode: String {
        switch self {
        case .english: return "en"
        case .french: return "fr"
        case .spanish: return "es"
        }
    }
}

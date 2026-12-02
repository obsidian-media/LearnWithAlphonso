import AVFoundation
import Foundation
import Observation
import QuartzCore
import SwiftUI
import UIKit
import LearnWithAlphonsoKit

/// Other in-app audio a voice turn must silence first. PodcastAudioPlayer
/// registers itself here in its init (RootView creates it once), so no voice
/// screen needs a reference to the player.
@MainActor
enum VoiceAudioHooks {
    static var pauseOtherAudio: (@MainActor () -> Void)?
}

/// What one hold-to-talk capture produced.
enum VoiceCapture {
    case audio(Data, generation: Int, debugTiming: String)
    case tooShort(generation: Int)
}

/// The single audio engine behind Hector, Practice, Campaigns and
/// speaking questions. It runs the Kit's VoiceSessionState reducer and
/// performs its effects against AVAudioSession, AVAudioRecorder and
/// AVAudioPlayer. Replaces four hand-copied TurnRecorders and their
/// isTornDown/isRequestingMic/wantsToStop/recordingGeneration flags.
///
/// Usage from a view:
/// - `appeared()` in onAppear, `disappeared()` in onDisappear;
/// - `pressBegan()` and `pressEnded()` from HoldToTalkButton;
/// - `onCapture` runs the network turn, calling `transcribed(_:)`,
///   `play(_:generation:)` or `replyWithoutAudio(_:)`, and `fail(_:_:)`.
///
/// After `onCapture` returns, the controller always sends `turnFinished`
/// (a defer), so no spinner can outlive its turn.
@MainActor
@Observable
final class VoiceSessionController {
    /// `.defaultToSpeaker` keeps replies off the earpiece; plain
    /// `.playAndRecord` routes playback to the receiver. `.allowBluetooth`
    /// keeps AirPods-style headsets as both mic and output. This is the only
    /// place the app sets a recording category (src/lib/ios-voice-guards.test.ts).
    nonisolated static let categoryOptions: AVAudioSession.CategoryOptions = [.defaultToSpeaker, .allowBluetooth]

    private(set) var state = VoiceSessionState()
    @ObservationIgnored var onCapture: ((VoiceCapture) async -> Void)?

    @ObservationIgnored private let recorder = VoiceRecorder()
    @ObservationIgnored private var player: AVAudioPlayer?
    @ObservationIgnored private var playbackDelegate: PlaybackDelegate?
    @ObservationIgnored private var observers: [NSObjectProtocol] = []
    @ObservationIgnored private var pressBeganAt: Date?
    /// Hands-free turn-taking (Hector and Practice, each with its own tuning: `init(handsFreeTuning:)`). Off unless the screen turns it on. Not observed: a level sample
    /// changes it ten times a second; the screen observes `handsFreeStatus`, which changes only on a transition.
    @ObservationIgnored private var handsFree: HandsFreeLoop
    private(set) var handsFreeStatus: HandsFreeLoop.Status = .off
    var isHandsFreeOn: Bool { handsFreeStatus != .off }
    @ObservationIgnored private var levelTask: Task<Void, Never>?
    /// The stored hands-free choice is applied once per appearance of the screen.
    @ObservationIgnored private var storedPreferenceApplied = false
    /// Hands-free was started by the stored choice (not by a tap): a refused microphone then falls back to hold-to-talk.
    @ObservationIgnored private var autoStartedHandsFree = false
    /// Identifies the recording the current press started, so a finish that outlives its recording cannot stop a newer one.
    @ObservationIgnored private var activeRecordingToken: Int?

    var phase: VoicePhase { state.phase }
    var isBusy: Bool { state.isBusy }
    var microphoneUnavailable: Bool { state.microphoneUnavailable }
    var recorderStartFailed: Bool { state.recorderStartFailed }
    var isRecording: Bool {
        if case .recording = state.phase { return true }
        return false
    }
    var failure: TutorError? {
        if case let .failed(error) = state.phase { return error }
        return nil
    }

    /// `handsFreeTuning` is per use: Hector's `.hector` (1.2 s of quiet ends a turn) or Practice's `.practice` (2.5 s).
    init(handsFreeTuning: HandsFreeLoop.Tuning = .hector) {
        handsFree = HandsFreeLoop(tuning: handsFreeTuning)
    }

    func appeared() {
        addObservers()
        send(.appeared)
    }

    /// Throws an open recording away without judging it (Say it right plays a clip instead). Nothing is sent.
    func cancelRecording() {
        guard isRecording else { return }
        send(.disappeared)
        send(.appeared)
    }

    func disappeared() {
        storedPreferenceApplied = false
        // Leaving the screen (not locking the phone: SwiftUI does not disappear on lock) ends hands-free.
        setHandsFree(false)
        send(.disappeared)
        removeObservers()
    }

    /// Turns hands-free on or off. On: the microphone opens now if nothing else is happening, and again after each
    /// reply. Off: an open microphone is cancelled and the audio session is handed back when idle.
    func setHandsFree(_ on: Bool) {
        if !on { autoStartedHandsFree = false }
        let wasOn = handsFree.isOn
        runHandsFree(handsFree.handle(on ? .enable : .disable))
        // Only a session hands-free was holding is handed back: leaving any other voice screen must not stop a
        // podcast or a lesson's speech that is still playing.
        if !on, wasOn, state.phase.isQuiet { deactivateSession() }
    }

    /// The learner's own switch: turns hands-free on or off and remembers the choice for the next call on this device.
    /// Leaving the screen, ending the call and a campaign's last scene use `setHandsFree` and never change the choice.
    func learnerSetHandsFree(_ on: Bool) {
        HandsFreePreference().remember(on)
        setHandsFree(on)
    }

    /// Starts hands-free on a new call when the learner last left it on (and has already read the safety note).
    /// Called once the opening line has been spoken, so the microphone does not open under it. If the microphone
    /// turns out to be refused, it falls back to hold-to-talk for this call and the stored choice is kept.
    /// `sceneActive` is false when the app is backgrounded (a locked phone, another app in front): the call then stays
    /// hold-to-talk rather than opening a microphone nobody is looking at.
    func applyStoredHandsFreePreference(sceneActive: Bool) {
        guard !storedPreferenceApplied, !isHandsFreeOn else { return }
        storedPreferenceApplied = true
        guard sceneActive else { return }
        guard HandsFreePreference().shouldStartOn, !state.microphoneUnavailable else { return }
        autoStartedHandsFree = true
        setHandsFree(true)
    }

    /// The finished turn's transcript was empty (noise, not speech): hands-free pauses instead of listening again.
    func handsFreeHeardNoWords() { runHandsFree(handsFree.handle(.turnHadNoWords)) }

    /// The learner's pause or resume button.
    func toggleHandsFreePause() { runHandsFree(handsFree.handle(.togglePause)) }

    /// Returns true when the press actually started a recording attempt.
    /// DragGesture calls this on every .onChanged; the repeats are ignored.
    @discardableResult
    func pressBegan() -> Bool {
        guard state.canStartPress else { return false }
        pressBeganAt = Date()
        send(.pressBegan)
        return true
    }

    func pressEnded() { send(.pressEnded) }

    /// Ends a turn that did not come through `onCapture` (a typed one), so no spinner can outlive it. A no-op when the
    /// turn already moved on (the reply is playing, or a newer turn began).
    func turnFinished(_ generation: Int) { send(.turnFinished(generation: generation)) }

    /// Stops Hector's reply audio now, so a correction's "Hear it" is the only voice (one voice at a time). The turn
    /// moves on as if the reply had finished.
    func stopReplyPlayback() {
        guard case let .speaking(generation) = state.phase else { return }
        player?.stop()
        player = nil
        playbackDelegate = nil
        send(.playbackFinished(generation: generation))
    }

    /// Claims the session for the scene's opening line (OpenerPlayback.speak). Returns the generation to play it
    /// under with `play(_:generation:)`, or nil when a recording or turn is in progress or the screen is hidden.
    func beginOpener() -> Int? {
        guard state.canStartPress else { return nil }
        send(.openerRequested)
        return state.generation
    }

    /// Says a scene's opening line out loud in Alphonso's chosen voice for the course, through the same player as a
    /// reply (so his lips move with it). Practice and Campaigns call it when the call opens and when a new scene or
    /// conversation starts; `opener` is `ConversationSnapshot.pendingOpener`, nil once the learner has answered.
    /// Static openers are cached (OpenerSpeechCache), so returning to the call does not fetch or charge again.
    /// Hector's greeting (HectorView) passes `speaker: .hector`: his own chosen voice, never Alphonso's.
    /// `journeyDefaultVoice` is a journey step's own default (a Spain journey asks for a Spain voice): it applies only
    /// when the learner has chosen none (`JourneyVoice`); nil is every other call, and then nothing changes.
    func speakOpener(_ opener: String?, session: Session, course: Course, speaker: VoiceCharacter = .alphonso,
                     journeyDefaultVoice: String? = nil) async {
        let courseCode = course.wireCode
        let voiceID = journeyDefaultVoice.map {
            JourneyVoice.voice(prefs: VoicePrefsCache().load(), character: speaker, course: courseCode, defaultVoice: $0)
        } ?? VoicePrefsCache().voice(speaker, course: courseCode)
        await OpenerPlayback.speak(
            opener,
            begin: { beginOpener() },
            audio: { text in
                let speech = try await OpenerSpeechCache.shared.audio(text: text, voice: voiceID, course: courseCode) {
                    guard let accessToken = await session.freshAccessToken() else {
                        throw URLError(.userAuthenticationRequired)
                    }
                    let client = AIConversationClient(
                        baseURL: AppConfig.apiBaseURL,
                        accessToken: { accessToken },
                        refreshAccessToken: { await session.freshAccessToken(forceRefresh: true) })
                    return try await client.synthesizeSpeech(
                        text: text, voice: voiceID, course: courseCode, character: speaker)
                }
                // The call-start sound finishes before his first words.
                let wait = await SoundEffectsPlayer.shared.callCueRemaining()
                if wait > 0 { try? await Task.sleep(for: .seconds(wait)) }
                return speech
            },
            play: { audio, generation in play(audio, generation: generation) },
            withoutAudio: { generation in replyWithoutAudio(generation) })
    }

    func isCurrent(_ generation: Int) -> Bool { state.accepts(generation: generation) }

    /// Where the reply audio is, for the talking avatar's lips. nil unless a reply is playing right now.
    var replyPlayback: (time: TimeInterval, duration: TimeInterval)? {
        guard let player, player.isPlaying else { return nil }
        return (player.currentTime, player.duration)
    }

    /// The microphone level in dBFS while recording, nil otherwise (the avatar raises his brows on loud moments).
    func inputLevelDBFS() -> Double? { recorder.currentLevel() }

    func transcribed(_ generation: Int) { send(.transcribed(generation: generation)) }

    func fail(_ generation: Int, _ error: TutorError) { send(.failed(generation: generation, error)) }

    func replyWithoutAudio(_ generation: Int) { send(.replyReady(generation: generation, hasAudio: false)) }

    /// Plays a reply from the loudspeaker. Returns false if playback could not
    /// start; the turn itself still succeeded, so the caller shows a notice.
    /// A reply that arrives after the screen left is silently not played.
    @discardableResult
    func play(_ audio: Data, generation: Int) -> Bool {
        guard state.accepts(generation: generation) else { return true }
        send(.replyReady(generation: generation, hasAudio: true))
        do {
            try Self.configureForVoice()
            let newPlayer = try AVAudioPlayer(data: audio)
            let delegate = PlaybackDelegate { [weak self] in
                self?.send(.playbackFinished(generation: generation))
            }
            newPlayer.delegate = delegate
            player = newPlayer
            playbackDelegate = delegate
            if newPlayer.play() { return true }
        } catch {}
        send(.playbackFinished(generation: generation))
        return false
    }

    /// nonisolated: passed as VoiceRecorder.start's synchronous `configureSession`
    /// closure, which is not main-actor typed.
    nonisolated static func configureForVoice() throws {
        VoiceSessionHold.set(true) // before the category: sound effects must never switch it away mid-turn
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .default, options: categoryOptions)
        try session.setActive(true)
    }

    // MARK: - Effects

    private func send(_ event: VoiceSessionState.Event) {
        let before = state.phase
        for effect in state.handle(event) { run(effect) }
        guard state.phase != before else { return }
        // Always delivered, also while off, so the loop never starts from a stale phase.
        runHandsFree(handsFree.handle(.voicePhase(state.phase)))
    }

    private func runHandsFree(_ effects: [HandsFreeLoop.Effect]) {
        for effect in effects {
            switch effect {
            case .beginTurn: pressBegan()
            case .endTurn: pressEnded()
            case .cancelTurn: send(.interrupted)
            }
        }
        let status = handsFree.status
        if status != handsFreeStatus {
            handsFreeStatus = status
            // Paused holds nothing: hand the session back so other apps' audio can resume.
            if case .paused = status, state.phase.isQuiet { deactivateSession() }
        }
        updateLevelSampling()
        if autoStartedHandsFree, case .paused(.failure) = handsFree.status, state.microphoneUnavailable {
            setHandsFree(false)
        }
    }

    private var holdsSessionForHandsFree: Bool {
        switch handsFree.status {
        case .waiting, .listening, .hearing: return true
        case .off, .paused: return false
        }
    }

    private func deactivateSession() {
        try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
        VoiceSessionHold.set(false)
    }

    /// Feeds the recorder's level to hands-free ten times a second while it is on and recording.
    private func updateLevelSampling() {
        let wanted = handsFree.isOn && isRecording
        if wanted, levelTask == nil {
            levelTask = Task { [weak self] in
                while !Task.isCancelled {
                    guard let self else { return }
                    if let level = self.recorder.currentLevel() {
                        self.runHandsFree(self.handsFree.handle(.level(dBFS: level, at: CACurrentMediaTime())))
                    }
                    try? await Task.sleep(nanoseconds: 100_000_000)
                }
            }
        } else if !wanted, let task = levelTask {
            task.cancel()
            levelTask = nil
        }
    }

    private func run(_ effect: VoiceEffect) {
        switch effect {
        case .pauseOtherAudio:
            VoiceAudioHooks.pauseOtherAudio?()
        case let .requestPermission(generation):
            AVAudioApplication.requestRecordPermission { [weak self] granted in
                Task { @MainActor in
                    self?.send(.permissionResolved(generation: generation, granted: granted))
                }
            }
        case let .startRecorder(generation):
            do {
                activeRecordingToken = try recorder.start(configureSession: Self.configureForVoice)
                send(.recorderStarted(generation: generation))
            } catch {
                send(.recorderFailed(generation: generation))
            }
        case let .stopRecorderAndSubmit(generation):
            let pressElapsed = pressBeganAt.map { Date().timeIntervalSince($0) }
            let token = activeRecordingToken
            Task { await self.finishCapture(generation: generation, token: token, pressElapsed: pressElapsed) }
        case .cancelRecorder:
            activeRecordingToken = nil
            recorder.cancelIfRecording()
        case .stopPlayback:
            player?.stop()
            player = nil
            playbackDelegate = nil
        case .deactivateAudioSession:
            // Hands-free keeps the session between turns while it is listening: deactivating it would stop the
            // next turn from starting while the screen is locked. Pausing or turning it off hands it back.
            guard !holdsSessionForHandsFree else { return }
            // Hands the session back; .notifyOthersOnDeactivation lets other
            // apps' audio resume. PodcastAudioPlayer is never auto-resumed.
            try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
            VoiceSessionHold.set(false)
        }
    }

    private func finishCapture(generation: Int, token: Int?, pressElapsed: TimeInterval?) async {
        // Whatever onCapture does or throws, the busy phase ends here.
        defer { send(.turnFinished(generation: generation)) }
        // A quick tap or the hardware warm-up can finalize before anything was
        // captured (found live 2026-09-28): give the recorder its minimum run.
        if let remaining = recorder.remainingTimeToMinimumDuration() {
            try? await Task.sleep(nanoseconds: UInt64(remaining * 1_000_000_000))
        }
        // The recording this finish belongs to may have been cancelled, or replaced by a newer press, while it slept.
        guard let token, recorder.isCurrent(token) else { return }
        let captureElapsed = recorder.elapsedSinceStart()
        let audio = await recorder.stop(token: token)
        guard state.accepts(generation: generation) else { return }
        guard let audio, audio.count >= VoiceRecorder.minimumAudioBytes else {
            await onCapture?(.tooShort(generation: generation))
            return
        }
        // With the screen locked (hands-free), there is no audio while the turn is transcribed and answered, so
        // iOS could suspend the app mid-request. A background task keeps it running until the turn is done.
        let backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "hector-turn")
        defer { if backgroundTask != .invalid { UIApplication.shared.endBackgroundTask(backgroundTask) } }
        // TEMPORARY (2026-09-28): see AIConversationClient.transcribe's debugTiming.
        let debugTiming = "press=\(pressElapsed.map { String(format: "%.2f", $0) } ?? "?")" +
            " capture=\(captureElapsed.map { String(format: "%.2f", $0) } ?? "?")"
        await onCapture?(.audio(audio, generation: generation, debugTiming: debugTiming))
    }

    // MARK: - Interruptions and route changes

    private func addObservers() {
        guard observers.isEmpty else { return }
        let center = NotificationCenter.default
        let session = AVAudioSession.sharedInstance()
        observers.append(center.addObserver(
            forName: AVAudioSession.interruptionNotification, object: session, queue: .main
        ) { [weak self] notification in
            guard let raw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
            MainActor.assumeIsolated {
                self?.pauseHandsFreeForInterruption()
                self?.send(.interrupted)
            }
        })
        observers.append(center.addObserver(
            forName: AVAudioSession.routeChangeNotification, object: session, queue: .main
        ) { [weak self] notification in
            guard let raw = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                  AVAudioSession.RouteChangeReason(rawValue: raw) == .oldDeviceUnavailable else { return }
            // Headphones pulled mid-reply: stop rather than continue out loud.
            MainActor.assumeIsolated {
                self?.pauseHandsFreeForInterruption()
                self?.send(.outputRouteLost)
            }
        })
    }

    private func pauseHandsFreeForInterruption() {
        runHandsFree(handsFree.handle(.audioInterrupted))
    }

    private func removeObservers() {
        for observer in observers { NotificationCenter.default.removeObserver(observer) }
        observers = []
    }
}

private final class PlaybackDelegate: NSObject, AVAudioPlayerDelegate {
    private let onFinish: @MainActor () -> Void

    init(onFinish: @escaping @MainActor () -> Void) {
        self.onFinish = onFinish
    }

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.onFinish() }
    }

    func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        Task { @MainActor in self.onFinish() }
    }
}

private enum VoiceRecorderError: Error {
    case recordCallFailed
}

/// One held press: start() records to a fresh temp file; stop() finalizes it
/// and returns the bytes. Carries over every live-found fix from the four
/// screen-private recorders it replaces:
/// - wait for the delegate before reading the file (container metadata was
///   read mid-finalization, 2026-09-28);
/// - treat record() == false as a failure;
/// - keep RecordingState balanced on every path, so a real phone call still
///   resumes the podcast later.
@MainActor
final class VoiceRecorder: NSObject, AVAudioRecorderDelegate {
    /// Well above api/stt.ts's `file.size < 512` floor.
    static let minimumAudioBytes = 4_096
    private static let minimumDuration: TimeInterval = 0.4

    private var recorder: AVAudioRecorder?
    private var fileURL: URL?
    private var startedAt: Date?
    private var finishContinuation: CheckedContinuation<Void, Never>?
    /// The recorder whose stop the continuation above is waiting for.
    private var stoppingRecorder: ObjectIdentifier?
    private var nextToken = 0
    private(set) var activeToken: Int?

    /// Starts a recording and returns its token. Only `stop(token:)` with that token can finish it.
    func start(configureSession: () throws -> Void) throws -> Int {
        // A leftover recording never leaks RecordingState's counter.
        cancelIfRecording()
        // Before touching the session, so the podcast player's interruption
        // handler sees an in-app mic takeover. See RecordingState.
        RecordingState.shared.began()
        do {
            try configureSession()
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".m4a")
            let settings: [String: Any] = [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVSampleRateKey: 44_100,
                AVNumberOfChannelsKey: 1,
                AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue,
            ]
            let newRecorder = try AVAudioRecorder(url: url, settings: settings)
            newRecorder.delegate = self
            // Read by hands-free mode only; metering costs nothing measurable.
            newRecorder.isMeteringEnabled = true
            guard newRecorder.record() else { throw VoiceRecorderError.recordCallFailed }
            recorder = newRecorder
            fileURL = url
            startedAt = Date()
            nextToken += 1
            activeToken = nextToken
            return nextToken
        } catch {
            RecordingState.shared.ended()
            throw error
        }
    }

    func isCurrent(_ token: Int) -> Bool { activeToken == token }

    /// The current input level in dBFS (-160 silent, 0 loudest), or nil when not recording.
    func currentLevel() -> Double? {
        guard let recorder, recorder.isRecording else { return nil }
        recorder.updateMeters()
        return Double(recorder.averagePower(forChannel: 0))
    }

    func remainingTimeToMinimumDuration() -> TimeInterval? {
        guard let startedAt else { return nil }
        let remaining = Self.minimumDuration - Date().timeIntervalSince(startedAt)
        return remaining > 0 ? remaining : nil
    }

    /// TEMPORARY (2026-09-28): call before stop(), which clears startedAt.
    func elapsedSinceStart() -> TimeInterval? {
        guard let startedAt else { return nil }
        return Date().timeIntervalSince(startedAt)
    }

    /// Finishes the recording `token` started and returns its bytes. A token that is no longer current (cancelled,
    /// or replaced by a newer press) returns nil and touches nothing.
    func stop(token: Int) async -> Data? {
        guard token == activeToken, let recorder, let fileURL else { return nil }
        RecordingState.shared.ended()
        // Detach before waiting, so a new press that starts meanwhile is never clobbered.
        activeToken = nil
        self.recorder = nil
        self.fileURL = nil
        startedAt = nil
        await withCheckedContinuation { continuation in
            finishContinuation = continuation
            stoppingRecorder = ObjectIdentifier(recorder)
            recorder.stop()
        }
        guard let data = try? Data(contentsOf: fileURL) else { return nil }
        try? FileManager.default.removeItem(at: fileURL)
        return data
    }

    /// For a screen torn down mid-hold (no .onEnded) or an interruption.
    /// No-op when nothing is recording.
    func cancelIfRecording() {
        guard let recorder else { return }
        activeToken = nil
        recorder.stop()
        self.recorder = nil
        if let fileURL { try? FileManager.default.removeItem(at: fileURL) }
        fileURL = nil
        startedAt = nil
        RecordingState.shared.ended()
    }

    nonisolated func audioRecorderDidFinishRecording(_ recorder: AVAudioRecorder, successfully flag: Bool) {
        let finished = ObjectIdentifier(recorder)
        Task { @MainActor in
            // Only the recorder a stop is waiting for finishes it; a cancelled one's callback is ignored.
            guard self.stoppingRecorder == finished else { return }
            self.stoppingRecorder = nil
            self.finishContinuation?.resume()
            self.finishContinuation = nil
        }
    }
}

/// The talk control every voice screen uses: hold to talk, or tap to start and tap to stop. The gesture lives on a
/// stable outer container, and the colour-changing circle inside is purely
/// visual: a view that changes its own appearance in response to state its
/// own gesture just set can reset the recognizer and fire a false release
/// (found live 2026-09-29). Direct touch with activation lets VoiceOver users
/// hold it (double-tap and hold) without exploratory swipes starting a recording.
///
/// Owner decision 2026-12-02 ("yes and also we should add hands free option too , no ?"): a press released sooner than
/// `SayItRight.latchSeconds` is a TAP and latches the recording on; the next tap, or a long hold's release, sends it
/// (the same rule as Say it right). A VoiceOver or Switch Control activation toggles, so nothing needs a held press.
struct HoldToTalkButton: View {
    let isRecording: Bool
    let idleColor: Color
    let recordingColor: Color
    var iconColor: Color = .white
    /// The icon while recording, when the recording fill needs a different one (a light fill wants a dark icon).
    var recordingIconColor: Color?
    let accessibilityLabel: String
    let onPress: () -> Void
    let onRelease: () -> Void
    @State private var latch = TalkLatch()
    /// True while a finger is down on the button; when it goes false the press is over, however it ended.
    @GestureState private var fingerDown = false
    /// When a VoiceOver or Switch Control activation last toggled the button.
    @State private var lastActionAt = Date.distantPast

    var body: some View {
        Color.clear
            .frame(width: 72, height: 72)
            .contentShape(Circle())
            .overlay(
                Circle()
                    .fill(isRecording ? recordingColor : idleColor)
                    .overlay(Image(systemName: "mic.fill").foregroundStyle(isRecording ? (recordingIconColor ?? iconColor) : iconColor).font(.title2))
                    .allowsHitTesting(false)
            )
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(accessibilityLabel)
            .accessibilityValue(isRecording ? TalkInput.stateRecording : TalkInput.stateReady)
            .accessibilityHint(TalkInput.hint)
            .accessibilityAddTraits(.isButton)
            .accessibilityDirectTouch(true, options: .requiresActivation)
            .gesture(
                DragGesture(minimumDistance: 0)
                    .updating($fingerDown) { _, down, _ in down = true }
                    .onChanged { _ in
                        // An activation by VoiceOver can also arrive as a touch; it is the same press, not a second one.
                        guard Date().timeIntervalSince(lastActionAt) > 0.5 else { return }
                        if latch.pressStartedAt == nil { _ = latch.press(recording: isRecording, now: Date()) }
                        onPress()
                    }
                    .onEnded { _ in
                        // A quick first tap latches the recording on; a second tap or a long hold sends it.
                        if latch.release(now: Date(), completed: true) { onRelease() }
                    }
            )
            .onChange(of: fingerDown) { _, down in
                guard !down else { return }
                // The finger is up. A normal end has already been handled by onEnded; if THIS press is still open a moment
                // later the gesture was cancelled (a call, a system sheet), so the turn ends like it does on Android and
                // the web instead of recording on to the cap. Keyed to the press, so a new press inside the pause is
                // left alone; the pause covers either order of the two callbacks.
                let id = latch.pressID
                Task {
                    try? await Task.sleep(for: .milliseconds(80))
                    if latch.cancel(ifPressID: id, now: Date()) { onRelease() }
                }
            }
            .accessibilityAction {
                // VoiceOver and Switch Control: an activation toggles, so recording never needs hold-and-drag.
                lastActionAt = Date()
                latch.reset()
                if isRecording { onRelease() } else { onPress() }
            }
            .task(id: isRecording) {
                // A recording left running by a tap stops and sends itself, as the exercises' rings do.
                guard isRecording else { return }
                try? await Task.sleep(for: .seconds(TalkInput.maxRecordSeconds))
                if !Task.isCancelled && isRecording { onRelease() }
            }
    }
}

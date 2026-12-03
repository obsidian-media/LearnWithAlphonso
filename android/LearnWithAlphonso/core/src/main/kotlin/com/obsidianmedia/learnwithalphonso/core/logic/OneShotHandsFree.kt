package com.obsidianmedia.learnwithalphonso.core.logic

/**
 * The words of hands-free on the one-shot exercises (Say it right, Say the picture, the lesson speaking card, the
 * phrasebook), the same on the web and iPhone (`tests/fixtures/one-shot-hands-free-copy.json`; a guard keeps them
 * identical). The paused lines are calls' own ([HandsFreeCopy]).
 */
object OneShotHandsFreeCopy {
    fun firstUseBody(partner: String): String =
        "$partner listens after each word and checks it when you pause, while this screen stays open. It pauses after 8 seconds of quiet and after background noise, and anything it hears is sent for transcription like a held recording. Don't use it while driving or anywhere you need your full attention. Best with earbuds or a quiet room."
    const val SUBTITLE_OFF = "Talks back and listens for you"
    const val SUBTITLE_ON = "On"
    const val SUBTITLE_PAUSED = "On, paused"
    const val WAITING = "Your turn in a moment"
    const val LISTENING = "Listening. Just say it."
    const val CHECKING = "Checking"
    fun nextIn(seconds: Int): String = "Next word in $seconds…"
    const val NEXT_NOW = "Next now"
    const val LOOP_BACK = "Back to the first phrase"

    /** The line under a one-shot exercise's mic while hands-free is on (null when there is nothing to say). */
    fun statusLine(status: HandsFreeLoop.Status): String? = when (status) {
        HandsFreeLoop.Status.Off -> null
        HandsFreeLoop.Status.Waiting -> WAITING
        HandsFreeLoop.Status.Listening -> LISTENING
        else -> HandsFreeCopy.statusLine(status)
    }

    /** The switch's own second line. */
    fun subtitle(status: HandsFreeLoop.Status): String = when {
        status == HandsFreeLoop.Status.Off -> SUBTITLE_OFF
        status is HandsFreeLoop.Status.Paused -> SUBTITLE_PAUSED
        else -> SUBTITLE_ON
    }
}

/**
 * The one-shot exercises share ONE hands-free setting, separate from calls'. Owner decision 2026-12-02: "to keep it
 * simple, all one-shot screens share ONE hands-free setting ... turning it on in one place turns it on everywhere,
 * remembered per device, with the same once-per-device safety note. Separate from calls' hands-free."
 */
class OneShotHandsFreePreference(private val store: HandsFreeStore) {
    val isOn: Boolean get() = store.getBoolean(KEY, false)
    fun remember(on: Boolean) = store.putBoolean(KEY, on)

    /** On, and the once-per-device safety note was already confirmed (so the note can never be skipped). */
    val shouldStartOn: Boolean get() = isOn && store.getBoolean(HandsFreeCopy.NOTE_SEEN_KEY, false)

    companion object { const val KEY = "handsFree.oneShot.v1" }
}

/** What a one-shot screen asks of the voice engine, as pure rules so they can be tested. */
object OneShotHandsFreeRule {
    /** Hands-free listens only while the learner has it on, the screen waits for an answer, and the word is not playing. */
    fun shouldListen(switchOn: Boolean, waitingForAnswer: Boolean, modelPlaying: Boolean): Boolean =
        switchOn && waitingForAnswer && !modelPlaying

    /**
     * The word is being said to the learner: asked for but not yet started, being fetched, or playing. A clip that is
     * merely "playing" is not enough (it is set only after the TTS fetch), so the mic would open under the prompt.
     */
    fun wordBeingSaid(awaitingFirstWord: Boolean, preparing: Boolean, playing: Boolean): Boolean = awaitingFirstWord || preparing || playing

    /** Until hands-free has asked for the round's word, the screen is not yet waiting for an answer. */
    fun awaitingFirstWord(switchOn: Boolean, isAsk: Boolean, saidRound: Int?, round: Int): Boolean = switchOn && isAsk && saidRound != round

    /** The next word comes by itself this long after a result (Reduce Motion waits for Next instead). */
    const val AUTO_ADVANCE_MS = 2_000L

    /** The phrasebook row after [from], and whether that loops back to the first (which it says out loud). */
    fun nextLoopRow(from: Int, count: Int): Pair<Int, Boolean> {
        val row = (from + 1) % maxOf(count, 1)
        return row to (row == 0 && count > 1)
    }
}

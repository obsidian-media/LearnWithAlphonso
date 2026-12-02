package com.obsidianmedia.learnwithalphonso.core.logic

/**
 * The words of the "Leave this lesson?" and "Leave the placement test?" confirmations and the out-of-hearts "Not now".
 * They are the ones in tests/fixtures/lesson-leave-copy.json (the one source the web, iOS and Android tests all read),
 * so a reworded line shows up as a red test on every platform.
 */
object LessonLeaveCopy {
    data class Confirmation(val title: String, val body: String, val stay: String, val leave: String)

    val LESSON = Confirmation(
        title = "Leave this lesson?",
        body = "You will lose your progress in this lesson. Anything you got wrong still comes back in Review.",
        stay = "Keep going",
        leave = "Leave lesson",
    )

    val PLACEMENT = Confirmation(
        title = "Leave the placement test?",
        body = "Your answers so far will not be saved. You can take the test later from Learn.",
        stay = "Keep going",
        leave = "Leave test",
    )

    const val OUT_OF_HEARTS_NOT_NOW = "Not now"

    /** Whether closing needs a confirmation: only once something would be lost. */
    fun needsConfirmation(answered: Int): Boolean = answered > 0
}

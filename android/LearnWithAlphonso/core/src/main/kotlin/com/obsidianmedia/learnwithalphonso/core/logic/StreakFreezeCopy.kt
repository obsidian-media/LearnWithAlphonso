package com.obsidianmedia.learnwithalphonso.core.logic

/**
 * The words and the little rules of the streak-freeze explainer and the "your freeze saved your streak" card. The
 * strings are the ones in tests/fixtures/streak-freeze-copy.json (the one source the web, iOS and Android tests all
 * read), so a reworded line shows up as a red test on every platform.
 */
object StreakFreezeCopy {
    data class Fact(val title: String, val body: String)

    const val SHEET_TITLE = "Streak freezes"
    const val SHEET_SUBTITLE = "Each one covers one missed day"
    const val SHEET_DONE = "Got it"

    val FACTS: List<Fact> = listOf(
        Fact("Miss one day, keep your streak.", "A freeze is used on its own when you come back after one missed day. Nothing to tap."),
        Fact("Earn one every 10 days.", "Hit day 10, 20, 30 and so on."),
        Fact("Only covers one day.", "Miss two days in a row and the streak starts over."),
        Fact("Friends can gift one.", "Open a friend to send yours."),
    )

    const val SAVED_KICKER = "Streak saved"
    const val SAVED_TITLE = "Your freeze saved your streak"
    const val SAVED_DONE = "Nice"

    /** The next streak length that earns a freeze: the next multiple of 10 above [streak]. */
    fun nextMilestone(streak: Int): Int = (streak.coerceAtLeast(0) / 10 + 1) * 10

    /** The one line under the status row while the learner has none. */
    fun zeroFreezesLine(streak: Int): String = "Reach a ${nextMilestone(streak)}-day streak to earn one."

    fun countText(freezes: Int): String = "$freezes streak freeze${if (freezes == 1) "" else "s"}"

    /** [savedToday]: the freeze was spent for the day that just ended (the learner's local day is today). */
    fun savedBody(savedToday: Boolean, streak: Int, freezes: Int): String {
        val left = when (freezes) {
            0 -> "No freezes left."
            1 -> "1 freeze left."
            else -> "$freezes freezes left."
        }
        return if (savedToday) "You missed yesterday, so a freeze covered it. Streak still $streak. $left"
        else "You missed a day, so a freeze covered it. Your streak is $streak. $left"
    }

    /** Show the card for a saved day the learner has not yet dismissed. */
    fun shouldShowSaved(savedOn: String?, seenOn: String?): Boolean = savedOn != null && savedOn != seenOn
}

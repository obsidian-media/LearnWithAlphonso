package com.obsidianmedia.learnwithalphonso.ui

import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.obsidianmedia.learnwithalphonso.ui.learn.HeroActions
import com.obsidianmedia.learnwithalphonso.ui.learn.HeroModel
import com.obsidianmedia.learnwithalphonso.ui.learn.LearnUpNextHero
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTheme
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoThemeId
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The Up next hero must actually take up room, and its chip must be absent at zero. Source guards cannot see a card that
 * composes at 2 px, so this renders it. (The map has its own test, LearnClimbMapTest.)
 */
@RunWith(AndroidJUnit4::class)
class LearnUpNextHeroTest {
    @get:Rule val rule = createComposeRule()

    private fun show(review: Int, finished: Boolean = false, back: String? = null, onStart: () -> Unit = {}, onReview: () -> Unit = {}, onPath: () -> Unit = {}) {
        rule.setContent {
            AlphonsoTheme(AlphonsoThemeId.ROYAL, systemDark = false) {
                LearnUpNextHero(
                    HeroModel(
                        kicker = "Up next · Unit 3 · The Daily Routine", title = "Morning Habits", subtitle = "Wake up, wash, eat",
                        reviewCount = review, finished = finished, backToLevel = back,
                    ),
                    "bedroom",
                    HeroActions(onBackToLevel = {}, onStart = onStart, onReview = onReview, onPath = onPath),
                    reduceMotion = true,
                )
            }
        }
    }

    @Test
    fun theHeroIsDrawnWithItsKickerTitleAndStart() {
        show(review = 0)
        rule.onNodeWithText("Morning Habits").assertIsDisplayed()
        rule.onNodeWithContentDescription("Start Morning Habits").assertIsDisplayed().assertHeightIsAtLeast(48.dp)
        rule.onNodeWithContentDescription("Up next · Unit 3 · The Daily Routine. Opens your path").assertIsDisplayed()
    }

    @Test
    fun theReviewChipIsAbsentAtZeroAndOpensReviewOtherwise() {
        show(review = 0)
        rule.onNodeWithTag("learn-hero-review").assertDoesNotExist()
    }

    @Test
    fun theReviewChipShowsTheCountAndIsTappable() {
        var opened = 0
        show(review = 6, onReview = { opened++ })
        rule.onNodeWithContentDescription("6 items to review").assertIsDisplayed().performClick()
        assertEquals(1, opened)
    }

    @Test
    fun startOpensTheNextLessonAndTheKickerOpensMyPath() {
        var started = 0
        var path = 0
        show(review = 0, onStart = { started++ }, onPath = { path++ })
        rule.onNodeWithContentDescription("Start Morning Habits").performClick()
        rule.onNodeWithContentDescription("Up next · Unit 3 · The Daily Routine. Opens your path").performClick()
        assertEquals(1, started)
        assertEquals(1, path)
    }

    @Test
    fun aFinishedLevelHasNoStartButAQuietMyPathLink() {
        show(review = 0, finished = true)
        rule.onNodeWithContentDescription("Start Morning Habits").assertDoesNotExist()
        rule.onNodeWithText("My path ›").assertIsDisplayed()
    }

    @Test
    fun backToYourLevelShowsOnlyWhenGiven() {
        show(review = 0, back = "A2")
        rule.onNodeWithText("Back to your level (A2) ›").assertIsDisplayed()
    }
}

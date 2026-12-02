package com.obsidianmedia.learnwithalphonso.ui

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Screen-edge behaviour (keyboard, 3-button bar, cover, window colour). Compose is not run on the JVM, so these read the
 * source; each check returns the list of problems and is proved red by a mutation (see the *_detects_* tests).
 */
class EdgeInsetsSourceGuardsTest {
    private val base = File("src/main/java/com/obsidianmedia/learnwithalphonso")
    private fun read(p: String) = File(base, p).readText().replace("\r\n", "\n")

    fun insetProblems(root: String): List<String> {
        val out = mutableListOf<String>()
        if (root.contains("calculateBottomPadding")) out += "inset logic is padding-based again (misfires with the mini-player)"
        if (!root.contains("Column(if (showBar) Modifier else Modifier.navigationBarsPadding())")) out += "the bottom bar does not clear the nav bar off the tabs, keyed on showBar"
        if (!root.contains(".imePadding()")) out += "no imePadding on the NavHost"
        return out
    }

    fun coverProblems(root: String): List<String> =
        if (!Regex("""if \(coverShown\) Modifier\.clearAndSetSemantics \{ \}""").containsMatchIn(root)) listOf("the app under a cover is no longer hidden from TalkBack") else emptyList()

    fun windowProblems(main: String): List<String> {
        val out = mutableListOf<String>()
        if (!main.contains("LaunchedEffect(windowSurface) { window.setBackgroundDrawable")) out += "the window background is not keyed on the palette colour"
        if (!main.contains("AlphonsoTokens.colors(paletteId, systemDark).surface")) out += "the window background no longer follows the palette"
        if (main.contains("SideEffect {")) out += "a SideEffect runs on every recomposition"
        return out
    }

    @Test fun insets_are_keyed_on_the_tab_bar() = assertEquals(emptyList<String>(), insetProblems(read("ui/RootScreen.kt")))
    @Test fun a_cover_hides_the_app_beneath() = assertEquals(emptyList<String>(), coverProblems(read("ui/RootScreen.kt")))
    @Test fun window_background_follows_the_palette() = assertEquals(emptyList<String>(), windowProblems(read("MainActivity.kt")))

    @Test fun detects_padding_based_inset() {
        val bad = read("ui/RootScreen.kt").replace("Column(if (showBar) Modifier else Modifier.navigationBarsPadding())", "val noBar = padding.calculateBottomPadding() == 0.dp")
        assertEquals(2, insetProblems(bad).size)
    }
    @Test fun detects_removed_cover_clearing() = assertEquals(1, coverProblems(read("ui/RootScreen.kt").replace("clearAndSetSemantics { }", "semantics { }")).size)
    @Test fun detects_unkeyed_window_background() =
        assertEquals(2, windowProblems(read("MainActivity.kt").replace("LaunchedEffect(windowSurface) {", "SideEffect {")).size)
}

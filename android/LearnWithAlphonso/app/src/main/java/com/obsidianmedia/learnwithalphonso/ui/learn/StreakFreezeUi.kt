package com.obsidianmedia.learnwithalphonso.ui.learn

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.LooksOne
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.unit.dp
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import kotlinx.coroutines.delay
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import com.obsidianmedia.learnwithalphonso.core.logic.StreakFreezeCopy
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

private val FACT_ICONS: List<ImageVector> = listOf(Icons.Filled.CalendarMonth, Icons.Filled.Star, Icons.Filled.LooksOne, Icons.Filled.CardGiftcard)

/**
 * "How streak freezes work" (A1): a tinted block with the shield, the count and the one-line promise, then the four facts, then
 * Got it. Reads its words from [StreakFreezeCopy], the same ones the web and iOS tests pin to the shared fixture.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StreakFreezeSheet(freezes: Int, onDismiss: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    ModalBottomSheet(
        onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
    ) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s4),
            verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s4),
        ) {
            Text(StreakFreezeCopy.SHEET_TITLE, style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(AlphonsoTokens.Radius.bubble)).background(ds.actionTint).padding(AlphonsoTokens.Space.s4)
                    .semantics(mergeDescendants = true) { },
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
            ) {
                Icon(Icons.Filled.Shield, contentDescription = null, tint = ds.actionText, modifier = Modifier.size(AlphonsoTokens.Space.s8))
                Column(Modifier.weight(1f)) {
                    Text(StreakFreezeCopy.countText(freezes), style = BodyType, fontWeight = FontWeight.Bold, color = ds.ink)
                    Text(StreakFreezeCopy.SHEET_SUBTITLE, style = FootnoteType, color = ds.inkSoft)
                }
            }
            StreakFreezeCopy.FACTS.forEachIndexed { i, fact ->
                Row(
                    Modifier.fillMaxWidth().semantics(mergeDescendants = true) { },
                    verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
                ) {
                    Icon(
                        FACT_ICONS[i % FACT_ICONS.size], contentDescription = null, tint = ds.actionText,
                        modifier = Modifier.size(AlphonsoTokens.Space.s8 + AlphonsoTokens.Space.s2).clip(CircleShape).background(ds.actionTint).padding(AlphonsoTokens.Space.s2),
                    )
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
                        Text(fact.title, style = BodyType, fontWeight = FontWeight.Bold, color = ds.ink)
                        Text(fact.body, style = FootnoteType, color = ds.inkSoft)
                    }
                }
            }
            AlphonsoPrimaryButton(StreakFreezeCopy.SHEET_DONE, onDismiss)
        }
    }
}

/** How long the "your freeze saved your streak" toast stays before it leaves by itself. */
internal const val FREEZE_SAVED_TOAST_MS = 6000L

/**
 * "Your freeze saved your streak" (A2), a toast over the top of Learn (it used to be a card above the lessons): the kicker and
 * title as one spoken group with the body under them, and a Nice button. It leaves after [FREEZE_SAVED_TOAST_MS] or on a tap,
 * and either way [onDone] stores the day as seen (the same record as before), so the same day never shows twice. The words
 * and the body come from [StreakFreezeCopy].
 */
@Composable
fun FreezeSavedToast(body: String, onDone: () -> Unit, modifier: Modifier = Modifier) {
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.bubble)
    LaunchedEffect(body) {
        delay(FREEZE_SAVED_TOAST_MS)
        onDone()
    }
    Row(
        modifier.fillMaxWidth().clip(shape).background(ds.heroA).border(1.dp, ds.line, shape)
            .clickable(role = Role.Button, onClickLabel = StreakFreezeCopy.SAVED_DONE, onClick = onDone)
            .padding(AlphonsoTokens.Space.s3)
            .semantics(mergeDescendants = true) {
                contentDescription = "${StreakFreezeCopy.SAVED_KICKER}. ${StreakFreezeCopy.SAVED_TITLE}. $body"
                liveRegion = LiveRegionMode.Polite
            },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
    ) {
        Text("\u2744\uFE0F", style = TitleType, modifier = Modifier.clearAndSetSemantics { })
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1)) {
            Text(StreakFreezeCopy.SAVED_KICKER.uppercase(), style = OverlineType, color = ds.onHeroKick, modifier = Modifier.clearAndSetSemantics { })
            Text(StreakFreezeCopy.SAVED_TITLE, style = HeadlineType, color = ds.onHero, modifier = Modifier.clearAndSetSemantics { })
            Text(body, style = FootnoteType, color = ds.onHeroSoft, modifier = Modifier.clearAndSetSemantics { })
        }
        Text(StreakFreezeCopy.SAVED_DONE, style = FootnoteType, color = ds.onHeroKick, modifier = Modifier.clearAndSetSemantics { })
    }
}

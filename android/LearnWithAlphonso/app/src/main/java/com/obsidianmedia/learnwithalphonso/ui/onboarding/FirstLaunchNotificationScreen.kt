package com.obsidianmedia.learnwithalphonso.ui.onboarding

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.logic.FirstLaunchNotificationCopy as Copy
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.rememberFirstRunAsset
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.foundation.layout.Box
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.launch

/**
 * The one-time notification explanation screen (FirstLaunchNotificationView.swift), shown once right after sign-up and
 * onboarding finish. Owner decision, quoted so a later review does not undo it: "we should do allow notification in a way
 * that when user start the app for the first time it should ask them not when they open a specific feature". This REVERSES
 * PR #349's in-context-only ask; the in-context cards stay only as a quiet fallback for people who tap "Not now" here.
 *
 * "Allow notifications" shows the Android 13+ system permission dialog (below 13 there is none; it just turns the three
 * switches on) through the one shared flow, [com.obsidianmedia.learnwithalphonso.notifications.NotificationCards]. "Not
 * now" records the answer and goes straight on. Either way it never shows again for this account.
 */
@Composable
fun FirstLaunchNotificationScreen(container: AppContainer, onFinish: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    // Not backed out of: the two buttons are the way out, and either one records the answer.
    BackHandler { }

    Column(
        Modifier.fillMaxSize().background(ds.surface).systemBarsPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Alphonso, from the art the Practice call already ships (assets/avatar).
        rememberFirstRunAsset("avatar/base.webp")?.let {
            // Royal night only (Meadow has no night): the same faint rim light as in the lesson and first run (a blurred
            // halo; Modifier.blur does nothing below Android 12, so there it is absent).
            Box(contentAlignment = Alignment.Center) {
                if (ds.surface == AlphonsoTokens.royalNight.surface) {
                    Image(
                        it, null, contentScale = ContentScale.Fit, colorFilter = ColorFilter.tint(ds.choice, BlendMode.SrcIn),
                        modifier = Modifier.height(AlphonsoTokens.Space.s12 * 3).blur(10.dp).alpha(0.38f).clearAndSetSemantics { },
                    )
                }
                Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.height(AlphonsoTokens.Space.s12 * 3).clearAndSetSemantics { })
            }
        }
        Text(Copy.TITLE, style = TitleType, color = ds.brand, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
        Text(Copy.SUBTITLE, style = BodyType, color = ds.inkSoft, textAlign = TextAlign.Center)
        DsCard(Modifier.fillMaxWidth()) {
            Copy.BENEFITS.forEach { benefit ->
                Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { }) {
                    Text(benefit.title, style = HeadlineType, color = ds.ink)
                    Text(benefit.note, style = FootnoteType, color = ds.inkSoft)
                }
            }
        }
        AlphonsoPrimaryButton(
            Copy.ALLOW,
            onClick = {
                if (busy) return@AlphonsoPrimaryButton
                busy = true
                scope.launch {
                    try {
                        container.notificationCards.acceptFirstLaunch()
                    } finally {
                        busy = false
                        onFinish()
                    }
                }
            },
            enabled = !busy,
            busy = busy,
        )
        AlphonsoSecondaryButton(
            Copy.NOT_NOW,
            onClick = {
                container.notificationCards.declineFirstLaunch()
                onFinish()
            },
            enabled = !busy,
        )
        Text(Copy.FOOTER, style = CaptionType, color = ds.inkSoft, textAlign = TextAlign.Center)
    }
}

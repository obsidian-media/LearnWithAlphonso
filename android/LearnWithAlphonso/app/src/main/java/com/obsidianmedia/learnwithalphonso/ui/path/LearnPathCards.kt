package com.obsidianmedia.learnwithalphonso.ui.path

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

/*
 * Learn no longer carries path cards (Learn tab "Option A", lessons first): "Your path is ready" is a one-time sheet
 * (PathReadySheetUi), "Today" lives on My path, and "Fix before it sticks" is the Up next hero's review chip. What is left here
 * are the two rehearsal rows that Practice's "Your rehearsal" section draws: the pinned item and the "+N more" link.
 */

/** "+1 more rehearsal" / "Your rehearsals (2)": a text link with a 48 dp touch target and its count in the label. */
@Composable
internal fun MoreRehearsalsLink(label: String, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Row(
        Modifier.fillMaxWidth().defaultMinSize(minHeight = AlphonsoTokens.Space.minTouch)
            .clickable(role = Role.Button, onClickLabel = "Open your rehearsals", onClick = onClick)
            .padding(horizontal = AlphonsoTokens.Space.s1),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = FootnoteType, color = ds.actionText)
    }
}

/** The rehearsal's pinned row (the server's words). Highlighted so it is the first thing seen. */
@Composable
internal fun PinnedRow(item: com.obsidianmedia.learnwithalphonso.core.rehearsal.PinnedItem, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control)
    Column(
        Modifier.fillMaxWidth().clip(shape).background(ds.flameTint)
            .clickable(role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = AlphonsoTokens.Space.minTouch).padding(horizontal = AlphonsoTokens.Space.s3, vertical = AlphonsoTokens.Space.s2),
    ) {
        Text(item.title, style = HeadlineType, color = ds.ink)
        Text(item.subtitle + if (item.minutes > 0) " · ${item.minutes} min" else "", style = CaptionType, color = ds.inkSoft)
    }
}

package com.obsidianmedia.learnwithalphonso.ui.journey

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DatePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyDates
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyText
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoPrimaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsChip
import com.obsidianmedia.learnwithalphonso.ui.components.DsChipRow
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.rehearsal.selectedDay
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/** The days a journey may be dated: from the learner's today (the server's) to 540 days ahead. */
@OptIn(ExperimentalMaterial3Api::class)
private fun journeyDays(today: LocalDate) = object : SelectableDates {
    override fun isSelectableDate(utcTimeMillis: Long): Boolean {
        val d = Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate()
        return !d.isBefore(today) && !d.isAfter(today.plusDays(JourneyDates.MAX_DAYS_AHEAD))
    }
}

/**
 * "When is the real thing?" The same sheet starts a journey and changes its date. [today] is the learner's today as the SERVER gave it
 * (the journey's own `today`): every "N days from now" starts there, never at the device clock, so the sum matches the plan.
 * [onSubmit] answers the line to show (a refusal) or null once it worked.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JourneyDateSheet(
    title: String, dateLabel: String, today: String, initialDate: String?, compressed: Boolean, submitLabel: String, text: JourneyText,
    onSubmit: suspend (anchorDate: String?) -> String?, onClose: () -> Unit,
) {
    val ds = LocalAlphonsoTokens.current
    val scope = rememberCoroutineScope()
    // No device-clock fallback: a day the server did not give is not a day to plan from, so the sheet does not open.
    val todayDay = remember(today) { JourneyDates.parse(today) } ?: run { androidx.compose.runtime.SideEffect { onClose() }; return }
    var hasDate by rememberSaveable { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val picker = rememberDatePickerState(
        initialSelectedDateMillis = JourneyDates.parse(initialDate)?.atStartOfDay(ZoneOffset.UTC)?.toInstant()?.toEpochMilli(),
        selectableDates = journeyDays(todayDay),
    )
    val date = picker.selectedDay()
    val usable = !hasDate || (date != null && JourneyDates.usable(date, today))
    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()
    ModalBottomSheet(
        onDismissRequest = onClose, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = ds.surface,
        shape = RoundedCornerShape(topStart = AlphonsoTokens.Radius.sheet, topEnd = AlphonsoTokens.Radius.sheet),
    ) {
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(horizontal = AlphonsoTokens.Space.gutter).padding(bottom = AlphonsoTokens.Space.s6),
            verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3),
        ) {
            Text(title, style = TitleType, color = ds.ink, modifier = Modifier.semantics { heading() })
            Text(text.line("date_intro"), style = FootnoteType, color = ds.inkSoft)
            DsChipRow {
                DsChip(text.line("date_have"), selected = hasDate, onClick = { hasDate = true })
                DsChip(text.line("date_not_sure"), selected = !hasDate, onClick = { hasDate = false })
            }
            if (hasDate) {
                Text(dateLabel, style = FootnoteType, color = ds.ink)
                DatePicker(picker, showModeToggle = false, title = null, headline = null)
                val line = date?.let { text.daysLine(it, today) }
                if (line != null) Text(line, style = FootnoteType, color = ds.ink, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                else if (date != null && JourneyDates.daysBetween(today, date)?.let { it < 0 } == true) {
                    Text(text.line("date_passed"), style = FootnoteType, color = ds.wrongInk, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                }
            } else {
                Text(text.line("date_not_sure_note"), style = FootnoteType, color = ds.inkSoft)
            }
            if (compressed && hasDate) Text(text.line("date_compressed"), style = FootnoteType, color = ds.inkSoft)
            error?.let { Text(it, style = FootnoteType, color = ds.wrongInk, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive }) }
            AlphonsoPrimaryButton(submitLabel, {
                if (!busy && usable) scope.launch {
                    busy = true; error = null
                    error = onSubmit(if (hasDate) date else null)
                    busy = false
                }
            }, enabled = usable, busy = busy)
            Text(text.line("date_change_later"), style = FootnoteType, color = ds.inkSoft)
        }
    }
}

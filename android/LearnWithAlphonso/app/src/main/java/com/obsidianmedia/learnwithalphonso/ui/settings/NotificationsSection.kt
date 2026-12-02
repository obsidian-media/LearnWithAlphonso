package com.obsidianmedia.learnwithalphonso.ui.settings

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPolicy
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefs
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationPrefsPatch
import com.obsidianmedia.learnwithalphonso.core.logic.NotificationSettingsCopy as Copy
import com.obsidianmedia.learnwithalphonso.ui.components.DsSwitch
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.launch
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/**
 * Settings > Notifications: one switch per kind of reminder, the time of the daily study reminder, and the quiet hours
 * (a fixed rule, shown). The switches are the learner's wish; the operating system's permission is the gate, so with it
 * off every row is disabled and a button opens the system settings. This screen never asks for permission: that only
 * happens from an in-app card the learner accepted. Same rows and wording as the iPhone and the web.
 */
@Composable
internal fun NotificationsSection(container: AppContainer) {
    val ds = LocalAlphonsoTokens.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val store = container.notificationPrefs
    val prefs by store.prefs.collectAsState()
    var gate by remember { mutableStateOf(container.notificationPermission.gate()) }

    LaunchedEffect(Unit) { store.refresh() }
    // Back from the system settings: the permission may have changed.
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                gate = container.notificationPermission.gate()
                container.reminders.replan()
            }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }

    val denied = gate == NotificationPolicy.Permission.DENIED
    fun change(patch: NotificationPrefsPatch) { scope.launch { store.update(patch) } }

    Section(Copy.TITLE) {
        if (denied) {
            Text(Copy.DENIED_TITLE, style = HeadlineType, color = ds.ink)
            Text(Copy.DENIED_BODY, style = CaptionType, color = ds.inkSoft)
            TextButton(
                onClick = {
                    context.startActivity(
                        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                            .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    )
                },
            ) { Text(Copy.OPEN_SETTINGS, color = ds.choice) }
        } else if (gate == NotificationPolicy.Permission.NOT_DETERMINED) {
            // Said "Not now" on the first-launch screen: the way back is one tap here.
            Text(Copy.ASKED_LATER, style = CaptionType, color = ds.inkSoft)
            TextButton(onClick = { scope.launch { container.notificationCards.acceptFirstLaunch(); gate = container.notificationPermission.gate() } }) {
                Text(Copy.ALLOW, color = ds.choice)
            }
        }

        SwitchRow(Copy.STREAK, Copy.STREAK_NOTE, prefs.streak, !denied) { change(NotificationPrefsPatch(streak = it)) }
        SwitchRow(Copy.PRACTICE, Copy.PRACTICE_NOTE, prefs.practice, !denied) { change(NotificationPrefsPatch(practice = it)) }
        SwitchRow(Copy.REHEARSAL, Copy.REHEARSAL_NOTE, prefs.rehearsal, !denied) { change(NotificationPrefsPatch(rehearsal = it)) }
        SwitchRow(Copy.HEARTS, Copy.HEARTS_NOTE, prefs.hearts, !denied) { change(NotificationPrefsPatch(hearts = it)) }
        SwitchRow(Copy.RECAP, Copy.RECAP_NOTE, prefs.recap, !denied) { change(NotificationPrefsPatch(recap = it)) }
        SwitchRow(Copy.FRIENDS, Copy.FRIENDS_NOTE, prefs.friends, !denied) { change(NotificationPrefsPatch(friends = it)) }

        StudyTimeRow(prefs, enabled = !denied) { change(NotificationPrefsPatch(studyMinute = it)) }

        Text(Copy.QUIET, style = CaptionType, color = ds.inkSoft)
        Text(Copy.SUPPORT, style = CaptionType, color = ds.inkSoft)
    }
}

@Composable
private fun SwitchRow(title: String, note: String, checked: Boolean, enabled: Boolean, onChange: (Boolean) -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = HeadlineType, color = ds.ink)
            Text(note, style = FootnoteType, color = ds.inkSoft)
        }
        DsSwitch(
            checked = checked,
            enabled = enabled,
            onChange = onChange,
            modifier = Modifier.semantics { contentDescription = title },
        )
    }
}

@Composable
private fun StudyTimeRow(prefs: NotificationPrefs, enabled: Boolean, onPick: (Int) -> Unit) {
    val ds = LocalAlphonsoTokens.current
    var picking by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(Copy.STUDY_TIME, style = HeadlineType, color = ds.ink, modifier = Modifier.weight(1f))
        Box {
            TextButton(
                enabled = enabled,
                onClick = { picking = true },
                modifier = Modifier.semantics { contentDescription = "${Copy.STUDY_TIME}, ${timeLabel(prefs.studyMinute)}" },
            ) { Text(timeLabel(prefs.studyMinute), color = if (enabled) ds.choice else ds.inkSoft) }
            DropdownMenu(expanded = picking, onDismissRequest = { picking = false }, modifier = Modifier.heightIn(max = 360.dp)) {
                NotificationPrefs.studyMinuteOptions().forEach { minute ->
                    DropdownMenuItem(
                        text = { Text(timeLabel(minute), color = if (minute == prefs.studyMinute) ds.choice else ds.ink) },
                        onClick = { picking = false; if (minute != prefs.studyMinute) onPick(minute) },
                    )
                }
            }
        }
    }
}

/** "6:00 PM" in the learner's own clock style. */
internal fun timeLabel(minute: Int): String =
    LocalTime.of(minute / 60, minute % 60).format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT))

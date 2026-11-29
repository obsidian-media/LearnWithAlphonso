package com.obsidianmedia.learnwithalphonso.ui.listen

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.view.SurfaceView
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewModelScope
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.obsidianmedia.learnwithalphonso.Analytics
import com.obsidianmedia.learnwithalphonso.core.analytics.AnalyticsEvent
import com.obsidianmedia.learnwithalphonso.core.net.PodcastClient
import com.obsidianmedia.learnwithalphonso.core.video.LibraryVideo
import com.obsidianmedia.learnwithalphonso.core.video.VideoPracticeTarget
import com.obsidianmedia.learnwithalphonso.core.video.VideoShelf
import com.obsidianmedia.learnwithalphonso.core.video.VideoState
import com.obsidianmedia.learnwithalphonso.core.video.WebVtt
import com.obsidianmedia.learnwithalphonso.core.video.WebVttCue
import com.obsidianmedia.learnwithalphonso.ui.components.AlphonsoSecondaryButton
import com.obsidianmedia.learnwithalphonso.ui.components.DsCard
import com.obsidianmedia.learnwithalphonso.ui.components.DsChip
import com.obsidianmedia.learnwithalphonso.ui.components.DsOverline
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.DisplayType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.URL

data class WatchUiState(val videos: List<LibraryVideo> = emptyList(), val loaded: Boolean = false, val failed: Boolean = false)

/**
 * The Watch shelf's data: the published videos with this learner's progress, read on their own so a failed read never hides
 * the podcasts. Saving goes through the clamping, own-row-only database function; a failed save never interrupts a video.
 */
class WatchViewModel(private val client: PodcastClient) : ViewModel() {
    private val _state = MutableStateFlow(WatchUiState())
    val state: StateFlow<WatchUiState> = _state.asStateFlow()

    init { load() }

    fun load() {
        viewModelScope.launch {
            try {
                _state.value = WatchUiState(client.fetchVideos(), loaded = true, failed = false)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loaded = true, failed = true) }
            }
        }
    }

    fun saveProgress(videoId: String, seconds: Int) {
        viewModelScope.launch { runCatching { client.saveVideoProgress(videoId, seconds) } }
    }
}

/** A poster fetched from its public URL (no image library in the app): null while loading or when it cannot be read. */
@Composable
private fun rememberRemoteImage(url: String?): Bitmap? = produceState<Bitmap?>(null, url) {
    value = if (url == null) null else withContext(Dispatchers.IO) {
        runCatching { URL(url).openStream().use { BitmapFactory.decodeStream(it) } }.getOrNull()
    }
}.value

/**
 * The Watch shelf: the course's Alphonso videos as a row of vertical posters. The caller draws it only when there is a video
 * or a failure to show (no empty box). A finished video shows a tick, one part-way through shows a bar.
 */
@Composable
fun WatchShelfSection(
    videos: List<LibraryVideo>,
    failed: Boolean,
    onRetry: () -> Unit,
    onOpen: (LibraryVideo) -> Unit,
    peek: Boolean = false,
    onSeeAll: (() -> Unit)? = null,
) {
    val ds = LocalAlphonsoTokens.current
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        if (failed) {
            DsCard {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                    Text("We couldn't load the videos.", color = ds.inkSoft, style = BodyType, modifier = Modifier.weight(1f))
                    AlphonsoSecondaryButton("Try again", onClick = onRetry, fullWidth = false)
                }
            }
            return@Column
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Watch", color = ds.ink, style = TitleType, modifier = Modifier.semantics { heading() })
            if (peek && onSeeAll != null) {
                Text(
                    "See all", color = ds.choice, fontWeight = FontWeight.Bold, style = FootnoteType,
                    modifier = Modifier.clickable(role = Role.Button, onClick = onSeeAll)
                        .clearAndSetSemantics { contentDescription = "See all videos"; role = Role.Button }
                        .heightIn(min = AlphonsoTokens.Space.minTouch).wrapContentHeight(Alignment.CenterVertically).padding(horizontal = AlphonsoTokens.Space.s1),
                )
            }
        }
        if (peek) {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                items(videos.take(LIBRARY_PEEK_COUNT), key = { it.id }) { video ->
                    WatchPoster(video, Modifier.width(104.dp), onOpen)
                }
            }
        } else {
            // The focused Watch tab: every video, three to a row (a lazy grid cannot nest in the Library's lazy column).
            videos.chunked(3).forEach { row ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3)) {
                    row.forEach { video -> WatchPoster(video, Modifier.weight(1f), onOpen) }
                    repeat(3 - row.size) { Box(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/** How many posters and story cards the All tab's one-row peek shows. */
internal const val LIBRARY_PEEK_COUNT = 3

/**
 * One poster: its state (a New badge, a bar part-way through, a tick when watched) and its length, all from the rows
 * ([VideoShelf]); the database tracks all three states. One button with one spoken label: title, length, state.
 */
@Composable
private fun WatchPoster(video: LibraryVideo, modifier: Modifier, onOpen: (LibraryVideo) -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val state = VideoShelf.state(video)
    val word = when (state) { VideoState.DONE -> "watched"; VideoState.IN_PROGRESS -> "in progress"; VideoState.NEW -> "new" }
    val length = VideoShelf.clock(video.durationSeconds.toDouble())
    val poster = rememberRemoteImage(video.posterUrl)
    Column(
        modifier.clickable(role = Role.Button) { onOpen(video) }
            .clearAndSetSemantics { contentDescription = "${video.title}, $length, $word"; role = Role.Button },
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Box(Modifier.fillMaxWidth().aspectRatio(2f / 3f).clip(RoundedCornerShape(16.dp)).background(ds.card)) {
            poster?.let { Image(it.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
            Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(androidx.compose.ui.graphics.Color.Transparent, ds.hero.copy(alpha = 0.6f)))))
            video.level?.let {
                Text(it, color = ds.choice, fontWeight = FontWeight.Bold, style = CaptionType, modifier = Modifier.align(Alignment.TopStart).padding(6.dp).background(ds.choiceTint, RoundedCornerShape(8.dp)).padding(horizontal = 6.dp))
            }
            if (state == VideoState.NEW) {
                Text("NEW", color = androidx.compose.ui.graphics.Color.White, fontWeight = FontWeight.ExtraBold, style = CaptionType, modifier = Modifier.align(Alignment.TopEnd).padding(6.dp).background(ds.heart, RoundedCornerShape(8.dp)).padding(horizontal = 6.dp))
            }
            Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = androidx.compose.ui.graphics.Color.White, modifier = Modifier.align(Alignment.Center).size(28.dp))
            if (state == VideoState.DONE) {
                Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = ds.right, modifier = Modifier.align(Alignment.BottomEnd).padding(6.dp).size(20.dp).background(ds.card, CircleShape))
            } else {
                Text(length, color = androidx.compose.ui.graphics.Color.White, fontWeight = FontWeight.Bold, style = CaptionType, modifier = Modifier.align(Alignment.BottomEnd).padding(6.dp).background(ds.hero.copy(alpha = 0.7f), RoundedCornerShape(8.dp)).padding(horizontal = 6.dp))
            }
            if (state == VideoState.IN_PROGRESS) {
                LinearProgressIndicator(progress = { VideoShelf.fraction(video).toFloat() }, color = ds.xp, trackColor = androidx.compose.ui.graphics.Color.White.copy(alpha = 0.3f), modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth())
            }
        }
        Text(video.title, color = ds.ink, fontWeight = FontWeight.Bold, style = FootnoteType)
    }
}

/**
 * The player sheet (mock mocks-r8, cell A3): a vertical Media3 ExoPlayer video with play and pause, a scrubber, a speed button
 * and a captions button. Captions are ON when it opens and are drawn from the video's WebVTT file with the same parser iOS
 * uses ([WebVtt]). When the video ends, one tap goes to the matching practice item. TalkBack: every control is labelled,
 * the scrubber is a slider with a spoken time and the current caption is a polite live region. Reduce motion (animator scale
 * 0): the video does not start by itself.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VideoPlayerSheet(
    video: LibraryVideo,
    onSaveProgress: (Int) -> Unit,
    onPractice: (VideoPracticeTarget) -> Unit,
    onDismiss: () -> Unit,
) {
    val ds = LocalAlphonsoTokens.current
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val reduceMotion = remember {
        android.provider.Settings.Global.getFloat(context.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    }
    val exo = remember {
        ExoPlayer.Builder(context)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
            .build()
    }
    var time by remember { mutableDoubleStateOf(VideoShelf.resumeSeconds(video).toDouble()) }
    var duration by remember { mutableDoubleStateOf(video.durationSeconds.toDouble()) }
    var playing by remember { mutableStateOf(false) }
    var ended by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }
    var speed by remember { mutableDoubleStateOf(1.0) }
    var captionsOn by remember { mutableStateOf(VideoShelf.CAPTIONS_DEFAULT_ON) }
    var cues by remember { mutableStateOf<List<WebVttCue>>(emptyList()) }
    var lastSaved by remember { mutableDoubleStateOf(0.0) }
    var startedTracked by remember { mutableStateOf(false) }
    val currentOnSave by rememberUpdatedState(onSaveProgress)

    fun save(seconds: Double) {
        lastSaved = seconds
        currentOnSave(Math.round(seconds).toInt())
    }

    LaunchedEffect(video.id, attempt) {
        failed = false
        exo.setMediaItem(MediaItem.fromUri(video.videoUrl))
        exo.prepare()
        val resume = VideoShelf.resumeSeconds(video)
        if (resume > 0 && attempt == 0) exo.seekTo(resume * 1000L)
        exo.playWhenReady = attempt > 0 || !reduceMotion
        cues = withContext(Dispatchers.IO) { runCatching { WebVtt.parse(URL(video.captionsUrl).readText()) }.getOrDefault(emptyList()) }
    }
    LaunchedEffect(speed) { exo.setPlaybackSpeed(speed.toFloat()) }
    LaunchedEffect(exo) {
        while (true) {
            if (!ended) time = exo.currentPosition / 1000.0
            if (exo.isPlaying && time - lastSaved >= VideoShelf.SAVE_EVERY_SECONDS) save(time)
            delay(250)
        }
    }
    DisposableEffect(exo) {
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                playing = isPlaying
                if (isPlaying) {
                    ended = false
                    if (!startedTracked) {
                        startedTracked = true
                        Analytics.track(AnalyticsEvent.VIDEO_STARTED, mapOf("video_id" to video.id, "course" to video.course))
                    }
                } else if (exo.playbackState != Player.STATE_ENDED && exo.currentPosition > 0) {
                    save(exo.currentPosition / 1000.0)
                }
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_READY && exo.duration > 0) duration = exo.duration / 1000.0
                if (playbackState == Player.STATE_ENDED) {
                    ended = true
                    playing = false
                    time = duration
                    save(duration)
                    Analytics.track(AnalyticsEvent.VIDEO_COMPLETED, mapOf("video_id" to video.id, "course" to video.course))
                }
            }

            override fun onPlayerError(error: PlaybackException) { failed = true }
        }
        exo.addListener(listener)
        // A video stops when the app goes to the background.
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_STOP) exo.pause() }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            exo.removeListener(listener)
            if (!ended && exo.currentPosition > 0) currentOnSave(Math.round(exo.currentPosition / 1000.0).toInt())
            exo.release()
        }
    }

    fun togglePlay() {
        if (ended) {
            exo.seekTo(0)
            ended = false
            time = 0.0
            lastSaved = 0.0
        }
        if (exo.isPlaying) exo.pause() else exo.play()
    }

    com.obsidianmedia.learnwithalphonso.ui.nav.PushTapModalGuard()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = ds.surface,
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(video.title, color = ds.ink, fontWeight = FontWeight.Bold, style = HeadlineType, modifier = Modifier.weight(1f))
                IconButton(onClick = onDismiss) { Icon(Icons.Filled.Close, contentDescription = "Close video", tint = ds.inkSoft) }
            }
            Box(Modifier.align(Alignment.CenterHorizontally).heightIn(max = 420.dp).aspectRatio(9f / 16f).clip(RoundedCornerShape(16.dp)).background(ds.ink)) {
                AndroidView(
                    factory = { ctx -> SurfaceView(ctx).also { exo.setVideoSurfaceView(it) } },
                    modifier = Modifier.fillMaxSize(),
                )
                val caption = if (captionsOn) WebVtt.cueAt(time, cues)?.text else null
                if (caption != null) {
                    Text(
                        caption, color = ds.onHero, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, style = BodyType,
                        modifier = Modifier.align(Alignment.BottomCenter).padding(12.dp).background(ds.hero.copy(alpha = 0.8f), RoundedCornerShape(8.dp)).padding(horizontal = 12.dp, vertical = 8.dp)
                            .semantics { liveRegion = LiveRegionMode.Polite; contentDescription = "Caption: $caption" },
                    )
                }
                if (failed) {
                    Column(Modifier.fillMaxSize().background(ds.hero.copy(alpha = 0.85f)).padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("We couldn't play this video.", color = ds.onHero, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
                        AlphonsoSecondaryButton("Try again", onClick = { attempt++ }, fullWidth = false)
                    }
                } else if (ended) {
                    Column(Modifier.fillMaxSize().background(ds.hero.copy(alpha = 0.85f)).padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("Nice work", color = ds.onHero, fontWeight = FontWeight.Bold, style = TitleType)
                        val practice = video.practice
                        val target = VideoShelf.practiceTarget(practice)
                        if (practice != null && target != null) {
                            AlphonsoSecondaryButton(VideoShelf.practiceLabel(practice), onClick = { onPractice(target) }, fullWidth = false)
                        }
                        AlphonsoSecondaryButton("Watch again", onClick = { togglePlay() }, fullWidth = false)
                    }
                }
            }
            Slider(
                value = time.toFloat().coerceIn(0f, duration.toFloat().coerceAtLeast(1f)),
                onValueChange = { v -> time = v.toDouble(); ended = false; exo.seekTo((v * 1000).toLong()) },
                valueRange = 0f..duration.toFloat().coerceAtLeast(1f),
                colors = SliderDefaults.colors(thumbColor = ds.choice, activeTrackColor = ds.choice, inactiveTrackColor = ds.sunk),
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Seek"; stateDescription = "${VideoShelf.clock(time)} of ${VideoShelf.clock(duration)}" },
            )
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                IconButton(
                    onClick = { togglePlay() },
                    modifier = Modifier.size(48.dp).background(ds.choice, CircleShape),
                ) {
                    Icon(if (playing) Icons.Filled.Pause else Icons.Filled.PlayArrow, contentDescription = if (playing) "Pause" else "Play", tint = ds.onChoice)
                }
                Text("${VideoShelf.clock(time)} / ${VideoShelf.clock(duration)}", color = ds.inkSoft, style = FootnoteType, modifier = Modifier.weight(1f))
                DsChip(VideoShelf.speedLabel(speed), selected = false, onClick = { speed = VideoShelf.nextSpeed(speed) }, accessibilityText = "Playback speed ${VideoShelf.speedLabel(speed)}. Change speed")
                DsChip("CC", selected = captionsOn, onClick = { captionsOn = !captionsOn }, accessibilityText = "Captions")
            }
        }
    }
}

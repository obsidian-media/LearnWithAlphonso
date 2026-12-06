package com.obsidianmedia.learnwithalphonso.ui.learn

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.obsidianmedia.learnwithalphonso.R
import com.obsidianmedia.learnwithalphonso.core.logic.LearnHeroCopy
import com.obsidianmedia.learnwithalphonso.ui.firstrun.CaptionType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.FootnoteType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.HeadlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.OverlineType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.TitleType
import com.obsidianmedia.learnwithalphonso.ui.firstrun.rememberFirstRunAsset
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens
import kotlinx.coroutines.delay

/** The Start button's tag, so a test can find the one door into the next lesson. */
internal const val TAG_HERO_START = "learn-hero-start"
internal const val TAG_HERO_REVIEW = "learn-hero-review"

/**
 * Learn's one hero (Option A, "lessons first"): the next lesson, the unit's painted room behind it, Alphonso on the right, one
 * big gold Start button, and a small "+ N to review" chip that shows only while something is due. It stands directly on the
 * climbing map: nothing is drawn between the two (LearnLayout in core). It merges what used to be the Today, Path-ready and Fix
 * cards: Start opens the next lesson through the same door the map's start sheet uses, the chip opens the review queue, and
 * the kicker opens My path.
 *
 * Motion (all off under reduced motion): the card rises in, Alphonso breathes, the Start button shines now and then and presses
 * down, and the review count pops in. Scale, opacity and offset only.
 */
/** What the hero says. */
internal class HeroModel(
    /** "Up next . Unit 2 . The Daily Routine". */
    val kicker: String,
    val title: String,
    val subtitle: String,
    /** The review chip's count (due reviews plus the weak-spot lessons); the chip is absent at zero. */
    val reviewCount: Int,
    /** True when the level has no lesson left: the hero says so instead of offering Start. */
    val finished: Boolean,
    /** The learner's own level when the hero shows another one: a small "Back to your level" link. */
    val backToLevel: String?,
)

/** What a tap on the hero does. */
internal class HeroActions(
    val onBackToLevel: () -> Unit,
    val onStart: () -> Unit,
    val onReview: () -> Unit,
    /** Opens My path (the kicker line, and the quiet link on the finished state). */
    val onPath: () -> Unit,
)

@Composable
internal fun LearnUpNextHero(
    model: HeroModel,
    /** The unit's room painting (assets/scenes/<id>.webp). */
    roomId: String,
    actions: HeroActions,
    reduceMotion: Boolean,
    modifier: Modifier = Modifier,
) {
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.sheet - 2.dp)
    // At the largest text sizes Alphonso steps aside, so the words get the whole card.
    val showsAlphonso = LocalDensity.current.fontScale < 1.5f
    // The card rises in once per visit (scrolling it back into view must not replay it).
    var entered by rememberSaveable { mutableStateOf(false) }
    val rise = remember { Animatable(if (reduceMotion || entered) 1f else 0f) }
    LaunchedEffect(reduceMotion) {
        // Reduced motion turning on mid-rise lands the card at once.
        if (reduceMotion) rise.snapTo(1f)
        else if (!entered) rise.animateTo(1f, spring(dampingRatio = 0.8f, stiffness = Spring.StiffnessLow))
        entered = true
    }
    Box(
        modifier.fillMaxWidth()
            .graphicsLayer {
                val k = rise.value
                alpha = k.coerceIn(0f, 1f)
                translationY = (1f - k) * 24.dp.toPx()
                scaleX = 0.94f + 0.06f * k
                scaleY = 0.94f + 0.06f * k
            }
            .heightIn(min = 232.dp).clip(shape).border(1.dp, ds.line, shape),
    ) {
        HeroScene(roomId, Modifier.matchParentSize())
        if (showsAlphonso) HeroFigure(model.finished, reduceMotion, Modifier.align(Alignment.BottomEnd))
        HeroWords(model, actions, reduceMotion, Modifier.padding(end = if (showsAlphonso) 104.dp else 0.dp))
    }
}

/** The unit's room, then the hero-a to hero-b scrim that keeps the words readable. Decoration only. */
@Composable
private fun HeroScene(roomId: String, modifier: Modifier) {
    val ds = LocalAlphonsoTokens.current
    val room = rememberFirstRunAsset("scenes/$roomId.webp")
    Box(modifier.background(ds.heroB).clearAndSetSemantics { }) {
        room?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
        Box(Modifier.fillMaxSize().background(Brush.horizontalGradient(listOf(ds.heroA.copy(alpha = 0.94f), ds.heroA.copy(alpha = 0.8f), ds.heroB.copy(alpha = 0.62f)))))
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.45f to Color.Transparent, 1f to ds.heroB.copy(alpha = 0.7f))))
    }
}

/** Alphonso waving (cheering once the level is done), breathing a little. Decoration only. */
@Composable
private fun HeroFigure(finished: Boolean, reduceMotion: Boolean, modifier: Modifier) {
    val figure = rememberFirstRunAsset(if (finished) "poses/alphonso-levelup-cheer.webp" else "poses/alphonso-waving.webp") ?: return
    val breathe = rememberBreath(reduceMotion)
    Image(
        figure, contentDescription = null, contentScale = ContentScale.Fit, alignment = Alignment.BottomCenter,
        modifier = modifier.padding(end = AlphonsoTokens.Space.s1).width(112.dp).height(190.dp)
            .graphicsLayer { transformOrigin = TransformOrigin(0.5f, 1f); translationY = -3.dp.toPx() * breathe.value; scaleY = 1f + 0.018f * breathe.value }
            .clearAndSetSemantics { },
    )
}

@Composable
private fun HeroWords(model: HeroModel, actions: HeroActions, reduceMotion: Boolean, modifier: Modifier) {
    val ds = LocalAlphonsoTokens.current
    Column(modifier.fillMaxWidth().padding(AlphonsoTokens.Space.s4), verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
        Row(
            Modifier.heightIn(min = 40.dp).clickable(role = Role.Button, onClick = actions.onPath)
                .semantics(mergeDescendants = true) { contentDescription = "${model.kicker}. Opens your path" },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s1),
        ) {
            Text(model.kicker, style = OverlineType, color = ds.onHeroKick, modifier = Modifier.weight(1f, fill = false))
            Text("\u203A", style = HeadlineType, color = ds.onHeroKick)
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(model.title, style = TitleType, color = ds.onHero, modifier = Modifier.semantics { heading() })
            if (model.subtitle.isNotEmpty()) Text(model.subtitle, style = FootnoteType, color = ds.onHeroSoft)
        }
        if (!model.finished) StartButton(model.title, reduceMotion, actions.onStart)
        LearnHeroCopy.reviewChipCount(model.reviewCount)?.let { count -> ReviewChip(count, model.reviewCount, reduceMotion, actions.onReview) }
        model.backToLevel?.let { QuietLink("Back to your level ($it) \u203A", actions.onBackToLevel) }
        if (model.finished) QuietLink("My path \u203A", actions.onPath)
    }
}

/** Alphonso's idle breath: 0 to 1 and back, slowly (held at 0 under reduced motion). Read inside a draw or layer block. */
@Composable
private fun rememberBreath(reduceMotion: Boolean): State<Float> {
    if (reduceMotion) return remember { mutableFloatStateOf(0f) }
    return rememberInfiniteTransition(label = "hero-breath").animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(durationMillis = 1900, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "hero-breath-t",
    )
}

/** The big gold Start: the face drops onto its edge when pressed, and a soft band of light sweeps across now and then. */
@Composable
private fun StartButton(title: String, reduceMotion: Boolean, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val shape = RoundedCornerShape(AlphonsoTokens.Radius.control + 2.dp)
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val drop by animateDpAsState(if (pressed && !reduceMotion) 4.dp else 0.dp, label = "hero-start-press")
    val shine = rememberShine(reduceMotion)
    Box(
        Modifier.fillMaxWidth().height(60.dp).testTag(TAG_HERO_START)
            .clickable(interactionSource = interaction, indication = null, role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = "Start $title" },
    ) {
        // The edge under the face.
        Box(Modifier.fillMaxWidth().height(56.dp).graphicsLayer { translationY = 4.dp.toPx() }.clip(shape).background(ds.actionEdge))
        Box(
            Modifier.fillMaxWidth().height(56.dp).graphicsLayer { translationY = drop.toPx() }.clip(shape).background(ds.action)
                .drawWithContent {
                    drawContent()
                    val sweep = shine.value
                    if (sweep > 0f && sweep < 1f) {
                        val band = 35.dp.toPx()
                        val x = -80.dp.toPx() + (size.width + 160.dp.toPx()) * sweep
                        rotate(18f, pivot = Offset(x, size.height / 2f)) {
                            drawRect(
                                Brush.horizontalGradient(listOf(Color.Transparent, ds.onHero.copy(alpha = 0.5f), Color.Transparent), startX = x - band, endX = x + band),
                                topLeft = Offset(x - band, -size.height), size = Size(band * 2, size.height * 3),
                            )
                        }
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s2)) {
                androidx.compose.material3.Icon(painterResource(R.drawable.ds_play), null, tint = ds.onAction, modifier = Modifier.size(20.dp).clearAndSetSemantics { })
                Text("Start", style = HeadlineType, color = ds.onAction, modifier = Modifier.clearAndSetSemantics { })
            }
        }
    }
}

/** 0 while resting, then a quick pass from 0 to 1 every few seconds (held at 0 under reduced motion). Read inside a draw block. */
@Composable
private fun rememberShine(reduceMotion: Boolean): State<Float> {
    if (reduceMotion) return remember { mutableFloatStateOf(0f) }
    return rememberInfiniteTransition(label = "hero-shine").animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(
            keyframes { durationMillis = 4200; 0f at 0 using LinearEasing; 0f at 3000 using FastOutSlowInEasing; 1f at 3900 },
            RepeatMode.Restart,
        ),
        label = "hero-shine-t",
    )
}

/** "+ 6 to review": a quiet pill with a count badge that pops in. Only called when there is something to review. */
@Composable
private fun ReviewChip(count: String, total: Int, reduceMotion: Boolean, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    val pop = remember { Animatable(if (reduceMotion) 1f else 0f) }
    LaunchedEffect(reduceMotion) {
        if (!reduceMotion) { delay(700); pop.animateTo(1f, spring(dampingRatio = 0.5f, stiffness = Spring.StiffnessMediumLow)) } else pop.snapTo(1f)
    }
    Row(
        Modifier.testTag(TAG_HERO_REVIEW).heightIn(min = 40.dp).clip(CircleShape).background(ds.onHero.copy(alpha = 0.14f)).border(2.dp, ds.onHero.copy(alpha = 0.34f), CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = LearnHeroCopy.reviewChipSpoken(total) ?: "Review" }
            .padding(start = AlphonsoTokens.Space.s3, end = AlphonsoTokens.Space.s3),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text("+", style = FootnoteType, color = ds.onHero)
        Text(
            count, style = CaptionType, color = ds.onAction,
            modifier = Modifier.graphicsLayer { scaleX = pop.value.coerceAtLeast(0.01f); scaleY = pop.value.coerceAtLeast(0.01f) }
                .heightIn(min = 20.dp).widthIn(min = 20.dp).clip(CircleShape).background(ds.action).padding(horizontal = 6.dp),
        )
        Text("to review", style = FootnoteType, color = ds.onHero)
        Text("›", style = FootnoteType, color = ds.onHero)
    }
}

@Composable
private fun QuietLink(text: String, onClick: () -> Unit) {
    val ds = LocalAlphonsoTokens.current
    Text(
        text, style = FootnoteType, color = ds.onHeroSoft,
        modifier = Modifier.heightIn(min = 40.dp).clickable(role = Role.Button, onClick = onClick).padding(vertical = AlphonsoTokens.Space.s2),
    )
}

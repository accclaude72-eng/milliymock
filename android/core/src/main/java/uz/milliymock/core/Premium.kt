package uz.milliymock.core

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/*
 * "Premium" layer shared by every app: animated Qorbobo and Qorqiz, a sleigh crossing the
 * sky, twinkling stars, gold foil text, shimmer skeletons and soft entrance / press motion.
 * Everything is drawn in code (no image files), so it is sharp on any screen and adds no size.
 */

val Gold = Color(0xFFF5C451)
val GoldDeep = Color(0xFFB8862B)
val GoldFoil = Brush.linearGradient(listOf(Color(0xFFFFF1C1), Gold, GoldDeep, Gold, Color(0xFFFFF1C1)))

/** Gold foil text style for wordmarks and premium labels. */
fun goldText(size: Int, weight: FontWeight = FontWeight.Black) = TextStyle(brush = GoldFoil, fontSize = size.sp, fontWeight = weight, letterSpacing = 2.sp)

/* ------------------------------------------------------------ motion helpers */

/** Fades and slides content in once, with a slight spring — cards "arrive" instead of popping. */
fun Modifier.enterAnim(delayMs: Int = 0): Modifier = composed {
    if (reducedMotion()) return@composed this
    val a = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        if (delayMs > 0) kotlinx.coroutines.delay(delayMs.toLong())
        a.animateTo(1f, tween(BA.BASE, easing = FastOutSlowInEasing))
    }
    graphicsLayer {
        alpha = a.value.coerceIn(0f, 1f)
        translationY = (1f - a.value) * 12.dp.toPx()
        val s = 0.985f + 0.015f * a.value
        scaleX = s
        scaleY = s
    }
}

/** Shrinks a little while pressed and springs back — the tactile feel of paid apps. */
fun Modifier.pressScale(source: MutableInteractionSource): Modifier = composed {
    val pressed by source.collectIsPressedAsState()
    val s by animateFloatAsState(if (pressed) 0.96f else 1f, spring(dampingRatio = 0.5f, stiffness = Spring.StiffnessMedium), label = "press")
    graphicsLayer { scaleX = s; scaleY = s }
}

/** Moving light sweep used on skeletons and on the main button. */
fun Modifier.shimmer(base: Color, highlight: Color = Color.White.copy(alpha = 0.55f), periodMs: Int = 1400): Modifier = composed {
    val x by rememberInfiniteTransition(label = "shimmer").animateFloat(-1f, 2f, infiniteRepeatable(tween(periodMs, easing = LinearEasing)), label = "x")
    drawWithContent {
        drawRect(base)
        val w = size.width
        drawRect(Brush.linearGradient(listOf(Color.Transparent, highlight, Color.Transparent), start = Offset(w * x - w * 0.4f, 0f), end = Offset(w * x, size.height)))
        drawContent()
    }
}

/* ------------------------------------------------------------ sky decorations */

/** Twinkling stars and a soft moon for night-sky headers. */
@Composable
fun StarField(modifier: Modifier = Modifier, count: Int = 28, moon: Boolean = true) {
    val stars = remember(count) { val r = java.util.Random(41L + count); List(count) { floatArrayOf(r.nextFloat(), r.nextFloat() * 0.75f, 0.6f + r.nextFloat() * 1.6f, r.nextFloat() * 6.28f) } }
    val t by rememberInfiniteTransition(label = "stars").animateFloat(0f, (2 * PI).toFloat(), infiniteRepeatable(tween(3200, easing = LinearEasing)), label = "t")
    Canvas(modifier) {
        if (moon) {
            val c = Offset(size.width * 0.16f, size.height * 0.2f)
            val r = min(size.width, size.height) * 0.07f
            drawCircle(Brush.radialGradient(listOf(Color(0xFFFFF6D8).copy(alpha = 0.28f), Color.Transparent), c, r * 2.6f), r * 2.6f, c)
            drawCircle(Color(0xFFFFF6D8), r, c)
            drawCircle(Color(0xFFEDE0B5), r * 0.22f, c + Offset(-r * 0.3f, -r * 0.2f))
            drawCircle(Color(0xFFEDE0B5), r * 0.14f, c + Offset(r * 0.35f, r * 0.3f))
        }
        stars.forEach { s ->
            val a = 0.35f + 0.65f * ((sin(t + s[3]) + 1f) / 2f)
            val p = Offset(s[0] * size.width, s[1] * size.height)
            val r = s[2] * density
            drawCircle(Color.White.copy(alpha = a * 0.9f), r * 0.55f, p)
            if (s[2] > 1.7f) {
                drawLine(Color.White.copy(alpha = a * 0.6f), p - Offset(r * 2.2f, 0f), p + Offset(r * 2.2f, 0f), 1f)
                drawLine(Color.White.copy(alpha = a * 0.6f), p - Offset(0f, r * 2.2f), p + Offset(0f, r * 2.2f), 1f)
            }
        }
    }
}

/** Qorbobo's sleigh with two reindeer gliding across the sky every few seconds, leaving gold sparkles. */
@Composable
fun FlyingSleigh(modifier: Modifier = Modifier, periodMs: Int = 13000) {
    val t by rememberInfiniteTransition(label = "sleigh").animateFloat(0f, 1f, infiniteRepeatable(tween(periodMs, easing = LinearEasing)), label = "t")
    Canvas(modifier) {
        // Visible only in the first 55 % of the cycle; the rest of the time the sky is calm.
        val p = t / 0.55f
        if (p > 1f) return@Canvas
        val w = size.width
        val h = size.height
        val x = -0.25f * w + p * 1.5f * w
        val y = h * (0.42f - 0.22f * sin(p * PI.toFloat()))
        val u = min(w, h) * 0.0042f * 6f // unit
        val ink = Color.White.copy(alpha = 0.92f)
        // Sparkle trail
        for (i in 1..9) {
            val q = p - i * 0.018f
            if (q < 0f) continue
            val tx = -0.25f * w + q * 1.5f * w - 2f * u
            val ty = h * (0.42f - 0.22f * sin(q * PI.toFloat())) + 1.5f * u
            drawCircle(Gold.copy(alpha = (1f - i / 10f) * 0.9f), u * (0.55f - i * 0.04f), Offset(tx, ty))
        }
        translate(x, y) {
            // Sleigh body
            val body = Path().apply {
                moveTo(-2f * u, -1.6f * u); lineTo(2.4f * u, -1.6f * u); quadraticTo(3.2f * u, -1.6f * u, 3.0f * u, -0.2f * u)
                lineTo(-1.4f * u, -0.2f * u); quadraticTo(-2.6f * u, -0.4f * u, -2f * u, -1.6f * u); close()
            }
            drawPath(body, Color(0xFFE5323F))
            drawLine(Gold, Offset(-2.6f * u, 0.5f * u), Offset(3.2f * u, 0.5f * u), 0.35f * u, StrokeCap.Round)
            drawArc(Gold, 270f, 180f, false, Offset(2.6f * u, -0.3f * u), Size(1.2f * u, 0.8f * u), style = Stroke(0.35f * u))
            // Rider: red coat, white beard, hat
            drawCircle(Color(0xFFD62839), 0.95f * u, Offset(-0.4f * u, -2.2f * u))
            drawCircle(Color(0xFFF6C7A6), 0.55f * u, Offset(-0.3f * u, -3.3f * u))
            drawCircle(Color.White, 0.5f * u, Offset(-0.1f * u, -2.9f * u))
            drawCircle(Color(0xFFD62839), 0.5f * u, Offset(-0.4f * u, -3.8f * u))
            drawCircle(Color.White, 0.22f * u, Offset(-0.9f * u, -4.0f * u))
            // Reins and two reindeer
            for (k in 0..1) {
                val dx = 5.2f * u + k * 3.6f * u
                val bob = sin((t * 40f + k) * 2f) * 0.25f * u
                drawLine(ink.copy(alpha = 0.55f), Offset(2.8f * u, -1.2f * u), Offset(dx - 0.6f * u, -1.6f * u + bob), 0.12f * u)
                drawOval(ink, Offset(dx - 1.3f * u, -2.2f * u + bob), Size(2.6f * u, 1.1f * u))
                drawCircle(ink, 0.5f * u, Offset(dx + 1.5f * u, -2.6f * u + bob))
                drawLine(ink, Offset(dx + 1.0f * u, -2.2f * u + bob), Offset(dx + 1.4f * u, -2.6f * u + bob), 0.4f * u)
                for (leg in listOf(-0.9f, -0.4f, 0.5f, 0.9f)) drawLine(ink, Offset(dx + leg * u, -1.3f * u + bob), Offset(dx + leg * u + 0.4f * u * sin(t * 60f + leg), -0.3f * u + bob), 0.2f * u, StrokeCap.Round)
                drawLine(Color(0xFFE9D5B0), Offset(dx + 1.5f * u, -3.0f * u + bob), Offset(dx + 1.1f * u, -3.9f * u + bob), 0.15f * u)
                drawLine(Color(0xFFE9D5B0), Offset(dx + 1.6f * u, -3.0f * u + bob), Offset(dx + 2.1f * u, -3.8f * u + bob), 0.15f * u)
                if (k == 1) drawCircle(Color(0xFFFF3B3B), 0.22f * u, Offset(dx + 2.0f * u, -2.6f * u + bob))
            }
        }
    }
}

/** Gentle snowy hills along the bottom of a header. */
fun DrawScope.snowHills(color: Color = Color.White) {
    val w = size.width
    val h = size.height
    val back = Path().apply { moveTo(0f, h * 0.72f); quadraticTo(w * 0.3f, h * 0.55f, w * 0.6f, h * 0.74f); quadraticTo(w * 0.85f, h * 0.88f, w, h * 0.66f); lineTo(w, h); lineTo(0f, h); close() }
    drawPath(back, Brush.verticalGradient(listOf(Color(0xFFDCE8FA).copy(alpha = 0.75f), color.copy(alpha = 0.9f)), h * 0.55f, h))
    val front = Path().apply { moveTo(0f, h * 0.86f); quadraticTo(w * 0.4f, h * 0.72f, w * 0.75f, h * 0.88f); quadraticTo(w * 0.9f, h * 0.94f, w, h * 0.86f); lineTo(w, h); lineTo(0f, h); close() }
    drawPath(front, color)
}

/* ------------------------------------------------------------ characters */

enum class Character { Qorbobo, Qorqiz }

/**
 * Animated Qorbobo (Father Frost) or Qorqiz (Snow Maiden): gentle bob, waving hand, blinking eyes,
 * twinkling staff star / snowflake crown and a swaying braid. Drawn in a 100 × 140 box.
 */
@Composable
fun NewYearCharacter(who: Character, modifier: Modifier = Modifier, height: Dp = 120.dp) {
    val inf = rememberInfiniteTransition(label = "char")
    val bob by inf.animateFloat(0f, 1f, infiniteRepeatable(tween(1800, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "bob")
    val wave by inf.animateFloat(-18f, 22f, infiniteRepeatable(tween(650, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "wave")
    val blinkT by inf.animateFloat(0f, 1f, infiniteRepeatable(tween(3600, easing = LinearEasing)), label = "blink")
    val tw by inf.animateFloat(0f, (2 * PI).toFloat(), infiniteRepeatable(tween(2400, easing = LinearEasing)), label = "tw")
    Canvas(modifier.size(height * (100f / 140f), height)) {
        val s = min(size.width / 100f, size.height / 140f)
        val blink = if (blinkT in 0.92f..0.97f) 0.12f else 1f
        scale(s, s, pivot = Offset.Zero) {
            translate(0f, -bob * 3f) {
                if (who == Character.Qorbobo) drawQorbobo(wave, blink, tw) else drawQorqiz(wave, blink, tw)
            }
        }
        // Ground shadow (does not bob)
        scale(s, s, pivot = Offset.Zero) { drawOval(Color.Black.copy(alpha = 0.12f + bob * 0.04f), Offset(22f + bob * 2f, 132f), Size(56f - bob * 4f, 7f)) }
    }
}

private val Skin = Color(0xFFF7CBAA)
private val Cheek = Color(0xFFF49A9A)

private fun DrawScope.snowflake(c: Offset, r: Float, color: Color, angle: Float = 0f) {
    rotate(angle, c) {
        for (i in 0 until 6) {
            val a = i * PI.toFloat() / 3f
            val e = c + Offset(cos(a) * r, sin(a) * r)
            drawLine(color, c, e, r * 0.22f, StrokeCap.Round)
            val m = c + Offset(cos(a) * r * 0.6f, sin(a) * r * 0.6f)
            drawLine(color, m, m + Offset(cos(a + 0.7f) * r * 0.3f, sin(a + 0.7f) * r * 0.3f), r * 0.16f, StrokeCap.Round)
            drawLine(color, m, m + Offset(cos(a - 0.7f) * r * 0.3f, sin(a - 0.7f) * r * 0.3f), r * 0.16f, StrokeCap.Round)
        }
    }
}

private fun DrawScope.face(blink: Float, cx: Float = 50f, cy: Float = 40f, r: Float = 12.5f, lashes: Boolean = false) {
    drawCircle(Skin, r, Offset(cx, cy))
    drawCircle(Cheek.copy(alpha = 0.55f), 2.8f, Offset(cx - 6.5f, cy + 3.5f))
    drawCircle(Cheek.copy(alpha = 0.55f), 2.8f, Offset(cx + 6.5f, cy + 3.5f))
    for (dx in listOf(-4.6f, 4.6f)) {
        drawOval(Color(0xFF2B1D1A), Offset(cx + dx - 1.4f, cy - 1.8f * blink), Size(2.8f, 3.6f * blink))
        if (blink > 0.5f) drawCircle(Color.White, 0.6f, Offset(cx + dx + 0.5f, cy - 0.8f))
        if (lashes) drawLine(Color(0xFF2B1D1A), Offset(cx + dx + (if (dx < 0) -1.4f else 1.4f), cy - 1.6f), Offset(cx + dx + (if (dx < 0) -2.6f else 2.6f), cy - 2.8f), 0.6f)
    }
}

private fun DrawScope.drawQorbobo(wave: Float, blink: Float, tw: Float) {
    val red = Color(0xFFD62839)
    val redDark = Color(0xFFA01628)
    // Staff with a glowing star (behind the body)
    drawLine(Color(0xFFCBD5E1), Offset(22f, 30f), Offset(22f, 134f), 3f, StrokeCap.Round)
    val glow = 0.5f + 0.5f * sin(tw)
    drawCircle(Color(0xFF9AD7FF).copy(alpha = 0.25f + 0.25f * glow), 9f + glow * 2f, Offset(22f, 27f))
    snowflake(Offset(22f, 27f), 6.5f, Color.White, tw * 15f)
    // Long coat
    val coat = Path().apply { moveTo(36f, 52f); lineTo(64f, 52f); quadraticTo(76f, 90f, 82f, 130f); lineTo(18f, 130f); quadraticTo(24f, 90f, 36f, 52f); close() }
    drawPath(coat, Brush.verticalGradient(listOf(red, redDark), 52f, 130f))
    drawRoundRect(Color.White, Offset(16f, 124f), Size(68f, 10f), CornerRadius(5f))
    drawRect(Color.White, Offset(47f, 60f), Size(6f, 66f))
    drawRoundRect(Gold, Offset(29f, 86f), Size(42f, 6f), CornerRadius(3f))
    drawRoundRect(GoldDeep, Offset(46f, 85f), Size(8f, 8f), CornerRadius(2f), style = Stroke(1.4f))
    // Holding arm (left) to the staff
    val arm = Path().apply { moveTo(37f, 56f); quadraticTo(26f, 66f, 22f, 82f); lineTo(29f, 85f); quadraticTo(33f, 70f, 41f, 63f); close() }
    drawPath(arm, redDark)
    drawRoundRect(Color.White, Offset(19f, 80f), Size(11f, 4f), CornerRadius(2f))
    drawCircle(red, 4.5f, Offset(23f, 87f))
    // Waving arm (right)
    rotate(wave, Offset(63f, 57f)) {
        val a = Path().apply { moveTo(60f, 55f); quadraticTo(74f, 50f, 80f, 38f); lineTo(86f, 41f); quadraticTo(79f, 56f, 65f, 64f); close() }
        drawPath(a, red)
        drawRoundRect(Color.White, Offset(78f, 35f), Size(10f, 4f), CornerRadius(2f))
        drawCircle(redDark, 4.6f, Offset(84f, 32f))
    }
    // Head, beard, hat
    face(blink)
    val beard = Path().apply { moveTo(36f, 42f); quadraticTo(36f, 70f, 50f, 78f); quadraticTo(64f, 70f, 64f, 42f); quadraticTo(57f, 50f, 50f, 49f); quadraticTo(43f, 50f, 36f, 42f); close() }
    drawPath(beard, Color.White)
    drawPath(beard, Color(0xFFE2E8F0), style = Stroke(0.8f))
    drawOval(Color.White, Offset(41f, 43.5f), Size(9f, 4.6f))
    drawOval(Color.White, Offset(50f, 43.5f), Size(9f, 4.6f))
    drawCircle(Color(0xFFE88A7E), 2.8f, Offset(50f, 42.5f))
    drawLine(Color.White, Offset(41f, 34f), Offset(47f, 33.4f), 1.8f, StrokeCap.Round)
    drawLine(Color.White, Offset(53f, 33.4f), Offset(59f, 34f), 1.8f, StrokeCap.Round)
    val hat = Path().apply { moveTo(35f, 33f); quadraticTo(36f, 14f, 50f, 13f); quadraticTo(64f, 14f, 65f, 33f); close() }
    drawPath(hat, Brush.verticalGradient(listOf(red, redDark), 13f, 33f))
    drawRoundRect(Color.White, Offset(33f, 29f), Size(34f, 8f), CornerRadius(4f))
    for (i in 0..3) snowflake(Offset(39f + i * 7.3f, 33f), 1.6f, Color(0xFF9AD7FF))
    drawCircle(Color.White, 3.6f, Offset(50f, 13f))
}

private fun DrawScope.drawQorqiz(wave: Float, blink: Float, tw: Float) {
    val blue = Color(0xFF7CC6F2)
    val blueDeep = Color(0xFF2F7DC4)
    val hair = Color(0xFFF2C46D)
    // Braid behind the coat, swaying a little
    rotate(sin(tw) * 4f, Offset(60f, 44f)) {
        for (i in 0 until 7) drawOval(if (i % 2 == 0) hair else Color(0xFFE0AE52), Offset(58f + i * 1.0f, 46f + i * 7f), Size(8f, 8.5f))
        drawCircle(blue, 2.6f, Offset(63.5f, 99f))
    }
    // Long coat
    val coat = Path().apply { moveTo(40f, 54f); lineTo(60f, 54f); quadraticTo(71f, 92f, 76f, 130f); lineTo(24f, 130f); quadraticTo(29f, 92f, 40f, 54f); close() }
    drawPath(coat, Brush.verticalGradient(listOf(blue, blueDeep), 54f, 130f))
    drawRoundRect(Color.White, Offset(22f, 124f), Size(56f, 10f), CornerRadius(5f))
    drawRect(Color.White, Offset(47.5f, 60f), Size(5f, 66f))
    for (i in 0..3) snowflake(Offset(33f + i * 11.5f, 110f), 2.4f, Color.White.copy(alpha = 0.85f), tw * 10f)
    drawRoundRect(Color.White, Offset(38f, 52f), Size(24f, 6f), CornerRadius(3f))
    // Left arm holding a glowing snowflake
    val armL = Path().apply { moveTo(41f, 58f); quadraticTo(33f, 70f, 33f, 84f); lineTo(39f, 85f); quadraticTo(40f, 72f, 45f, 64f); close() }
    drawPath(armL, blueDeep)
    drawCircle(Color.White, 3.8f, Offset(36f, 87f))
    val glow = 0.5f + 0.5f * sin(tw)
    drawCircle(Color(0xFFBDE7FF).copy(alpha = 0.35f + 0.3f * glow), 7f + glow * 2f, Offset(32f, 94f))
    snowflake(Offset(32f, 94f), 4.8f, Color.White, -tw * 20f)
    // Waving arm (right)
    rotate(wave, Offset(59f, 59f)) {
        val a = Path().apply { moveTo(57f, 57f); quadraticTo(70f, 52f, 76f, 40f); lineTo(81f, 43f); quadraticTo(75f, 57f, 62f, 65f); close() }
        drawPath(a, blue)
        drawRoundRect(Color.White, Offset(74f, 37f), Size(9f, 4f), CornerRadius(2f))
        drawCircle(Skin, 3.6f, Offset(79.5f, 34.5f))
    }
    // Hair, face, crown
    drawCircle(hair, 14.5f, Offset(50f, 39f))
    face(blink, r = 11.5f, cy = 41f, lashes = true)
    drawArc(Color(0xFFD9706F), 20f, 140f, false, Offset(46.5f, 44f), Size(7f, 4f), style = Stroke(1.1f, cap = StrokeCap.Round))
    val fringe = Path().apply { moveTo(38.5f, 38f); quadraticTo(42f, 29f, 50f, 29f); quadraticTo(58f, 29f, 61.5f, 38f); quadraticTo(55f, 33f, 50f, 34f); quadraticTo(44f, 33f, 38.5f, 38f); close() }
    drawPath(fringe, hair)
    val crown = Path().apply { moveTo(36f, 31f); quadraticTo(36f, 12f, 50f, 9f); quadraticTo(64f, 12f, 64f, 31f); quadraticTo(57f, 26f, 50f, 26f); quadraticTo(43f, 26f, 36f, 31f); close() }
    drawPath(crown, Brush.verticalGradient(listOf(Color(0xFFE6F6FF), blue), 9f, 31f))
    drawPath(crown, Color.White, style = Stroke(1.2f))
    snowflake(Offset(50f, 18f), 4.6f, Color.White, tw * 12f)
    for ((x, y) in listOf(40f to 24f, 60f to 24f)) drawCircle(Color(0xFF9AD7FF), 1.5f, Offset(x, y))
    // Sparkles around her
    for (i in 0 until 4) {
        val a = 0.4f + 0.6f * ((sin(tw * 2 + i * 1.7f) + 1f) / 2f)
        val p = listOf(Offset(14f, 40f), Offset(86f, 70f), Offset(18f, 112f), Offset(84f, 104f))[i]
        drawLine(Color.White.copy(alpha = a), p - Offset(3f, 0f), p + Offset(3f, 0f), 1f)
        drawLine(Color.White.copy(alpha = a), p - Offset(0f, 3f), p + Offset(0f, 3f), 1f)
    }
}

/* ------------------------------------------------------------ premium pieces */

/** Skeleton placeholders with a shimmer and a small waving Qorbobo — loading feels alive, not stuck. */
@Composable
fun PremiumLoading(rows: Int = 3) {
    val base = MaterialTheme.colorScheme.surfaceVariant
    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        // Bento-shaped skeleton: a wide card, then two half cards, then rows.
        Box(Modifier.fillMaxWidth().height(120.dp).clip(RoundedCornerShape(22.dp)).shimmer(base))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(Modifier.weight(1f).height(96.dp).clip(RoundedCornerShape(22.dp)).shimmer(base))
            Box(Modifier.weight(1f).height(96.dp).clip(RoundedCornerShape(22.dp)).shimmer(base))
        }
        repeat(rows) { i ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(MaterialTheme.colorScheme.surface).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(44.dp).clip(RoundedCornerShape(14.dp)).shimmer(base))
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.fillMaxWidth(0.7f - i * 0.12f).height(12.dp).clip(RoundedCornerShape(6.dp)).shimmer(base))
                    Box(Modifier.fillMaxWidth(0.45f).height(10.dp).clip(RoundedCornerShape(5.dp)).shimmer(base))
                }
            }
        }
    }
}

/** Soft glowing halo behind empty-state icons. */
@Composable
fun Halo(color: Color, modifier: Modifier = Modifier) {
    val p by rememberInfiniteTransition(label = "halo").animateFloat(0.85f, 1.1f, infiniteRepeatable(tween(1600, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "p")
    Canvas(modifier) {
        drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.35f), Color.Transparent), center, size.minDimension / 2 * p), size.minDimension / 2 * p)
    }
}

/** Thin gold rule with a diamond in the middle — used to separate premium sections. */
@Composable
fun GoldDivider(modifier: Modifier = Modifier) {
    Canvas(modifier.fillMaxWidth().height(10.dp)) {
        val y = size.height / 2
        drawLine(Brush.horizontalGradient(listOf(Color.Transparent, Gold, Color.Transparent)), Offset(0f, y), Offset(size.width, y), 1.2f)
        val c = Offset(size.width / 2, y)
        val d = Path().apply { moveTo(c.x, c.y - 4f * density); lineTo(c.x + 4f * density, c.y); lineTo(c.x, c.y + 4f * density); lineTo(c.x - 4f * density, c.y); close() }
        drawPath(d, Gold)
    }
}

/** Rect helper used by headers to keep characters clear of the text column. */
internal fun Rect.inset(d: Float) = Rect(left + d, top + d, right - d, bottom - d)

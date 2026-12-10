package uz.milliymock.core

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/** Level from the average weekly percent (same thresholds as the website's certificate levels). */
data class Level(val name: String, val emoji: String, val next: Int?)

fun levelOf(p: Double?): Level = when {
    p == null -> Level("Yangi boshlovchi", "🌱", 60)
    p >= 95 -> Level("A+ Namunali", "👑", null)
    p >= 85 -> Level("A’lo", "🏆", 95)
    p >= 70 -> Level("Yaxshi", "🚀", 85)
    p >= 60 -> Level("O‘rta", "⭐", 70)
    else -> Level("O‘sishda", "🌱", 60)
}

/** List items slide up and fade in, one after another. */
fun Modifier.appear(index: Int = 0): Modifier = composed {
    val a = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        kotlinx.coroutines.delay((index.coerceAtMost(8) * 60).toLong())
        a.animateTo(1f, tween(450, easing = FastOutSlowInEasing))
    }
    graphicsLayer { alpha = a.value; translationY = (1f - a.value) * 40f * density }
}

/** Animated "my level" card: progress ring, bouncing mascot, twinkling stars. */
@Composable
fun LevelCard(results: List<WeeklyResult>, name: String) {
    val s = summarize(results)
    val lv = levelOf(s.average)
    val b = CompositionLocalBrand.brand
    val ring = remember { Animatable(0f) }
    LaunchedEffect(s.average) { ring.animateTo(((s.average ?: 0.0) / 100.0).toFloat().coerceIn(0f, 1f), tween(1400, easing = FastOutSlowInEasing)) }
    val inf = rememberInfiniteTransition(label = "lv")
    val bounce by inf.animateFloat(0f, 1f, infiniteRepeatable(tween(900, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "b")
    val tw by inf.animateFloat(0f, 6.2832f, infiniteRepeatable(tween(4000, easing = LinearEasing)), label = "t")
    val stars = remember { List(14) { Triple(Random.nextFloat(), Random.nextFloat(), Random.nextFloat() * 6.28f) } }
    Box(
        Modifier.padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth().clip(RoundedCornerShape(26.dp))
            .background(Brush.linearGradient(listOf(b.deep, b.primary, b.glow))),
    ) {
        Canvas(Modifier.matchParentSize()) {
            stars.forEach { (x, y, ph) ->
                val a = (sin(tw + ph) + 1f) / 2f
                drawCircle(Color.White.copy(alpha = 0.15f + 0.55f * a), radius = 2.5f + 3f * a, center = Offset(x * size.width, y * size.height))
            }
        }
        Row(Modifier.padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(112.dp), contentAlignment = Alignment.Center) {
                Canvas(Modifier.fillMaxSize()) {
                    val st = 12.dp.toPx()
                    drawArc(Color.White.copy(alpha = 0.2f), 0f, 360f, false, style = Stroke(st), topLeft = Offset(st / 2, st / 2), size = Size(size.width - st, size.height - st))
                    rotate(-90f) {
                        drawArc(Brush.sweepGradient(listOf(Color.White, Color(0xFFFFE066), Color.White)), 0f, 360f * ring.value, false, style = Stroke(st, cap = StrokeCap.Round), topLeft = Offset(st / 2, st / 2), size = Size(size.width - st, size.height - st))
                    }
                }
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(lv.emoji, fontSize = 34.sp, modifier = Modifier.graphicsLayer { translationY = -8f * bounce * density; rotationZ = (bounce - 0.5f) * 10f })
                    Text(s.average?.let { "${fmtNum(it)}%" } ?: "—", color = Color.White, fontWeight = FontWeight.Black, fontSize = 16.sp)
                }
            }
            Spacer(Modifier.width(16.dp))
            Column(Modifier.weight(1f)) {
                Text("SIZNING DARAJANGIZ", color = Color.White.copy(alpha = 0.75f), fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
                Text(lv.name, color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Black)
                Spacer(Modifier.height(4.dp))
                Text(
                    when {
                        s.average == null -> "Birinchi haftalik testdan so‘ng darajangiz shu yerda chiqadi, ${name.substringBefore(' ')}!"
                        lv.next == null -> "Cho‘qqidasiz! A+ darajani saqlab qoling 👑"
                        else -> "Keyingi daraja uchun yana ${fmtNum(lv.next - s.average)} ball. Siz eplaysiz!"
                    },
                    color = Color.White.copy(alpha = 0.9f), fontSize = 13.sp,
                )
                if (s.change != null && s.change != 0.0) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        (if (s.change > 0) "📈 +" else "📉 ") + fmtNum(s.change) + " oxirgi haftada",
                        color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.clip(RoundedCornerShape(50)).background(Color.White.copy(alpha = 0.18f)).padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
            }
        }
    }
}

/** A short burst of confetti (e.g. after a great result). */
@Composable
fun Confetti(modifier: Modifier = Modifier) {
    val t = remember { Animatable(0f) }
    LaunchedEffect(Unit) { t.animateTo(1f, tween(2600, easing = LinearEasing)) }
    val parts = remember {
        val colors = listOf(Color(0xFFF472B6), Color(0xFF7C3AED), Color(0xFFFBBF24), Color(0xFF34D399), Color(0xFF38BDF8))
        List(70) { listOf(Random.nextFloat(), Random.nextFloat() * 0.3f, 0.4f + Random.nextFloat() * 0.8f, Random.nextFloat() * 6.28f, it % colors.size.toFloat()) to colors[it % colors.size] }
    }
    if (t.value >= 1f) return
    Canvas(modifier.fillMaxSize()) {
        parts.forEach { (p, c) ->
            val (x0, y0, sp, ph) = p
            val y = (y0 + t.value * sp * 1.4f) * size.height
            val x = x0 * size.width + sin(t.value * 10f + ph) * 30f
            rotate(t.value * 720f * (if (ph > 3) 1 else -1), Offset(x, y)) {
                drawRect(c.copy(alpha = 1f - t.value * 0.6f), topLeft = Offset(x, y), size = Size(14f, 22f))
            }
        }
    }
}

/** Little animated illustration for section headers: an orbiting atom around a book. */
@Composable
fun AtomBadge(modifier: Modifier = Modifier.size(56.dp)) {
    val b = CompositionLocalBrand.brand
    val t by rememberInfiniteTransition(label = "atom").animateFloat(0f, 6.2832f, infiniteRepeatable(tween(3000, easing = LinearEasing)), label = "a")
    Canvas(modifier) {
        val c = Offset(size.width / 2, size.height / 2)
        val r = size.minDimension / 2.3f
        listOf(0f, 60f, 120f).forEach { deg ->
            rotate(deg, c) { drawOval(b.primary.copy(alpha = 0.35f), topLeft = Offset(c.x - r, c.y - r / 2.6f), size = Size(r * 2, r / 1.3f), style = Stroke(3f)) }
        }
        listOf(0f, 2.09f, 4.19f).forEachIndexed { i, ph ->
            val a = t + ph
            val ex = cos(a) * r
            val ey = sin(a) * r / 2.6f
            val rad = Math.toRadians((i * 60).toDouble())
            drawCircle(b.glow, 6f, Offset(c.x + (ex * cos(rad) - ey * sin(rad)).toFloat(), c.y + (ex * sin(rad) + ey * cos(rad)).toFloat()))
        }
        drawCircle(b.primary, r / 4.5f, c)
    }
}

@Suppress("unused")
private val springy = spring<Float>(dampingRatio = 0.5f)

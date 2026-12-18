package uz.milliymock.core

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.random.Random

/*
 * Interactive snow over the whole app. It never takes a touch from the screen below: it only watches
 * the finger. Flakes drift away from the finger, a tap throws a puff of snow, and snow builds up along
 * the bottom edge until a swipe there brushes it off. Clear in light and dark mode. Off when the phone
 * has animations switched off, or when the CEO turns it off for this app.
 */

private class Flake(var x: Float, var y: Float, val r: Float, var vx: Float, var vy: Float, var phase: Float, val sway: Float, var life: Float = -1f)

@Composable
fun SnowOverlay(enabled: Boolean, dark: Boolean, content: @Composable () -> Unit) {
    if (!enabled || reducedMotion()) {
        content()
        return
    }
    val st = remember { SnowState() }
    var frame by remember { mutableLongStateOf(0L) }
    LaunchedEffect(Unit) {
        while (true) withFrameNanos { frame = it; st.step() }
    }
    Box(
        Modifier.fillMaxSize().pointerInput(Unit) {
            awaitPointerEventScope {
                while (true) {
                    // Initial pass, nothing consumed: buttons and lists below still get every touch.
                    val e = awaitPointerEvent(PointerEventPass.Initial)
                    val c = e.changes.firstOrNull() ?: continue
                    if (c.pressed && !c.previousPressed) st.puff(c.position)
                    st.touch(c.position, c.position - c.previousPosition, c.pressed)
                }
            }
        },
    ) {
        content()
        Canvas(Modifier.fillMaxSize()) {
            @Suppress("UNUSED_EXPRESSION") frame
            st.size(size.width, size.height, density)
            val fill = Color.White
            val edge = if (dark) Color.White.copy(alpha = 0f) else Color(0xFF3C5687).copy(alpha = 0.55f)
            val glow = if (dark) Color.White.copy(alpha = 0.22f) else Color(0xFF1E408C).copy(alpha = 0.18f)
            for (f in st.flakes + st.puffs) {
                val a = if (f.life >= 0f) f.life.coerceIn(0f, 1f) else 1f
                drawCircle(glow.copy(alpha = glow.alpha * a), f.r * 1.9f, Offset(f.x, f.y))
                drawCircle(fill.copy(alpha = 0.96f * a), f.r, Offset(f.x, f.y))
                if (!dark) drawCircle(edge.copy(alpha = edge.alpha * a), f.r, Offset(f.x, f.y), style = Stroke(0.9f * density))
            }
            // Snow along the bottom edge.
            val cols = st.ground
            if (cols.isNotEmpty()) {
                val step = size.width / (cols.size - 1)
                val path = androidx.compose.ui.graphics.Path().apply {
                    moveTo(0f, size.height)
                    for (i in cols.indices) lineTo(i * step, size.height - cols[i])
                    lineTo(size.width, size.height)
                    close()
                }
                drawPath(path, fill.copy(alpha = 0.95f))
                if (!dark) drawPath(path, edge, style = Stroke(1f * density))
            }
        }
    }
}

private class SnowState {
    var w = 0f
    var h = 0f
    var d = 1f
    val flakes = ArrayList<Flake>()
    val puffs = ArrayList<Flake>()
    var ground = FloatArray(0)
    private var px = -9999f
    private var py = -9999f
    private var pvx = 0f
    private var pvy = 0f
    private var down = false
    private val rnd = Random(System.nanoTime())

    fun size(nw: Float, nh: Float, density: Float) {
        if (nw == w && nh == h) return
        w = nw; h = nh; d = density
        ground = FloatArray(48)
        flakes.clear()
        repeat(want()) { flakes.add(make(false)) }
    }

    private fun want() = ((w * h) / (d * d * 6500f)).toInt().coerceIn(30, 110)

    private fun make(top: Boolean): Flake {
        val r = (1.6f + rnd.nextFloat() * 2.6f) * d
        return Flake(rnd.nextFloat() * w, if (top) -rnd.nextFloat() * 40f * d else rnd.nextFloat() * h, r, 0f, 0f, rnd.nextFloat() * 6.28f, 0.2f + rnd.nextFloat() * 0.5f)
    }

    fun touch(p: Offset, delta: Offset, pressed: Boolean) {
        px = p.x; py = p.y; pvx = delta.x; pvy = delta.y; down = pressed
        // Swiping across the bottom brushes the settled snow off.
        if (pressed && ground.isNotEmpty() && p.y > h - 120f * d && hypot(delta.x, delta.y) > 3f) {
            val step = w / (ground.size - 1)
            val i = (p.x / step).toInt().coerceIn(0, ground.size - 1)
            for (j in (i - 3)..(i + 3)) if (j in ground.indices && ground[j] > 2f) {
                val n = (ground[j] / (3f * d)).toInt().coerceAtMost(6)
                repeat(n) { puffs.add(Flake(j * step, h - ground[j], (1.4f + rnd.nextFloat() * 2f) * d, (rnd.nextFloat() - 0.5f) * 6f * d + delta.x * 0.3f, -(1f + rnd.nextFloat() * 3f) * d, 0f, 0f, 1f)) }
                ground[j] = 0f
            }
        }
        if (!pressed) { px = -9999f; py = -9999f }
    }

    fun puff(p: Offset) {
        repeat(14) {
            val a = rnd.nextFloat() * 2f * PI.toFloat()
            val s = (1.2f + rnd.nextFloat() * 3f) * d
            puffs.add(Flake(p.x, p.y, (1f + rnd.nextFloat() * 1.8f) * d, cos(a) * s, sin(a) * s - 1.5f * d, 0f, 0f, 1f))
        }
    }

    fun step() {
        if (w == 0f) return
        if (flakes.size < want()) flakes.add(make(true))
        val reach = 90f * d
        val step = if (ground.size > 1) w / (ground.size - 1) else w
        for (f in flakes) {
            f.phase += 0.012f
            val dx = f.x - px
            val dy = f.y - py
            val dist = hypot(dx, dy)
            if (dist < reach && dist > 0f) {
                val k = (1f - dist / reach) * 2.4f * d
                f.vx += dx / dist * k + pvx * 0.04f
                f.vy += dy / dist * k * 0.6f
            }
            f.vx *= 0.94f
            val fall = (0.35f + f.r / d * 0.28f) * d
            f.vy += (fall - f.vy) * 0.05f
            f.x += f.vx + sin(f.phase) * f.sway * d
            f.y += f.vy
            // Lands on the snow along the bottom edge.
            if (ground.isNotEmpty()) {
                val i = (f.x / step).toInt().coerceIn(0, ground.size - 1)
                if (f.y > h - ground[i] - 1f) {
                    if (ground[i] < 22f * d) {
                        ground[i] += f.r * 0.5f
                        if (i > 0) ground[i - 1] = maxOf(ground[i - 1], ground[i] * 0.7f)
                        if (i < ground.size - 1) ground[i + 1] = maxOf(ground[i + 1], ground[i] * 0.7f)
                    }
                    val n = make(true); f.x = n.x; f.y = n.y; f.vx = 0f; f.vy = 0f
                    continue
                }
            }
            if (f.x < -20f * d || f.x > w + 20f * d) { val n = make(true); f.x = n.x; f.y = n.y; f.vx = 0f }
        }
        val it = puffs.iterator()
        while (it.hasNext()) {
            val p = it.next()
            p.vy += 0.12f * d
            p.vx *= 0.98f
            p.x += p.vx
            p.y += p.vy
            p.life -= 0.012f
            if (p.life <= 0f || p.y > h + 10f) it.remove()
        }
    }
}

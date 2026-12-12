package uz.milliymock.teacher

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import uz.milliymock.core.Omr
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.hypot

/** Same synthetic sheet as the website's tests/titul.test.ts — the Kotlin reader must read it identically. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class OmrTest {
    @Test
    fun readsCleanSheet() {
        val fx = JSONObject(javaClass.classLoader!!.getResource("omr-layout.json").readText())
        val bj = fx.getJSONObject("bubbles")
        val bubbles = bj.keys().asSequence().associateWith { val a = bj.getJSONArray(it); Omr.Bubble(a.getDouble(0), a.getDouble(1), a.getDouble(2)) }
        val fill = HashMap<String, Int>()
        listOf("id0_1", "id1_0", "id2_4", "id3_3", "var_2").forEach { fill[it] = 30 }
        "ABCDDCBAABCDDCBAABCD".forEachIndexed { i, c -> fill["q${i + 1}_$c"] = 30 }
        fill["q5_A"] = 30
        fill.remove("q7_B")
        val k = 5
        val W = 210 * k; val H = 297 * k
        val g = IntArray(W * H) { 250 }
        fun rect(x: Double, y: Double, w: Double, h: Double, v: Int) { for (yy in Math.round(y * k).toInt() until Math.round((y + h) * k).toInt()) for (xx in Math.round(x * k).toInt() until Math.round((x + w) * k).toInt()) g[yy * W + xx] = v }
        for ((mx, my) in listOf(8.0 to 8.0, 195.0 to 8.0, 8.0 to 282.0, 195.0 to 282.0)) rect(mx, my, 7.0, 7.0, 10)
        var x = 21.0; while (x < 70) { rect(x, 18.0, 2.6, 6.0, 20); x += 4 }
        val ops = fx.getJSONArray("ops")
        for (i in 0 until ops.length()) {
            val o = ops.getJSONArray(i)
            val bx = o.getDouble(1); val by = o.getDouble(2); val br = o.getDouble(3)
            val key = bubbles.entries.first { abs(it.value.x - Math.round(bx * 100) / 100.0) < 1e-9 && abs(it.value.y - Math.round((297 - by) * 100) / 100.0) < 1e-9 && it.value.r == br }.key
            val filled = fill[key] ?: 0
            var yy = floor((by - br - 1) * k).toInt()
            while (yy <= (by + br + 1) * k) {
                var xx = floor((bx - br - 1) * k).toInt()
                while (xx <= (bx + br + 1) * k) {
                    val d = hypot(xx.toDouble() / k - bx, yy.toDouble() / k - by)
                    if (filled != 0 && d <= br) g[yy * W + xx] = filled
                    else if (abs(d - br) <= 0.2) g[yy * W + xx] = 40
                    else if (d < br * 0.35) g[yy * W + xx] = 150
                    xx++
                }
                yy++
            }
        }
        val r = Omr.read(g, W, H, bubbles)
        val slots = (1..20).map { Omr.Slot("$it", "C", "ABCD") }
        val s = Omr.interpret(Omr.decideAll(r), 2, slots, emptyList())
        assertEquals("1043", s.id)
        assertTrue(s.idOk)
        assertEquals(2, s.variant)
        assertEquals("ABCD*C-AABCDDCBAABCD", s.answers.joinToString(""))
    }

    @Test(expected = Omr.Fail::class)
    fun refusesBlankImage() {
        Omr.read(IntArray(210 * 5 * 297 * 5) { 250 }, 1050, 1485, mapOf("q1_A" to Omr.Bubble(30.0, 100.0, 2.5)))
    }
}

package uz.milliymock.core

import android.graphics.Bitmap
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/*
 * OMR reader for answer sheets — a line-by-line copy of the website's src/lib/omr/reader.ts + grade.ts
 * (keep them in step). Greyscale photo + bubble layout (mm, from the bottom-left corner, sent by the server)
 * → marks per row. A doubtful answer is never guessed: it becomes "?". Several marks become "*" (wrong).
 */
object Omr {
    private const val PW = 210.0
    private const val PH = 297.0
    private val MARK = arrayOf(doubleArrayOf(11.5, 285.5), doubleArrayOf(198.5, 285.5), doubleArrayOf(11.5, 11.5), doubleArrayOf(198.5, 11.5))

    class Bubble(val x: Double, val y: Double, val r: Double)
    class Read(val d: Map<String, Double>, val pos: Map<String, DoubleArray>, val weak: Set<String>, val h: (Double, Double) -> DoubleArray)
    class Fail(message: String) : Exception(message)
    class Decision(val mark: String)
    class Slot(val lab: String, val ty: String, val o: String)
    class Written(val q: Int, val m: Int, val h: Boolean)
    class Sheet(val id: String, val idOk: Boolean, val variant: Int?, val answers: List<String>, val written: Map<Int, Double?>, val flags: List<String>)

    /** Bitmap → greyscale bytes (0..255), long side at most [maxSide]. */
    fun gray(src: Bitmap, maxSide: Int = 2200): Triple<IntArray, Int, Int> {
        val sc = min(1.0, maxSide.toDouble() / max(src.width, src.height))
        val bmp = if (sc < 1.0) Bitmap.createScaledBitmap(src, (src.width * sc).roundToInt(), (src.height * sc).roundToInt(), true) else src
        val w = bmp.width
        val h = bmp.height
        val px = IntArray(w * h)
        bmp.getPixels(px, 0, w, 0, 0, w, h)
        for (i in px.indices) {
            val c = px[i]
            px[i] = (((c shr 16) and 255) * 299 + ((c shr 8) and 255) * 587 + (c and 255) * 114) / 1000
        }
        return Triple(px, w, h)
    }

    private fun binarize(g: IntArray, w: Int, h: Int, win: Int, k: Double): ByteArray {
        val I = DoubleArray((w + 1) * (h + 1))
        for (y in 0 until h) {
            var s = 0.0
            for (x in 0 until w) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s }
        }
        val b = ByteArray(w * h)
        val r = win shr 1
        for (y in 0 until h) {
            val y0 = max(0, y - r); val y1 = min(h, y + r + 1)
            for (x in 0 until w) {
                val x0 = max(0, x - r); val x1 = min(w, x + r + 1)
                val s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]
                val m = s / ((y1 - y0) * (x1 - x0))
                b[y * w + x] = if (g[y * w + x] < m * k && g[y * w + x] < 170) 1 else 0
            }
        }
        return b
    }

    private class Marker(val a: Int, val cx: Double, val cy: Double)

    private fun findMarker(b: ByteArray, w: Int, h: Int, corner: Int): Marker? {
        val fx = 0.36; val fy = 0.3
        val xs = if (corner % 2 == 0) 0 else (w * (1 - fx)).toInt()
        val xe = if (corner % 2 == 0) (w * fx).toInt() else w
        val ys = if (corner < 2) 0 else (h * (1 - fy)).toInt()
        val ye = if (corner < 2) (h * fy).toInt() else h
        val seen = BooleanArray(w * h)
        val stack = IntArray(w * h)
        val minA = (min(w, h) * 0.012).pow(2)
        var best: Marker? = null
        for (y in ys until ye) for (x in xs until xe) {
            val i = y * w + x
            if (b[i].toInt() == 0 || seen[i]) continue
            var a = 0; var sx = 0.0; var sy = 0.0
            var x0 = x; var x1 = x; var y0 = y; var y1 = y
            seen[i] = true
            var sp = 0
            stack[sp++] = i
            val pix = ArrayList<Int>()
            while (sp > 0) {
                val j = stack[--sp]
                val jx = j % w; val jy = j / w
                a++; sx += jx; sy += jy; pix.add(j)
                if (jx < x0) x0 = jx; if (jx > x1) x1 = jx; if (jy < y0) y0 = jy; if (jy > y1) y1 = jy
                if (a > 400000) break
                for (n in intArrayOf(j - 1, j + 1, j - w, j + w)) {
                    if (n < 0 || n >= w * h) continue
                    val nx = n % w
                    if (abs(nx - jx) > 1) continue
                    val ny = n / w
                    if (nx < xs || nx >= xe || ny < ys || ny >= ye) continue
                    if (b[n].toInt() == 1 && !seen[n]) { seen[n] = true; stack[sp++] = n }
                }
            }
            if (x0 == 0 || y0 == 0 || x1 == w - 1 || y1 == h - 1) continue
            val bw = x1 - x0 + 1; val bh = y1 - y0 + 1
            if (a < minA || bw.toDouble() / bh < 0.5 || bw.toDouble() / bh > 2) continue
            val cx = sx / a; val cy = sy / a
            var d2 = 0.0
            for (j in pix) { val dd = (j % w - cx).pow(2) + (j / w - cy).pow(2); if (dd > d2) d2 = dd }
            val q = a / d2
            if (q < 1.55 || q > 2.55) continue
            if (a.toDouble() / (bw * bh) < 0.5) continue
            if (best == null || a > best.a) best = Marker(a, cx, cy)
        }
        return best
    }

    private fun homography(src: List<DoubleArray>, dst: List<DoubleArray>): (Double, Double) -> DoubleArray {
        val A = Array(8) { DoubleArray(8) }
        val B = DoubleArray(8)
        for (i in 0 until 4) {
            val x = src[i][0]; val y = src[i][1]; val u = dst[i][0]; val v = dst[i][1]
            A[2 * i] = doubleArrayOf(x, y, 1.0, 0.0, 0.0, 0.0, -u * x, -u * y); B[2 * i] = u
            A[2 * i + 1] = doubleArrayOf(0.0, 0.0, 0.0, x, y, 1.0, -v * x, -v * y); B[2 * i + 1] = v
        }
        solve(A, B)
        val hh = DoubleArray(8) { B[it] / A[it][it] }
        return { x, y -> val d = hh[6] * x + hh[7] * y + 1; doubleArrayOf((hh[0] * x + hh[1] * y + hh[2]) / d, (hh[3] * x + hh[4] * y + hh[5]) / d) }
    }

    /** Gauss–Jordan with partial pivoting, in place (A becomes diagonal). */
    private fun solve(A: Array<DoubleArray>, B: DoubleArray) {
        val n = B.size
        for (c in 0 until n) {
            var p = c
            for (r in c + 1 until n) if (abs(A[r][c]) > abs(A[p][c])) p = r
            val t = A[c]; A[c] = A[p]; A[p] = t
            val tb = B[c]; B[c] = B[p]; B[p] = tb
            for (r in 0 until n) if (r != c) {
                val f = A[r][c] / A[c][c]
                for (k in c until n) A[r][k] -= f * A[c][k]
                B[r] -= f * B[c]
            }
        }
    }

    private fun darkness(b: ByteArray, w: Int, h: Int, H: (Double, Double) -> DoubleArray, xmm: Double, ymm: Double, rmm: Double): Double {
        var n = 0; var d = 0.0
        val rr = rmm * 0.68
        var dy = -rr
        while (dy <= rr) {
            var dx = -rr
            while (dx <= rr) {
                if (dx * dx + dy * dy <= rr * rr) {
                    val p = H(xmm + dx, ymm + dy)
                    val xi = p[0].roundToInt(); val yi = p[1].roundToInt()
                    if (xi in 0 until w && yi in 0 until h) { n++; d += b[yi * w + xi] }
                }
                dx += rr / 5
            }
            dy += rr / 5
        }
        return if (n > 0) d / n else 0.0
    }

    private fun steps(from: Double, to: Double, st: Double): List<Double> { val out = ArrayList<Double>(); var v = from; while (v <= to + 1e-9) { out.add(v); v += st }; return out }

    fun read(g: IntArray, w: Int, h: Int, bubbles: Map<String, Bubble>): Read {
        val win = max(15, (min(w, h) * 0.07).roundToInt()) or 1
        val b = binarize(g, w, h, win, 0.72)
        val m = (0..3).map { findMarker(b, w, h, it) }
        if (m.any { it == null }) throw Fail("Burchakdagi 4 ta qora kvadrat topilmadi. Varaqni to‘liq, tekis va yorug‘ joyda suratga oling.")
        val mk = m.map { it!! }
        val sz = mk.map { sqrt(it.a.toDouble()) }
        if (sz.min() / sz.max() < 0.45) throw Fail("Burchak belgilari noaniq (soya yoki qiyshiq surat). Qayta suratga oling.")
        val dst = mk.map { doubleArrayOf(it.cx, it.cy) }
        val src = MARK.map { doubleArrayOf(it[0], PH - it[1]) }
        var hm = homography(src, dst)
        val textDark = { H: (Double, Double) -> DoubleArray ->
            var s = 0.0
            var x = 21.0
            while (x < 70) { var y = 19.0; while (y < 25) { s += darkness(b, w, h, H, x, y, 0.6); y += 1.0 }; x += 1.2 }
            s
        }
        val hr = homography(src.map { doubleArrayOf(PW - it[0], PH - it[1]) }, dst)
        if (textDark(hr) > textDark(hm) * 1.4) hm = hr
        val hf = hm
        val H: (Double, Double) -> DoubleArray = { x, y -> hf(x, PH - y) }
        fun px(xm: Double, ym: Double): Double? {
            val p = H(xm, ym); val u = p[0]; val v = p[1]
            if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) return null
            val x0 = u.toInt(); val y0 = v.toInt(); val fx = u - x0; val fy = v - y0; val i = y0 * w + x0
            return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy
        }
        val p0 = H(105.0, 150.0); val p1 = H(115.0, 150.0)
        val pxPerMm = hypot(p1[0] - p0[0], p1[1] - p0[1]) / 10
        if (pxPerMm < 3.2) throw Fail("Surat juda kichik yoki uzoqdan olingan. Varaqni kadrga to‘liq va yaqinroq joylab suratga oling.")
        run {
            var s = 0.0; var s2 = 0.0; var n = 0
            val step = max(1, (pxPerMm / 3).roundToInt())
            var ym = 60.0
            while (ym < 240) {
                var xm = 30.0
                while (xm < 180) {
                    val p = H(xm, ym); val x = p[0].toInt(); val y = p[1].toInt()
                    if (x >= step && y >= step && x < w - step && y < h - step) {
                        val i = y * w + x
                        val L = (4 * g[i] - g[i - step] - g[i + step] - g[i - step * w] - g[i + step * w]).toDouble()
                        s += L; s2 += L * L; n++
                    }
                    xm += 0.9
                }
                ym += 0.9
            }
            val vlap = if (n > 0) s2 / n - (s / n).pow(2) else 0.0
            if (vlap < 60) throw Fail("Surat xira (fokus yo‘q yoki qo‘l qimirlagan). Telefonni qimirlatmasdan qayta suratga oling.")
        }
        fun bgAt(x: Double, y: Double, r: Double): Double {
            val bg = ArrayList<Double>()
            for (t in 0 until 24) { val an = t * PI / 12; for (f in doubleArrayOf(1.3, 1.45)) px(x + cos(an) * r * f, y + sin(an) * r * f)?.let { bg.add(it) } }
            bg.sort()
            return if (bg.isNotEmpty()) bg[(bg.size * 0.75).toInt()] else 255.0
        }
        fun ringDark(x: Double, y: Double, r: Double, bgv: Double): Double {
            var s = 0.0; var n = 0
            for (t in 0 until 32) { val an = t * PI / 16; val c = cos(an); val sn = sin(an)
                for (f in doubleArrayOf(0.96, 1.0, 1.04)) px(x + c * r * f, y + sn * r * f)?.let { s += 1 - it / bgv; n++ } }
            return if (n > 0) s / n else 0.0
        }
        fun inner(x: Double, y: Double, r: Double): Double {
            var si = 0.0; var ni = 0
            val rr = r * 0.6
            for (dy in steps(-rr, rr, rr / 6)) for (dx in steps(-rr, rr, rr / 6)) {
                if (dx * dx + dy * dy > rr * rr) continue
                px(x + dx, y + dy)?.let { si += it; ni++ }
            }
            return if (ni > 0) si / ni else 255.0
        }
        fun fitField(P: List<DoubleArray>): (Double, Double) -> Double { // [x, y, v, w]
            fun F(x: Double, y: Double) = doubleArrayOf(1.0, x, y, x * x, x * y, y * y)
            val A = Array(6) { DoubleArray(6) }; val B = DoubleArray(6)
            for (p in P) { val f = F(p[0] / 100, p[1] / 100); for (i in 0 until 6) { B[i] += p[3] * f[i] * p[2]; for (j in 0 until 6) A[i][j] += p[3] * f[i] * f[j] } }
            for (i in 0 until 6) A[i][i] += 1e-6
            solve(A, B)
            val co = DoubleArray(6) { B[it] / A[it][it] }
            return { x, y -> val f = F(x / 100, y / 100); var s = 0.0; for (i in 0 until 6) s += co[i] * f[i]; s }
        }
        class Grp(val gk: String, val ks: List<String>) {
            val bgs = ks.map { k -> max(1.0, bubbles[k]!!.let { bgAt(it.x, it.y, it.r) }) }
            val cx = ks.sumOf { bubbles[it]!!.x } / ks.size
            val cy = ks.sumOf { bubbles[it]!!.y } / ks.size
            var ox = 0.0; var oy = 0.0; var ring = 0.0
            fun score(dx: Double, dy: Double): Double { var s = 0.0; ks.forEachIndexed { i, k -> val bb = bubbles[k]!!; s += ringDark(bb.x + dx, bb.y + dy, bb.r, bgs[i]) }; return s / ks.size }
            fun search(x0: Double, y0: Double, R: Double, st: Double): DoubleArray {
                var best = -1.0; var bx = x0; var by = y0
                for (dy in steps(-R, R, st)) for (dx in steps(-R, R, st)) { val v = score(x0 + dx, y0 + dy); if (v > best) { best = v; bx = x0 + dx; by = y0 + dy } }
                return doubleArrayOf(bx, by, best)
            }
        }
        val groups = LinkedHashMap<String, MutableList<String>>()
        for (k in bubbles.keys) { val i = k.lastIndexOf('_'); val gk = if (i > 0) k.substring(0, i) else k; groups.getOrPut(gk) { ArrayList() }.add(k) }
        val G = groups.map { (gk, ks) -> Grp(gk, ks) }
        for (q in G) { var r = q.search(0.0, 0.0, 2.4, 0.4); r = q.search(r[0], r[1], 0.3, 0.1); q.ox = r[0]; q.oy = r[1]; q.ring = r[2] }
        if (G.size >= 12) {
            var use = G
            var fx = fitField(emptyList()); var fy = fitField(emptyList())
            for (it in 0 until 3) {
                fx = fitField(use.map { doubleArrayOf(it.cx, it.cy, it.ox, it.ring * it.ring) })
                fy = fitField(use.map { doubleArrayOf(it.cx, it.cy, it.oy, it.ring * it.ring) })
                val res = G.map { hypot(it.ox - fx(it.cx, it.cy), it.oy - fy(it.cx, it.cy)) }
                use = G.filterIndexed { i, _ -> res[i] < 0.7 }
                if (use.size < 8) { use = G; break }
            }
            for (q in G) { var r = q.search(fx(q.cx, q.cy), fy(q.cx, q.cy), 0.8, 0.2); r = q.search(r[0], r[1], 0.15, 0.05); q.ox = r[0]; q.oy = r[1]; q.ring = r[2] }
        }
        val rings = G.map { it.ring }.sorted()
        val medRing = if (rings.isNotEmpty()) rings[rings.size shr 1] else 0.0
        val D = HashMap<String, Double>(); val pos = HashMap<String, DoubleArray>(); val weak = HashSet<String>()
        for (q in G) {
            if (q.ring < medRing * 0.55) weak.add(q.gk)
            q.ks.forEachIndexed { i, k -> val bb = bubbles[k]!!; D[k] = (1 - inner(bb.x + q.ox, bb.y + q.oy, bb.r) / q.bgs[i]).coerceIn(0.0, 1.0); pos[k] = doubleArrayOf(bb.x + q.ox, bb.y + q.oy) }
        }
        if (G.size >= 3 && (medRing < 0.3 || weak.size > 0.1 * G.size)) throw Fail("Varaqdagi doirachalar joyini ishonchli aniqlab bo‘lmadi (qog‘oz bukilgan, soya yoki noaniq surat). Varaqni tekislab qayta suratga oling.")
        return Read(D, pos, weak, H)
    }

    private class Cal(val med: Double, val sd: Double)

    private fun calibrate(D: Map<String, Double>): Map<String, Cal> {
        val by = HashMap<String, MutableList<Double>>()
        for ((k, v) in D) { val i = k.lastIndexOf('_'); val fam = k.substring(0, i).replace(Regex("\\d+"), "#"); by.getOrPut("$fam|${k.substring(i + 1)}") { ArrayList() }.add(v) }
        val cal = HashMap<String, Cal>()
        for ((key, l) in by) {
            val v = l.sorted(); if (v.size < 5) continue
            val med = v[v.size shr 1]
            val dev = v.map { abs(it - med) }.sorted()
            cal[key] = Cal(med, 1.4826 * dev[dev.size shr 1] + 0.008)
        }
        return cal
    }

    private class Sc(val k: String, val f: Double, val s: Double, val sd: Double)

    private fun decide(vals: Map<String, Double>, cal: Map<String, Cal>, fam: String): String {
        val ks = vals.keys.toList()
        val v = ks.map { vals[it] ?: 0.0 }
        val sorted = v.sorted()
        val rowMed = sorted[(sorted.size - 1) / 2]
        val sc = ks.mapIndexed { i, k -> val c = cal["$fam|$k"]; val base = if (c != null) min(c.med, rowMed + 0.05) else rowMed; Sc(k, v[i], v[i] - base, c?.sd ?: 0.03) }.sortedByDescending { it.f }
        val marked = sc.filter { it.f >= 0.42 && it.s >= 0.25 }.map { it.k }
        val top = sc.find { it.k in marked }
        val unsure = sc.filter { it.k !in marked && (if (top != null) it.s >= max(0.12, 0.35 * top.s) else it.f >= 0.3 || it.s >= max(0.045, 3 * it.sd) || it.f - rowMed >= 0.085) }
        return when {
            marked.size == 1 && unsure.isEmpty() -> marked[0]
            marked.size > 1 -> { val a = sc[0].f; val b2 = sc[1].f; if (b2 >= 0.6 && b2 >= 0.7 * a && unsure.isEmpty()) "*" else "?" }
            marked.isEmpty() && unsure.isEmpty() -> "-"
            else -> "?"
        }
    }

    fun decideAll(r: Read): Map<String, String> {
        val cal = calibrate(r.d)
        val grp = LinkedHashMap<String, MutableMap<String, Double>>()
        for ((k, v) in r.d) { val i = k.lastIndexOf('_'); grp.getOrPut(k.substring(0, i)) { LinkedHashMap() }[k.substring(i + 1)] = v }
        return grp.mapValues { (gk, vals) -> if (gk in r.weak) "?" else decide(vals, cal, gk.replace(Regex("\\d+"), "#")) }
    }

    fun interpret(A: Map<String, String>, nv: Int, slots: List<Slot>, written: List<Written>): Sheet {
        val flags = ArrayList<String>()
        var id = ""; var idOk = true
        for (r in 0 until 4) { val t = A["id$r"]; if (t != null && t.length == 1 && t !in listOf("?", "*", "-")) id += t else { id += "?"; idOk = false } }
        var variant: Int? = 1
        if (nv > 1) { val n = A["var"]?.toIntOrNull(); variant = if (n != null && n in 1..nv) n else null; if (variant == null) flags.add("Variant aniqlanmadi — tanlang") }
        val answers = slots.mapIndexed { i, s ->
            var m = A["${if (s.ty == "S") "p" else "q"}${i + 1}"] ?: "?"
            if (s.ty == "S" && m == "*") m = "?"
            when {
                m == "*" -> flags.add("${s.lab}: bir nechta belgi — xato hisoblanadi")
                m == "?" -> flags.add("${s.lab}: shubhali — tekshiring")
                s.ty == "S" && m == "-" -> flags.add("${s.lab}: o‘qituvchi belgilamagan")
            }
            m
        }
        val wr = LinkedHashMap<Int, Double?>()
        for (w in written) {
            val t = A["w${w.q}t"] ?: "-"; val u = A["w${w.q}u"] ?: "-"; val hh = if (w.h) A["w${w.q}h"] ?: "-" else "-"
            wr[w.q] = null
            if (listOf(t, u, hh).any { it == "?" || it == "*" }) { flags.add("${w.q}-topshiriq bali shubhali — qo‘lda kiriting"); continue }
            if (t == "-" && u == "-") { flags.add("${w.q}-topshiriqqa ball qo‘yilmagan"); continue }
            val v = (if (t == "-") 0 else t.toInt()) * 10 + (if (u == "-") 0 else u.toInt()) + if (hh == "5") 0.5 else 0.0
            if (v > w.m) { flags.add("${w.q}-topshiriq: $v ball maksimaldan (${w.m}) katta — tekshiring"); continue }
            wr[w.q] = v
        }
        return Sheet(id, idOk, variant, answers, wr, flags)
    }
}

package uz.milliymock.core

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

/*
 * Answer-sheet ("titul") tests in BA Teacher and BA Assistant: create, enter keys, scan sheets with the
 * phone camera (the OMR reader runs on the phone), resolve doubtful answers, overrule verdicts, save;
 * the teacher adds solutions, checks Rasch and releases. Same API as the website (/api/school/teacher/titul).
 */

private const val API = "/api/school/teacher/titul"
private val KINDS = listOf("topic" to "Mavzu testi", "daily" to "Kundalik", "weekly" to "Haftalik (yakshanba)")
private val RMODES = listOf("oddiy" to "Oddiy", "ikkala" to "Oddiy + Rasch", "rasch" to "Faqat Rasch")
private val PRESETS = listOf(
    "Oddiy (A–D)" to """[{"ty":"C","n":%N%,"o":"ABCD","p":1}]""",
    "Kimyo MS" to """[{"ty":"C","n":32,"o":"ABCD","p":1},{"ty":"C","n":3,"o":"ABCDEF","p":1,"t":"Moslashtirish (A–F)"},{"ty":"S","n":5,"k":2,"p":1},{"ty":"W","n":3,"m":[25,25,25]}]""",
    "Biologiya MS" to """[{"ty":"C","n":32,"o":"ABCD","p":1},{"ty":"M","n":3,"k":1,"o":"ABCDEF","p":1},{"ty":"S","n":5,"k":1,"p":1},{"ty":"W","n":3,"m":[30,35,10]}]""",
    "Matematika/Fizika MS" to """[{"ty":"C","n":32,"o":"ABCD","p":1},{"ty":"M","n":3,"k":1,"o":"ABCDEF","p":1},{"ty":"S","n":10,"k":2,"p":1}]""",
)

@Composable
private fun Note(msg: Pair<Boolean, String>?) {
    if (msg != null) Text(msg.second, color = if (msg.first) Good else Low, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
}

private class TRow(val id: String, val title: String, val info: String, val done: Int, val review: Int, val released: Boolean, val keysOk: Boolean)

@Composable
fun TitulTab(groupId: String, store: SessionStore, isTeacher: Boolean, canSms: Boolean) {
    val scope = rememberCoroutineScope()
    var rows by remember { mutableStateOf<List<TRow>?>(null) }
    var open by remember { mutableStateOf<String?>(null) }
    var creating by remember { mutableStateOf(false) }
    var nonce by remember { mutableIntStateOf(0) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    LaunchedEffect(groupId, nonce) {
        try {
            val o = store.authed("GET", "$API?groupId=$groupId") as JSONObject
            rows = o.optJSONArray("tests").mapObj {
                val kind = KINDS.find { k -> k.first == it.optString("kind") }?.second ?: ""
                val keys = it.optJSONArray("keysReady")
                TRow(it.getString("id"), it.optString("title"), "$kind · ${it.optInt("questions")} savol · ${it.optInt("variants")} variant", it.optInt("done"), it.optInt("review"), !it.isNull("releasedAt"),
                    keys == null || (0 until keys.length()).all { i -> keys.optBoolean(i) })
            }
        } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik"); rows = rows ?: emptyList() }
    }
    open?.let { id -> TitulDetail(id, store, isTeacher) { open = null; nonce++ }; return }
    LazyColumn(Modifier.fillMaxSize()) {
        item {
            Row(Modifier.fillMaxWidth().padding(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { creating = !creating }, shape = RoundedCornerShape(12.dp)) { Text(if (creating) "Yopish" else "+ Yangi test") }
                if (canSms) OutlinedButton(onClick = {
                    scope.launch {
                        try {
                            val o = store.authed("POST", API, JSONObject().put("action", "progress").put("groupId", groupId)) as JSONObject
                            msg = true to "${o.optInt("students")} ta o‘quvchi va ota-onasiga yuborildi. SMS: ${o.optInt("sms")}."
                        } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
                    }
                }, shape = RoundedCornerShape(12.dp)) { Text("📈 O‘zlashtirishni ulashish") }
            }
        }
        item { Note(msg) }
        if (creating) item { NewTitul(groupId, store) { id -> creating = false; open = id } }
        val r = rows
        if (r == null) { item { Loading() }; return@LazyColumn }
        if (r.isEmpty()) item { EmptyBox("📝", "Hali titul test yo‘q", "«+ Yangi test» bilan boshlang. Titul varaqni saytdan chop eting.") }
        items(r, key = { it.id }) { t ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).clickable { open = t.id }) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(t.title, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        if (t.released) Pill("E’lon qilingan", Good) else if (t.review > 0) Pill("${t.review} tekshiruvda", Low)
                    }
                    Text(t.info, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("Tekshirildi: ${t.done}${if (!t.keysOk) " · ⚠️ kalit to‘liq emas" else ""}", fontSize = 13.sp)
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

@Composable
private fun NewTitul(groupId: String, store: SessionStore, onDone: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf("topic") }
    var rmode by remember { mutableStateOf("ikkala") }
    var preset by remember { mutableIntStateOf(0) }
    var n by remember { mutableStateOf("30") }
    var nv by remember { mutableIntStateOf(2) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(title, { title = it.take(140) }, label = { Text("Test nomi") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Chips(KINDS, kind) { kind = it }
            Chips(PRESETS.mapIndexed { i, p -> i.toString() to p.first }, preset.toString()) { preset = it.toInt() }
            if (preset == 0) OutlinedTextField(n, { n = it.filter(Char::isDigit).take(2) }, label = { Text("Savollar soni") }, singleLine = true)
            Chips((1..5).map { it.toString() to "$it variant" }, nv.toString()) { nv = it.toInt() }
            Chips(RMODES, rmode) { rmode = it }
            Note(msg)
            Button(onClick = {
                scope.launch {
                    try {
                        val secs = JSONArray(PRESETS[preset].second.replace("%N%", (n.toIntOrNull() ?: 30).coerceIn(1, 99).toString()))
                        val o = store.authed("POST", API, JSONObject().put("action", "create").put("groupId", groupId).put("title", title.trim()).put("kind", kind).put("rmode", rmode)
                            .put("spec", JSONObject().put("secs", secs).put("nv", nv))) as JSONObject
                        onDone(o.getString("id"))
                    } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
                }
            }, enabled = title.isNotBlank(), shape = RoundedCornerShape(12.dp)) { Text("Yaratish") }
            Text("Bo‘limlarni batafsil sozlash va titul varaqni chop etish — saytdagi O‘qituvchi panelida.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun Chips(opts: List<Pair<String, String>>, cur: String, onPick: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScrollCompat(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        opts.forEach { (k, l) -> FilterChip(selected = cur == k, onClick = { onPick(k) }, label = { Text(l, fontSize = 12.sp) }) }
    }
}

@Composable
private fun Modifier.horizontalScrollCompat() = this.then(Modifier.horizontalScroll(androidx.compose.foundation.rememberScrollState()))

/* ======================================================= one test */

private class TStu(val id: String, val name: String, val no: Int?, val status: String?, val variant: Int?, val answers: List<String>?, val written: Map<Int, Double?>, val overrides: Map<Int, Boolean>, val result: String?, val percent: Double?, val imageUrl: String?)

private class Det(
    val title: String, val info: String, val nv: Int, val released: Boolean, val canRelease: Boolean,
    val bubbles: Map<String, Omr.Bubble>, val slots: List<Omr.Slot>, val written: List<Omr.Written>,
    val keys: List<List<String>?>, val compactKeys: List<String>, val solutions: List<String>, val students: List<TStu>,
)

/** A sheet being reviewed before saving. */
private class SheetReview(val studentId: String?, val variant: Int, answers: List<String>, written: Map<Int, Double?>, overrides: Map<Int, Boolean>, val flags: List<String>, val overlay: Bitmap?, val imageUrl: String?, val readNo: String?) {
    var student by mutableStateOf(studentId)
    var variantSel by mutableIntStateOf(variant)
    val answers = mutableStateListOf<String>().apply { addAll(answers) }
    val written = mutableStateMapOf<Int, Double?>().apply { putAll(written) }
    val overrides = mutableStateMapOf<Int, Boolean>().apply { putAll(overrides) }
    var jpeg: ByteArray? = null
}

private fun parseDet(o: JSONObject): Det {
    val bub = o.getJSONObject("bubbles")
    val bubbles = bub.keys().asSequence().associateWith { k -> val a = bub.getJSONArray(k); Omr.Bubble(a.getDouble(0), a.getDouble(1), a.getDouble(2)) }
    val slots = o.optJSONArray("slots").mapObj { Omr.Slot(it.optString("lab"), it.optString("ty"), it.optString("o")) }
    val written = o.optJSONArray("written").mapObj { Omr.Written(it.getInt("q"), it.getInt("m"), it.optBoolean("h")) }
    val ka = o.optJSONArray("keys") ?: JSONArray()
    val keys = (0 until ka.length()).map { i -> ka.optJSONArray(i)?.let { a -> (0 until a.length()).map { a.getString(it) } } }
    fun strs(k: String) = o.optJSONArray(k)?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList()
    val spec = o.getJSONObject("spec")
    val students = o.optJSONArray("students").mapObj { s ->
        val omr = s.optJSONObject("omr")
        val ans = omr?.optJSONArray("answers")?.let { a -> (0 until a.length()).map { a.getString(it) } }
        val wr = omr?.optJSONObject("written")?.let { w -> w.keys().asSequence().associate { it.toInt() to (if (w.isNull(it)) null else w.getDouble(it)) } } ?: emptyMap()
        val ov = s.optJSONObject("overrides")?.let { w -> w.keys().asSequence().associate { it.toInt() to w.getBoolean(it) } } ?: emptyMap()
        val res = if (s.isNull("score")) null else "${s.optInt("correct")}/${s.optInt("total")} · ${fmtNum(s.getDouble("score"))}/${fmtNum(s.getDouble("maxScore"))}"
        TStu(s.getString("studentId"), s.optString("name"), if (s.isNull("no")) null else s.getInt("no"), s.str("status"), if (s.isNull("variant")) null else s.getInt("variant"), ans, wr, ov, res, if (s.isNull("percent")) null else s.getDouble("percent"), s.str("imageUrl"))
    }
    return Det(o.optString("title"), "${slots.size} ta javob katagi · ${spec.optInt("nv")} variant · maks. ${fmtNum(o.optDouble("max"))} ball", spec.optInt("nv", 1), !o.isNull("releasedAt"), o.optBoolean("canRelease"),
        bubbles, slots, written, keys, strs("compactKeys"), strs("solutions"), students)
}

/** Photo with coloured rings: green right, red wrong, dashed blue where the right answer was, amber doubtful. */
private fun overlay(src: Bitmap, r: Omr.Read, sc: Double, d: Det, answers: List<String>, key: List<String>?): Bitmap {
    val k = minOf(1.0, 1000.0 / src.width)
    val out = Bitmap.createScaledBitmap(src, (src.width * k).toInt(), (src.height * k).toInt(), true).copy(Bitmap.Config.ARGB_8888, true)
    val c = Canvas(out)
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 3f }
    val f = k / sc
    d.slots.forEachIndexed { i, s ->
        val mine = answers[i]; val right = key?.getOrNull(i)
        val letters = if (s.ty == "S") listOf("Y", "N") else s.o.map { it.toString() }
        for (L in letters) {
            val bk = "${if (s.ty == "S") "p" else "q"}${i + 1}_$L"
            val b = d.bubbles[bk] ?: continue
            val pp = r.pos[bk] ?: continue
            val a = r.h(pp[0], pp[1]); val a2 = r.h(pp[0] + b.r, pp[1])
            val rad = (Math.abs(a2[0] - a[0]) * f + 3).toFloat()
            fun ring(col: Int, dash: Boolean = false) { p.color = col; p.pathEffect = if (dash) DashPathEffect(floatArrayOf(5f, 5f), 0f) else null; c.drawCircle((a[0] * f).toFloat(), (a[1] * f).toFloat(), rad, p) }
            when {
                mine == "?" -> ring(0xFFF59E0B.toInt())
                mine == "*" -> if (L == right) ring(0xFF2563EB.toInt(), true)
                L == mine -> ring(if (right != null && mine == right) 0xFF16A34A.toInt() else 0xFFDC2626.toInt())
                right != null && L == right && mine != right && s.ty != "S" -> ring(0xFF2563EB.toInt(), true)
            }
        }
    }
    return out
}

@Composable
private fun TitulDetail(id: String, store: SessionStore, isTeacher: Boolean, onBack: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var d by remember { mutableStateOf<Det?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var review by remember { mutableStateOf<SheetReview?>(null) }
    var busy by remember { mutableStateOf(false) }
    val keyDraft = remember { mutableStateMapOf<Int, String>() }
    val solDraft = remember { mutableStateMapOf<Int, String>() }
    var rasch by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(nonce) {
        try {
            val x = parseDet(store.authed("GET", "$API?id=$id") as JSONObject)
            d = x
            x.compactKeys.forEachIndexed { i, k -> keyDraft.putIfAbsent(i, k) }
            x.solutions.forEachIndexed { i, k -> solDraft.putIfAbsent(i, k) }
        } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
    }
    fun post(body: JSONObject, ok: String? = null, then: (JSONObject) -> Unit = {}) = scope.launch {
        try {
            val o = store.authed("POST", API, body.put("id", id)) as JSONObject
            if (ok != null) msg = true to ok
            then(o)
        } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
    }
    val camera = rememberCamera { uri ->
        val det = d ?: return@rememberCamera
        busy = true
        scope.launch {
            try {
                val rv = withContext(Dispatchers.Default) {
                    val src = ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) } ?: throw Omr.Fail("Rasmni o‘qib bo‘lmadi.")
                    val (g, w, h) = Omr.gray(src)
                    val sc = w.toDouble() / src.width
                    val r = Omr.read(g, w, h, det.bubbles)
                    val s = Omr.interpret(Omr.decideAll(r), det.nv, det.slots, det.written)
                    val stu = if (s.idOk) det.students.find { it.no?.toString() == s.id } else null
                    val v = s.variant ?: 1
                    val flags = buildList { if (!s.idOk) add("ID o‘qilmadi (${s.id}) — o‘quvchini tanlang") else if (stu == null) add("ID ${s.id} bu testda yo‘q — o‘quvchini tanlang"); addAll(s.flags) }
                    val ov = overlay(src, r, sc, det, s.answers, det.keys.getOrNull(v - 1))
                    SheetReview(stu?.id, v, s.answers, s.written, emptyMap(), flags, ov, null, s.id).also { rv ->
                        rv.jpeg = ByteArrayOutputStream().also { ov.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
                    }
                }
                review = rv
                msg = null
            } catch (e: Omr.Fail) { msg = false to (e.message ?: "Varaq o‘qilmadi") } catch (e: Exception) { msg = false to "Rasmni o‘qib bo‘lmadi: ${e.message}" }
            busy = false
        }
    }
    val det = d
    if (det == null) { Column { BackRow("Titul test", "", onBack); if (msg != null) Note(msg) else Loading() }; return }
    review?.let { rv ->
        ReviewScreen(rv, det, busy, msg, onCancel = { review = null }) { confirm ->
            val sid = rv.student ?: run { msg = false to "O‘quvchini tanlang."; return@ReviewScreen }
            busy = true
            scope.launch {
                try {
                    var path: String? = null
                    rv.jpeg?.let { bytes ->
                        val up = store.authed("POST", API, JSONObject().put("action", "upload").put("id", id).put("studentId", sid)) as JSONObject
                        Http.putFile(up.getString("uploadUrl"), "image/jpeg", bytes.size.toLong(), ByteArrayInputStream(bytes)) {}
                        path = up.getString("path")
                    }
                    val body = JSONObject().put("action", "sheet").put("id", id).put("studentId", sid).put("variant", rv.variantSel).put("answers", JSONArray(rv.answers.toList()))
                        .put("written", JSONObject().apply { rv.written.forEach { (q, v) -> put(q.toString(), v ?: JSONObject.NULL) } })
                        .put("flags", JSONArray(rv.flags.take(200))).put("overrides", JSONObject().apply { rv.overrides.forEach { (i, b) -> put(i.toString(), b) } })
                        .put("imagePath", path ?: JSONObject.NULL).put("confirm", confirm)
                    val o = store.authed("POST", API, body) as JSONObject
                    if (o.optString("status") == "done") { review = null; msg = true to "Saqlandi ✓" } else msg = false to (o.str("error") ?: "Varaq tekshiruvda qoldi.")
                    nonce++
                } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
                busy = false
            }
        }
        return
    }
    LazyColumn(Modifier.fillMaxSize()) {
        item { BackRow(det.title, det.info, onBack) }
        item { Note(msg) }
        if (!det.released) item {
            Button(onClick = { camera() }, enabled = !busy, modifier = Modifier.fillMaxWidth().padding(16.dp, 4.dp).height(52.dp), shape = RoundedCornerShape(14.dp)) { Text(if (busy) "O‘qilmoqda…" else "📷 Varaqni skanerlash") }
            if (busy) LinearProgressIndicator(Modifier.fillMaxWidth().padding(horizontal = 16.dp))
            Text("Varaqni tekis joyga qo‘ying, 4 ta qora burchak kadrga to‘liq tushsin, chaqnoqsiz suratga oling.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp))
        } else item { Text("🔒 Natijalar e’lon qilingan — test qulflangan.", color = Good, modifier = Modifier.padding(16.dp)) }
        item {
            val done = det.students.count { it.status == "done" }
            Row(Modifier.padding(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile("Tekshirildi", "$done/${det.students.size}", Modifier.weight(1f), Good)
                StatTile("Tekshiruvda", det.students.count { it.status == "review" }.toString(), Modifier.weight(1f), Low)
            }
        }
        items(det.students, key = { it.id }) { s ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 3.dp).clickable(enabled = !det.released) {
                review = SheetReview(s.id, s.variant ?: 1, s.answers ?: det.slots.map { "-" }, s.written, s.overrides, emptyList(), null, s.imageUrl, s.no?.toString())
            }) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(s.no?.toString() ?: "—", fontFamily = FontFamily.Monospace, modifier = Modifier.padding(end = 10.dp))
                    Column(Modifier.weight(1f)) {
                        Text(s.name, fontWeight = FontWeight.SemiBold)
                        Text(when (s.status) { "done" -> "✓ ${s.variant}-variant · ${s.result}"; "review" -> "⚠️ tekshiruvda — bosib ko‘ring"; else -> "varaq yo‘q · bosib qo‘lda kiriting" }, fontSize = 12.sp,
                            color = if (s.status == "review") Low else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    s.percent?.let { Text("${fmtNum(it)}%", fontWeight = FontWeight.Bold, color = scoreColor(it)) }
                }
            }
        }
        item { SectionTitle("Kalitlar") }
        items(det.nv) { i ->
            Row(Modifier.padding(16.dp, 2.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(keyDraft[i] ?: "", { keyDraft[i] = it.uppercase() }, label = { Text("${i + 1}-variant kaliti ${if (det.keys.getOrNull(i) != null) "✓" else ""}") }, enabled = !det.released, singleLine = true, modifier = Modifier.weight(1f), textStyle = androidx.compose.ui.text.TextStyle(fontFamily = FontFamily.Monospace))
                TextButton(onClick = { post(JSONObject().put("action", "key").put("variant", i + 1).put("key", keyDraft[i] ?: ""), "${i + 1}-variant kaliti saqlandi.") { nonce++ } }, enabled = !det.released) { Text("Saqlash") }
            }
        }
        if (isTeacher) {
            item { SectionTitle("Yechimlar (e’londan oldin)") }
            items(det.nv) { i ->
                Column(Modifier.padding(16.dp, 2.dp)) {
                    OutlinedTextField(solDraft[i] ?: "", { solDraft[i] = it.take(20000) }, label = { Text("${i + 1}-variant: to‘g‘ri javoblar va yechimlar") }, enabled = !det.released, modifier = Modifier.fillMaxWidth().heightIn(min = 100.dp))
                    TextButton(onClick = { post(JSONObject().put("action", "solution").put("variant", i + 1).put("text", solDraft[i] ?: ""), "Yechimlar saqlandi.") { nonce++ } }, enabled = !det.released) { Text("Saqlash") }
                }
            }
            item {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = {
                        scope.launch {
                            try {
                                val o = store.authed("GET", "$API?id=$id&rasch=1") as JSONObject
                                rasch = when {
                                    o.optBoolean("fixed") -> "🔒 Rasch e’londa qotirilgan."
                                    !o.optBoolean("ok") -> o.optString("error")
                                    else -> buildString {
                                        append("${o.optInt("n")} ta o‘quvchi · ishonchlilik ${o.optDouble("rel")}")
                                        if (o.optBoolean("tooFew")) append(" · ⚠️ 15 tadan kam — juda taxminiy") else if (o.optBoolean("approximate")) append(" · taxminiy")
                                        val fl = o.optJSONArray("items").mapObj { it }.filter { it.optBoolean("flag") }.map { it.optString("id") }
                                        if (fl.isNotEmpty()) append("\nKalitni tekshiring: ${fl.joinToString(", ")}")
                                        o.optJSONArray("persons").mapObj { it }.forEachIndexed { i, p -> append("\n${i + 1}. ${p.optString("name")} — ${if (p.isNull("ball")) "—" else fmtNum(p.getDouble("ball"))} ${p.optString("level", "")}") }
                                    }
                                }
                            } catch (e: ApiError) { rasch = e.message }
                        }
                    }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Rasch’ni hisoblash") }
                    rasch?.let { Text(it, fontSize = 13.sp) }
                    if (det.canRelease && !det.released) Button(onClick = {
                        post(JSONObject().put("action", "release"), null) { o -> msg = true to "E’lon qilindi: ${o.optInt("students")} ta o‘quvchi, SMS: ${o.optInt("sms")}."; nonce++ }
                    }, modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(14.dp)) { Text("📣 Natijalarni chiqarish") }
                }
            }
        }
        item { Spacer(Modifier.height(32.dp)) }
    }
}

@Composable
private fun BackRow(title: String, info: String, onBack: () -> Unit) {
    Row(Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Orqaga") }
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            if (info.isNotEmpty()) Text(info, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ReviewScreen(rv: SheetReview, d: Det, busy: Boolean, msg: Pair<Boolean, String>?, onCancel: () -> Unit, onSave: (Boolean) -> Unit) {
    val key = d.keys.getOrNull(rv.variantSel - 1)
    fun verdict(i: Int): Boolean { val a = rv.answers[i]; val auto = key != null && a.length == 1 && a !in listOf("-", "*", "?") && a == key.getOrNull(i); return rv.overrides[i] ?: auto }
    val doubtful = rv.answers.indices.count { rv.answers[it] == "?" && rv.overrides[it] == null }
    var pick by remember { mutableStateOf(false) }
    LazyColumn(Modifier.fillMaxSize()) {
        item { BackRow("Varaqni tekshirish", rv.readNo?.let { "Varaqdan o‘qilgan ID: $it" } ?: "", onCancel) }
        item { Note(msg) }
        item {
            rv.overlay?.let { Image(it.asImageBitmap(), "Varaq", Modifier.fillMaxWidth().padding(horizontal = 16.dp).clip(RoundedCornerShape(12.dp)), contentScale = ContentScale.FillWidth) }
                ?: rv.imageUrl?.let { NetImage(it, 320.dp, Modifier.fillMaxWidth().padding(horizontal = 16.dp)) }
        }
        item {
            Column(Modifier.padding(16.dp, 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                val name = d.students.find { it.id == rv.student }?.let { "${it.no ?: "—"} · ${it.name}" } ?: "— o‘quvchini tanlang —"
                OutlinedButton(onClick = { pick = !pick }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text(name) }
                if (pick) d.students.forEach { s -> Text("${s.no ?: "—"} · ${s.name}", Modifier.fillMaxWidth().clickable { rv.student = s.id; pick = false }.padding(8.dp)) }
                if (d.nv > 1) Chips((1..d.nv).map { it.toString() to "$it-variant" }, rv.variantSel.toString()) { rv.variantSel = it.toInt() }
                Text(if (key == null) "⚠️ Bu variant kaliti kiritilmagan" else "To‘g‘ri: ${rv.answers.indices.count { verdict(it) }}/${rv.answers.size}", fontWeight = FontWeight.Bold)
                Text("Javobni bosing — harf almashadi. ✓/✗ ni bosing — hukmni o‘zgartirasiz. Ikki belgi (2+) xato hisoblanadi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        item {
            FlowRow(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                rv.answers.forEachIndexed { i, a ->
                    val ok = verdict(i)
                    val manual = rv.overrides[i] != null
                    val bg = if (a == "?" && !manual) Color(0xFFFEF3C7) else if (ok) Good.copy(alpha = 0.12f) else Low.copy(alpha = 0.12f)
                    Row(Modifier.clip(RoundedCornerShape(8.dp)).background(bg).border(1.dp, if (a == "?" && !manual) Color(0xFFF59E0B) else Color.Transparent, RoundedCornerShape(8.dp)), verticalAlignment = Alignment.CenterVertically) {
                        Text("${d.slots[i].lab}:${if (a == "*") "2+" else a}", fontFamily = FontFamily.Monospace, fontSize = 13.sp, modifier = Modifier.clickable {
                            val opts = d.slots[i].o.map { it.toString() } + "-"
                            rv.answers[i] = opts[(opts.indexOf(a) + 1) % opts.size]
                            rv.overrides.remove(i)
                        }.padding(horizontal = 6.dp, vertical = 6.dp))
                        Text(if (ok) "✓" else "✗", fontWeight = if (manual) FontWeight.Black else FontWeight.Normal, color = if (ok) Good else Low, modifier = Modifier.clickable { rv.overrides[i] = !ok }.padding(horizontal = 6.dp, vertical = 6.dp))
                    }
                }
            }
        }
        if (d.written.isNotEmpty()) items(d.written) { w ->
            OutlinedTextField(rv.written[w.q]?.let { fmtNum(it) } ?: "", { t -> rv.written[w.q] = t.replace(',', '.').toDoubleOrNull()?.coerceIn(0.0, w.m.toDouble()) }, label = { Text("${w.q}-yozma (0–${w.m})") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(16.dp, 2.dp))
        }
        if (rv.flags.isNotEmpty()) item { Text(rv.flags.take(10).joinToString(" · "), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(16.dp, 6.dp)) }
        item {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { onSave(true) }, enabled = !busy && doubtful == 0 && rv.student != null, modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(14.dp)) {
                    Text(if (busy) "Saqlanmoqda…" else if (doubtful > 0) "$doubtful ta shubhali javob qoldi" else "✓ Tasdiqlab saqlash")
                }
                OutlinedButton(onClick = { onSave(false) }, enabled = !busy && rv.student != null, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Keyinroq (tekshiruvda qoldirish)") }
            }
        }
        item { Spacer(Modifier.height(32.dp)) }
    }
}

/* ======================================================= student and parent */

class TitulResult(val title: String, val kind: String, val correct: Int, val total: Int, val percent: Double?, val rank: Int?, val of: Int?, val rasch: String?, val mistakes: List<String>, val solution: String)

fun parseTitul(o: JSONObject): List<TitulResult> = o.optJSONArray("titul").mapObj { t ->
    TitulResult(t.optString("title"), KINDS.find { it.first == t.optString("kind") }?.second ?: "", t.optInt("correct"), t.optInt("total"), if (t.isNull("percent")) null else t.getDouble("percent"),
        if (t.isNull("rank")) null else t.optInt("rank"), if (t.isNull("of")) null else t.optInt("of"),
        t.optJSONObject("rasch")?.let { "${fmtNum(it.getDouble("ball"))} (${it.optString("level")})" },
        t.optJSONArray("mistakes").mapObj { m -> "${m.optString("q")}: ${m.optString("given").ifEmpty { "—" }} → ${m.optString("right")}" }, t.optString("solution"))
}

/** Released answer-sheet tests: students see rank, Rasch, mistakes and solutions; parents only count and percent. */
@Composable
fun TitulResults(list: List<TitulResult>, sheetNo: Int?, forParent: Boolean) {
    var open by remember { mutableStateOf<Int?>(null) }
    Column(Modifier.fillMaxWidth()) {
        if (!forParent && sheetNo != null) AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Titul varaqdagi ID raqamingiz", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("Har testda «O‘quvchi ID» xonalariga shu 4 raqamni bo‘yang.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Text(sheetNo.toString(), fontSize = 28.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
            }
        }
        list.forEachIndexed { i, t ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).clickable(enabled = !forParent) { open = if (open == i) null else i }) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(t.title, fontWeight = FontWeight.SemiBold)
                            Text(buildString { append(t.kind); append(" · ${t.correct}/${t.total} to‘g‘ri"); if (!forParent && t.rank != null) append(" · ${t.rank}-o‘rin (${t.of} ta)"); if (!forParent && t.rasch != null) append(" · Rasch ${t.rasch}") }, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        t.percent?.let { Text("${fmtNum(it)}%", fontWeight = FontWeight.Black, fontSize = 18.sp, color = scoreColor(it)) }
                    }
                    if (!forParent && open == i) {
                        Spacer(Modifier.height(8.dp))
                        Text(if (t.mistakes.isEmpty()) "🎉 Xato yo‘q!" else "Xatolar (savol: belgilagan → to‘g‘ri):", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        t.mistakes.forEach { Text("• $it", fontSize = 13.sp, fontFamily = FontFamily.Monospace) }
                        if (t.solution.isNotBlank()) { Spacer(Modifier.height(8.dp)); Text("Yechimlar", fontWeight = FontWeight.SemiBold, fontSize = 13.sp); Text(t.solution, fontSize = 13.sp) }
                    }
                }
            }
        }
    }
}

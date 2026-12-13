package uz.milliymock.core

import android.annotation.SuppressLint
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/*
 * "Ustoz kabineti" for students and parents: what the teacher's USTOZ program publishes — results with
 * places and averages, attendance, payments, wrong questions with the right answer and solution,
 * announcements and chat with the teacher. Read from /api/school/{student|parent}/kabinet.
 */

typealias CabCall = suspend (method: String, path: String, body: JSONObject?) -> Any?

private val KIND = mapOf("N" to "Kitob nazoratlari", "T" to "Testlar", "M" to "Milliy sertifikat", "X" to "Titul testlar")

private fun JSONObject?.objs(name: String): List<JSONObject> = this?.optJSONArray(name).mapObj { it }

private fun JSONObject.entries(): List<Pair<String, Any>> = keys().asSequence().map { it to get(it) }.toList()

private fun som(v: Double) = "%,d".format(java.util.Locale.US, v.toLong()).replace(',', ' ')

private fun pct(v: Double) = if (v == Math.floor(v)) "${v.toLong()}%" else "%.1f%%".format(java.util.Locale.US, v)

@Composable
fun UstozCabinetScreen(path: String, parent: Boolean, call: CabCall, onBack: () -> Unit) {
    var data by remember { mutableStateOf<List<JSONObject>?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var ti by remember { mutableIntStateOf(0) }
    var tab by remember { mutableIntStateOf(0) }
    var openSavol by remember { mutableStateOf<JSONObject?>(null) }
    BackHandler { if (openSavol != null) openSavol = null else onBack() }
    LaunchedEffect(nonce) {
        try {
            data = (call("GET", path, null) as JSONObject).objs("teachers")
            err = null
        } catch (e: ApiError) {
            err = e.message
        } catch (_: Exception) {
            if (data == null) err = "Internet aloqasini tekshiring"
        }
    }
    val list = data
    val t = list?.getOrNull(ti)
    openSavol?.let { s -> if (t != null) { SavolScreen(s, t, parent, call, onBack = { openSavol = null; nonce++ }); return } }
    Column(Modifier.fillMaxSize()) {
        ProTopBar("Ustoz kabineti", t?.let { "${it.optString("teacher")} · ${it.optString("name")}" }, onBack = onBack)
        when {
            err != null && list == null -> ErrorBox(err!!) { nonce++ }
            list == null -> PremiumLoading()
            list.isEmpty() -> EmptyBox("🧑‍🏫", "Kabinet hali ochilmagan", if (parent) "Ustoz farzandingizga kabinet logini berganida natijalar shu yerda chiqadi." else "Ustoz «Ustoz kabineti» dasturida sizga login berganida natijalar, xatolar va suhbat shu yerda chiqadi.")
            else -> {
                if (list.size > 1) PillTabs(list.map { "🧑‍🏫" to it.optString("teacher") }, ti, { ti = it; tab = 0 })
                val tabs = if (parent) listOf("Natijalar", "Davomat", "Suhbat", "E’lonlar") else listOf("Natijalar", "Xatolarim", "Davomat", "Suhbat", "E’lonlar")
                val icons = mapOf("Natijalar" to "📊", "Xatolarim" to "🎯", "Davomat" to "🙋", "Suhbat" to "💬", "E’lonlar" to "📢")
                PillTabs(tabs.map { (icons[it] ?: "•") to it }, tab, { tab = it })
                when (tabs[tab.coerceIn(0, tabs.lastIndex)]) {
                    "Natijalar" -> ResultsPane(t!!)
                    "Xatolarim" -> MistakesPane(t!!) { openSavol = it }
                    "Davomat" -> AttendancePane(t!!)
                    "Suhbat" -> ChatPane(t!!, path, parent, call) { nonce++ }
                    else -> NewsPane(t!!)
                }
            }
        }
    }
}

@Composable
private fun ResultsPane(t: JSONObject) {
    val nat = t.objs("natija")
    val now = rememberNow()
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 24.dp)) {
        // Exam countdown set by the teacher.
        t.optJSONObject("fans")?.entries()?.forEach { (_, f) ->
            val ex = (f as JSONObject).optJSONObject("imtihon")
            val at = ex?.optString("at")?.let { runCatching { java.time.LocalDateTime.parse(it.take(16)).atZone(TASHKENT).toInstant().toEpochMilli() }.getOrNull() }
            if (at != null && at > now) item {
                BentoWide { m -> BentoCard(m, eyebrow = ex.optString("l").ifBlank { "Milliy sertifikat imtihoni" }, accent = BA.Violet) { BigNumber(untilText(at - now), "qoldi · ${ex.optString("at").take(10)}", BA.Violet) } }
            }
        }
        if (nat.isEmpty()) {
            item { EmptyBox("📊", "Hali natija e’lon qilinmagan", "Ustoz natijalarni saqlaganda shu yerda chiqadi.") }
            return@LazyColumn
        }
        nat.forEach { n ->
            item { ProSection("${n.optString("fanName")} · ${n.optString("group")}") }
            val ov = n.optJSONObject("overall")
            if (ov != null && ov.length() > 0) item {
                Row(Modifier.padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    ov.entries().take(2).forEach { (k, v) ->
                        val o = v as JSONObject
                        BentoCard(Modifier.weight(1f), eyebrow = KIND[k] ?: k) {
                            BigNumber(pct(o.optDouble("avg")), "${o.optInt("place")}-o‘rin / ${o.optInt("of")} · ${o.optInt("took")} ta", scoreColor(o.optDouble("avg")))
                        }
                    }
                }
            }
            val items = n.optJSONObject("items")?.entries()?.map { it.second as JSONObject }?.sortedByDescending { it.optString("date") }.orEmpty()
            items(items) { it2 ->
                val v = it2.optDouble("val")
                AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).fillMaxWidth()) {
                    Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(it2.optString("label"), fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(listOfNotNull(KIND[it2.optString("k")], it2.optString("date").takeIf { d -> d.isNotBlank() }, if (!it2.isNull("place")) "${it2.optInt("place")}-o‘rin / ${it2.optInt("of")}" else null, "guruh o‘rtachasi ${fmtNum(it2.optDouble("avg"))}").joinToString(" · "), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            it2.optJSONObject("rasch")?.let { r -> Text("Rasch: ${fmtNum(r.optDouble("ball"))} ball · ${r.optString("lvl")}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = BA.Violet) }
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(fmtNum(v), fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, color = scoreColor(v))
                            if (!it2.isNull("ball")) Text("${fmtNum(it2.optDouble("ball"))} / ${fmtNum(it2.optDouble("max"))}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
            val tol = n.optJSONObject("tol")
            if (tol != null && tol.length() > 0) {
                item { ProSection("To‘lovlar") }
                items(tol.entries().sortedByDescending { it.first }) { (m, v) ->
                    val o = v as JSONObject
                    val debt = o.optDouble("narx") - o.optDouble("s")
                    ProRow(m, "To‘landi ${som(o.optDouble("s"))} / ${som(o.optDouble("narx"))} so‘m", "💳", trailing = if (debt > 0) "qarz ${som(debt)}" else "✓") {}
                }
            }
        }
    }
}

@Composable
private fun AttendancePane(t: JSONObject) {
    val nat = t.objs("natija")
    LazyColumn(Modifier.fillMaxSize()) {
        val all = nat.flatMap { n -> n.optJSONObject("dav")?.entries().orEmpty().map { (d, v) -> d to v.toString() } }.sortedByDescending { it.first }
        if (all.isEmpty()) {
            item { EmptyBox("🙋", "Davomat hali yo‘q", "Ustoz yo‘qlama qilganda shu yerda chiqadi.") }
            return@LazyColumn
        }
        val k = all.count { it.second == "k" }
        val y = all.count { it.second == "y" }
        val s = all.count { it.second == "s" }
        item {
            Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile("Keldi", "$k", Modifier.weight(1f), Good)
                StatTile("Kelmadi", "$y", Modifier.weight(1f), Low)
                StatTile("Sababli", "$s", Modifier.weight(1f), Mid)
            }
        }
        items(all) { (d, v) ->
            ProRow(d, when (v) { "k" -> "Keldi"; "y" -> "Kelmadi"; "s" -> "Sababli"; else -> v }, when (v) { "k" -> "✅"; "y" -> "❌"; else -> "📝" }) {}
        }
    }
}

@Composable
private fun MistakesPane(t: JSONObject, open: (JSONObject) -> Unit) {
    val sv = t.objs("savol").sortedByDescending { it.optString("at") }
    val mq = t.objs("mashq")
    LazyColumn(Modifier.fillMaxSize()) {
        if (sv.isEmpty()) {
            item { EmptyBox("🎯", "Xato savollar hali yo‘q", "Ustoz kalitni ochganda xato qilgan savollaringiz sharti, to‘g‘ri javobi va yechimi bilan shu yerga keladi.") }
            return@LazyColumn
        }
        items(sv) { s ->
            val n = s.optJSONObject("q")?.length() ?: 0
            val key = s.optString("k") + s.optString("t")
            val done = mq.firstOrNull { it.optString("fan") == s.optString("fan") }?.optJSONObject("done")?.optJSONArray(key)?.length() ?: 0
            ProRow(s.optString("label"), "$n ta xato · qayta yechildi $done / $n", "🎯", trailing = if (done >= n && n > 0) "✓" else "→") { open(s) }
        }
    }
}

/** One test's wrong questions (booklet HTML with images); "Qayta yechdim" marks go to the teacher. */
@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun SavolScreen(s: JSONObject, t: JSONObject, parent: Boolean, call: CabCall, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    val key = s.optString("k") + s.optString("t")
    val fan = s.optString("fan")
    val done = remember { t.objs("mashq").firstOrNull { it.optString("fan") == fan }?.optJSONObject("done")?.optJSONArray(key)?.let { a -> (0 until a.length()).map { a.optInt(it) }.toMutableSet() } ?: mutableSetOf() }
    val html = remember(s) { savolHtml(s, done, parent) }
    Column(Modifier.fillMaxSize()) {
        ProTopBar(s.optString("label"), "Xatolar: sharti, to‘g‘ri javob va yechim", onBack = onBack)
        AndroidView(modifier = Modifier.fillMaxSize(), factory = { c ->
            WebView(c).apply {
                settings.javaScriptEnabled = true
                settings.allowFileAccess = false
                addJavascriptInterface(object {
                    @JavascriptInterface fun solved(n: Int, on: Boolean) {
                        scope.launch {
                            runCatching { call("POST", "/api/school/student/kabinet", JSONObject().put("op", "solved").put("teacherId", t.optString("teacherId")).put("sid", t.optString("sid")).put("fan", fan).put("key", key).put("n", n).put("done", on)) }
                        }
                    }
                }, "BestStudent")
                loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
            }
        })
    }
}

private fun savolHtml(s: JSONObject, done: Set<Int>, parent: Boolean): String {
    val img = s.optJSONObject("img") ?: JSONObject()
    fun fix(h: String) = Regex("data-i=\"(\\w+)\"").replace(h) { m ->
        val v = img.optString(m.groupValues[1])
        if (v.isBlank()) m.value else "src=\"${if (v.startsWith("data:")) v else "data:image/png;base64,$v"}\""
    }.replace(Regex("<\\s*script[\\s\\S]*?</\\s*script\\s*>", RegexOption.IGNORE_CASE), "").replace(Regex("\\son\\w+\\s*=", RegexOption.IGNORE_CASE), " data-x=")
    val q = s.optJSONObject("q") ?: JSONObject()
    val body = q.keys().asSequence().sortedBy { it.toIntOrNull() ?: 0 }.joinToString("") { n ->
        val x = q.getJSONObject(n)
        val opts = x.optJSONArray("o") ?: JSONArray()
        val letters = "ABCDEFGH"
        val ol = (0 until opts.length()).joinToString("") { i -> "<div class=\"o${if (letters[i].toString() == x.optString("a")) " ok" else ""}\"><b>${letters[i]})</b> ${fix(opts.optString(i))}</div>" }
        val y = x.optString("y")
        val chk = if (parent) "" else "<label class=\"chk\"><input type=\"checkbox\" ${if (n.toIntOrNull() in done) "checked" else ""} onchange=\"BestStudent.solved($n,this.checked)\"> Qayta yechdim</label>"
        "<section><div class=\"n\">$n-savol <span class=\"lv\">${x.optInt("lv")}-daraja</span></div><div class=\"s\">${fix(x.optString("s"))}</div>$ol<div class=\"a\">To‘g‘ri javob: <b>${x.optString("a")}</b></div>${if (y.isNotBlank()) "<details><summary>Yechimni ko‘rish</summary><div class=\"y\">${fix(y)}</div></details>" else ""}$chk</section>"
    }
    return """<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:12px;color:#101B36;background:#F4F7FC}section{background:#fff;border:1px solid #E1E7F2;border-radius:18px;padding:14px;margin:0 0 12px}
.n{font-weight:800;margin-bottom:6px}.lv{font-weight:600;font-size:12px;color:#5E6A82;margin-left:6px}.o{padding:6px 8px;border-radius:10px;margin:3px 0}.o.ok{background:#E3F6EE;color:#0E7A57}
.a{margin-top:6px}details{margin-top:6px}summary{color:#3868E8;font-weight:600}.y{margin-top:6px}.chk{display:flex;gap:8px;align-items:center;margin-top:10px;font-weight:600}.chk input{width:20px;height:20px}img{max-width:100%;height:auto;vertical-align:middle}
@media (prefers-color-scheme:dark){body{background:#0A1226;color:#E9EDF5}section{background:#111B33;border-color:#233154}.o.ok{background:#123527;color:#5CD6A4}}
</style></head><body>$body</body></html>"""
}

private data class Thread(val id: String, val k: String, val g: String?, val name: String, val msgs: List<JSONObject>)

@Composable
private fun ChatPane(t: JSONObject, path: String, parent: Boolean, call: CabCall, reload: () -> Unit) {
    val scope = rememberCoroutineScope()
    val groups = t.objs("groups")
    val threads = remember(t) {
        val chat = t.objs("chat")
        buildList {
            add(Thread("d", "d", null, if (parent) "Ustoz bilan (ota-ona)" else "Ustoz bilan", chat.filter { it.optString("k") == "d" }))
            if (!parent) groups.forEach { g -> add(Thread("g:" + g.optString("gid"), "g", g.optString("gid"), "${g.optString("name")} · guruh", chat.filter { it.optString("k") == "g" && it.optString("g") == g.optString("gid") })) }
        }
    }
    var cur by remember { mutableStateOf(threads.first().id) }
    var text by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { while (true) { delay(8_000); reload() } }
    val th = threads.firstOrNull { it.id == cur } ?: threads.first()
    val g = groups.firstOrNull { it.optString("gid") == th.g }
    val locked = th.k == "g" && (g?.optBoolean("closed") == true || g?.optBoolean("muted") == true)
    Column(Modifier.fillMaxSize().imePadding()) {
        if (threads.size > 1) PillTabs(threads.map { (if (it.k == "d") "🧑‍🏫" else "👥") to it.name }, threads.indexOf(th), { cur = threads[it].id })
        val state = rememberLazyListState()
        LaunchedEffect(th.msgs.size) { if (th.msgs.isNotEmpty()) state.scrollToItem(th.msgs.lastIndex) }
        LazyColumn(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 12.dp), state = state, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (th.msgs.isEmpty()) item { EmptyBox("💬", "Hali xabar yo‘q", if (th.k == "d") "Savolingizni yozing — faqat ustoz ko‘radi." else "Guruhdagi hamma ko‘radi.") }
            items(th.msgs) { m ->
                val mine = m.optBoolean("mine")
                Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
                    Column(Modifier.widthIn(max = 300.dp).clip(RoundedCornerShape(16.dp)).background(if (mine) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant).padding(horizontal = 12.dp, vertical = 8.dp)) {
                        if (!mine) Text(m.optString("nm"), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = if (m.optBoolean("staff")) BA.Blue else MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(if (m.optBoolean("del")) "xabar o‘chirildi" else m.optString("t").ifBlank { if (m.optString("img").isNotBlank()) "📷 rasm" else "" }, color = if (mine) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface)
                        Text(m.optString("at").replace('T', ' ').take(16), fontSize = 10.sp, color = (if (mine) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant).copy(alpha = 0.7f))
                    }
                }
            }
        }
        msg?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp)) }
        if (locked) Text(if (g?.optBoolean("closed") == true) "Guruh suhbati yopiq — faqat ustoz yozadi." else "Ustoz sizga guruhda yozishni cheklagan.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(16.dp))
        else Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(text, { text = it.take(2000) }, Modifier.weight(1f), placeholder = { Text("Xabar…") }, shape = RoundedCornerShape(16.dp), maxLines = 4)
            Spacer(Modifier.width(8.dp))
            FilledIconButton(enabled = text.isNotBlank() && !busy, onClick = {
                busy = true
                scope.launch {
                    msg = try {
                        val body = if (parent) JSONObject().put("teacherId", t.optString("teacherId")).put("sid", t.optString("sid")).put("text", text.trim())
                        else JSONObject().put("op", "chat").put("teacherId", t.optString("teacherId")).put("sid", t.optString("sid")).put("k", th.k).put("g", th.g ?: "").put("text", text.trim())
                        call("POST", path, body)
                        text = ""
                        reload()
                        null
                    } catch (e: ApiError) { e.message } catch (_: Exception) { "Internet aloqasini tekshiring" }
                    busy = false
                }
            }, modifier = Modifier.size(48.dp)) { Icon(Icons.AutoMirrored.Rounded.Send, "Yuborish") }
        }
    }
}

@Composable
private fun NewsPane(t: JSONObject) {
    val nat = t.objs("natija")
    val elon = nat.flatMap { it.optJSONArray("elon").mapObj { e -> e } }.ifEmpty { t.objs("groups").flatMap { it.optJSONArray("elon").mapObj { e -> e } } }.sortedByDescending { it.optString("at") }
    val naz = nat.flatMap { it.optJSONArray("naz").mapObj { e -> e } }
    val fans = t.optJSONObject("fans")
    val ctx = androidx.compose.ui.platform.LocalContext.current
    LazyColumn(Modifier.fillMaxSize()) {
        if (naz.isNotEmpty()) {
            item { ProSection("Nazorat sanalari") }
            items(naz) { x -> ProRow(listOf(x.optString("d"), x.optString("t")).filter { it.isNotBlank() }.joinToString(" · "), x.optString("x").ifBlank { x.optString("l").ifBlank { x.optString("n") } }, "📅") {} }
        }
        item { ProSection("E’lonlar") }
        if (elon.isEmpty()) item { EmptyBox("📢", "E’lon yo‘q", "Ustoz e’lon yozganda shu yerda chiqadi.") }
        items(elon) { e ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).fillMaxWidth()) {
                Column(Modifier.padding(14.dp)) {
                    Text(e.optString("x"))
                    Text("${e.optString("by")} · ${e.optString("at").replace('T', ' ').take(16)}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        fans?.entries()?.forEach { (_, f) ->
            val a = (f as JSONObject).optJSONObject("aloqa") ?: return@forEach
            val ph = listOf(a.optString("tel1"), a.optString("tel2")).filter { it.isNotBlank() }
            if (ph.isEmpty() && a.optString("tg").isBlank()) return@forEach
            item { ProSection("Ustoz bilan bog‘lanish · ${f.optString("name")}") }
            items(ph) { p -> ProRow(p, "Qo‘ng‘iroq qilish", "📞") { runCatching { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_DIAL, android.net.Uri.parse("tel:" + p.filter { it.isDigit() || it == '+' })).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) } } }
            if (a.optString("tg").isNotBlank()) item { ProRow("@" + a.optString("tg"), "Telegram", "✈️") { runCatching { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://t.me/" + a.optString("tg"))).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) } } }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

package uz.milliymock.teacher

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.AppCard
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.Good
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Loading
import uz.milliymock.core.Low
import uz.milliymock.core.SessionStore
import uz.milliymock.core.mapObj
import uz.milliymock.core.str
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

private val FMT = SimpleDateFormat("d-MMMM HH:mm", Locale("uz"))
private fun iso(s: String) = runCatching { java.time.Instant.parse(s).toEpochMilli() }.getOrDefault(0L)

@Composable
private fun Screen(eyebrow: String, title: String, subtitle: String?, onBack: () -> Unit, content: androidx.compose.foundation.lazy.LazyListScope.() -> Unit) {
    BackHandler(onBack = onBack)
    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize().imePadding()) {
            item {
                HeroHeader(eyebrow, title, subtitle) { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Orqaga", tint = Color.White) } }
            }
            item { Spacer(Modifier.height(12.dp)) }
            content()
            item { Spacer(Modifier.height(32.dp)) }
        }
    }
}

/* ------------------------------------------------------------ weekly test timer */

@Composable
fun TestDateTab(g: TGroup, store: SessionStore) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf("Haftalik test") }
    var at by remember { mutableStateOf<Long?>(null) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var tests by remember { mutableStateOf<List<Triple<String, String, Long>>?>(null) }
    var n by remember { mutableIntStateOf(0) }
    LaunchedEffect(n) {
        tests = try {
            (store.authed("GET", "/api/school/teacher/tests?groupId=${g.id}") as JSONObject).optJSONArray("tests").mapObj { Triple(it.getString("id"), it.optString("title"), iso(it.getString("startsAt"))) }
        } catch (_: ApiError) { emptyList() }
    }
    fun pick() {
        val c = Calendar.getInstance()
        DatePickerDialog(ctx, { _, y, m, d ->
            TimePickerDialog(ctx, { _, h, min ->
                at = Calendar.getInstance().apply { set(y, m, d, h, min, 0) }.timeInMillis
            }, 10, 0, true).show()
        }, c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH)).show()
    }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("⏰ Haftalik test sanasi", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                    Text("Taymer o‘quvchi va ota-ona ilovalarida chiqadi; vaqt tugaganda “Haftalik test boshlandi” bildirishnomasi boradi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(title, { title = it.take(140) }, label = { Text("Test nomi") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedButton(onClick = { pick() }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) { Text(at?.let { "📅 ${FMT.format(Date(it))}" } ?: "📅 Sana va vaqtni tanlash") }
                    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                    Button(enabled = at != null && title.isNotBlank(), modifier = Modifier.fillMaxWidth().height(50.dp), shape = RoundedCornerShape(14.dp), onClick = {
                        scope.launch {
                            try {
                                store.authed("POST", "/api/school/teacher/tests", JSONObject().put("groupId", g.id).put("title", title.trim()).put("startsAt", java.time.Instant.ofEpochMilli(at!!).toString()))
                                msg = true to "Taymer ishga tushdi!"
                                at = null
                                n++
                            } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
                        }
                    }) { Text("▶ Taymerni boshlash", fontWeight = FontWeight.SemiBold) }
                }
            }
        }
        val list = tests
        if (list == null) item { Loading() }
        else if (list.isEmpty()) item { EmptyBox("⏰", "Rejalashtirilgan test yo‘q", "Sanani tanlang va taymerni boshlang.") }
        else items(list, key = { it.first }) { (id, t, ms) ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(t, fontWeight = FontWeight.SemiBold)
                        Text(FMT.format(Date(ms)) + if (ms < System.currentTimeMillis()) " · boshlangan" else "", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    TextButton(onClick = { scope.launch { try { store.authed("DELETE", "/api/school/teacher/tests?id=$id") } catch (_: ApiError) {}; n++ } }) { Text("Bekor qilish") }
                }
            }
        }
    }
}

/* ------------------------------------------------------------ AI agents */

private data class AiTask(val id: String, val agent: Int, val kind: String, val prompt: String, val status: String, val result: String?, val createdAt: String)

private val KINDS = listOf("analyze" to "📊 Guruh tahlili", "feedback" to "💬 Har o‘quvchiga fikr", "questions" to "🧾 Test savollari", "lesson" to "📚 Dars rejasi", "free" to "✍️ Erkin topshiriq")

@Composable
fun AiScreen(store: SessionStore, groups: List<TGroup>, onBack: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var kind by remember { mutableStateOf("analyze") }
    var agent by remember { mutableStateOf("both") }
    var groupId by remember { mutableStateOf(groups.firstOrNull()?.id) }
    var text by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var tasks by remember { mutableStateOf<List<AiTask>>(emptyList()) }
    var n by remember { mutableIntStateOf(0) }
    LaunchedEffect(n) {
        try {
            tasks = (store.authed("GET", "/api/school/teacher/ai") as JSONObject).optJSONArray("tasks").mapObj { AiTask(it.getString("id"), it.optInt("agent"), it.optString("kind"), it.optString("prompt"), it.optString("status"), it.str("result"), it.optString("createdAt")) }
        } catch (_: ApiError) {}
    }
    Screen("AI yordamchi", "🤖 AI agentlar", "Topshiriq bering — agentlar bajaradi", onBack) {
        item {
            AppCard(Modifier.padding(horizontal = 16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        KINDS.forEach { (k, l) -> FilterChip(selected = kind == k, onClick = { kind = k }, label = { Text(l) }) }
                    }
                    Text("Guruh", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        FilterChip(selected = groupId == null, onClick = { groupId = null }, label = { Text("Guruhsiz") })
                        groups.forEach { g -> FilterChip(selected = groupId == g.id, onClick = { groupId = g.id }, label = { Text(g.name) }) }
                    }
                    Text("Agent", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("both" to "⚡ Ikkalasi parallel", "1" to "Agent 1", "2" to "Agent 2").forEach { (k, l) -> FilterChip(selected = agent == k, onClick = { agent = k }, label = { Text(l) }) }
                    }
                    OutlinedTextField(text, { text = it.take(4000) }, label = { Text("Topshiriq / mavzu") }, placeholder = { Text("masalan: Organik kimyo, 10 ta savol") }, minLines = 3, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    err?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                    Button(enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(14.dp), onClick = {
                        busy = true
                        err = null
                        scope.launch {
                            try {
                                store.authed("POST", "/api/school/teacher/ai", JSONObject().put("kind", kind).put("agent", agent).put("groupId", groupId ?: JSONObject.NULL).put("text", text.trim()))
                                n++
                            } catch (e: ApiError) { err = e.message } catch (e: Exception) { err = "Tarmoq xatosi: ${e.message}"; n++ } finally { busy = false }
                        }
                    }) { Text(if (busy) "AI ishlayapti… (1–3 daqiqa)" else "Topshiriqni berish", fontWeight = FontWeight.SemiBold) }
                }
            }
        }
        if (tasks.isEmpty()) item { EmptyBox("🤖", "Hali topshiriq yo‘q", "Guruh tahlili, savollar tuzish yoki dars rejasi — agentlarga topshiring.") }
        items(tasks, key = { it.id }) { t ->
            var open by remember { mutableStateOf(false) }
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp)) {
                Column(Modifier.clickable { open = !open }.padding(14.dp)) {
                    Text("Agent ${t.agent} · ${KINDS.find { it.first == t.kind }?.second ?: t.kind}  ${when (t.status) { "done" -> "✅"; "error" -> "⚠️"; else -> "⏳" }}", fontWeight = FontWeight.SemiBold)
                    Text(t.prompt, maxLines = if (open) 10 else 1, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (open) {
                        Spacer(Modifier.height(8.dp))
                        Text(t.result ?: "Bajarilmoqda…", fontSize = 14.sp, color = if (t.status == "error") Low else MaterialTheme.colorScheme.onSurface)
                        if (t.result != null) TextButton(onClick = { (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("AI", t.result)) }) { Text("📋 Nusxalash") }
                    }
                }
            }
        }
    }
}

/* ------------------------------------------------------------ tracker */

data class TrackRow(val name: String, val candidateId: String, val lastSeen: Long?, val opens: Int, val app: String?, val lat: Double?, val lng: Double?, val locAt: Long?)

fun parseTrack(o: JSONObject): TrackRow {
    val apps = o.optJSONArray("apps")
    val first = if (apps != null && apps.length() > 0) apps.getJSONObject(0) else null
    val loc = o.optJSONObject("location")
    return TrackRow(o.optString("name"), o.optString("candidateId"), first?.optString("lastSeenAt")?.let(::iso), first?.optInt("opens") ?: 0, first?.optString("app"), loc?.optDouble("lat"), loc?.optDouble("lng"), loc?.optString("at")?.let(::iso))
}

fun ago(ms: Long?): String {
    if (ms == null || ms == 0L) return "hali ochmagan"
    val m = (System.currentTimeMillis() - ms) / 60_000
    return when {
        m < 2 -> "hozir"
        m < 60 -> "$m daqiqa oldin"
        m < 1440 -> "${m / 60} soat oldin"
        else -> "${m / 1440} kun oldin"
    }
}

@Composable
fun TrackCard(r: TrackRow) {
    val ctx = LocalContext.current
    val online = r.lastSeen != null && System.currentTimeMillis() - r.lastSeen < 15 * 60_000
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(if (online) "🟢" else if (r.lastSeen != null) "⚪" else "⚫", fontSize = 16.sp)
            Spacer(Modifier.padding(4.dp))
            Column(Modifier.weight(1f)) {
                Text(r.name, fontWeight = FontWeight.SemiBold)
                Text("${r.candidateId} · ${ago(r.lastSeen)}${if (r.opens > 0) " · ${r.opens} marta" else ""}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (r.lat != null && r.lng != null) {
                TextButton(onClick = { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:${r.lat},${r.lng}?q=${r.lat},${r.lng}(${Uri.encode(r.name)})"))) }) { Text("📍 Xarita") }
            }
        }
    }
}

@Composable
fun TrackerScreen(store: SessionStore, onBack: () -> Unit) {
    var rows by remember { mutableStateOf<List<TrackRow>?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        try {
            rows = (store.authed("GET", "/api/school/teacher/tracker") as JSONObject).optJSONArray("rows").mapObj(::parseTrack)
        } catch (e: ApiError) { err = e.message }
    }
    val list = rows
    Screen("Tracker", "📍 O‘quvchilar faolligi", list?.let { l -> "${l.count { it.lastSeen != null && System.currentTimeMillis() - it.lastSeen < 86_400_000 }} kishi bugun ilovani ochgan" }, onBack) {
        when {
            err != null -> item { EmptyBox("⚠️", "Xatolik", err!!) }
            list == null -> item { Loading() }
            list.isEmpty() -> item { EmptyBox("👥", "O‘quvchi yo‘q", "Guruhlaringizga o‘quvchi qo‘shing.") }
            else -> {
                item { Text("Joylashuv faqat ruxsat bergan o‘quvchilarda ko‘rinadi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) }
                items(list, key = { it.candidateId + it.name }) { TrackCard(it) }
            }
        }
    }
}

/* ------------------------------------------------------------ lesson schedule + group message */

private data class Slot(val id: String, val title: String, val days: List<Int>, val time: String)

@Composable
fun ScheduleTab(g: TGroup, store: SessionStore) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf("Dars") }
    var days by remember { mutableStateOf(setOf<Int>()) }
    var time by remember { mutableStateOf<String?>(null) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var slots by remember { mutableStateOf<List<Slot>?>(null) }
    var text by remember { mutableStateOf("") }
    var sendMsg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var busy by remember { mutableStateOf(false) }
    var n by remember { mutableIntStateOf(0) }
    LaunchedEffect(n) {
        slots = try {
            (store.authed("GET", "/api/school/teacher/schedule?groupId=${g.id}") as JSONObject).optJSONArray("lessons").mapObj { o ->
                val d = o.optJSONArray("weekdays")
                Slot(o.getString("id"), o.optString("title"), (0 until (d?.length() ?: 0)).map { d!!.getInt(it) }, o.optString("time"))
            }
        } catch (_: ApiError) { emptyList() }
    }
    val wd = listOf("Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya")
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("📢 Guruhga xabar", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                    Text("Guruhdagi barcha o‘quvchilar va ota-onalarga bildirishnoma bo‘lib boradi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(text, { text = it.take(1000) }, label = { Text("Xabar matni") }, placeholder = { Text("masalan: Ertaga dars 1 soat kech boshlanadi") }, minLines = 3, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    sendMsg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                    Button(enabled = text.isNotBlank() && !busy, modifier = Modifier.fillMaxWidth().height(50.dp), shape = RoundedCornerShape(14.dp), onClick = {
                        busy = true
                        scope.launch {
                            try {
                                val r = store.authed("POST", "/api/school/teacher/message", JSONObject().put("groupId", g.id).put("text", text.trim())) as JSONObject
                                sendMsg = true to "Yuborildi: ${r.optInt("sent")} o‘quvchi (va ota-onalari)."
                                text = ""
                            } catch (e: ApiError) { sendMsg = false to (e.message ?: "Xatolik") } finally { busy = false }
                        }
                    }) { Text("📨 Hammaga yuborish", fontWeight = FontWeight.SemiBold) }
                }
            }
        }
        item {
            AppCard(Modifier.padding(horizontal = 16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("🕒 Dars vaqti", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                    Text("Darsdan 1 soat oldin va dars boshlanganda o‘quvchi hamda ota-onaga bildirishnoma boradi (Toshkent vaqti).", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(title, { title = it.take(80) }, label = { Text("Nomi") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        wd.forEachIndexed { i, d -> FilterChip(selected = (i + 1) in days, onClick = { days = if ((i + 1) in days) days - (i + 1) else days + (i + 1) }, label = { Text(d, fontSize = 13.sp, modifier = Modifier.fillMaxWidth(), textAlign = androidx.compose.ui.text.style.TextAlign.Center) }, modifier = Modifier.weight(1f)) }
                    }
                    OutlinedButton(onClick = { TimePickerDialog(ctx, { _, h, m -> time = "%02d:%02d".format(h, m) }, 15, 0, true).show() }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                        Text(time?.let { "🕒 Soat $it" } ?: "🕒 Soatni tanlash")
                    }
                    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                    Button(enabled = days.isNotEmpty() && time != null && title.isNotBlank(), modifier = Modifier.fillMaxWidth().height(50.dp), shape = RoundedCornerShape(14.dp), onClick = {
                        scope.launch {
                            try {
                                store.authed("POST", "/api/school/teacher/schedule", JSONObject().put("groupId", g.id).put("title", title.trim()).put("time", time).put("weekdays", org.json.JSONArray(days.sorted())))
                                msg = true to "Saqlandi! Eslatmalar avtomatik boradi."
                                days = emptySet(); time = null
                                n++
                            } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
                        }
                    }) { Text("💾 Saqlash", fontWeight = FontWeight.SemiBold) }
                }
            }
        }
        val list = slots
        if (list == null) item { Loading() }
        else if (list.isEmpty()) item { EmptyBox("🕒", "Dars vaqti belgilanmagan", "Kunlar va soatni tanlab saqlang.") }
        else items(list, key = { it.id }) { s ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(s.title, fontWeight = FontWeight.SemiBold)
                        Text("${s.days.joinToString(", ") { wd[it - 1] }} · soat ${s.time}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    TextButton(onClick = { scope.launch { try { store.authed("DELETE", "/api/school/teacher/schedule?id=${s.id}") } catch (_: ApiError) {}; n++ } }) { Text("O‘chirish") }
                }
            }
        }
    }
}

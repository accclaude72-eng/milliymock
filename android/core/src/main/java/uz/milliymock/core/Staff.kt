package uz.milliymock.core

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.time.LocalDate
import java.time.ZoneId

/*
 * Screens shared by the teacher and assistant apps: attendance, AI-checked tests, topic plan with
 * mastery, and SMS to parents. The server checks every permission again.
 */

/** Picture (or photo-picker image) → JPEG, longest side ≤ 1800 px — enough for the AI to read a sheet. */
suspend fun jpegBytes(ctx: Context, uri: Uri, maxSide: Int = 1800): ByteArray = withContext(Dispatchers.IO) {
    val src = ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) } ?: throw ApiError(0, "bad_image", "Rasmni o‘qib bo‘lmadi.")
    val scale = minOf(1f, maxSide.toFloat() / maxOf(src.width, src.height))
    val bmp = if (scale < 1f) Bitmap.createScaledBitmap(src, (src.width * scale).toInt(), (src.height * scale).toInt(), true) else src
    ByteArrayOutputStream().also { bmp.compress(Bitmap.CompressFormat.JPEG, 88, it) }.toByteArray()
}

/** Opens the camera; returns the full-size photo. */
@Composable
fun rememberCamera(onShot: (Uri) -> Unit): () -> Unit {
    val ctx = LocalContext.current
    var pending by remember { mutableStateOf<Uri?>(null) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> pending?.let { if (ok) onShot(it) } }
    return {
        val dir = File(ctx.cacheDir, "shots").apply { mkdirs() }
        val f = File(dir, "sheet-${System.currentTimeMillis()}.jpg")
        val u = FileProvider.getUriForFile(ctx, "${ctx.packageName}.files", f)
        pending = u
        launcher.launch(u)
    }
}

/* ======================================================= attendance */

internal class Mark(val id: String, val name: String, val login: String?, present: Boolean?) {
    var present by mutableStateOf(present)
}

@Composable
fun AttendanceTab(groupId: String, store: SessionStore) {
    val scope = rememberCoroutineScope()
    val today = remember { LocalDate.now(ZoneId.of("Asia/Tashkent")) }
    var day by remember { mutableStateOf(today) }
    var rows by remember { mutableStateOf<List<Mark>?>(null) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var qrOpen by remember { mutableStateOf(false) }
    if (qrOpen) QrRollCall(groupId, store) { qrOpen = false; nonce++ }
    LaunchedEffect(day, nonce) {
        rows = null
        try {
            val o = store.authed("GET", "/api/school/teacher/attendance?groupId=$groupId&day=$day") as JSONObject
            rows = o.optJSONArray("rows").mapObj { Mark(it.getString("studentId"), it.optString("name"), it.str("login"), if (it.isNull("present")) null else it.optBoolean("present")) }
        } catch (e: ApiError) {
            msg = false to (e.message ?: "Xatolik")
            rows = emptyList()
        }
    }
    fun save(marks: List<Pair<Mark, Boolean>>) {
        val before = marks.map { it.first to it.first.present }
        marks.forEach { (m, p) -> m.present = p }
        scope.launch {
            try {
                val arr = JSONArray(marks.map { (m, p) -> JSONObject().put("studentId", m.id).put("present", p) })
                val r = store.authed("POST", "/api/school/teacher/attendance", JSONObject().put("groupId", groupId).put("day", day.toString()).put("marks", arr)) as JSONObject
                val n = r.optInt("alerted")
                msg = true to (if (n > 0) "Saqlandi. $n ta ota-onaga darhol xabar yuborildi." else "Saqlandi.")
            } catch (e: ApiError) {
                before.forEach { (m, p) -> m.present = p }
                msg = false to (e.message ?: "Xatolik")
            }
        }
    }
    LazyColumn(Modifier.fillMaxSize()) {
        item {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(enabled = day > today.minusDays(7), onClick = { day = day.minusDays(1) }) { Icon(Icons.Default.KeyboardArrowLeft, "Oldingi kun") }
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(if (day == today) "Bugun" else if (day == today.minusDays(1)) "Kecha" else "", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("%02d.%02d.%d".format(day.dayOfMonth, day.monthValue, day.year), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                }
                IconButton(enabled = day < today, onClick = { day = day.plusDays(1) }) { Icon(Icons.Default.KeyboardArrowRight, "Keyingi kun") }
            }
        }
        if (day == today) item { QrRollCallButton { qrOpen = true } }
        val r = rows
        if (r == null) {
            item { Loading() }
            return@LazyColumn
        }
        if (r.isEmpty()) {
            item { EmptyBox("👥", "Guruhda o‘quvchi yo‘q", "Avval “O‘quvchilar” bo‘limida o‘quvchi qo‘shing.") }
            return@LazyColumn
        }
        item {
            Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile("Keldi", "${r.count { it.present == true }}", Modifier.weight(1f), Good)
                StatTile("Kelmadi", "${r.count { it.present == false }}", Modifier.weight(1f), Low)
                StatTile("Belgilanmagan", "${r.count { it.present == null }}", Modifier.weight(1f))
            }
        }
        item {
            Column(Modifier.padding(16.dp)) {
                OutlinedButton(onClick = { save(r.filter { it.present == null }.map { it to true }) }, enabled = r.any { it.present == null }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                    Text("✅ Qolganlarning hammasi keldi")
                }
                Text("“Kelmadi” bosilsa, ota-onaning telefoniga darhol xabar boradi. Xato bosilsa, “Keldi”ni bosing — xabar bekor qilinadi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
                msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp)) }
            }
        }
        items(r, key = { it.id }) { m ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(6.dp).height(40.dp).clip(RoundedCornerShape(3.dp)).background(when (m.present) { true -> Good; false -> Low; null -> MaterialTheme.colorScheme.outlineVariant }))
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text(m.name, fontWeight = FontWeight.SemiBold)
                        m.login?.let { Text(it, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                    Button(
                        onClick = { if (m.present != true) save(listOf(m to true)) },
                        colors = ButtonDefaults.buttonColors(containerColor = if (m.present == true) Good else MaterialTheme.colorScheme.surfaceVariant, contentColor = if (m.present == true) Color.White else MaterialTheme.colorScheme.onSurface),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp),
                    ) { Text("Keldi") }
                    Spacer(Modifier.width(6.dp))
                    Button(
                        onClick = { if (m.present != false) save(listOf(m to false)) },
                        colors = ButtonDefaults.buttonColors(containerColor = if (m.present == false) Low else MaterialTheme.colorScheme.surfaceVariant, contentColor = if (m.present == false) Color.White else MaterialTheme.colorScheme.onSurface),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp),
                    ) { Text("Kelmadi") }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}


/* ======================================================= AI-checked tests */

class SheetRow(val studentId: String, val name: String, status: String?, val variant: Int?, val correct: Int?, val total: Int?, val percent: Double?, val wrong: List<String>, val error: String?, val imageUrl: String?) {
    var status by mutableStateOf(status)
}

private data class TestItem2(val id: String, val title: String, val variants: Int, val questions: List<Int>, val sheets: Int, val done: Int, val average: Double?)
private data class Topic(val id: String, val title: String, val plannedOn: String?, val tests: Int, val mastery: Double?, val checked: Int, val students: List<Triple<String, String, Double?>>)

private fun parseTopics(o: JSONObject) = o.optJSONArray("topics").mapObj { t ->
    Topic(t.getString("id"), t.optString("title"), t.str("plannedOn"), t.optInt("tests"), if (t.isNull("mastery")) null else t.optDouble("mastery"), t.optInt("checked"), t.optJSONArray("students").mapObj { Triple(it.getString("studentId"), it.optString("name"), if (it.isNull("percent")) null else it.optDouble("percent")) })
}

@Composable
private fun Toast(msg: Pair<Boolean, String>?) {
    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) }
}

/** List of a group's AI tests + "new test" form; tapping a test opens the sheet camera list. */
@Composable
fun AiTestsTab(groupId: String, store: SessionStore, canSms: Boolean) {
    var open by remember { mutableStateOf<String?>(null) }
    val o = open
    if (o != null) {
        androidx.activity.compose.BackHandler { open = null }
        TestSheets(o, store, canSms) { open = null }
        return
    }
    val scope = rememberCoroutineScope()
    var tests by remember { mutableStateOf<List<TestItem2>?>(null) }
    var topics by remember { mutableStateOf<List<Topic>>(emptyList()) }
    var nonce by remember { mutableIntStateOf(0) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var title by remember { mutableStateOf("") }
    var topicId by remember { mutableStateOf<String?>(null) }
    var variants by remember { mutableIntStateOf(1) }
    val keys = remember { mutableStateListOf(*Array(10) { "" }) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(nonce) {
        try {
            val r = store.authed("GET", "/api/school/teacher/ai-tests?groupId=$groupId") as JSONObject
            tests = r.optJSONArray("tests").mapObj { TestItem2(it.getString("id"), it.optString("title"), it.optInt("variants"), it.optJSONArray("questions")?.let { a -> (0 until a.length()).map { i -> a.getInt(i) } } ?: emptyList(), it.optInt("sheets"), it.optInt("done"), if (it.isNull("average")) null else it.optDouble("average")) }
            topics = runCatching { parseTopics(store.authed("GET", "/api/school/teacher/topics?groupId=$groupId") as JSONObject) }.getOrDefault(emptyList())
        } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik"); if (tests == null) tests = emptyList() }
    }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("🧪 Yangi test — AI tekshiradi", fontWeight = FontWeight.SemiBold)
                    Text("Mavzuni yozing, variantlar sonini tanlang va har bir variant uchun javoblar kalitini kiriting (masalan: ABCDA BCADC…). Keyin har bir o‘quvchining varag‘ini rasmga olasiz — AI variantni o‘zi aniqlaydi va tekshiradi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(title, { title = it.take(140) }, placeholder = { Text("Test mavzusi: masalan, Alkenlar — 12-test") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    if (topics.isNotEmpty()) {
                        Text("Rejadagi mavzuga bog‘lash (o‘zlashtirish shu bo‘yicha hisoblanadi):", fontSize = 12.sp)
                        Row(Modifier.fillMaxWidth().horizontalScroll(androidx.compose.foundation.rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            topics.forEach { t -> FilterChip(selected = topicId == t.id, onClick = { topicId = if (topicId == t.id) null else t.id; if (title.isBlank()) title = t.title }, label = { Text(t.title) }) }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Variantlar:")
                        (1..10).forEach { n -> FilterChip(selected = variants == n, onClick = { variants = n }, label = { Text("$n") }) }
                    }
                    (0 until variants).forEach { i ->
                        val n = keys[i].count { it.uppercaseChar() in 'A'..'F' }
                        OutlinedTextField(
                            keys[i], { keys[i] = it },
                            label = { Text(if (variants == 1) "Javoblar kaliti" else "${i + 1}-variant kaliti") },
                            supportingText = { Text("$n ta savol") },
                            placeholder = { Text("ABCDA BCADC …") },
                            modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
                            textStyle = androidx.compose.ui.text.TextStyle(fontFamily = FontFamily.Monospace, fontSize = 16.sp),
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                        )
                    }
                    Button(
                        enabled = !busy && title.isNotBlank() && (0 until variants).all { i -> keys[i].any { it.uppercaseChar() in 'A'..'F' } },
                        onClick = {
                            busy = true
                            scope.launch {
                                try {
                                    val r = store.authed("POST", "/api/school/teacher/ai-tests", JSONObject().put("action", "create").put("groupId", groupId).put("title", title.trim()).put("topicId", topicId ?: JSONObject.NULL).put("keys", JSONArray((0 until variants).map { keys[it] }))) as JSONObject
                                    title = ""; (0..9).forEach { keys[it] = "" }; topicId = null
                                    open = r.getString("id")
                                    nonce++
                                } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") } finally { busy = false }
                            }
                        },
                        modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
                    ) { Text("Test yaratish va varaqlarni rasmga olish") }
                }
            }
        }
        item { Toast(msg) }
        val t = tests
        if (t == null) item { Loading() }
        else if (t.isEmpty()) item { EmptyBox("🧪", "Hali test yo‘q", "Yuqorida birinchi testni yarating.") }
        items(t.orEmpty(), key = { it.id }) { x ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).clickable { open = x.id }) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(x.title, fontWeight = FontWeight.SemiBold)
                        Text("${x.variants} variant · ${x.questions.joinToString("/")} savol · ${x.done}/${x.sheets} tekshirildi", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    x.average?.let { Text("${fmtNum(it)}%", fontWeight = FontWeight.Bold, color = scoreColor(it)) }
                    Icon(Icons.Default.KeyboardArrowRight, null)
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

@Composable
private fun TestSheets(testId: String, store: SessionStore, canSms: Boolean, onBack: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf("") }
    var info by remember { mutableStateOf("") }
    var rows by remember { mutableStateOf<List<SheetRow>?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var shooting by remember { mutableStateOf<String?>(null) }
    var expanded by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(nonce) {
        try {
            val o = store.authed("GET", "/api/school/teacher/ai-tests?id=$testId") as JSONObject
            title = o.optString("title")
            val qs = o.optJSONArray("questions")?.let { a -> (0 until a.length()).map { a.getInt(it) } } ?: emptyList()
            info = "${o.optInt("variants")} variant · ${qs.joinToString("/")} savol"
            rows = o.optJSONArray("students").mapObj {
                SheetRow(it.getString("studentId"), it.optString("name"), it.str("status"), if (it.isNull("variant")) null else it.optInt("variant"), if (it.isNull("correct")) null else it.optInt("correct"), if (it.isNull("total")) null else it.optInt("total"), if (it.isNull("percent")) null else it.optDouble("percent"), it.optJSONArray("wrong")?.let { a -> (0 until a.length()).map { i -> a.getString(i) } } ?: emptyList(), it.str("error"), it.str("imageUrl"))
            }
        } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik"); if (rows == null) rows = emptyList() }
    }
    // While the AI is checking, refresh every 6 seconds.
    LaunchedEffect(rows) {
        if (rows?.any { it.status == "pending" || it.status == "checking" } == true) { delay(6000); nonce++ }
    }
    val camera = rememberCamera { uri ->
        val sid = shooting ?: return@rememberCamera
        val row = rows?.find { it.studentId == sid }
        row?.status = "uploading"
        scope.launch {
            try {
                val bytes = jpegBytes(ctx, uri)
                val up = store.authed("POST", "/api/school/teacher/ai-tests", JSONObject().put("action", "upload").put("testId", testId).put("studentId", sid)) as JSONObject
                Http.putFile(up.getString("uploadUrl"), "image/jpeg", bytes.size.toLong(), ByteArrayInputStream(bytes)) {}
                store.authed("POST", "/api/school/teacher/ai-tests", JSONObject().put("action", "submit").put("testId", testId).put("studentId", sid).put("path", up.getString("path")))
                row?.status = "pending"
                nonce++
            } catch (e: ApiError) { row?.status = "error"; msg = false to (e.message ?: "Xatolik") }
        }
    }
    LazyColumn(Modifier.fillMaxSize()) {
        item {
            Row(Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Orqaga") }
                Column(Modifier.weight(1f)) {
                    Text(title, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Text(info, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        val r = rows
        if (r == null) { item { Loading() }; return@LazyColumn }
        item {
            val done = r.filter { it.status == "done" }
            Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile("Tekshirildi", "${done.size}/${r.size}", Modifier.weight(1f), Good)
                StatTile("O‘rtacha", done.mapNotNull { it.percent }.takeIf { it.isNotEmpty() }?.average()?.let { "${fmtNum(it)}%" } ?: "—", Modifier.weight(1f))
            }
        }
        if (canSms) item {
            OutlinedButton(onClick = {
                scope.launch {
                    try {
                        val o = store.authed("POST", "/api/school/teacher/ai-tests", JSONObject().put("action", "sms").put("testId", testId)) as JSONObject
                        val miss = o.optJSONArray("missing")?.length() ?: 0
                        msg = true to "${o.optInt("queued")} ta SMS navbatga qo‘yildi.${if (miss > 0) " $miss nafar o‘quvchida ota-ona raqami yo‘q." else ""}"
                    } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
                }
            }, modifier = Modifier.fillMaxWidth().padding(16.dp), shape = RoundedCornerShape(12.dp)) { Text("📩 Natijalarni ota-onalarga SMS qilish") }
        }
        item { Toast(msg) }
        items(r, key = { it.studentId }) { s ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Column(Modifier.padding(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f).clickable { expanded = if (expanded == s.studentId) null else s.studentId }) {
                            Text(s.name, fontWeight = FontWeight.SemiBold)
                            Text(
                                when (s.status) {
                                    null -> "Varaq yuklanmagan"
                                    "uploading" -> "Yuklanmoqda…"
                                    "pending", "checking" -> "🤖 AI tekshiryapti…"
                                    "error" -> "⚠️ ${s.error ?: "Xato"}"
                                    else -> "${s.variant}-variant · ${s.correct}/${s.total}"
                                },
                                fontSize = 12.sp, color = if (s.status == "error") Low else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        s.percent?.let { Text("${fmtNum(it)}%", fontWeight = FontWeight.Bold, color = scoreColor(it), modifier = Modifier.padding(end = 6.dp)) }
                        Button(onClick = { shooting = s.studentId; camera() }, enabled = s.status != "uploading", shape = RoundedCornerShape(10.dp), contentPadding = PaddingValues(horizontal = 12.dp)) { Text(if (s.status == null) "📷" else "📷 Qayta") }
                    }
                    if (s.status == "pending" || s.status == "checking" || s.status == "uploading") LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 6.dp))
                    if (expanded == s.studentId) {
                        if (s.wrong.isNotEmpty()) Text("Xatolar (savol: belgilagan → to‘g‘ri): ${s.wrong.joinToString("; ")}", fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
                        s.imageUrl?.let { NetImage(it, 260.dp, Modifier.fillMaxWidth().padding(top = 6.dp)) }
                    }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

/* ======================================================= topic plan + mastery + SMS */

@Composable
fun TopicsTab(groupId: String, store: SessionStore, canEdit: Boolean, canSms: Boolean) {
    val scope = rememberCoroutineScope()
    var topics by remember { mutableStateOf<List<Topic>?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var title by remember { mutableStateOf("") }
    var date by remember { mutableStateOf("") }
    var open by remember { mutableStateOf<String?>(null) }
    var note by remember { mutableStateOf("") }
    LaunchedEffect(nonce) {
        try { topics = parseTopics(store.authed("GET", "/api/school/teacher/topics?groupId=$groupId") as JSONObject) } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik"); if (topics == null) topics = emptyList() }
    }
    fun post(body: JSONObject, ok: (JSONObject) -> String) {
        scope.launch {
            try { msg = true to ok(store.authed("POST", "/api/school/teacher/topics", body) as JSONObject); nonce++ } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
        }
    }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        if (canEdit) item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("🎯 Keyingi darslar rejasi", fontWeight = FontWeight.SemiBold)
                    Text("Mavzuni rejalang. AI tekshirgan testlarni shu mavzuga bog‘lasangiz, har bir o‘quvchi uni qanchalik o‘zlashtirgani avtomatik hisoblanadi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(title, { title = it.take(140) }, placeholder = { Text("Mavzu: masalan, Spirtlar va fenollar") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    val today = LocalDate.now(ZoneId.of("Asia/Tashkent"))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        listOf(0L to "Bugun", 1L to "Ertaga", 7L to "1 haftadan so‘ng").forEach { (d, l) -> val v = today.plusDays(d).toString(); FilterChip(selected = date == v, onClick = { date = if (date == v) "" else v }, label = { Text(l) }) }
                    }
                    Button(enabled = title.isNotBlank(), onClick = {
                        post(JSONObject().put("action", "create").put("groupId", groupId).put("title", title.trim()).put("plannedOn", date.ifBlank { null } ?: JSONObject.NULL)) { "Mavzu qo‘shildi." }
                        title = ""; date = ""
                    }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Mavzuni rejalashtirish") }
                }
            }
        }
        item { Toast(msg) }
        val t = topics
        if (t == null) item { Loading() } else if (t.isEmpty()) item { EmptyBox("🎯", "Reja bo‘sh", "Keyingi darslarda o‘tiladigan mavzularni qo‘shing.") }
        items(t.orEmpty(), key = { it.id }) { tp ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp).clickable { open = if (open == tp.id) null else tp.id }) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tp.title, fontWeight = FontWeight.SemiBold)
                            Text(listOfNotNull(tp.plannedOn?.let { "📅 $it" }, "${tp.tests} test", "${tp.checked} o‘quvchi tekshirilgan").joinToString(" · "), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text(tp.mastery?.let { "${fmtNum(it)}%" } ?: "—", fontWeight = FontWeight.Bold, fontSize = 20.sp, color = tp.mastery?.let { scoreColor(it) } ?: MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    tp.mastery?.let { LinearProgressIndicator(progress = { (it / 100).toFloat() }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), color = scoreColor(it)) }
                    if (open == tp.id) {
                        Spacer(Modifier.height(8.dp))
                        tp.students.forEach { (_, name, p) ->
                            Row(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
                                Text(name, Modifier.weight(1f), fontSize = 14.sp)
                                Text(p?.let { "${fmtNum(it)}%" } ?: "—", color = p?.let { scoreColor(it) } ?: MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold)
                            }
                        }
                        if (canSms && tp.checked > 0) {
                            OutlinedTextField(note, { note = it.take(160) }, placeholder = { Text("Izoh (ixtiyoriy): Uyda 5 ta masala ishlasin") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), shape = RoundedCornerShape(12.dp))
                            Button(onClick = {
                                post(JSONObject().put("action", "sms").put("id", tp.id).put("note", note.trim())) { o ->
                                    val miss = o.optJSONArray("missing")?.length() ?: 0
                                    "${o.optInt("queued")} ta ota-onaga SMS navbatga qo‘yildi.${if (miss > 0) " $miss nafarida raqam yo‘q." else ""}"
                                }
                                note = ""
                            }, modifier = Modifier.fillMaxWidth().padding(top = 6.dp), shape = RoundedCornerShape(12.dp)) { Text("📩 O‘zlashtirishni ota-onalarga SMS qilish") }
                        }
                        if (canEdit) TextButton(onClick = { post(JSONObject().put("action", "delete").put("id", tp.id)) { "Mavzu o‘chirildi." } }) { Text("Mavzuni o‘chirish", color = Low) }
                    }
                }
            }
        }
        if (canSms) item { ParentSmsCard(groupId, store) }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

/** Free-text SMS to every parent of the group (sent from the centre's phone). */
@Composable
fun ParentSmsCard(groupId: String, store: SessionStore) {
    val scope = rememberCoroutineScope()
    var text by remember { mutableStateOf("") }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var busy by remember { mutableStateOf(false) }
    AppCard(Modifier.padding(16.dp)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("📩 Ota-onalarga SMS", fontWeight = FontWeight.SemiBold)
            Text("Oddiy SMS — smartfoni yo‘q ota-onalarga ham boradi. Markaz telefonidan yuboriladi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            OutlinedTextField(text, { text = it.take(400) }, placeholder = { Text("Masalan: Ertaga ota-onalar majlisi soat 18:00 da.") }, modifier = Modifier.fillMaxWidth(), minLines = 2, shape = RoundedCornerShape(12.dp), supportingText = { Text("${text.length} belgi") })
            Button(enabled = !busy && text.isNotBlank(), onClick = {
                busy = true
                scope.launch {
                    try {
                        val o = store.authed("POST", "/api/school/teacher/sms", JSONObject().put("groupId", groupId).put("text", text.trim())) as JSONObject
                        val miss = o.optJSONArray("missing")?.length() ?: 0
                        msg = true to "${o.optInt("queued")} ta SMS navbatga qo‘yildi (${o.optInt("parts")} qism).${if (miss > 0) " $miss nafarida ota-ona raqami yo‘q." else ""}"
                        text = ""
                    } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") } finally { busy = false }
                }
            }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("SMS yuborish") }
            msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) }
        }
    }
}

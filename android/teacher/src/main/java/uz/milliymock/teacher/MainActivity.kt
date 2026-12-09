package uz.milliymock.teacher

import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.AppCard
import uz.milliymock.core.Brands
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.ErrorBox
import uz.milliymock.core.Good
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Http
import uz.milliymock.core.Lesson
import uz.milliymock.core.Loading
import uz.milliymock.core.LoginScreen
import uz.milliymock.core.MilliyTheme
import uz.milliymock.core.Parse
import uz.milliymock.core.Pill
import uz.milliymock.core.ResultCard
import uz.milliymock.core.SessionStore
import uz.milliymock.core.WeekHeading
import uz.milliymock.core.WeeklyResult
import uz.milliymock.core.fmtSize
import uz.milliymock.core.mapObj
import uz.milliymock.core.mondayOf
import uz.milliymock.core.weekLabel
import java.time.LocalDate

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val store = SessionStore(this)
        setContent {
            MilliyTheme(Brands.Teacher) {
                var signedIn by remember { mutableStateOf(store.signedIn) }
                if (!signedIn) {
                    LoginScreen(
                        appName = "O‘qituvchi",
                        emoji = "📘",
                        intro = "Guruhlaringizga haftalik test natijalarini kiriting, video va fayllarni yuklang.",
                        loginLabel = "Login",
                        loginHint = "masalan: dilnoza.karimova",
                        passwordLabel = "Parol",
                        footnote = "Login va parolni administrator beradi.",
                    ) { login, password ->
                        val d = Http.call("POST", "/api/school/login", JSONObject().put("role", "teacher").put("login", login).put("password", password)) as JSONObject
                        store.saveSession(d.getJSONObject("session"), d.optString("name"))
                        signedIn = true
                    }
                } else {
                    TeacherApp(store) {
                        store.clear()
                        signedIn = false
                    }
                }
            }
        }
    }
}

data class Student(val id: String, val name: String, val candidateId: String)
data class TGroup(val id: String, val name: String, val subject: String?, val students: List<Student>)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TeacherApp(store: SessionStore, onLogout: () -> Unit) {
    var me by remember { mutableStateOf<Pair<String, String>?>(null) }
    var groups by remember { mutableStateOf<List<TGroup>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var refreshing by remember { mutableStateOf(false) }
    var open by remember { mutableStateOf<TGroup?>(null) }
    var confirm by remember { mutableStateOf(false) }

    LaunchedEffect(nonce) {
        try {
            val o = store.authed("GET", "/api/school/teacher") as JSONObject
            val m = o.getJSONObject("me")
            me = m.optString("name") to m.optString("login")
            groups = o.optJSONArray("groups").mapObj { g -> TGroup(g.getString("id"), g.optString("name"), g.optString("subject").ifBlank { null }, g.optJSONArray("students").mapObj { Student(it.getString("id"), it.optString("name"), it.optString("candidateId")) }) }
            error = null
        } catch (e: ApiError) {
            if (e.status == 401 || e.status == 403) onLogout() else error = e.message
        } finally {
            refreshing = false
        }
    }

    if (confirm) {
        AlertDialog(
            onDismissRequest = { confirm = false },
            title = { Text("Chiqish") },
            text = { Text("Ilovadan chiqasizmi?") },
            confirmButton = { TextButton(onClick = onLogout) { Text("Chiqish") } },
            dismissButton = { TextButton(onClick = { confirm = false }) { Text("Bekor qilish") } },
        )
    }

    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        val g = open
        if (g != null) {
            BackHandler { open = null }
            GroupScreen(g, store) { open = null }
            return@Surface
        }
        val list = groups
        when {
            list == null && error != null -> ErrorBox(error!!) { nonce++ }
            list == null -> Loading()
            else -> PullToRefreshBox(isRefreshing = refreshing, onRefresh = { refreshing = true; nonce++ }) {
                LazyColumn(Modifier.fillMaxSize()) {
                    item {
                        HeroHeader("O‘qituvchi", me?.first ?: "", "Login: ${me?.second ?: ""} · ${list.size} ta guruh") {
                            IconButton(onClick = { confirm = true }) { Icon(Icons.AutoMirrored.Filled.ExitToApp, "Chiqish", tint = Color.White) }
                        }
                    }
                    item { Spacer(Modifier.height(12.dp)) }
                    if (list.isEmpty()) item { EmptyBox("🗂️", "Hali guruh yo‘q", "Administrator guruh ochib, sizni unga biriktiradi.") }
                    items(list, key = { it.id }) { gr ->
                        AppCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp).clickable { open = gr }) {
                            Row(Modifier.padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(52.dp).clip(RoundedCornerShape(16.dp)).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
                                    Text(gr.name.take(2).uppercase(), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                }
                                Spacer(Modifier.width(14.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(gr.name, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                                    Text(listOfNotNull(gr.subject, "${gr.students.size} o‘quvchi").joinToString(" · "), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Icon(Icons.Default.KeyboardArrowRight, null)
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun GroupScreen(g: TGroup, store: SessionStore, onBack: () -> Unit) {
    var tab by remember { mutableIntStateOf(0) }
    var results by remember { mutableStateOf<List<WeeklyResult>?>(null) }
    var lessons by remember { mutableStateOf<List<Lesson>>(emptyList()) }
    var nonce by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(nonce) {
        try {
            val o = store.authed("GET", "/api/school/teacher/group?id=${g.id}") as JSONObject
            results = o.optJSONArray("results").mapObj(Parse::result)
            lessons = o.optJSONArray("lessons").mapObj(Parse::lesson)
            error = null
        } catch (e: ApiError) {
            error = e.message
            if (results == null) results = emptyList()
        }
    }
    Column(Modifier.fillMaxSize()) {
        HeroHeader(g.subject ?: "Guruh", g.name, "${g.students.size} o‘quvchi") {
            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Orqaga", tint = Color.White) }
        }
        PrimaryTabRow(selectedTabIndex = tab, containerColor = MaterialTheme.colorScheme.background) {
            listOf("Natija kiritish", "Tarix", "Darslar").forEachIndexed { i, t -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(t) }) }
        }
        if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(16.dp))
        val names = remember(g) { g.students.associate { it.id to it.name } }
        when (tab) {
            0 -> EnterResults(g, store) { nonce++ }
            1 -> {
                val r = results
                if (r == null) Loading() else History(r, names, store) { nonce++ }
            }
            else -> Lessons(g, lessons, store) { nonce++ }
        }
    }
}

@Composable
private fun EnterResults(g: TGroup, store: SessionStore, onSaved: () -> Unit) {
    val scope = rememberCoroutineScope()
    var week by remember { mutableStateOf(mondayOf(LocalDate.now())) }
    var title by remember { mutableStateOf("Haftalik test") }
    var max by remember { mutableStateOf("30") }
    val scores = remember { mutableStateMapOf<String, String>() }
    val notes = remember { mutableStateMapOf<String, String>() }
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    val filled = scores.values.count { it.isNotBlank() }

    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { week = week.minusWeeks(1) }) { Icon(Icons.Default.KeyboardArrowLeft, "Oldingi hafta") }
                        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("Hafta", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(weekLabel(week.toString()), fontWeight = FontWeight.SemiBold)
                        }
                        IconButton(onClick = { week = week.plusWeeks(1) }, enabled = week < mondayOf(LocalDate.now())) { Icon(Icons.Default.KeyboardArrowRight, "Keyingi hafta") }
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(title, { title = it.take(120) }, label = { Text("Test nomi") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(max, { max = it.filter { c -> c.isDigit() || c == '.' }.take(6) }, label = { Text("Maksimal ball") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                }
            }
        }
        if (g.students.isEmpty()) item { EmptyBox("👥", "Guruhda o‘quvchi yo‘q", "Administrator o‘quvchilarni guruhga biriktiradi.") }
        items(g.students, key = { it.id }) { s ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Column(Modifier.padding(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(s.name, fontWeight = FontWeight.SemiBold)
                            Text(s.candidateId, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        OutlinedTextField(
                            value = scores[s.id].orEmpty(),
                            onValueChange = { v -> scores[s.id] = v.replace(',', '.').filter { it.isDigit() || it == '.' }.take(6) },
                            placeholder = { Text("ball") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.width(96.dp),
                            shape = RoundedCornerShape(12.dp),
                        )
                    }
                    OutlinedTextField(notes[s.id].orEmpty(), { notes[s.id] = it.take(500) }, placeholder = { Text("Izoh (ixtiyoriy)") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 6.dp), shape = RoundedCornerShape(12.dp))
                }
            }
        }
        item {
            Column(Modifier.padding(16.dp)) {
                msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, modifier = Modifier.padding(bottom = 8.dp)) }
                Button(
                    enabled = !busy && filled > 0 && title.isNotBlank() && (max.toDoubleOrNull() ?: 0.0) > 0,
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    shape = RoundedCornerShape(14.dp),
                    onClick = {
                        val m = max.toDouble()
                        val rows = JSONArray()
                        for (s in g.students) {
                            val v = scores[s.id]?.toDoubleOrNull() ?: continue
                            if (v < 0 || v > m) {
                                msg = false to "${s.name}: ball 0 dan ${max} gacha bo‘lishi kerak."
                                return@Button
                            }
                            rows.put(JSONObject().put("studentId", s.id).put("score", v).put("note", notes[s.id]?.trim()?.ifBlank { null } ?: JSONObject.NULL))
                        }
                        busy = true
                        msg = null
                        scope.launch {
                            try {
                                val r = store.authed("POST", "/api/school/teacher/results", JSONObject().put("groupId", g.id).put("weekStart", week.toString()).put("title", title.trim()).put("maxScore", m).put("rows", rows)) as JSONObject
                                msg = true to "${r.optInt("saved")} ta natija saqlandi. O‘quvchilar va ota-onalar ko‘radi."
                                scores.clear()
                                notes.clear()
                                onSaved()
                            } catch (e: ApiError) {
                                msg = false to (e.message ?: "Xatolik")
                            } finally {
                                busy = false
                            }
                        }
                    },
                ) { Text(if (busy) "Saqlanmoqda…" else "Saqlash ($filled ta)", fontWeight = FontWeight.SemiBold) }
                Text("Bir xil hafta va test nomi bilan qayta saqlasangiz, ballar yangilanadi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp))
            }
        }
    }
}

@Composable
private fun History(results: List<WeeklyResult>, names: Map<String, String>, store: SessionStore, onChange: () -> Unit) {
    val scope = rememberCoroutineScope()
    var del by remember { mutableStateOf<WeeklyResult?>(null) }
    del?.let { r ->
        AlertDialog(
            onDismissRequest = { del = null },
            title = { Text("Natijani o‘chirish") },
            text = { Text("${names[r.studentId] ?: ""}: “${r.title}” natijasini o‘chirasizmi?") },
            confirmButton = {
                TextButton(onClick = {
                    del = null
                    scope.launch {
                        try {
                            store.authed("DELETE", "/api/school/teacher/results?id=${r.id}")
                        } catch (_: ApiError) {
                        }
                        onChange()
                    }
                }) { Text("O‘chirish") }
            },
            dismissButton = { TextButton(onClick = { del = null }) { Text("Bekor qilish") } },
        )
    }
    LazyColumn(Modifier.fillMaxSize()) {
        if (results.isEmpty()) item { EmptyBox("📊", "Hali natija yo‘q", "“Natija kiritish” bo‘limida birinchi haftalik testni kiriting.") }
        results.groupBy { it.weekStart }.toSortedMap(compareByDescending { it }).forEach { (w, xs) ->
            item(key = "w$w") { WeekHeading(w) }
            items(xs, key = { it.id }) { r ->
                ResultCard(r, "${names[r.studentId] ?: "—"} · ${r.title}") {
                    IconButton(onClick = { del = r }) { Icon(Icons.Default.Delete, "O‘chirish", tint = MaterialTheme.colorScheme.onSurfaceVariant) }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

private fun fileInfo(ctx: Context, uri: Uri): Triple<String, Long, String> {
    var name = "fayl"
    var size = -1L
    ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
        if (c.moveToFirst()) {
            name = c.getString(0) ?: name
            if (!c.isNull(1)) size = c.getLong(1)
        }
    }
    return Triple(name, size, ctx.contentResolver.getType(uri) ?: "application/octet-stream")
}

@Composable
private fun Lessons(g: TGroup, lessons: List<Lesson>, store: SessionStore, onChange: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var kind by remember { mutableStateOf("video") }
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var url by remember { mutableStateOf("") }
    var file by remember { mutableStateOf<Uri?>(null) }
    var progress by remember { mutableStateOf<Float?>(null) }
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var del by remember { mutableStateOf<Lesson?>(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { file = it }
    val info = remember(file) { file?.let { fileInfo(ctx, it) } }

    del?.let { l ->
        AlertDialog(
            onDismissRequest = { del = null },
            title = { Text("Darsni o‘chirish") },
            text = { Text("“${l.title}” o‘chirilsinmi? O‘quvchilar uni endi ko‘rmaydi.") },
            confirmButton = {
                TextButton(onClick = {
                    del = null
                    scope.launch {
                        try {
                            store.authed("DELETE", "/api/school/teacher/lessons?id=${l.id}")
                        } catch (e: ApiError) {
                            msg = false to (e.message ?: "Xatolik")
                        }
                        onChange()
                    }
                }) { Text("O‘chirish") }
            },
            dismissButton = { TextButton(onClick = { del = null }) { Text("Bekor qilish") } },
        )
    }

    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Yangi qo‘shimcha dars", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                    Text("Faqat shu guruh o‘quvchilari ko‘radi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("video" to "🎬 Video", "file" to "📄 Fayl", "link" to "🔗 Havola", "text" to "📝 Matn").forEach { (k, l) ->
                            FilterChip(selected = kind == k, onClick = { kind = k; if (k == "text" || k == "link") file = null }, label = { Text(l, fontSize = 12.sp) })
                        }
                    }
                    OutlinedTextField(title, { title = it.take(140) }, label = { Text("Sarlavha") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    OutlinedTextField(body, { body = it.take(4000) }, label = { Text("Tavsif yoki vazifa (ixtiyoriy)") }, minLines = 2, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    if ((kind == "video" || kind == "link") && file == null) {
                        OutlinedTextField(url, { url = it.trim() }, label = { Text("Havola (https://…)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    }
                    if (kind == "video" || kind == "file") {
                        OutlinedButton(onClick = { pick.launch(if (kind == "video") "video/*" else "*/*") }, shape = RoundedCornerShape(12.dp)) {
                            Text(if (info == null) (if (kind == "video") "yoki telefondan video tanlash" else "Fayl tanlash") else "${info.first} · ${fmtSize(info.second.takeIf { it >= 0 })}")
                        }
                        Text("Fayl hajmi 50 MB gacha. Katta videolarni YouTube havolasi bilan qo‘shing.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    progress?.let { LinearProgressIndicator(progress = { it }, modifier = Modifier.fillMaxWidth().clip(CircleShape)) }
                    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error) }
                    Button(
                        enabled = !busy && title.isNotBlank() && (kind == "text" || file != null || url.startsWith("https://")),
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                        shape = RoundedCornerShape(14.dp),
                        onClick = {
                            busy = true
                            msg = null
                            scope.launch {
                                try {
                                    var fileJson: Any = JSONObject.NULL
                                    val f = file
                                    if (f != null && info != null) {
                                        if (info.second > 50L * 1024 * 1024) throw ApiError(413, "too_large", "Fayl 50 MB dan katta.")
                                        val up = store.authed("POST", "/api/school/teacher/upload", JSONObject().put("groupId", g.id).put("fileName", info.first).put("mime", info.third).put("size", maxOf(1L, info.second))) as JSONObject
                                        progress = 0f
                                        val input = ctx.contentResolver.openInputStream(f) ?: throw ApiError(0, "read", "Faylni o‘qib bo‘lmadi.")
                                        Http.putFile(up.getString("uploadUrl"), info.third, info.second, input) { p -> progress = p }
                                        fileJson = JSONObject().put("path", up.getString("path")).put("fileName", info.first).put("mime", info.third)
                                    }
                                    store.authed(
                                        "POST",
                                        "/api/school/teacher/lessons",
                                        JSONObject().put("groupId", g.id).put("title", title.trim()).put("body", body.trim().ifBlank { null } ?: JSONObject.NULL).put("kind", kind)
                                            .put("url", if (f == null && url.isNotBlank()) url else JSONObject.NULL).put("file", fileJson),
                                    )
                                    msg = true to "Dars qo‘shildi ✓"
                                    title = ""; body = ""; url = ""; file = null
                                    onChange()
                                } catch (e: ApiError) {
                                    msg = false to (e.message ?: "Xatolik")
                                } catch (e: Exception) {
                                    msg = false to "Xatolik: ${e.message}"
                                } finally {
                                    busy = false
                                    progress = null
                                }
                            }
                        },
                    ) { Text(if (busy) "Yuklanmoqda…" else "Qo‘shish", fontWeight = FontWeight.SemiBold) }
                }
            }
        }
        if (lessons.isNotEmpty()) item { Text("Yuklangan darslar", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp)) }
        items(lessons, key = { it.id }) { l ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(l.title, fontWeight = FontWeight.SemiBold)
                        Text(listOfNotNull(l.createdAt.take(10), l.fileName, l.size?.let(::fmtSize), l.url).joinToString(" · "), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
                    }
                    Pill(l.kind)
                    IconButton(onClick = { del = l }) { Icon(Icons.Default.Delete, "O‘chirish") }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

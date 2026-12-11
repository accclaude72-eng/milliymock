package uz.milliymock.teacher

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.AppCard
import uz.milliymock.core.CredentialsDialog
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.Good
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Loading
import uz.milliymock.core.Low
import uz.milliymock.core.Mid
import uz.milliymock.core.NetImage
import uz.milliymock.core.Pill
import uz.milliymock.core.SectionTitle
import uz.milliymock.core.SessionStore
import uz.milliymock.core.StatTile
import uz.milliymock.core.mapObj
import uz.milliymock.core.shortTime
import uz.milliymock.core.str
import java.time.LocalDate
import java.time.ZoneId

data class Creds(val name: String, val login: String, val password: String)

/* ======================================================= new student (short login) */

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun NewStudentCard(groups: List<TGroup>, preselect: String?, store: SessionStore, onCreated: () -> Unit) {
    val scope = rememberCoroutineScope()
    var first by remember { mutableStateOf("") }
    var last by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var parentPhone by remember { mutableStateOf("") }
    val picked = remember { mutableStateMapOf<String, Boolean>().apply { preselect?.let { put(it, true) } } }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var creds by remember { mutableStateOf<Creds?>(null) }
    creds?.let { c -> CredentialsDialog(c.name, c.login, c.password, forStudent = true) { creds = null } }
    AppCard(Modifier.padding(16.dp)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("👤 Yangi o‘quvchi — login va parol", fontWeight = FontWeight.SemiBold)
            Text("Ism-familiyani yozing, guruhni tanlang — qisqa login va parol avtomatik yaratiladi. O‘quvchi “Best O‘quvchi” ilovasiga shu bilan kiradi, ota-onasi ham.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(first, { first = it.take(60) }, placeholder = { Text("Ism") }, singleLine = true, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp))
                OutlinedTextField(last, { last = it.take(60) }, placeholder = { Text("Familiya") }, singleLine = true, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(phone, { phone = it.take(20) }, placeholder = { Text("O‘quvchi tel.") }, singleLine = true, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp), keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Phone))
                OutlinedTextField(parentPhone, { parentPhone = it.take(20) }, placeholder = { Text("Ota-ona tel.") }, singleLine = true, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp), keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Phone))
            }
            Text("Ota-ona raqami bo‘lsa, “Kelmadi” bosilganda unga oddiy SMS ham boradi (smartfon shart emas).", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                groups.forEach { g -> FilterChip(selected = picked[g.id] == true, onClick = { picked[g.id] = picked[g.id] != true }, label = { Text(g.name) }) }
            }
            val ids = picked.filterValues { it }.keys.toList()
            Button(
                enabled = !busy && first.isNotBlank() && last.isNotBlank() && ids.isNotEmpty(),
                onClick = {
                    busy = true
                    err = null
                    scope.launch {
                        try {
                            val r = store.authed("POST", "/api/school/teacher/students", JSONObject().put("action", "create").put("firstName", first.trim()).put("lastName", last.trim()).put("groupIds", JSONArray(ids)).put("phone", phone.trim().ifBlank { null } ?: JSONObject.NULL).put("parentPhone", parentPhone.trim().ifBlank { null } ?: JSONObject.NULL)) as JSONObject
                            creds = Creds(r.optString("name"), r.getString("login"), r.getString("password"))
                            first = ""
                            last = ""
                            phone = ""
                            parentPhone = ""
                            onCreated()
                        } catch (e: ApiError) {
                            err = e.message
                        } finally {
                            busy = false
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
            ) { Text(if (ids.isEmpty()) "Guruhni tanlang" else "Login va parol yaratish") }
            err?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
        }
    }
}

/** "Yangi parol" for a student of the teacher's group. */
@Composable
fun ResetPasswordButton(s: Student, store: SessionStore) {
    val scope = rememberCoroutineScope()
    var creds by remember { mutableStateOf<Creds?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    creds?.let { c -> CredentialsDialog(c.name, c.login, c.password, forStudent = true) { creds = null } }
    err?.let { AlertDialog(onDismissRequest = { err = null }, text = { Text(it) }, confirmButton = { TextButton(onClick = { err = null }) { Text("OK") } }) }
    TextButton(onClick = {
        scope.launch {
            try {
                val r = store.authed("POST", "/api/school/teacher/students", JSONObject().put("action", "reset").put("studentId", s.id)) as JSONObject
                creds = Creds(s.name, r.getString("login"), r.getString("password"))
            } catch (e: ApiError) {
                err = e.message
            }
        }
    }) { Text("Parol") }
}

/* ======================================================= messages: send, history, delete */

private data class Msg(val id: String, val text: String, val recipients: Int, val createdAt: String)

@Composable
fun MessagesTab(g: TGroup, store: SessionStore) {
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<Msg>?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var text by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var ask by remember { mutableStateOf<Msg?>(null) }
    LaunchedEffect(nonce) {
        try {
            val o = store.authed("GET", "/api/school/teacher/messages?groupId=${g.id}") as JSONObject
            list = o.optJSONArray("messages").mapObj { Msg(it.getString("id"), it.optString("text"), it.optInt("recipients"), it.optString("createdAt")) }
        } catch (e: ApiError) {
            msg = false to (e.message ?: "Xatolik")
            if (list == null) list = emptyList()
        }
    }
    ask?.let { m ->
        AlertDialog(
            onDismissRequest = { ask = null },
            title = { Text("Xabarni o‘chirish") },
            text = { Text("Xabar o‘quvchilar va ota-onalar ilovasidan ham o‘chiriladi.") },
            confirmButton = {
                TextButton(onClick = {
                    ask = null
                    scope.launch {
                        try {
                            store.authed("POST", "/api/school/teacher/messages", JSONObject().put("action", "delete").put("id", m.id))
                            msg = true to "Xabar o‘chirildi."
                            nonce++
                        } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
                    }
                }) { Text("O‘chirish", color = Low) }
            },
            dismissButton = { TextButton(onClick = { ask = null }) { Text("Bekor qilish") } },
        )
    }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("📢 Guruhga xabar", fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(text, { text = it.take(1000) }, placeholder = { Text("Masalan: Ertaga dars 15:00 da boshlanadi") }, modifier = Modifier.fillMaxWidth(), minLines = 2, shape = RoundedCornerShape(12.dp))
                    Button(enabled = !busy && text.isNotBlank(), onClick = {
                        busy = true
                        scope.launch {
                            try {
                                val r = store.authed("POST", "/api/school/teacher/message", JSONObject().put("groupId", g.id).put("text", text.trim())) as JSONObject
                                msg = true to "Yuborildi: ${r.optInt("sent")} o‘quvchi (va ota-onalari)."
                                text = ""
                                nonce++
                            } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") } finally { busy = false }
                        }
                    }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Yuborish") }
                    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                }
            }
        }
        item { SectionTitle("Xabarlar tarixi") }
        val l = list
        if (l == null) item { Loading() }
        else if (l.isEmpty()) item { EmptyBox("💬", "Hali xabar yo‘q", "Yuborgan xabarlaringiz shu yerda saqlanadi va istalgan vaqtda o‘chira olasiz.") }
        items(l.orEmpty(), key = { it.id }) { m ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Row(Modifier.padding(start = 14.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.Top) {
                    Column(Modifier.weight(1f)) {
                        Text(m.text)
                        Text("${shortTime(m.createdAt)} · ${m.recipients} o‘quvchi", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
                    }
                    IconButton(onClick = { ask = m }) { Icon(Icons.Default.Delete, "O‘chirish", tint = Low) }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

/* ======================================================= students' questions */

private data class SQ(val id: String, val student: String, val groupName: String, val text: String, val imageUrl: String?, val status: String, val answer: String?, val createdAt: String, val aiAt: String?)

private fun parseSQ(o: JSONObject) = o.optJSONArray("questions").mapObj { SQ(it.getString("id"), it.optString("studentName"), it.optString("groupName"), it.optString("text"), it.str("imageUrl"), it.optString("status"), it.str("answer"), it.optString("createdAt"), it.str("aiAt")) }

@Composable
fun QuestionsScreen(store: SessionStore, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<SQ>?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var err by remember { mutableStateOf<String?>(null) }
    val drafts = remember { mutableStateMapOf<String, String>() }
    LaunchedEffect(nonce) {
        try { list = parseSQ(store.authed("GET", "/api/school/teacher/questions") as JSONObject); err = null } catch (e: ApiError) { err = e.message; if (list == null) list = emptyList() }
    }
    Column(Modifier.fillMaxSize()) {
        HeroHeader("O‘quvchilar savollari", "❓ Savollar", "2 soat ichida javob berilmasa, AI yordamchi o‘quvchiga yechimni yuboradi.") {
            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Orqaga", tint = Color.White) }
        }
        err?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(16.dp)) }
        val l = list
        if (l == null) { Loading(); return@Column }
        LazyColumn(Modifier.fillMaxSize().imePadding()) {
            if (l.isEmpty()) item { EmptyBox("🙌", "Savol yo‘q", "O‘quvchilar “Ustoz” bo‘limidan rasm va savol yuborishadi — shu yerda chiqadi.") }
            items(l, key = { it.id }) { q ->
                AppCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
                    Column(Modifier.padding(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(q.student, fontWeight = FontWeight.SemiBold)
                                Text("${q.groupName} · ${shortTime(q.createdAt)}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            when (q.status) {
                                "answered" -> Pill("Javob berildi", Good)
                                "ai" -> Pill("🤖 AI javob berdi", MaterialTheme.colorScheme.primary)
                                else -> Pill("AI: ${shortTime(q.aiAt).takeLast(5)}", Mid)
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(q.text)
                        q.imageUrl?.let { Spacer(Modifier.height(8.dp)); NetImage(it, 240.dp, Modifier.fillMaxWidth()) }
                        q.answer?.let {
                            Spacer(Modifier.height(8.dp))
                            Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant).padding(12.dp)) { Text(it, fontSize = 14.sp) }
                        }
                        if (q.status != "answered") {
                            Spacer(Modifier.height(8.dp))
                            OutlinedTextField(drafts[q.id].orEmpty(), { drafts[q.id] = it.take(6000) }, placeholder = { Text(if (q.status == "ai") "O‘z izohingizni qo‘shing…" else "Javobingiz…") }, modifier = Modifier.fillMaxWidth(), minLines = 2, shape = RoundedCornerShape(12.dp))
                            Button(enabled = !drafts[q.id].isNullOrBlank(), onClick = {
                                scope.launch {
                                    try {
                                        store.authed("POST", "/api/school/teacher/questions", JSONObject().put("id", q.id).put("answer", drafts[q.id]!!.trim()))
                                        drafts.remove(q.id)
                                        nonce++
                                    } catch (e: ApiError) { err = e.message }
                                }
                            }, modifier = Modifier.fillMaxWidth().padding(top = 6.dp), shape = RoundedCornerShape(12.dp)) { Text("Javob yuborish") }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

/* ======================================================= quiz board */

private data class Board(val name: String, val answered: Int, val correct: Int, val accuracy: Int?)

@Composable
fun QuizBoardTab(g: TGroup, store: SessionStore) {
    var rows by remember { mutableStateOf<List<Board>?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(g.id) {
        try {
            val o = store.authed("GET", "/api/school/teacher/quiz?groupId=${g.id}") as JSONObject
            rows = o.optJSONArray("board").mapObj { Board(it.optString("name"), it.optInt("answered"), it.optInt("correct"), if (it.isNull("accuracy")) null else it.optInt("accuracy")) }
        } catch (e: ApiError) { err = e.message; rows = emptyList() }
    }
    LazyColumn(Modifier.fillMaxSize()) {
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp)) {
                    Text("⚡ Kimyo chaqmoq — 7 kun", fontWeight = FontWeight.SemiBold)
                    Text("AI har soatda 5 ta organik va aralash savol tuzadi. O‘quvchilar ilovadagi “Chaqmoq” bo‘limida ishlaydi; kim qancha ishlaganini shu yerda ko‘rasiz.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        err?.let { item { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(16.dp)) } }
        val r = rows
        if (r == null) item { Loading() }
        items(r.orEmpty()) { b ->
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(b.name, fontWeight = FontWeight.SemiBold)
                    Text(if (b.answered == 0) "Bu hafta ishlamagan" else "${b.answered} ta javob · ${b.correct} to‘g‘ri", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Text(b.accuracy?.let { "$it%" } ?: "—", fontWeight = FontWeight.Bold, color = b.accuracy?.let { if (it >= 80) Good else if (it >= 50) Mid else Low } ?: MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

/* ======================================================= phone numbers of a student */

@Composable
fun ContactsButton(s: Student, store: SessionStore) {
    val scope = rememberCoroutineScope()
    var open by remember { mutableStateOf(false) }
    var phone by remember { mutableStateOf("") }
    var parent by remember { mutableStateOf("") }
    var parentName by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        title = { Text("📞 ${s.name}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(phone, { phone = it.take(20) }, label = { Text("O‘quvchi telefoni") }, singleLine = true)
                OutlinedTextField(parent, { parent = it.take(20) }, label = { Text("Ota-ona telefoni (SMS)") }, singleLine = true)
                OutlinedTextField(parentName, { parentName = it.take(80) }, label = { Text("Ota-ona ismi") }, singleLine = true)
                err?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                scope.launch {
                    try {
                        store.authed("POST", "/api/school/teacher/students", JSONObject().put("action", "contacts").put("studentId", s.id).put("phone", phone.ifBlank { null } ?: JSONObject.NULL).put("parentPhone", parent.ifBlank { null } ?: JSONObject.NULL).put("parentName", parentName.ifBlank { null } ?: JSONObject.NULL))
                        open = false
                    } catch (e: ApiError) { err = e.message }
                }
            }) { Text("Saqlash") }
        },
        dismissButton = { TextButton(onClick = { open = false }) { Text("Bekor") } },
    )
    TextButton(onClick = {
        err = null
        scope.launch {
            try {
                val o = store.authed("POST", "/api/school/teacher/students", JSONObject().put("action", "getContacts").put("studentId", s.id)) as JSONObject
                phone = o.str("phone").orEmpty(); parent = o.str("parentPhone").orEmpty(); parentName = o.str("parentName").orEmpty()
            } catch (_: ApiError) {}
            open = true
        }
    }) { Text("Tel") }
}

/* ======================================================= assistants */

private class Asst(val id: String, val name: String, val login: String, perms: List<String>, active: Boolean) {
    var perms by mutableStateOf(perms)
    var active by mutableStateOf(active)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AssistantsScreen(store: SessionStore, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<Asst>?>(null) }
    var labels by remember { mutableStateOf<List<Pair<String, String>>>(emptyList()) }
    var nonce by remember { mutableIntStateOf(0) }
    var first by remember { mutableStateOf("") }
    var last by remember { mutableStateOf("") }
    val picked = remember { mutableStateMapOf("attendance" to true, "tests" to true) }
    var creds by remember { mutableStateOf<Creds?>(null) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    creds?.let { c -> CredentialsDialog(c.name, c.login, c.password, forStudent = false) { creds = null } }
    LaunchedEffect(nonce) {
        try {
            val o = store.authed("GET", "/api/school/teacher/assistants") as JSONObject
            labels = o.optJSONArray("perms").mapObj { it.getString("key") to it.optString("label") }
            list = o.optJSONArray("assistants").mapObj { a -> Asst(a.getString("userId"), "${a.optString("firstName")} ${a.optString("lastName")}", a.optString("login"), a.optJSONArray("perms")?.let { p -> (0 until p.length()).map { p.getString(it) } } ?: emptyList(), a.optBoolean("active")) }
        } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik"); if (list == null) list = emptyList() }
    }
    fun post(body: JSONObject, after: (JSONObject) -> Unit = {}) {
        scope.launch {
            try { after(store.authed("POST", "/api/school/teacher/assistants", body) as JSONObject); nonce++ } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
        }
    }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item {
            HeroHeader("Jamoangiz", "🧑‍💼 Assistentlar", "Assistent “BA Assistant” ilovasi orqali siz bergan ishlarni bajaradi. Har bir amali sizga va CEO’ga ko‘rinadi.") {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Orqaga", tint = Color.White) }
            }
        }
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Yangi assistent", fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(first, { first = it.take(60) }, placeholder = { Text("Ism") }, singleLine = true, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp))
                        OutlinedTextField(last, { last = it.take(60) }, placeholder = { Text("Familiya") }, singleLine = true, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp))
                    }
                    Text("Ruxsatlar:", fontSize = 13.sp)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        val all = labels.isNotEmpty() && labels.all { picked[it.first] == true }
                        FilterChip(selected = all, onClick = { labels.forEach { (k, _) -> picked[k] = !all } }, label = { Text("✓ Hammasi") })
                        labels.forEach { (k, l) -> FilterChip(selected = picked[k] == true, onClick = { picked[k] = picked[k] != true }, label = { Text(l) }) }
                    }
                    Text("Qisqa login (a.ism…) va parol avtomatik yaratiladi va bir marta ko‘rsatiladi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Button(enabled = first.isNotBlank() && last.isNotBlank(), onClick = {
                        post(JSONObject().put("action", "create").put("firstName", first.trim()).put("lastName", last.trim()).put("perms", JSONArray(picked.filterValues { it }.keys.toList()))) { r ->
                            creds = Creds(r.optString("name"), r.getString("login"), r.getString("password")); first = ""; last = ""
                        }
                    }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Login va parol yaratish") }
                    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                }
            }
        }
        val l = list
        if (l == null) item { Loading() } else if (l.isEmpty()) item { EmptyBox("🧑‍💼", "Assistent yo‘q", "Yordamchingizni qo‘shing: yo‘qlama, test varaqlarini rasmga olish va SMS ishlarini unga topshiring.") }
        items(l.orEmpty(), key = { it.id }) { a ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp)) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(a.name, fontWeight = FontWeight.SemiBold)
                            Text(a.login, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        androidx.compose.material3.Switch(checked = a.active, onCheckedChange = { v -> a.active = v; post(JSONObject().put("action", "update").put("userId", a.id).put("active", v)) })
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        val all = labels.isNotEmpty() && labels.all { it.first in a.perms }
                        FilterChip(selected = all, enabled = a.active, onClick = {
                            a.perms = if (all) emptyList() else labels.map { it.first }
                            post(JSONObject().put("action", "update").put("userId", a.id).put("perms", JSONArray(a.perms)))
                        }, label = { Text("✓ Hammasi", fontSize = 12.sp) })
                        labels.forEach { (k, lbl) ->
                            FilterChip(selected = k in a.perms, enabled = a.active, onClick = {
                                a.perms = if (k in a.perms) a.perms - k else a.perms + k
                                post(JSONObject().put("action", "update").put("userId", a.id).put("perms", JSONArray(a.perms)))
                            }, label = { Text(lbl, fontSize = 12.sp) })
                        }
                    }
                    TextButton(onClick = { post(JSONObject().put("action", "reset").put("userId", a.id)) { r -> creds = Creds(r.optString("name"), r.getString("login"), r.getString("password")) } }) { Text("Yangi parol") }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

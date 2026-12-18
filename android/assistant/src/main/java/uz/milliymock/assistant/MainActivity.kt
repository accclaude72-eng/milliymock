package uz.milliymock.assistant

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import uz.milliymock.core.AiTestsTab
import uz.milliymock.core.ApiError
import uz.milliymock.core.AppCard
import uz.milliymock.core.AttendanceTab
import uz.milliymock.core.Brands
import uz.milliymock.core.CredentialsDialog
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.ErrorBox
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Http
import uz.milliymock.core.Loading
import uz.milliymock.core.LoginScreen
import uz.milliymock.core.MilliyTheme
import uz.milliymock.core.ParentSmsCard
import uz.milliymock.core.SessionStore
import uz.milliymock.core.TopicsTab
import uz.milliymock.core.mapObj

/** "BA Assistant": the teacher's helper — roll call, photographing test sheets for the AI, SMS — only what the teacher allowed. */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val store = SessionStore(this)
        setContent {
            uz.milliymock.core.DesignedTheme("assistant", Brands.Assistant) {
                var signedIn by remember { mutableStateOf(store.signedIn) }
                if (!signedIn) {
                    LoginScreen(
                        appName = "Assistant",
                        emoji = "🧑‍💼",
                        intro = "Yo‘qlama, test varaqlarini rasmga olib AI’ga tekshirtirish va ota-onalarga SMS — ustozingiz bergan ruxsatlar bo‘yicha.",
                        loginLabel = "Login",
                        loginHint = "masalan: a.jasur12",
                        passwordLabel = "Parol",
                        footnote = "Login va parolni ustozingiz beradi.",
                    ) { login, password ->
                        val d = Http.call("POST", "/api/school/login", JSONObject().put("role", "assistant").put("login", login).put("password", password)) as JSONObject
                        store.saveSession(d.getJSONObject("session"), d.optString("name"))
                        signedIn = true
                    }
                } else {
                    AssistantApp(store) { store.clear(); signedIn = false }
                }
            }
        }
    }
}

private data class AStudent(val id: String, val name: String)
private data class AGroup(val id: String, val name: String, val subject: String?, val students: List<AStudent>)
private data class Me(val name: String, val teacher: String, val login: String, val perms: Set<String>, val labels: Map<String, String>)

@Composable
private fun AssistantApp(store: SessionStore, onLogout: () -> Unit) {
    var me by remember { mutableStateOf<Me?>(null) }
    var groups by remember { mutableStateOf<List<AGroup>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var openId by remember { mutableStateOf<String?>(null) }
    var confirm by remember { mutableStateOf(false) }
    LaunchedEffect(nonce) {
        try {
            val o = store.authed("GET", "/api/school/staff") as JSONObject
            val m = o.getJSONObject("me")
            val lbl = m.optJSONObject("permLabels")
            me = Me(m.optString("name"), m.optString("teacher"), m.optString("login"), m.optJSONArray("perms")?.let { a -> (0 until a.length()).map { a.getString(it) }.toSet() } ?: emptySet(), lbl?.keys()?.asSequence()?.associateWith { lbl.optString(it) } ?: emptyMap())
            groups = o.optJSONArray("groups").mapObj { g -> AGroup(g.getString("id"), g.optString("name"), g.optString("subject").ifBlank { null }, g.optJSONArray("students").mapObj { AStudent(it.getString("id"), it.optString("name")) }) }
            error = null
        } catch (e: ApiError) {
            if (e.status == 401 || e.status == 403) onLogout() else error = e.message
        }
    }
    if (confirm) AlertDialog(
        onDismissRequest = { confirm = false },
        title = { Text("Chiqish") },
        text = { Text("Ilovadan chiqasizmi?") },
        confirmButton = { TextButton(onClick = onLogout) { Text("Chiqish") } },
        dismissButton = { TextButton(onClick = { confirm = false }) { Text("Bekor qilish") } },
    )
    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        val m = me
        if (openId == "kabinet") { uz.milliymock.core.KabinetScreen(store) { openId = null }; return@Surface }
        val g = groups?.find { it.id == openId }
        if (g != null && m != null) {
            BackHandler { openId = null }
            GroupScreen(g, m, store) { openId = null }
            return@Surface
        }
        LazyColumn(Modifier.fillMaxSize()) {
            item {
                uz.milliymock.core.ProHeader(m?.name ?: "…", m?.let { "Assistent · ustoz ${it.teacher}" } ?: "Assistent",
                    listOfNotNull(groups?.let { uz.milliymock.core.ProStat("Guruh", "${it.size}", "👥") }, groups?.let { gs -> uz.milliymock.core.ProStat("O‘quvchi", "${gs.sumOf { it.students.size }}", "🎓") }, m?.let { uz.milliymock.core.ProStat("Ruxsat", "${it.perms.size}", "🔑") })) {
                    IconButton(onClick = { confirm = true }) { Icon(Icons.AutoMirrored.Filled.ExitToApp, "Chiqish", tint = Color.White) }
                }
            }
            error?.let { e -> item { ErrorBox(e) { nonce++ } } }
            if (m != null) item {
                AppCard(Modifier.padding(16.dp)) {
                    Column(Modifier.padding(14.dp)) {
                        Text("Sizga berilgan ruxsatlar", fontWeight = FontWeight.SemiBold)
                        Text(if (m.perms.isEmpty()) "Hozircha ruxsat yo‘q — ustozingizga murojaat qiling." else m.perms.joinToString(" · ") { m.labels[it] ?: it }, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            if (m != null && "tests" in m.perms) item {
                AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp).clickable { openId = "kabinet" }) {
                    Column(Modifier.padding(16.dp)) {
                        Text("🧪 Ustoz kabineti", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                        Text("Ustozingiz bilan bitta kabinet: tekshirish, natijalar, reyting, davomat", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            val list = groups
            if (list == null && error == null) item { Loading() }
            else if (list != null && list.isEmpty()) item { EmptyBox("👥", "Guruh yo‘q", "Ustozingizda hali guruh yo‘q.") }
            items(list.orEmpty(), key = { it.id }) { x ->
                AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp).clickable { openId = x.id }) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(x.name, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                            Text("${x.students.size} o‘quvchi${x.subject?.let { " · $it" } ?: ""}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Icon(Icons.Default.KeyboardArrowRight, null)
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun GroupScreen(g: AGroup, me: Me, store: SessionStore, onBack: () -> Unit) {
    val tabs = buildList {
        if ("attendance" in me.perms) add("attendance" to "🙋 Yo‘qlama")
        if ("tests" in me.perms) { add("titul" to "📝 Titul test"); add("tests" to "🧪 AI test"); add("topics" to "🎯 Mavzular") }
        if ("sms" in me.perms) add("sms" to "📩 SMS")
        if ("students" in me.perms) add("students" to "👤 O‘quvchi")
    }
    var tab by remember { mutableIntStateOf(0) }
    Column(Modifier.fillMaxSize()) {
        uz.milliymock.core.ProTopBar(g.name, listOfNotNull(g.subject, "${g.students.size} o‘quvchi").joinToString(" · "), onBack = onBack)
        if (tabs.isEmpty()) { EmptyBox("🔒", "Ruxsat yo‘q", "Ustozingiz sizga hali hech qanday ruxsat bermagan."); return@Column }
        uz.milliymock.core.PillTabs(tabs.map { (_, l) -> l.substringBefore(" ") to l.substringAfter(" ") }, tab.coerceAtMost(tabs.lastIndex), { tab = it })
        Column(Modifier.weight(1f)) {
            when (tabs[tab.coerceAtMost(tabs.lastIndex)].first) {
                "attendance" -> AttendanceTab(g.id, store)
                "titul" -> uz.milliymock.core.TitulTab(g.id, store, isTeacher = false, canSms = "sms" in me.perms)
                "tests" -> AiTestsTab(g.id, store, canSms = "sms" in me.perms)
                "topics" -> TopicsTab(g.id, store, canEdit = true, canSms = "sms" in me.perms)
                "sms" -> LazyColumn { item { ParentSmsCard(g.id, store) } }
                "students" -> NewStudent(g, store)
            }
        }
    }
}

/** Adds a student to this group: short login + password shown once, phones for SMS. */
@Composable
private fun NewStudent(g: AGroup, store: SessionStore) {
    val scope = rememberCoroutineScope()
    val f = remember { mutableStateListOf("", "", "", "") }
    var msg by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var creds by remember { mutableStateOf<Triple<String, String, String>?>(null) }
    creds?.let { (n, l, p) -> CredentialsDialog(n, l, p, forStudent = true) { creds = null } }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Yangi o‘quvchi — ${g.name}", fontWeight = FontWeight.SemiBold)
                    listOf("Ism", "Familiya", "O‘quvchi tel. (ixtiyoriy)", "Ota-ona tel. (SMS uchun)").forEachIndexed { i, l ->
                        OutlinedTextField(f[i], { f[i] = it.take(60) }, placeholder = { Text(l) }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    }
                    Button(enabled = !busy && f[0].isNotBlank() && f[1].isNotBlank(), onClick = {
                        busy = true
                        scope.launch {
                            try {
                                val r = store.authed("POST", "/api/school/teacher/students", JSONObject().put("action", "create").put("firstName", f[0].trim()).put("lastName", f[1].trim()).put("groupIds", JSONArray(listOf(g.id))).put("phone", f[2].trim().ifBlank { null } ?: JSONObject.NULL).put("parentPhone", f[3].trim().ifBlank { null } ?: JSONObject.NULL)) as JSONObject
                                creds = Triple(r.optString("name"), r.getString("login"), r.getString("password"))
                                (0..3).forEach { f[it] = "" }
                                msg = null
                            } catch (e: ApiError) { msg = e.message } finally { busy = false }
                        }
                    }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Login va parol yaratish") }
                    msg?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                }
            }
        }
    }
}

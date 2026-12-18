package uz.milliymock.teacher

import androidx.compose.material.icons.rounded.Assessment
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.DocumentScanner
import androidx.compose.material.icons.rounded.EventNote
import androidx.compose.material.icons.rounded.Forum
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.HowToReg
import androidx.compose.material.icons.rounded.Logout
import androidx.compose.material.icons.rounded.ManageAccounts
import androidx.compose.material.icons.rounded.MenuBook
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.QuestionAnswer
import androidx.compose.material.icons.rounded.Quiz
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.Science
import androidx.compose.material.icons.rounded.Today
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.outlined.Science
import androidx.compose.material.icons.filled.Science
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.filled.GridView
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
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Switch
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
import uz.milliymock.core.Review
import uz.milliymock.core.ReviewCard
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
            uz.milliymock.core.DesignedTheme("teacher", Brands.Teacher) {
                var signedIn by remember { mutableStateOf(store.signedIn) }
                if (!signedIn) {
                    LoginScreen(
                        appName = "Teacher",
                        emoji = "📘",
                        intro = "Natijalar, darslar, test taymeri, AI agentlar va o‘quvchilar trackeri — hammasi bir joyda.",
                        loginLabel = "Login",
                        loginHint = "masalan: t.dilnozak42",
                        passwordLabel = "Parol",
                        footnote = "Login va parolni administrator beradi.",
                    ) { login, password ->
                        val d = Http.call("POST", "/api/school/login", JSONObject().put("role", "teacher").put("login", login).put("password", password)) as JSONObject
                        store.saveSession(d.getJSONObject("session"), d.optString("name"))
                        signedIn = true
                    }
                } else {
                    TeacherApp(store) {
                        uz.milliymock.core.Live.stop(this@MainActivity)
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
internal fun TeacherApp(store: SessionStore, onLogout: () -> Unit) {
    var me by remember { mutableStateOf<Pair<String, String>?>(null) }
    var groups by remember { mutableStateOf<List<TGroup>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var refreshing by remember { mutableStateOf(false) }
    var openId by remember { mutableStateOf<String?>(null) }
    var newName by remember { mutableStateOf("") }
    var createMsg by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    var confirm by remember { mutableStateOf(false) }
    var screen by remember { mutableStateOf<String?>(null) }
    uz.milliymock.core.StartupPermissions("teacher") { body -> store.authed("POST", "/api/school/presence", body) }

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

    var navTab by androidx.compose.runtime.saveable.rememberSaveable { mutableIntStateOf(0) }
    var openTab by remember { mutableIntStateOf(0) }
    var pickFor by remember { mutableStateOf<Int?>(null) }
    var questionsOpen by remember { mutableIntStateOf(0) }
    var aiPending by remember { mutableIntStateOf(0) }
    LaunchedEffect(nonce) {
        try {
            val a = (store.authed("GET", "/api/school/teacher/questions") as JSONObject).optJSONArray("questions")
            questionsOpen = if (a == null) 0 else (0 until a.length()).count { a.getJSONObject(it).isNull("answer") }
        } catch (_: Exception) {}
        try { aiPending = (store.authed("GET", "/api/school/teacher/ai/act") as JSONObject).optJSONArray("pending")?.length() ?: 0 } catch (_: Exception) {}
    }
    var dayLessons by remember { mutableStateOf<List<uz.milliymock.core.LessonItem>>(emptyList()) }
    var upTests by remember { mutableStateOf<List<uz.milliymock.core.TestItem>>(emptyList()) }
    LaunchedEffect(groups) {
        val gs = groups ?: return@LaunchedEffect
        val ls = mutableListOf<uz.milliymock.core.LessonItem>()
        val ts = mutableListOf<uz.milliymock.core.TestItem>()
        gs.forEach { gr ->
            try {
                (store.authed("GET", "/api/school/teacher/schedule?groupId=${gr.id}") as JSONObject).optJSONArray("lessons").mapObj { l ->
                    val d = l.optJSONArray("weekdays")
                    uz.milliymock.core.LessonItem(l.getString("id"), gr.name, l.optString("title"), (0 until (d?.length() ?: 0)).map { d!!.getInt(it) }, l.optString("time"))
                }.let(ls::addAll)
            } catch (_: Exception) {}
            try {
                (store.authed("GET", "/api/school/teacher/tests?groupId=${gr.id}") as JSONObject).optJSONArray("tests").mapObj { t ->
                    uz.milliymock.core.TestItem(t.getString("id"), gr.name, t.optString("title"), runCatching { java.time.Instant.parse(t.optString("startsAt")).toEpochMilli() }.getOrDefault(0L))
                }.let(ts::addAll)
            } catch (_: Exception) {}
        }
        dayLessons = ls
        upTests = ts
    }
    /** Opens a group on a given section; with several groups asks which one first. */
    fun openSection(tab: Int) {
        val l = groups.orEmpty()
        when (l.size) {
            0 -> navTab = 1
            1 -> { openTab = tab; openId = l[0].id }
            else -> pickFor = tab
        }
    }
    pickFor?.let { tab ->
        AlertDialog(
            onDismissRequest = { pickFor = null },
            title = { Text("Qaysi guruh?") },
            text = {
                Column {
                    groups.orEmpty().forEach { gr ->
                        Text("${gr.name} · ${gr.students.size} o‘quvchi", fontSize = 16.sp, modifier = Modifier.fillMaxWidth().clickable { pickFor = null; openTab = tab; openId = gr.id }.padding(vertical = 12.dp))
                    }
                }
            },
            confirmButton = { TextButton(onClick = { pickFor = null }) { Text("Bekor qilish") } },
        )
    }

    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        if (screen == "ai") { AiScreen(store, groups.orEmpty()) { screen = null; nonce++ }; return@Surface }
        if (screen == "tracker") { TrackerScreen(store) { screen = null }; return@Surface }
        if (screen == "exam") { ExamScreen(store, groups.orEmpty()) { screen = null }; return@Surface }
        if (screen == "questions") { QuestionsScreen(store) { screen = null; nonce++ }; return@Surface }
        if (screen == "assistants") { AssistantsScreen(store) { screen = null }; return@Surface }
        if (screen == "student") {
            BackHandler { screen = null }
            LazyColumn(Modifier.fillMaxSize().imePadding()) {
                item { uz.milliymock.core.ProTopBar("Yangi o‘quvchi", "Login va parol avtomatik yaratiladi", onBack = { screen = null }) }
                item { Spacer(Modifier.height(10.dp)) }
                item { NewStudentCard(groups.orEmpty(), groups?.singleOrNull()?.id, store) { nonce++ } }
            }
            return@Surface
        }
        val g = groups?.find { it.id == openId }
        if (g != null) {
            BackHandler { openId = null; openTab = 0 }
            GroupScreen(g, store, groups.orEmpty(), onMembers = { nonce++ }, startTab = openTab) { openId = null; openTab = 0 }
            return@Surface
        }
        val list = groups
        if (list == null) {
            if (error != null) ErrorBox(error!!) { nonce++ } else uz.milliymock.core.PremiumLoading()
            return@Surface
        }
        val total = list.sumOf { it.students.size }
        androidx.compose.material3.Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0),
            bottomBar = {
                uz.milliymock.core.ProBottomBar(
                    listOf(uz.milliymock.core.NavTab("🏠", "Asosiy", vector = androidx.compose.material.icons.Icons.Outlined.Dashboard, selectedVector = androidx.compose.material.icons.Icons.Filled.Dashboard), uz.milliymock.core.NavTab("👥", "Guruhlar", vector = androidx.compose.material.icons.Icons.Outlined.Groups, selectedVector = androidx.compose.material.icons.Icons.Filled.Groups), uz.milliymock.core.NavTab("🤖", "AI", aiPending, vector = androidx.compose.material.icons.Icons.Outlined.AutoAwesome, selectedVector = androidx.compose.material.icons.Icons.Filled.AutoAwesome), uz.milliymock.core.NavTab("🧪", "Kabinet", vector = androidx.compose.material.icons.Icons.Outlined.Science, selectedVector = androidx.compose.material.icons.Icons.Filled.Science), uz.milliymock.core.NavTab("☰", "Ko‘proq", questionsOpen, vector = androidx.compose.material.icons.Icons.Outlined.GridView, selectedVector = androidx.compose.material.icons.Icons.Filled.GridView)),
                    navTab,
                ) { navTab = it; if (it == 0) nonce++ }
            },
        ) { pad ->
            Box(Modifier.padding(bottom = pad.calculateBottomPadding()).fillMaxSize()) {
                when (navTab) {
                    2 -> AiScreen(store, list) { navTab = 0; nonce++ }
                    3 -> uz.milliymock.core.KabinetScreen(store) { navTab = 0 }
                    else -> PullToRefreshBox(isRefreshing = refreshing, onRefresh = { refreshing = true; nonce++ }) {
                        LazyColumn(Modifier.fillMaxSize().imePadding()) {
                            val logoutBtn: @Composable () -> Unit = { IconButton(onClick = { confirm = true }) { Icon(Icons.AutoMirrored.Filled.ExitToApp, "Chiqish", tint = Color.White) } }
                            when (navTab) {
                                0 -> {
                                    item {
                                        uz.milliymock.core.ProHeader(
                                            me?.first ?: "", "O‘qituvchi · login ${me?.second ?: ""}",
                                            listOf(
                                                uz.milliymock.core.ProStat("Guruh", "${list.size}", "👥", vector = androidx.compose.material.icons.Icons.Rounded.Groups) { navTab = 1 },
                                                uz.milliymock.core.ProStat("O‘quvchi", "$total", "🎓", vector = androidx.compose.material.icons.Icons.Rounded.School) { navTab = 1 },
                                                uz.milliymock.core.ProStat("Bugun", "${dayLessons.count { java.time.LocalDate.now(uz.milliymock.core.TASHKENT).dayOfWeek.value in it.weekdays }}", "⏰", vector = androidx.compose.material.icons.Icons.Rounded.Today),
                                                uz.milliymock.core.ProStat("Tasdiq", "$aiPending", "🛡️", vector = androidx.compose.material.icons.Icons.Rounded.VerifiedUser) { navTab = 2 },
                                            ),
                                            logoutBtn,
                                        )
                                    }
                                    item { Spacer(Modifier.height(10.dp)) }
                                    item { uz.milliymock.core.BentoWide { m -> uz.milliymock.core.TodayLessonsBento(dayLessons, m) { l -> list.find { it.name == l.groupName }?.let { openTab = 0; openId = it.id } } } }
                                    item {
                                        uz.milliymock.core.BentoPair(
                                            { m -> uz.milliymock.core.NextTestBento(upTests, m) },
                                            { m ->
                                                uz.milliymock.core.BentoCard(m.heightIn(min = 128.dp), eyebrow = "Javob kutmoqda", accent = uz.milliymock.core.Low, onClick = { screen = "questions" }) {
                                                    uz.milliymock.core.BigNumber("$questionsOpen", if (questionsOpen == 0) "Hamma savolga javob berilgan" else "o‘quvchi savoli — javob bering", if (questionsOpen > 0) uz.milliymock.core.Low else MaterialTheme.colorScheme.onSurface)
                                                }
                                            },
                                        )
                                    }
                                    item { uz.milliymock.core.ProSection("Tezkor amallar") }
                                    item {
                                        val b = uz.milliymock.core.CompositionLocalBrand.brand.primary
                                        uz.milliymock.core.TileGrid(listOf(
                                            { m -> uz.milliymock.core.ActionTile("🧪", "Ustoz kabineti", "Titul, skaner, reyting, to‘lovlar", Color(0xFF4F46E5), m, vector = androidx.compose.material.icons.Icons.Rounded.Science) { navTab = 3 } },
                                            { m -> uz.milliymock.core.ActionTile("🤖", "AI agentlar", "Saytda o‘zi bajaradi", Color(0xFF7C3AED), m, aiPending, vector = androidx.compose.material.icons.Icons.Rounded.AutoAwesome) { navTab = 2 } },
                                            { m -> uz.milliymock.core.ActionTile("🙋", "Yo‘qlama", "Bugungi davomat", Color(0xFF059669), m, vector = androidx.compose.material.icons.Icons.Rounded.HowToReg) { openSection(0) } },
                                            { m -> uz.milliymock.core.ActionTile("📝", "Titul skaner", "Varaqni kamerada tekshirish", b, m, vector = androidx.compose.material.icons.Icons.Rounded.DocumentScanner) { openSection(1) } },
                                            { m -> uz.milliymock.core.ActionTile("🧾", "AI test", "Kalit bering — AI tekshiradi", Color(0xFF0891B2), m, vector = androidx.compose.material.icons.Icons.Rounded.Quiz) { openSection(2) } },
                                            { m -> uz.milliymock.core.ActionTile("📊", "Natija kiritish", "Haftalik ballar", Color(0xFFD97706), m, vector = androidx.compose.material.icons.Icons.Rounded.Assessment) { openSection(4) } },
                                            { m -> uz.milliymock.core.ActionTile("❓", "Savollar", "O‘quvchilar so‘ragan", Color(0xFFDC2626), m, questionsOpen, vector = androidx.compose.material.icons.Icons.Rounded.QuestionAnswer) { screen = "questions" } },
                                            { m -> uz.milliymock.core.ActionTile("💬", "Xabarlar", "Guruhga yozish", Color(0xFF2563EB), m, vector = androidx.compose.material.icons.Icons.Rounded.Forum) { openSection(9) } },
                                            { m -> uz.milliymock.core.ActionTile("📄", "PDF imtihon", "Variantlar + javob kaliti", Color(0xFFD64545), m, vector = androidx.compose.material.icons.Icons.Rounded.PictureAsPdf) { screen = "exam" } },
                                        ))
                                    }
                                    item { uz.milliymock.core.ProSection("Guruhlarim", if (list.size > 3) "Hammasi →" else null) { navTab = 1 } }
                                    if (list.isEmpty()) item { EmptyBox("🗂️", "Hali guruh yo‘q", "«Guruhlar» bo‘limida guruh yarating.") }
                                    items(list.take(3), key = { "h" + it.id }) { gr -> GroupRow(gr) { openTab = 0; openId = gr.id } }
                                    item { Spacer(Modifier.height(20.dp)) }
                                }
                                1 -> {
                                    item { uz.milliymock.core.ProTopBar("Guruhlar", "${list.size} ta guruh · $total o‘quvchi", onBack = null) { logoutBtn() } }
                                    item {
                                        AppCard(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                                            Column(Modifier.padding(14.dp)) {
                                                Text("➕ Yangi guruh", fontWeight = FontWeight.Bold)
                                                Spacer(Modifier.height(6.dp))
                                                Row(verticalAlignment = Alignment.CenterVertically) {
                                                    OutlinedTextField(newName, { newName = it.take(80) }, placeholder = { Text("masalan: 9-B kimyo") }, singleLine = true, modifier = Modifier.weight(1f), shape = RoundedCornerShape(14.dp))
                                                    Spacer(Modifier.width(8.dp))
                                                    Button(enabled = newName.trim().length >= 2, onClick = {
                                                        scope.launch {
                                                            try {
                                                                val r = store.authed("POST", "/api/school/teacher/groups", JSONObject().put("action", "create").put("name", newName.trim())) as JSONObject
                                                                newName = ""
                                                                createMsg = null
                                                                openId = r.getString("id")
                                                                nonce++
                                                            } catch (e: ApiError) {
                                                                createMsg = e.message
                                                            }
                                                        }
                                                    }, shape = RoundedCornerShape(14.dp), modifier = Modifier.height(54.dp)) { Text("Yaratish") }
                                                }
                                                createMsg?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                                            }
                                        }
                                    }
                                    if (list.isEmpty()) item { EmptyBox("🗂️", "Hali guruh yo‘q", "Yuqorida guruh yarating yoki administrator sizga guruh biriktiradi.") }
                                    items(list, key = { it.id }) { gr -> GroupRow(gr) { openTab = 0; openId = gr.id } }
                                    item { Spacer(Modifier.height(20.dp)) }
                                }
                                else -> {
                                    item { uz.milliymock.core.ProTopBar("Ko‘proq", me?.let { "${it.first} · ${it.second}" }, onBack = null) { logoutBtn() } }
                                    item { Spacer(Modifier.height(12.dp)) }
                                    item {
                                        uz.milliymock.core.TileGrid(listOf(
                                            { m -> uz.milliymock.core.ActionTile("❓", "Savollar", "Rasmli savollarga javob", Color(0xFFDC2626), m, questionsOpen, vector = androidx.compose.material.icons.Icons.Rounded.QuestionAnswer) { screen = "questions" } },
                                            { m -> uz.milliymock.core.ActionTile("👤", "Yangi o‘quvchi", "Login va parol", Color(0xFF059669), m, vector = androidx.compose.material.icons.Icons.Rounded.PersonAdd) { screen = "student" } },
                                            { m -> uz.milliymock.core.ActionTile("🧑‍💼", "Assistentlar", "Ruxsat bering", Color(0xFFEA580C), m, vector = androidx.compose.material.icons.Icons.Rounded.ManageAccounts) { screen = "assistants" } },
                                            { m -> uz.milliymock.core.ActionTile("📍", "Tracker", "Kim qachon kirgan", Color(0xFF0891B2), m, vector = androidx.compose.material.icons.Icons.Rounded.TrackChanges) { screen = "tracker" } },
                                            { m -> uz.milliymock.core.ActionTile("📄", "PDF imtihon", "Chop etish yoki PDF", Color(0xFFD64545), m, vector = androidx.compose.material.icons.Icons.Rounded.PictureAsPdf) { screen = "exam" } },
                                            { m -> uz.milliymock.core.ActionTile("📚", "Darslar", "Material joylash", Color(0xFF4F46E5), m, vector = androidx.compose.material.icons.Icons.Rounded.MenuBook) { openSection(6) } },
                                            { m -> uz.milliymock.core.ActionTile("🔔", "Jadval", "Dars va eslatmalar", Color(0xFF7C3AED), m, vector = androidx.compose.material.icons.Icons.Rounded.EventNote) { openSection(12) } },
                                            { m -> uz.milliymock.core.ActionTile("⚡", "Chaqmoq", "Jonli viktorina", Color(0xFFD97706), m, vector = androidx.compose.material.icons.Icons.Rounded.Bolt) { openSection(10) } },
                                            { m -> uz.milliymock.core.ActionTile("🚪", "Chiqish", "Hisobdan chiqish", Color(0xFF6B7280), m, vector = androidx.compose.material.icons.Icons.Rounded.Logout) { confirm = true } },
                                        ))
                                    }
                                    item { Spacer(Modifier.height(20.dp)) }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun GroupRow(gr: TGroup, onClick: () -> Unit) {
    uz.milliymock.core.ProRow(gr.name, listOfNotNull(gr.subject, "${gr.students.size} o‘quvchi").joinToString(" · "), uz.milliymock.core.initials(gr.name), trailing = "${gr.students.size} 🎓", onClick = onClick)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun GroupScreen(g: TGroup, store: SessionStore, allGroups: List<TGroup>, onMembers: () -> Unit, startTab: Int = 0, onBack: () -> Unit) {
    var tab by remember { mutableIntStateOf(startTab) }
    var results by remember { mutableStateOf<List<WeeklyResult>?>(null) }
    var lessons by remember { mutableStateOf<List<Lesson>>(emptyList()) }
    var reviews by remember { mutableStateOf<List<Review>>(emptyList()) }
    var nonce by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(nonce) {
        try {
            val o = store.authed("GET", "/api/school/teacher/group?id=${g.id}") as JSONObject
            results = o.optJSONArray("results").mapObj(Parse::result)
            lessons = o.optJSONArray("lessons").mapObj(Parse::lesson)
            reviews = o.optJSONArray("reviews").mapObj(Parse::review)
            error = null
        } catch (e: ApiError) {
            error = e.message
            if (results == null) results = emptyList()
        }
    }
    Column(Modifier.fillMaxSize()) {
        uz.milliymock.core.ProTopBar(g.name, listOfNotNull(g.subject, "${g.students.size} o‘quvchi").joinToString(" · "), onBack = onBack)
        uz.milliymock.core.PillTabs(
            listOf("🙋" to "Yo‘qlama", "📝" to "Titul test", "🧾" to "AI test", "🎯" to "Mavzular", "📊" to "Natija", "📈" to "Tarix", "📚" to "Darslar", "✅" to "Tekshirish", "👥" to "O‘quvchilar ${g.students.size}", "💬" to "Xabarlar", "⚡" to "Chaqmoq", "⏰" to "Taymer", "🔔" to "Jadval"),
            tab,
            { tab = it },
        )
        if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(16.dp))
        val names = remember(g) { g.students.associate { it.id to it.name } }
        when (tab) {
            0 -> uz.milliymock.core.AttendanceTab(g.id, store)
            1 -> uz.milliymock.core.TitulTab(g.id, store, isTeacher = true, canSms = true)
            2 -> uz.milliymock.core.AiTestsTab(g.id, store, canSms = true)
            3 -> uz.milliymock.core.TopicsTab(g.id, store, canEdit = true, canSms = true)
            4 -> EnterResults(g, store) { nonce++ }
            5 -> {
                val r = results
                if (r == null) Loading() else History(r, names, store) { nonce++ }
            }
            6 -> Lessons(g, lessons, store) { nonce++ }
            7 -> ReviewScreen(g, reviews, store) { nonce++ }
            8 -> Members(g, store, allGroups, onMembers)
            9 -> MessagesTab(g, store)
            10 -> QuizBoardTab(g, store)
            11 -> TestDateTab(g, store)
            else -> ScheduleTab(g, store)
        }
    }
}

@Composable
internal fun EnterResults(g: TGroup, store: SessionStore, onSaved: () -> Unit) {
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
internal fun History(results: List<WeeklyResult>, names: Map<String, String>, store: SessionStore, onChange: () -> Unit) {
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
internal fun Lessons(g: TGroup, lessons: List<Lesson>, store: SessionStore, onChange: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var kind by remember { mutableStateOf("video") }
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var url by remember { mutableStateOf("") }
    var file by remember { mutableStateOf<Uri?>(null) }
    var sol by remember { mutableStateOf<Uri?>(null) }
    var solText by remember { mutableStateOf("") }
    val pickSol = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { sol = it }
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
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("test" to "🧾 Test", "video" to "🎬 Video", "file" to "📄 Fayl", "link" to "🔗 Havola", "text" to "📝 Matn").forEach { (k, l) ->
                            FilterChip(selected = kind == k, onClick = { kind = k; if (k == "text" || k == "link") file = null }, label = { Text(l, fontSize = 12.sp) })
                        }
                    }
                    OutlinedTextField(title, { title = it.take(140) }, label = { Text("Sarlavha") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    OutlinedTextField(body, { body = it.take(4000) }, label = { Text("Tavsif yoki vazifa (ixtiyoriy)") }, minLines = 2, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    if ((kind == "video" || kind == "link") && file == null) {
                        OutlinedTextField(url, { url = it.trim() }, label = { Text("Havola (https://…)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    }
                    if (kind == "test") {
                        OutlinedButton(onClick = { pickSol.launch("*/*") }, shape = RoundedCornerShape(12.dp)) { Text(if (sol == null) "To‘liq yechimlar fayli (PDF/rasm)" else "Yechim: ${fileInfo(ctx, sol!!).first}") }
                        OutlinedTextField(solText, { solText = it.take(8000) }, label = { Text("yoki yechimlarni matn bilan yozing") }, minLines = 3, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    }
                    if (kind == "video" || kind == "file" || kind == "test") {
                        OutlinedButton(onClick = { pick.launch(if (kind == "video") "video/*" else "*/*") }, shape = RoundedCornerShape(12.dp)) {
                            Text(if (info == null) (if (kind == "video") "yoki telefondan video tanlash" else if (kind == "test") "Testning asl nusxasi (PDF/rasm)" else "Fayl tanlash") else "${info.first} · ${fmtSize(info.second.takeIf { it >= 0 })}")
                        }
                        Text("Fayl hajmi 50 MB gacha. Katta videolarni YouTube havolasi bilan qo‘shing.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    progress?.let { LinearProgressIndicator(progress = { it }, modifier = Modifier.fillMaxWidth().clip(CircleShape)) }
                    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error) }
                    Button(
                        enabled = !busy && title.isNotBlank() && (if (kind == "test") file != null && (sol != null || solText.isNotBlank()) else kind == "text" || file != null || url.startsWith("https://")),
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                        shape = RoundedCornerShape(14.dp),
                        onClick = {
                            busy = true
                            msg = null
                            scope.launch {
                                try {
                                    val f = file
                                    val fileJson: Any = if (f != null) uploadUri(ctx, store, g.id, f) { p -> progress = p } else JSONObject.NULL
                                    val s0 = sol
                                    val solJson: Any = if (kind == "test" && s0 != null) uploadUri(ctx, store, g.id, s0) { p -> progress = p } else JSONObject.NULL
                                    store.authed(
                                        "POST",
                                        "/api/school/teacher/lessons",
                                        JSONObject().put("groupId", g.id).put("title", title.trim()).put("body", body.trim().ifBlank { null } ?: JSONObject.NULL).put("kind", kind)
                                            .put("url", if (f == null && url.isNotBlank()) url else JSONObject.NULL).put("file", fileJson)
                                            .put("solution", solJson).put("solutionText", if (kind == "test" && solText.isNotBlank()) solText.trim() else JSONObject.NULL),
                                    )
                                    msg = true to "Dars qo‘shildi ✓"
                                    title = ""; body = ""; url = ""; file = null; sol = null; solText = ""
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

/** Uploads a picked file to the group's private storage; returns {path, fileName, mime}. */
private suspend fun uploadUri(ctx: Context, store: SessionStore, groupId: String, uri: Uri, onProgress: (Float) -> Unit = {}): JSONObject {
    val (name, size, mime) = fileInfo(ctx, uri)
    if (size > 50L * 1024 * 1024) throw ApiError(413, "too_large", "\"$name\" 50 MB dan katta.")
    val up = store.authed("POST", "/api/school/teacher/upload", JSONObject().put("groupId", groupId).put("fileName", name).put("mime", mime).put("size", maxOf(1L, size))) as JSONObject
    val input = ctx.contentResolver.openInputStream(uri) ?: throw ApiError(0, "read", "Faylni o‘qib bo‘lmadi.")
    Http.putFile(up.getString("uploadUrl"), mime, size, input, onProgress)
    return JSONObject().put("path", up.getString("path")).put("fileName", name).put("mime", mime)
}

@Composable
internal fun Members(g: TGroup, store: SessionStore, allGroups: List<TGroup>, onChange: () -> Unit) {
    val scope = rememberCoroutineScope()
    var id by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    fun act(body: JSONObject, done: String) {
        busy = true
        msg = null
        scope.launch {
            try {
                store.authed("POST", "/api/school/teacher/groups", body.put("groupId", g.id))
                msg = true to done
                onChange()
            } catch (e: ApiError) {
                msg = false to (e.message ?: "Xatolik")
            } finally {
                busy = false
            }
        }
    }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item { NewStudentCard(allGroups.ifEmpty { listOf(g) }, g.id, store, onChange) }
        item {
            AppCard(Modifier.padding(horizontal = 16.dp)) {
                Column(Modifier.padding(14.dp)) {
                    Text("Mavjud o‘quvchini ID bilan qo‘shish", fontWeight = FontWeight.SemiBold)
                    Text("O‘quvchi ID raqamini kiriting (ilovadagi Profil bo‘limida yozilgan).", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(id, { id = it.uppercase().take(20) }, placeholder = { Text("MM-26-000123") }, singleLine = true, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp))
                        Spacer(Modifier.width(8.dp))
                        Button(enabled = !busy && id.trim().length >= 5, onClick = { act(JSONObject().put("action", "add").put("candidateId", id.trim()), "O‘quvchi qo‘shildi."); id = "" }, shape = RoundedCornerShape(12.dp)) { Text("Qo‘shish") }
                    }
                    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                }
            }
        }
        items(g.students, key = { it.id }) { s ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(s.name, fontWeight = FontWeight.SemiBold)
                        Text(s.candidateId, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    ContactsButton(s, store)
                    ResetPasswordButton(s, store)
                    TextButton(enabled = !busy, onClick = { act(JSONObject().put("action", "remove").put("studentId", s.id), "${s.name} chiqarildi.") }) { Text("Chiqarish") }
                }
            }
        }
        if (g.students.isEmpty()) item { EmptyBox("👥", "Hali o‘quvchi yo‘q", "ID raqam bilan o‘quvchi qo‘shing.") }
    }
}

private class QRow(val q: String) {
    var ok by mutableStateOf(true)
    var correct by mutableStateOf("")
    var note by mutableStateOf("")
    var image by mutableStateOf<Uri?>(null)
}

@Composable
internal fun ReviewScreen(g: TGroup, reviews: List<Review>, store: SessionStore, onChange: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var student by remember { mutableStateOf(g.students.firstOrNull()?.id) }
    var title by remember { mutableStateOf("Haftalik test") }
    var count by remember { mutableStateOf("10") }
    var sheets by remember { mutableStateOf<List<Uri>>(emptyList()) }
    val rows = remember { androidx.compose.runtime.mutableStateListOf<QRow>().apply { repeat(10) { add(QRow("${it + 1}")) } } }
    var busy by remember { mutableStateOf<String?>(null) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var rowPick by remember { mutableStateOf(-1) }
    val pickSheets = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { sheets = it.take(20) }
    val pickRow = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { u -> if (rowPick in rows.indices) rows[rowPick].image = u }
    val names = remember(g) { g.students.associate { it.id to it.name } }
    var del by remember { mutableStateOf<Review?>(null) }
    del?.let { r ->
        AlertDialog(onDismissRequest = { del = null }, title = { Text("O‘chirish") }, text = { Text("“${r.title}” tekshiruvi o‘chirilsinmi?") },
            confirmButton = { TextButton(onClick = { del = null; scope.launch { try { store.authed("DELETE", "/api/school/teacher/reviews?id=${r.id}") } catch (_: ApiError) {}; onChange() } }) { Text("O‘chirish") } },
            dismissButton = { TextButton(onClick = { del = null }) { Text("Bekor qilish") } })
    }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        if (g.students.isEmpty()) {
            item { EmptyBox("👥", "Guruhda o‘quvchi yo‘q", "Avval “O‘quvchilar” bo‘limida o‘quvchi qo‘shing.") }
            return@LazyColumn
        }
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("O‘quvchi javobini tekshirish", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        g.students.forEach { s -> FilterChip(selected = student == s.id, onClick = { student = s.id }, label = { Text(s.name) }) }
                    }
                    OutlinedTextField(title, { title = it.take(140) }, label = { Text("Test nomi") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(count, { v ->
                        count = v.filter { it.isDigit() }.take(3)
                        val n = (count.toIntOrNull() ?: 0).coerceIn(1, 200)
                        while (rows.size < n) rows.add(QRow("${rows.size + 1}"))
                        while (rows.size > n) rows.removeAt(rows.size - 1)
                    }, label = { Text("Savollar soni") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedButton(onClick = { pickSheets.launch("image/*") }, shape = RoundedCornerShape(12.dp)) { Text(if (sheets.isEmpty()) "📷 Javob varag‘i rasmlarini tanlash" else "📷 ${sheets.size} ta rasm tanlandi") }
                    Text("Xato savolda “To‘g‘ri” tugmasini o‘chiring va to‘g‘ri javob hamda yechim rasmini qo‘shing.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        items(rows.size) { i ->
            val r = rows[i]
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 3.dp)) {
                Column(Modifier.padding(horizontal = 14.dp, vertical = 8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("${r.q}-savol", fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        Text(if (r.ok) "To‘g‘ri" else "Xato", color = if (r.ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp)
                        Spacer(Modifier.width(8.dp))
                        Switch(checked = r.ok, onCheckedChange = { r.ok = it })
                    }
                    if (!r.ok) {
                        OutlinedTextField(r.correct, { r.correct = it.take(200) }, label = { Text("To‘g‘ri javob") }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                        OutlinedTextField(r.note, { r.note = it.take(1000) }, label = { Text("Izoh (ixtiyoriy)") }, modifier = Modifier.fillMaxWidth().padding(top = 4.dp), shape = RoundedCornerShape(12.dp))
                        OutlinedButton(onClick = { rowPick = i; pickRow.launch("image/*") }, shape = RoundedCornerShape(12.dp), modifier = Modifier.padding(top = 4.dp)) { Text(if (r.image == null) "📷 Yechim rasmi" else "📷 Rasm tanlandi ✓") }
                    }
                }
            }
        }
        item {
            Column(Modifier.padding(16.dp)) {
                msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, modifier = Modifier.padding(bottom = 8.dp)) }
                Button(enabled = busy == null && student != null && title.isNotBlank(), modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(14.dp), onClick = {
                    msg = null
                    scope.launch {
                        try {
                            busy = "Rasmlar yuklanmoqda…"
                            val sheetPaths = JSONArray()
                            for (u in sheets) sheetPaths.put(uploadUri(ctx, store, g.id, u).getString("path"))
                            val items = JSONArray()
                            for (r in rows) {
                                val img = if (!r.ok) r.image?.let { uploadUri(ctx, store, g.id, it).getString("path") } else null
                                items.put(JSONObject().put("q", r.q).put("ok", r.ok).put("correct", if (!r.ok && r.correct.isNotBlank()) r.correct.trim() else JSONObject.NULL)
                                    .put("note", r.note.trim().ifBlank { null } ?: JSONObject.NULL).put("image", img ?: JSONObject.NULL))
                            }
                            busy = "Saqlanmoqda…"
                            store.authed("POST", "/api/school/teacher/reviews", JSONObject().put("groupId", g.id).put("studentId", student).put("title", title.trim()).put("sheets", sheetPaths).put("items", items))
                            msg = true to "${names[student]} uchun saqlandi. O‘quvchi xatolari va yechimlarni ko‘radi."
                            sheets = emptyList()
                            rows.forEach { it.ok = true; it.correct = ""; it.note = ""; it.image = null }
                            onChange()
                        } catch (e: ApiError) {
                            msg = false to (e.message ?: "Xatolik")
                        } catch (e: Exception) {
                            msg = false to "Xatolik: ${e.message}"
                        } finally {
                            busy = null
                        }
                    }
                }) { Text(busy ?: "Saqlash (${rows.count { !it.ok }} ta xato)", fontWeight = FontWeight.SemiBold) }
            }
        }
        if (reviews.isNotEmpty()) item { Text("Tekshirilganlar", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp)) }
        items(reviews, key = { it.id }) { r -> ReviewCard(r, names[r.studentId] ?: "", onDelete = { del = r }) }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

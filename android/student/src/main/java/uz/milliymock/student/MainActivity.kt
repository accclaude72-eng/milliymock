package uz.milliymock.student

import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.outlined.QuestionAnswer
import androidx.compose.material.icons.filled.QuestionAnswer
import androidx.compose.material.icons.outlined.PlayCircle
import androidx.compose.material.icons.filled.PlayCircle
import androidx.compose.material.icons.outlined.Science
import androidx.compose.material.icons.filled.Science
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.filled.AccountCircle
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Email
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONObject
import uz.milliymock.core.APlus
import uz.milliymock.core.ApiError
import uz.milliymock.core.AppCard
import uz.milliymock.core.Brands
import uz.milliymock.core.CompositionLocalBrand
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.ErrorBox
import uz.milliymock.core.Good
import uz.milliymock.core.Group
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Http
import uz.milliymock.core.Lesson
import uz.milliymock.core.Loading
import uz.milliymock.core.LoginScreen
import uz.milliymock.core.MilliyTheme
import uz.milliymock.core.Parse
import uz.milliymock.core.Pill
import uz.milliymock.core.ResultCard
import uz.milliymock.core.appear
import androidx.compose.foundation.lazy.itemsIndexed
import uz.milliymock.core.Review
import uz.milliymock.core.ReviewCard
import uz.milliymock.core.Ring
import uz.milliymock.core.SectionTitle
import uz.milliymock.core.SessionStore
import uz.milliymock.core.StatsRow
import uz.milliymock.core.WeekHeading
import uz.milliymock.core.WeeklyChart
import uz.milliymock.core.WeeklyResult
import uz.milliymock.core.fmtNum
import uz.milliymock.core.fmtSize
import uz.milliymock.core.mapObj
import uz.milliymock.core.scoreColor
import uz.milliymock.core.str

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val store = SessionStore(this)
        setContent {
            uz.milliymock.core.DesignedTheme("student", Brands.Student) {
                var signedIn by remember { mutableStateOf(store.signedIn) }
                if (!signedIn) {
                    LoginScreen(
                        appName = "Student",
                        emoji = "🎓",
                        intro = "Haftalik natijalar, qo‘shimcha darslar, 3D laboratoriyalar va A+ sertifikat yo‘li — hammasi bir joyda.",
                        loginLabel = "Login, ID raqam yoki email",
                        loginHint = "masalan: dilnozak482",
                        passwordLabel = "Parol",
                        footnote = "O‘qituvchingiz yoki administrator bergan login va parol bilan kiring (saytdagi login ham ishlaydi).",
                    ) { login, password ->
                        val d = Http.call("POST", "/api/school/login", JSONObject().put("role", "student").put("login", login).put("password", password)) as JSONObject
                        store.saveSession(d.getJSONObject("session"), d.optString("name"))
                        signedIn = true
                    }
                } else {
                    uz.milliymock.core.StartupPermissions("student") { body -> store.authed("POST", "/api/school/presence", body) }
                    StudentApp(store) {
                        uz.milliymock.core.Live.stop(this@MainActivity)
                        store.clear()
                        signedIn = false
                    }
                }
            }
        }
    }
}

data class Home(val name: String, val candidateId: String, val groups: List<Group>, val results: List<WeeklyResult>, val lessons: List<Lesson>, val labs: Map<String, Boolean>, val aPlus: APlus, val storageKey: String?, val reviews: List<Review>, val tests: List<uz.milliymock.core.TestItem>, val inbox: List<uz.milliymock.core.InboxItem>, val lessonTimes: List<uz.milliymock.core.LessonItem> = emptyList(), val attendance: uz.milliymock.core.Attendance? = null, val titul: List<uz.milliymock.core.TitulResult> = emptyList(), val sheetNo: Int? = null)

private fun parseHome(o: JSONObject): Home {
    val me = o.getJSONObject("me")
    val labs = o.optJSONObject("labs")
    return Home(
        name = me.optString("name"),
        candidateId = me.optString("candidateId"),
        groups = o.optJSONArray("groups").mapObj(Parse::group),
        results = o.optJSONArray("results").mapObj(Parse::result),
        lessons = o.optJSONArray("lessons").mapObj(Parse::lesson),
        labs = listOf("chemistry", "biology", "physics").associateWith { labs?.optBoolean(it) == true },
        aPlus = Parse.aPlus(o.getJSONObject("aPlus")),
        storageKey = o.str("webStorageKey"),
        reviews = o.optJSONArray("reviews").mapObj(Parse::review),
        tests = uz.milliymock.core.parseTests(o),
        inbox = uz.milliymock.core.parseInbox(o),
        lessonTimes = uz.milliymock.core.parseLessons(o),
        attendance = uz.milliymock.core.parseAttendance(o.optJSONObject("attendance")),
        titul = uz.milliymock.core.parseTitul(o),
        sheetNo = if (o.isNull("sheetNo")) null else o.optInt("sheetNo"),
    )
}

private enum class Tab(val label: String, val icon: ImageVector) {
    Results("Natijalar", Icons.AutoMirrored.Filled.List),
    Quiz("Chaqmoq", Icons.Default.CheckCircle),
    Ask("Ustoz", Icons.Default.Email),
    Lessons("Darslar", Icons.Default.PlayArrow),
    Labs("Lab", Icons.Default.Build),
    APlusTab("A+", Icons.Default.Star),
    Profile("Profil", Icons.Default.Person),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StudentApp(store: SessionStore, onLogout: () -> Unit) {
    var home by remember { mutableStateOf<Home?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    var nonce by remember { mutableIntStateOf(0) }
    var tab by rememberSaveable { mutableStateOf(Tab.Results) }
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var cabinet by rememberSaveable { mutableStateOf(false) }
    if (cabinet) {
        uz.milliymock.core.UstozCabinetScreen("/api/school/student/kabinet", parent = false, call = { m, p, b -> store.authed(m, p, b) }) { cabinet = false }
        return
    }

    LaunchedEffect(nonce) {
        try {
            val hh = parseHome(store.authed("GET", "/api/school/student") as JSONObject)
            home = hh
            error = null
            uz.milliymock.core.Live.scheduleTests(ctx, hh.tests)
            uz.milliymock.core.Live.scheduleLessons(ctx, hh.lessonTimes)
            uz.milliymock.core.Live.deliverInbox(ctx, hh.inbox)
        } catch (e: ApiError) {
            if (e.status == 401) onLogout() else error = e.message
        } finally {
            refreshing = false
        }
    }

    androidx.activity.compose.BackHandler(enabled = tab == Tab.APlusTab) { tab = Tab.Profile }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            val shown = Tab.entries.filter { it != Tab.APlusTab }
            val ico = mapOf(Tab.Results to (androidx.compose.material.icons.Icons.Outlined.Dashboard to androidx.compose.material.icons.Icons.Filled.Dashboard), Tab.Quiz to (androidx.compose.material.icons.Icons.Outlined.Bolt to androidx.compose.material.icons.Icons.Filled.Bolt), Tab.Ask to (androidx.compose.material.icons.Icons.Outlined.QuestionAnswer to androidx.compose.material.icons.Icons.Filled.QuestionAnswer), Tab.Lessons to (androidx.compose.material.icons.Icons.Outlined.PlayCircle to androidx.compose.material.icons.Icons.Filled.PlayCircle), Tab.Labs to (androidx.compose.material.icons.Icons.Outlined.Science to androidx.compose.material.icons.Icons.Filled.Science), Tab.Profile to (androidx.compose.material.icons.Icons.Outlined.AccountCircle to androidx.compose.material.icons.Icons.Filled.AccountCircle))
            uz.milliymock.core.ProBottomBar(shown.map { uz.milliymock.core.NavTab("•", if (it == Tab.Results) "Asosiy" else it.label, vector = ico[it]?.first, selectedVector = ico[it]?.second) }, shown.indexOf(tab).coerceAtLeast(0)) { tab = shown[it] }
        },
    ) { pad ->
        Box(Modifier.padding(bottom = pad.calculateBottomPadding()).fillMaxSize()) {
            val h = home
            when {
                h == null && error != null -> ErrorBox(error!!) { nonce++ }
                h == null -> Loading()
                else -> PullToRefreshBox(isRefreshing = refreshing, onRefresh = { refreshing = true; nonce++ }) {
                    val great = (uz.milliymock.core.summarize(h.results).last ?: 0.0) >= 85.0
                    when (tab) {
                        Tab.Results -> ResultsTab(h, store, { nonce++ }, { cabinet = true }) { tab = Tab.APlusTab }
                        Tab.Quiz -> QuizTab(store)
                        Tab.Ask -> AskTab(h.groups, store)
                        Tab.Lessons -> LessonsTab(h, store)
                        Tab.Labs -> LabsTab(h, store) { nonce++ }
                        Tab.APlusTab -> APlusTabView(h)
                        Tab.Profile -> ProfileTab(h, onLogout) { tab = Tab.APlusTab }
                    }
                    if (great && tab == Tab.Results) uz.milliymock.core.Confetti()
                }
            }
        }
    }
}

private fun LazyListScope.header(h: Home, eyebrow: String, title: String, subtitle: String? = null) {
    item { uz.milliymock.core.ProTopBar(title, listOfNotNull(eyebrow, subtitle).joinToString(" · "), onBack = null) }
    item { Spacer(Modifier.height(14.dp)) }
}

/** Results home: greeting header with the student's key numbers. */
private fun LazyListScope.homeHeader(h: Home) {
    item {
        val s = uz.milliymock.core.summarize(h.results)
        val pct = { v: Double? -> v?.let { "${Math.round(it)}%" } ?: "—" }
        uz.milliymock.core.ProHeader(h.name, listOf("ID ${h.candidateId}", h.groups.joinToString { it.name }).filter { it.isNotBlank() }.joinToString(" · "),
            listOfNotNull(
                uz.milliymock.core.ProStat("O‘rtacha", pct(s.average), "📊"),
                uz.milliymock.core.ProStat("Testlar", "${s.tests}", "🧾"),
                uz.milliymock.core.ProStat("Darslar", "${h.lessons.size}", "🎬"),
                uz.milliymock.core.ProStat("Guruh", "${h.groups.size}", "👥"),
            ))
    }
    item { Spacer(Modifier.height(14.dp)) }
}

@Composable
private fun ResultsTab(h: Home, store: SessionStore? = null, onReload: () -> Unit = {}, onCabinet: () -> Unit = {}, onAPlus: () -> Unit = {}) {
    LazyColumn(Modifier.fillMaxSize()) {
        homeHeader(h)
        // Bento dashboard: one purpose per card, real data only.
        if (store != null && h.groups.isNotEmpty()) item { uz.milliymock.core.BentoWide { m -> CheckInBento(store, m, onReload) } }
        item { uz.milliymock.core.BentoWide { m -> uz.milliymock.core.NextLessonBento(h.lessonTimes, m) } }
        item { uz.milliymock.core.BentoPair({ m -> uz.milliymock.core.LastResultBento(h.results, m) }, { m -> uz.milliymock.core.AttendanceBento(h.attendance, m) }) }
        item { uz.milliymock.core.BentoPair({ m -> uz.milliymock.core.NextTestBento(h.tests, m) }, { m -> uz.milliymock.core.APlusBento(h.aPlus.progress, h.aPlus.earned, if (h.aPlus.earned) "Sertifikat olindi" else "Sertifikat sari", m, onAPlus) }) }
        item { uz.milliymock.core.BentoWide { m -> uz.milliymock.core.AnnouncementsBento(h.inbox, m) } }
        item {
            uz.milliymock.core.BentoWide { m ->
                uz.milliymock.core.BentoCard(m, eyebrow = "Ustoz kabineti", accent = uz.milliymock.core.BA.Teal, onClick = onCabinet) {
                    Text("Natijalar va o‘rningiz, xato savollar yechimi bilan, davomat, to‘lov va ustoz bilan suhbat", fontSize = 14.sp)
                }
            }
        }
        item { Box(Modifier.padding(top = 4.dp)) { uz.milliymock.core.LevelCard(h.results, h.name) } }
        if (h.titul.isNotEmpty() || h.sheetNo != null) {
            item { uz.milliymock.core.ProSection("Titul testlar") }
            item { uz.milliymock.core.TitulResults(h.titul, h.sheetNo, forParent = false) }
        }
        if (h.groups.isEmpty()) {
            item { EmptyBox("👥", "Hali guruhga biriktirilmagansiz", "O‘qituvchingiz sizni guruhga qo‘shgach, natijalar shu yerda chiqadi. ID: ${h.candidateId}") }
            return@LazyColumn
        }
        if (h.reviews.isNotEmpty()) {
            item { uz.milliymock.core.ProSection("Tekshirilgan javoblarim") }
            items(h.reviews, key = { "r" + it.id }) { ReviewCard(it) }
            item { Spacer(Modifier.height(8.dp)) }
        }
        item { uz.milliymock.core.ProSection("Haftalik dinamika") }
        item { WeeklyChart(h.results) }
        if (h.results.isEmpty()) item { EmptyBox("📝", "Hali natija yo‘q", "O‘qituvchi haftalik test natijasini kiritgach, shu yerda ko‘rasiz.") }
        h.results.groupBy { it.weekStart }.toSortedMap(compareByDescending { it }).forEach { (w, xs) ->
            item(key = "w$w") { WeekHeading(w) }
            itemsIndexed(xs, key = { _, it -> it.id }) { i, r ->
                Box(Modifier.appear(i)) { ResultCard(r) }
                Spacer(Modifier.height(8.dp))
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

private val KIND = mapOf("test" to "🧾", "video" to "🎬", "file" to "📄", "link" to "🔗", "text" to "📝")

@Composable
private fun LessonsTab(h: Home, store: SessionStore) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var msg by remember { mutableStateOf<String?>(null) }
    LazyColumn(Modifier.fillMaxSize()) {
        header(h, "Qo‘shimcha darslar", "Videolar va fayllar", "O‘qituvchingiz yuklagan materiallar")
        if (msg != null) item { Text(msg!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp)) }
        if (h.lessons.isEmpty()) item { EmptyBox("📚", "Hali dars yo‘q", "O‘qituvchi video yoki fayl yuklasa, shu yerda paydo bo‘ladi.") }
        items(h.lessons, key = { it.id }) { l ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.1f)), contentAlignment = Alignment.Center) { Text(KIND[l.kind] ?: "📄", fontSize = 22.sp) }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(l.title, fontWeight = FontWeight.SemiBold)
                            Text(listOfNotNull(l.groupName, l.createdAt.take(10), l.size?.let(::fmtSize)).joinToString(" · "), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    if (l.body != null) {
                        Spacer(Modifier.height(10.dp))
                        Text(l.body.orEmpty(), fontSize = 14.sp)
                    }
                    fun open(part: String) {
                        msg = null
                        scope.launch {
                            try {
                                val url = if (part == "file" && !l.hasFile && l.url != null) l.url else (store.authed("GET", "/api/school/lesson-url?id=${l.id}&part=$part") as JSONObject).getString("url")
                                ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                            } catch (e: ApiError) {
                                msg = e.message
                            } catch (e: Exception) {
                                msg = "Ochib bo‘lmadi: ${e.message}"
                            }
                        }
                    }
                    if (l.hasSolution) {
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(onClick = { open("solution") }, shape = RoundedCornerShape(12.dp)) { Text("To‘liq yechimlar") }
                    }
                    if (l.solutionText != null) {
                        Spacer(Modifier.height(8.dp))
                        var show by remember { mutableStateOf(false) }
                        Text(if (show) "Yechimlarni yashirish ▲" else "Yechimlarni ko‘rish ▼", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold, modifier = Modifier.clickable { show = !show })
                        if (show) Text(l.solutionText.orEmpty(), fontSize = 14.sp, modifier = Modifier.padding(top = 6.dp))
                    }
                    if (l.hasFile || l.url != null) {
                        Spacer(Modifier.height(12.dp))
                        Button(onClick = {
                            msg = null
                            scope.launch {
                                try {
                                    val url = if (!l.hasFile && l.url != null) l.url else (store.authed("GET", "/api/school/lesson-url?id=${l.id}") as JSONObject).getString("url")
                                    ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                } catch (e: ApiError) {
                                    msg = e.message
                                } catch (e: Exception) {
                                    msg = "Ochib bo‘lmadi: ${e.message}"
                                }
                            }
                        }, shape = RoundedCornerShape(12.dp)) { Text(if (l.kind == "test") "Testni ochish" else if (l.kind == "video") "▶  Videoni ko‘rish" else if (l.hasFile) "Faylni ochish" else "Havolani ochish") }
                    }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

private data class LabCard(val key: String?, val title: String, val emoji: String, val text: String, val path: String, val colors: List<Color>)

private val LABS = listOf(
    LabCard("chemistry", "Kimyo laboratoriyasi", "⚗️", "Tenglama yozing — reaksiya 3D da jonlanadi", "/lab/kimyo", listOf(Color(0xFF0B7A8C), Color(0xFF39D0C3))),
    LabCard("biology", "Biologiya laboratoriyasi", "🧬", "Hujayra, DNK, mikroskop va anatomiya", "/lab/biologiya", listOf(Color(0xFF1D7A4B), Color(0xFF8BD17C))),
    LabCard("physics", "Fizika laboratoriyasi", "🧲", "Mexanika, elektr, optika va to‘lqinlar", "/lab/fizika", listOf(Color(0xFF3B5BDB), Color(0xFF8FA8FF))),
    LabCard(null, "Molecular Studio", "🔬", "PubChem va PDB molekulalari 3D da", "/lab/molekula", listOf(Color(0xFF7B2CBF), Color(0xFFC77DFF))),
)

@Composable
private fun LabsTab(h: Home, store: SessionStore, onUnlocked: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var code by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    val anyLocked = h.labs.values.any { !it }
    LazyColumn(Modifier.fillMaxSize()) {
        item { uz.milliymock.core.ProTopBar("3D laboratoriyalar", "Virtual fan · telefoningizda haqiqiy tajribalar", onBack = null) { uz.milliymock.core.AtomBadge(Modifier.size(48.dp)) } }
        item { Spacer(Modifier.height(14.dp)) }
        items(LABS) { lab ->
            val open = lab.key == null || h.labs[lab.key] == true
            Box(
                Modifier.padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Brush.linearGradient(if (open) lab.colors else listOf(Color(0xFF6B6F76), Color(0xFFA3A7AD))))
                    .clickable {
                        if (open) ctx.startActivity(Intent(ctx, LabActivity::class.java).putExtra("path", lab.path).putExtra("key", h.storageKey))
                        else msg = false to "Bu laboratoriya yopiq. Pastda maxfiy kodni kiriting."
                    }
                    .padding(20.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(lab.emoji, fontSize = 40.sp)
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        Text(lab.title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text(lab.text, color = Color.White.copy(alpha = 0.88f), fontSize = 13.sp)
                    }
                    if (!open) Icon(Icons.Default.Lock, "Yopiq", tint = Color.White)
                }
            }
        }
        if (anyLocked) item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Text("Maxfiy kodingiz bormi?", fontWeight = FontWeight.SemiBold)
                    Text("Kodni o‘qituvchingiz yoki administrator beradi. To‘g‘ri kod barcha laboratoriyalarni ochadi.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(code, { code = it }, singleLine = true, placeholder = { Text("Kod") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp))
                    Spacer(Modifier.height(10.dp))
                    Button(enabled = !busy && code.isNotBlank(), onClick = {
                        busy = true
                        msg = null
                        scope.launch {
                            try {
                                store.authed("POST", "/api/me/lab-unlock", JSONObject().put("code", code))
                                msg = true to "Laboratoriyalar ochildi! 🎉"
                                code = ""
                                onUnlocked()
                            } catch (e: ApiError) {
                                msg = false to (e.message ?: "Xatolik")
                            } finally {
                                busy = false
                            }
                        }
                    }, shape = RoundedCornerShape(12.dp)) { Text(if (busy) "Tekshirilmoqda…" else "Ochish") }
                }
            }
        }
        msg?.let { (ok, t) -> item { Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) } }
        item { Text("Laboratoriyalar internet orqali ishlaydi. Eng yaxshi natija uchun telefonni yotqizib ushlang.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(20.dp)) }
    }
}

@Composable
private fun APlusTabView(h: Home) {
    val a = h.aPlus
    val b = CompositionLocalBrand.brand
    LazyColumn(Modifier.fillMaxSize()) {
        item {
            uz.milliymock.core.ProTopBar(if (a.earned) "A+ olindi! 🎉" else "A+ sertifikat yo‘li", a.hint, onBack = null) {
                Ring(a.progress, if (a.earned) "A+" else "${Math.round(a.progress * 100)}%", Modifier.padding(start = 8.dp))
            }
        }
        item { Spacer(Modifier.height(10.dp)) }
        items(a.steps.size) { i ->
            val s = a.steps[i]
            Row(Modifier.padding(horizontal = 20.dp, vertical = 8.dp), verticalAlignment = Alignment.Top) {
                Box(Modifier.size(34.dp).clip(CircleShape).background(if (s.done) Good else MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
                    Text(if (s.done) "✓" else "${i + 1}", color = if (s.done) Color.White else MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(s.title, fontWeight = FontWeight.SemiBold)
                    Text(s.detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (!s.done) {
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(progress = { s.progress }, modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape), color = b.primary, drawStopIndicator = {})
                    }
                }
            }
        }
        item { SectionTitle("Fanlar bo‘yicha", Modifier.padding(top = 10.dp)) }
        if (a.subjects.isEmpty()) item { EmptyBox("🧪", "Hali mock natijasi yo‘q", "Saytda to‘liq mock imtihon topshiring — natija shu yerda hisoblanadi.") }
        items(a.subjects) { s ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(s.title, fontWeight = FontWeight.SemiBold)
                            Text("${s.mocks} ta mock · oxirgisi ${fmtNum(s.last)}%", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Pill(s.stage, scoreColor(s.best))
                    }
                    Spacer(Modifier.height(10.dp))
                    LinearProgressIndicator(progress = { (s.best / 100).toFloat() }, modifier = Modifier.fillMaxWidth().height(8.dp).clip(CircleShape), color = scoreColor(s.best), drawStopIndicator = {})
                    Spacer(Modifier.height(6.dp))
                    Text(if (s.pointsToAPlus == 0) "A+ darajasiga yetdingiz!" else "Eng yaxshi: ${fmtNum(s.best)}% — A+ uchun yana ${s.pointsToAPlus} ball", fontSize = 13.sp)
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

@Composable
private fun ProfileTab(h: Home, onLogout: () -> Unit, onAPlus: () -> Unit) {
    val ctx = LocalContext.current
    LazyColumn(Modifier.fillMaxSize()) {
        header(h, "Profil", h.name, "ID: ${h.candidateId}")
        item {
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).clickable { onAPlus() }) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("⭐", fontSize = 26.sp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("A+ sertifikat yo‘li", fontWeight = FontWeight.SemiBold)
                        Text("${(h.aPlus.progress * 100).toInt()}% bosib o‘tildi", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Icon(Icons.Default.Star, null, tint = MaterialTheme.colorScheme.primary)
                }
            }
        }
        item { SectionTitle("Guruhlarim") }
        if (h.groups.isEmpty()) item { Text("Hali guruh yo‘q.", modifier = Modifier.padding(horizontal = 20.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) }
        items(h.groups) { g ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Column(Modifier.padding(14.dp)) {
                    Text(g.name, fontWeight = FontWeight.SemiBold)
                    Text(listOfNotNull(g.subject, g.teacher?.let { "O‘qituvchi: $it" }).joinToString(" · "), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        item {
            var loc by remember { mutableStateOf(uz.milliymock.core.Live.locationConsent(ctx) == true && uz.milliymock.core.Live.hasLocationPermission(ctx)) }
            val perm = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions()) { r ->
                loc = r.values.any { it }
                uz.milliymock.core.Live.setLocationConsent(ctx, loc)
            }
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("📍 Joylashuvni ulashish", fontWeight = FontWeight.SemiBold)
                        Text("Ilovani ochganingizda joylashuvingiz o‘qituvchi va administratorga ko‘rinadi. O‘chirsangiz, saqlangan joylashuv ham o‘chiriladi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    androidx.compose.material3.Switch(checked = loc, onCheckedChange = { v ->
                        if (v && !uz.milliymock.core.Live.hasLocationPermission(ctx)) perm.launch(arrayOf(android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION))
                        else { loc = v; uz.milliymock.core.Live.setLocationConsent(ctx, v) }
                    })
                }
            }
        }
        item {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedButton(onClick = { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${Http.BASE}/imtihonlar"))) }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp)) { Text("Mock imtihonlar (sayt)") }
                OutlinedButton(onClick = { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${Http.BASE}/kabinet"))) }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp)) { Text("Shaxsiy kabinet (sayt)") }
                Button(onClick = onLogout, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp)) {
                    Icon(Icons.AutoMirrored.Filled.ExitToApp, null)
                    Spacer(Modifier.width(8.dp))
                    Text("Chiqish")
                }
                Text("Ota-onangiz “BA Ota-Ona” ilovasida sizning login va parolingiz bilan faqat haftalik natijalaringizni ko‘ra oladi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

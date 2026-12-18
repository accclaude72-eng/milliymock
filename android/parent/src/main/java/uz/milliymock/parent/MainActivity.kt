package uz.milliymock.parent

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.AppCard
import uz.milliymock.core.Brands
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.ErrorBox
import uz.milliymock.core.Group
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Http
import uz.milliymock.core.Loading
import uz.milliymock.core.LoginScreen
import uz.milliymock.core.MilliyTheme
import uz.milliymock.core.MockScore
import uz.milliymock.core.Parse
import uz.milliymock.core.ResultCard
import uz.milliymock.core.SectionTitle
import uz.milliymock.core.SessionStore
import uz.milliymock.core.StatsRow
import uz.milliymock.core.WeekHeading
import uz.milliymock.core.WeeklyChart
import uz.milliymock.core.WeeklyResult
import uz.milliymock.core.fmtNum
import uz.milliymock.core.mapObj
import uz.milliymock.core.scoreColor
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/*
 * Parent app. Signs in with the child's login + password but stores only the read-only
 * parent token the server returns — it never holds the child's session, so it cannot be
 * used to act as the student. Lessons are not shown here (students only).
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val store = SessionStore(this)
        setContent {
            uz.milliymock.core.DesignedTheme("parent", Brands.Parent) {
                var token by remember { mutableStateOf(store.parentToken) }
                val t = token
                if (t == null) {
                    LoginScreen(
                        appName = "Ota-Ona",
                        emoji = "👨‍👩‍👧",
                        intro = "Farzandingizning haftalik test natijalari, o‘sish grafigi va o‘qituvchi izohlari.",
                        loginLabel = "Farzandingiz ID raqami yoki emaili",
                        loginHint = "MM-26-000123",
                        passwordLabel = "Farzandingiz paroli",
                        footnote = "Siz faqat natijalarni ko‘rasiz. Farzandingiz hisobiga o‘zgartirish kiritib bo‘lmaydi.",
                    ) { login, password ->
                        val d = Http.call("POST", "/api/school/login", JSONObject().put("role", "parent").put("login", login).put("password", password)) as JSONObject
                        store.saveParent(d.getString("parentToken"), d.optString("name"))
                        token = d.getString("parentToken")
                    }
                } else {
                    ParentHome(t) {
                        uz.milliymock.core.Live.stop(this@MainActivity)
                        store.clear()
                        token = null
                    }
                }
            }
        }
    }
}

private data class Data(val name: String, val candidateId: String, val groups: List<Group>, val results: List<WeeklyResult>, val mocks: List<MockScore>, val tests: List<uz.milliymock.core.TestItem>, val inbox: List<uz.milliymock.core.InboxItem>, val lessons: List<uz.milliymock.core.LessonItem> = emptyList(), val attendance: uz.milliymock.core.Attendance? = null, val titul: List<uz.milliymock.core.TitulResult> = emptyList())

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ParentHome(token: String, onLogout: () -> Unit) {
    var data by remember { mutableStateOf<Data?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    var nonce by remember { mutableIntStateOf(0) }
    var confirm by remember { mutableStateOf(false) }
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var cabinet by remember { mutableStateOf(false) }
    if (cabinet) {
        uz.milliymock.core.UstozCabinetScreen("/api/school/parent/kabinet", parent = true, call = { m, p, b -> Http.call(m, p, b, bearer = token) }) { cabinet = false }
        return
    }
    uz.milliymock.core.StartupPermissions("parent") { body -> Http.call("POST", "/api/school/presence", body, bearer = token) }

    LaunchedEffect(nonce) {
        try {
            val o = Http.call("GET", "/api/school/parent", bearer = token) as JSONObject
            val c = o.getJSONObject("child")
            data = Data(c.optString("name"), c.optString("candidateId"), o.optJSONArray("groups").mapObj(Parse::group), o.optJSONArray("results").mapObj(Parse::result), o.optJSONArray("mocks").mapObj(Parse::mock), uz.milliymock.core.parseTests(o), uz.milliymock.core.parseInbox(o), uz.milliymock.core.parseLessons(o), uz.milliymock.core.parseAttendance(o.optJSONObject("attendance")), uz.milliymock.core.parseTitul(o))
            error = null
            uz.milliymock.core.Live.scheduleTests(ctx, data!!.tests)
            uz.milliymock.core.Live.scheduleLessons(ctx, data!!.lessons)
            uz.milliymock.core.Live.deliverInbox(ctx, data!!.inbox)
        } catch (e: ApiError) {
            if (e.status == 401) onLogout() else error = e.message
        } finally {
            refreshing = false
        }
    }

    if (confirm) {
        AlertDialog(
            onDismissRequest = { confirm = false },
            title = { Text("Chiqish") },
            text = { Text("Ilovadan chiqasizmi? Qayta kirish uchun farzandingiz login va paroli kerak bo‘ladi.") },
            confirmButton = { TextButton(onClick = onLogout) { Text("Chiqish") } },
            dismissButton = { TextButton(onClick = { confirm = false }) { Text("Bekor qilish") } },
        )
    }

    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        val d = data
        when {
            d == null && error != null -> ErrorBox(error!!) { nonce++ }
            d == null -> Loading()
            else -> PullToRefreshBox(isRefreshing = refreshing, onRefresh = { refreshing = true; nonce++ }) {
                LazyColumn(Modifier.fillMaxSize()) {
                    item {
                        val sm = uz.milliymock.core.summarize(d.results)
                        val pct = { v: Double? -> v?.let { "${Math.round(it)}%" } ?: "—" }
                        uz.milliymock.core.ProHeader(d.name, listOf("Farzandingiz · ID ${d.candidateId}", d.groups.joinToString { g -> g.name + (g.teacher?.let { " · $it" } ?: "") }).filter { it.isNotBlank() }.joinToString(" · "),
                            listOf(
                                uz.milliymock.core.ProStat("O‘rtacha", pct(sm.average), "📊"),
                                uz.milliymock.core.ProStat("Oxirgi", pct(sm.last), "🎯"),
                                uz.milliymock.core.ProStat("Testlar", "${sm.tests}", "🧾"),
                                uz.milliymock.core.ProStat("Davomat", d.attendance?.rate?.let { "$it%" } ?: "—", "🙋"),
                            )) {
                            IconButton(onClick = { confirm = true }) { Icon(Icons.AutoMirrored.Filled.ExitToApp, "Chiqish", tint = Color.White) }
                        }
                    }
                    item { Spacer(Modifier.height(14.dp)) }
                    item {
                        uz.milliymock.core.BentoWide { m ->
                            uz.milliymock.core.BentoCard(m, eyebrow = "Ustoz kabineti", accent = uz.milliymock.core.BA.Teal, onClick = { cabinet = true }) {
                                Text("Farzandingiz natijalari va o‘rni, davomati, to‘lovlari, e’lonlar va ustozga yozish", fontSize = 14.sp)
                            }
                        }
                    }
                    items(d.tests, key = { "t" + it.id }) { uz.milliymock.core.CountdownCard(it) }
                    d.attendance?.let { a -> item { uz.milliymock.core.AttendanceCard(a, "Darsga qatnashish") } }
                    if (d.titul.isNotEmpty()) {
                        item { uz.milliymock.core.SectionTitle("📝 Test natijalari") }
                        item { uz.milliymock.core.TitulResults(d.titul, null, forParent = true) }
                    }
                    item { uz.milliymock.core.LessonsCard(d.lessons) }
                    if (d.inbox.isNotEmpty()) {
                        item { SectionTitle("🔔 Xabarlar") }
                        items(d.inbox.take(5), key = { "n" + it.id }) { uz.milliymock.core.InboxCard(it) }
                    }
                    item { StatsRow(d.results) }
                    item { Spacer(Modifier.height(12.dp)) }
                    item { WeeklyChart(d.results) }
                    item { SectionTitle("Haftalik testlar", Modifier.padding(top = 8.dp)) }
                    if (d.results.isEmpty()) item { EmptyBox("📝", "Hali natija yo‘q", "O‘qituvchi haftalik test natijasini kiritgach, shu yerda ko‘rasiz.") }
                    d.results.groupBy { it.weekStart }.toSortedMap(compareByDescending { it }).forEach { (w, xs) ->
                        item(key = "w$w") { WeekHeading(w) }
                        items(xs, key = { it.id }) { r ->
                            ResultCard(r)
                            Spacer(Modifier.height(8.dp))
                        }
                    }
                    if (d.mocks.isNotEmpty()) {
                        item { SectionTitle("Mock imtihonlar", Modifier.padding(top = 12.dp)) }
                        items(d.mocks) { m ->
                            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(m.title, fontWeight = FontWeight.SemiBold)
                                        Text(SimpleDateFormat("d MMM yyyy", Locale.forLanguageTag("uz")).format(Date(m.at)), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Text("${fmtNum(m.percent)}%", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = scoreColor(m.percent))
                                }
                            }
                        }
                    }
                    item { Spacer(Modifier.height(28.dp)) }
                }
            }
        }
    }
}

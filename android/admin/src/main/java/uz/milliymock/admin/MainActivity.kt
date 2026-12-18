package uz.milliymock.admin

import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material.icons.outlined.Insights
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.outlined.CoPresent
import androidx.compose.material.icons.filled.CoPresent
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.filled.Map
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.AppCard
import uz.milliymock.core.Brands
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.ErrorBox
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Http
import uz.milliymock.core.Loading
import uz.milliymock.core.LoginScreen
import uz.milliymock.core.MilliyTheme
import uz.milliymock.core.Pill
import uz.milliymock.core.StatTile
import uz.milliymock.core.mapObj
import uz.milliymock.core.str

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val prefs = getSharedPreferences("mm_admin", Context.MODE_PRIVATE)
        setContent {
            uz.milliymock.core.DesignedTheme("admin", Brands.Admin) {
                var token by remember { mutableStateOf(prefs.getString("token", null)?.takeIf { prefs.getLong("exp", 0) > System.currentTimeMillis() }) }
                val t = token
                if (t == null) {
                    LoginScreen(
                        appName = "Admin",
                        emoji = "🛡️",
                        intro = "Saytdagi to‘liq admin panel (materiallar, natijalar, foydalanuvchilar, to‘lovlar, dizayn, AI agent…) hamda ilova faolligi (tracker) va joylashuvlar.",
                        loginLabel = "Login",
                        loginHint = "admin",
                        passwordLabel = "Admin kodi",
                        footnote = "Saytdagi admin panel kodi bilan kiring. Kod faqat serverda tekshiriladi.",
                    ) { _, code ->
                        val d = Http.call("POST", "/api/school/admin/login", JSONObject().put("code", code)) as JSONObject
                        prefs.edit().putString("token", d.getString("token")).putLong("exp", d.optLong("expiresAt")).apply()
                        putAdminCookie(d.getString("token"), d.optLong("expiresAt"))
                        token = d.getString("token")
                    }
                } else {
                    AdminApp(t, prefs.getLong("exp", 0)) {
                        clearAdminCookie()
                        prefs.edit().clear().apply()
                        token = null
                    }
                }
            }
        }
    }
}

data class AppUse(val app: String, val lastSeen: Long, val opens: Int, val platform: String?)
data class Loc(val lat: Double, val lng: Double, val at: Long)
data class Student(val id: String, val name: String, val candidateId: String, val email: String, val phone: String?, val region: String?, val grade: String?, val status: String, val groups: List<String>, val apps: List<AppUse>, val loc: Loc?)
data class Teacher(val id: String, val name: String, val login: String, val subject: String?, val active: Boolean, val groups: List<String>, val apps: List<AppUse>)
data class Grp(val name: String, val subject: String?, val teacher: String?, val byTeacher: Boolean, val students: Int)
data class Data(val students: List<Student>, val teachers: List<Teacher>, val groups: List<Grp>)

private fun iso(s: String?) = runCatching { java.time.Instant.parse(s).toEpochMilli() }.getOrDefault(0L)
private fun strs(a: JSONArray?) = if (a == null) emptyList() else (0 until a.length()).map { a.getString(it) }
private fun apps(a: JSONArray?) = a.mapObj { AppUse(it.optString("app"), iso(it.optString("lastSeenAt")), it.optInt("opens"), it.str("platform")) }

private fun parse(o: JSONObject) = Data(
    students = o.optJSONArray("students").mapObj {
        val l = it.optJSONObject("location")
        Student(it.getString("id"), it.optString("name"), it.optString("candidateId"), it.optString("email"), it.str("phone"), it.str("region"), it.str("grade"), it.optString("status"), strs(it.optJSONArray("groups")), apps(it.optJSONArray("apps")), l?.let { x -> Loc(x.getDouble("lat"), x.getDouble("lng"), iso(x.optString("at"))) })
    },
    teachers = o.optJSONArray("teachers").mapObj { Teacher(it.getString("id"), it.optString("name"), it.optString("login"), it.str("subject"), it.optBoolean("active", true), strs(it.optJSONArray("groups")), apps(it.optJSONArray("apps"))) },
    groups = o.optJSONArray("groups").mapObj { Grp(it.optString("name"), it.str("subject"), it.str("teacher"), it.optBoolean("createdByTeacher"), it.optInt("students")) },
)

fun ago(ms: Long?): String {
    if (ms == null || ms == 0L) return "ilovani ochmagan"
    val m = (System.currentTimeMillis() - ms) / 60_000
    return when {
        m < 2 -> "hozir onlayn"
        m < 60 -> "$m daq. oldin"
        m < 1440 -> "${m / 60} soat oldin"
        else -> "${m / 1440} kun oldin"
    }
}

private val APP = mapOf("student" to "🎓 Student", "parent" to "👨‍👩‍👧 Ota-ona", "teacher" to "📘 Teacher")

private enum class Tab(val label: String, val icon: ImageVector) {
    Panel("Panel", Icons.Default.Settings),
    Titul("Titul", Icons.Default.Edit),
    Tracker("Tracker", Icons.Default.Star),
    Students("O‘quvchilar", Icons.Default.Person),
    Teachers("O‘qituvchilar", Icons.AutoMirrored.Filled.List),
    Map("Joylashuv", Icons.Default.LocationOn),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AdminApp(token: String, exp: Long, onLogout: () -> Unit) {
    var data by remember { mutableStateOf<Data?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    var nonce by remember { mutableIntStateOf(0) }
    var tab by rememberSaveable { mutableStateOf(Tab.Panel) }
    val web = remember { mutableStateOf<android.webkit.WebView?>(null) }
    androidx.compose.runtime.DisposableEffect(Unit) { onDispose { web.value?.destroy() } }
    var open by remember { mutableStateOf<Student?>(null) }
    LaunchedEffect(nonce) {
        try {
            data = parse(Http.call("GET", "/api/school/admin/overview", bearer = token) as JSONObject)
            error = null
        } catch (e: ApiError) {
            if (e.status == 401) onLogout() else error = e.message
        } finally {
            refreshing = false
        }
    }
    open?.let { s ->
        BackHandler { open = null }
        StudentProfile(s) { open = null }
        return
    }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            val ico = mapOf(Tab.Panel to (androidx.compose.material.icons.Icons.Outlined.AdminPanelSettings to androidx.compose.material.icons.Icons.Filled.AdminPanelSettings), Tab.Titul to (androidx.compose.material.icons.Icons.Outlined.DocumentScanner to androidx.compose.material.icons.Icons.Filled.DocumentScanner), Tab.Tracker to (androidx.compose.material.icons.Icons.Outlined.Insights to androidx.compose.material.icons.Icons.Filled.Insights), Tab.Students to (androidx.compose.material.icons.Icons.Outlined.School to androidx.compose.material.icons.Icons.Filled.School), Tab.Teachers to (androidx.compose.material.icons.Icons.Outlined.CoPresent to androidx.compose.material.icons.Icons.Filled.CoPresent), Tab.Map to (androidx.compose.material.icons.Icons.Outlined.Map to androidx.compose.material.icons.Icons.Filled.Map))
            uz.milliymock.core.ProBottomBar(Tab.entries.map { uz.milliymock.core.NavTab("•", if (it == Tab.Students) "O‘quvchi" else if (it == Tab.Teachers) "Ustoz" else it.label, vector = ico[it]?.first, selectedVector = ico[it]?.second) }, tab.ordinal) { tab = Tab.entries[it] }
        },
    ) { pad ->
        Box(Modifier.padding(bottom = pad.calculateBottomPadding()).fillMaxSize()) {
            val d = data
            when {
                tab == Tab.Panel || tab == Tab.Titul -> WebPanel(token, exp, web, onLogout, if (tab == Tab.Titul) "/admin/titul" else "/admin")
                d == null && error != null -> ErrorBox(error!!) { nonce++ }
                d == null -> Loading()
                else -> PullToRefreshBox(isRefreshing = refreshing, onRefresh = { refreshing = true; nonce++ }) {
                    when (tab) {
                        Tab.Tracker -> TrackerTab(d, onLogout) { open = it }
                        Tab.Students -> StudentsTab(d) { open = it }
                        Tab.Teachers -> TeachersTab(d)
                        Tab.Map -> MapTab(d) { open = it }
                        Tab.Panel, Tab.Titul -> Unit
                    }
                }
            }
        }
    }
}

@Composable
private fun StudentRow(s: Student, onOpen: (Student) -> Unit) {
    val last = s.apps.maxOfOrNull { it.lastSeen }
    val online = last != null && System.currentTimeMillis() - last < 15 * 60_000
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).clickable { onOpen(s) }) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(if (online) "🟢" else if (last != null) "⚪" else "⚫")
            Spacer(Modifier.padding(4.dp))
            Column(Modifier.weight(1f)) {
                Text(s.name, fontWeight = FontWeight.SemiBold)
                Text("${s.candidateId} · ${ago(last)}${if (s.groups.isNotEmpty()) " · ${s.groups.joinToString()}" else ""}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            }
            if (s.loc != null) Text("📍")
        }
    }
}

@Composable
private fun TrackerTab(d: Data, onLogout: () -> Unit, onOpen: (Student) -> Unit) {
    val day = System.currentTimeMillis() - 86_400_000
    val active = d.students.filter { s -> s.apps.any { it.lastSeen > day } }
    LazyColumn(Modifier.fillMaxSize()) {
        item {
            uz.milliymock.core.ProHeader("Admin", "Best Academy · CEO nazorati",
                listOf(
                    uz.milliymock.core.ProStat("O‘quvchi", "${d.students.size}", "🎓"),
                    uz.milliymock.core.ProStat("Faol 24s", "${active.size}", "🟢"),
                    uz.milliymock.core.ProStat("O‘qituvchi", "${d.teachers.size}", "📘"),
                    uz.milliymock.core.ProStat("Guruh", "${d.groups.size}", "👥"),
                )) {
                IconButton(onClick = onLogout) { Icon(Icons.AutoMirrored.Filled.ExitToApp, "Chiqish", tint = Color.White) }
            }
        }
        item {
            Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatTile("O‘quvchi", d.students.size.toString(), Modifier.weight(1f))
                StatTile("Bugun faol", active.size.toString(), Modifier.weight(1f))
                StatTile("O‘qituvchi", d.teachers.size.toString(), Modifier.weight(1f))
            }
        }
        item {
            Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatTile("Guruh", d.groups.size.toString(), Modifier.weight(1f))
                StatTile("Joylashuv ruxsati", d.students.count { it.loc != null }.toString(), Modifier.weight(1f))
                StatTile("Ilova o‘rnatgan", d.students.count { it.apps.isNotEmpty() }.toString(), Modifier.weight(1f))
            }
        }
        item { Text("Oxirgi faollik", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 20.dp, top = 18.dp, bottom = 6.dp)) }
        val recent = d.students.filter { it.apps.isNotEmpty() }.sortedByDescending { s -> s.apps.maxOf { it.lastSeen } }.take(60)
        if (recent.isEmpty()) item { EmptyBox("📱", "Hali hech kim ilovani ochmagan", "O‘quvchilar ilovani ochganda shu yerda ko‘rinadi.") }
        items(recent, key = { "r" + it.id }) { StudentRow(it, onOpen) }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

@Composable
private fun StudentsTab(d: Data, onOpen: (Student) -> Unit) {
    var q by remember { mutableStateOf("") }
    val list = d.students.filter { q.isBlank() || it.name.contains(q, true) || it.candidateId.contains(q, true) || it.email.contains(q, true) || it.groups.any { g -> g.contains(q, true) } }
    LazyColumn(Modifier.fillMaxSize()) {
        item { uz.milliymock.core.ProTopBar("O‘quvchilar", "${d.students.size} ta profil", onBack = null) }
        item { OutlinedTextField(q, { q = it }, placeholder = { Text("Ism, ID, email yoki guruh") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(16.dp), shape = RoundedCornerShape(14.dp)) }
        items(list.take(300), key = { it.id }) { StudentRow(it, onOpen) }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

@Composable
private fun TeachersTab(d: Data) {
    LazyColumn(Modifier.fillMaxSize()) {
        item { uz.milliymock.core.ProTopBar("O‘qituvchilar", "${d.teachers.size} o‘qituvchi · ${d.groups.size} guruh", onBack = null) }
        item { Spacer(Modifier.height(10.dp)) }
        items(d.teachers, key = { it.id }) { t ->
            val last = t.apps.maxOfOrNull { it.lastSeen }
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp)) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(t.name, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        if (!t.active) Pill("bloklangan")
                    }
                    Text("Login: ${t.login}${t.subject?.let { " · $it" } ?: ""} · ${ago(last)}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    d.groups.filter { it.teacher == t.name }.forEach { g ->
                        Text("• ${g.name} — ${g.students} o‘quvchi${if (g.byTeacher) " (o‘zi yaratgan)" else ""}", fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                    }
                }
            }
        }
        val orphan = d.groups.filter { it.teacher == null }
        if (orphan.isNotEmpty()) {
            item { Text("O‘qituvchisiz guruhlar", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(20.dp, 14.dp, 20.dp, 4.dp)) }
            items(orphan) { g -> Text("• ${g.name} — ${g.students} o‘quvchi", modifier = Modifier.padding(horizontal = 24.dp, vertical = 2.dp)) }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

@Composable
private fun MapTab(d: Data, onOpen: (Student) -> Unit) {
    val ctx = LocalContext.current
    val withLoc = d.students.filter { it.loc != null }.sortedByDescending { it.loc!!.at }
    LazyColumn(Modifier.fillMaxSize()) {
        item { uz.milliymock.core.ProTopBar("Joylashuv", "${withLoc.size} o‘quvchi joylashuvini ulashgan", onBack = null) }
        item { Text("Joylashuv faqat o‘quvchi ilovada ruxsat bergan bo‘lsa va ilovani ochganda yangilanadi. O‘quvchi ruxsatni o‘chirsa, joylashuv ham o‘chiriladi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(16.dp)) }
        if (withLoc.isEmpty()) item { EmptyBox("📍", "Hali joylashuv yo‘q", "O‘quvchilar ruxsat berganda shu yerda chiqadi.") }
        items(withLoc, key = { it.id }) { s ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f).clickable { onOpen(s) }) {
                        Text(s.name, fontWeight = FontWeight.SemiBold)
                        Text("${"%.5f".format(s.loc!!.lat)}, ${"%.5f".format(s.loc.lng)} · ${ago(s.loc.at)}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    TextButton(onClick = { openMap(ctx, s) }) { Text("Xarita") }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

private fun openMap(ctx: Context, s: Student) {
    val l = s.loc ?: return
    ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:${l.lat},${l.lng}?q=${l.lat},${l.lng}(${Uri.encode(s.name)})")))
}

@Composable
private fun StudentProfile(s: Student, onBack: () -> Unit) {
    val ctx = LocalContext.current
    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize()) {
            item { uz.milliymock.core.ProTopBar(s.name, "O‘quvchi profili · ${s.candidateId}", onBack = onBack) }
            item {
                AppCard(Modifier.padding(16.dp)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("Email" to s.email, "Telefon" to s.phone, "Viloyat" to s.region, "Sinf" to s.grade, "Holat" to if (s.status == "active") "faol" else "bloklangan", "Guruhlar" to s.groups.joinToString().ifBlank { "—" })
                            .forEach { (k, v) -> Row { Text("$k: ", color = MaterialTheme.colorScheme.onSurfaceVariant); Text(v ?: "—", fontWeight = FontWeight.Medium) } }
                    }
                }
            }
            item { Text("Ilovalar (ruxsat va faollik)", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 20.dp)) }
            if (s.apps.isEmpty()) item { Text("Ilovani hali ochmagan.", modifier = Modifier.padding(20.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) }
            items(s.apps) { a ->
                AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                    Column(Modifier.padding(14.dp)) {
                        Text(APP[a.app] ?: a.app, fontWeight = FontWeight.SemiBold)
                        Text("${ago(a.lastSeen)} · ${a.opens} marta ochilgan${a.platform?.let { " · $it" } ?: ""}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            item {
                AppCard(Modifier.padding(16.dp)) {
                    Column(Modifier.padding(14.dp)) {
                        Text("📍 Joylashuv", fontWeight = FontWeight.SemiBold)
                        if (s.loc == null) Text("O‘quvchi joylashuvni ulashishga ruxsat bermagan.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        else {
                            Text("${s.loc.lat}, ${s.loc.lng} · ${ago(s.loc.at)}", fontSize = 13.sp)
                            TextButton(onClick = { openMap(ctx, s) }) { Text("Xaritada ochish") }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

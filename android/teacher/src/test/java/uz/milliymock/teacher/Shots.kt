package uz.milliymock.teacher

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.size
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.onNodeWithText
import androidx.test.core.app.ApplicationProvider
import com.github.takahirom.roborazzi.captureRoboImage
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.padding
import uz.milliymock.core.Brands
import uz.milliymock.core.MilliyTheme
import uz.milliymock.core.SessionStore

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w393dp-h852dp-xxhdpi")
class Shots {
    @get:Rule val rule = createComposeRule()

    private val students = (1..6).map { Student("s$it", listOf("Abdulazizxon Rahmatullayev", "Mohinur Karimova", "Javohir Toshpo‘latov", "Sevinch Abdurahmonova", "Bekzod Ergashev", "Nilufar Yo‘ldosheva")[it - 1], "MM-26-00012$it") }
    private val g = TGroup("g1", "9-B kimyo (chuqurlashtirilgan)", "Kimyo", students)

    private fun fake() {
        SessionStore.fake = { _, path ->
            when {
                path.startsWith("/api/school/teacher/attendance") -> JSONObject().put("rows", JSONArray(students.mapIndexed { i, st -> JSONObject().put("studentId", st.id).put("name", st.name).put("login", "talaba${i}48${i}").put("present", if (i == 1) false else if (i < 4) true else JSONObject.NULL) }))
                path.startsWith("/api/school/teacher/messages") -> JSONObject().put("messages", JSONArray().put(JSONObject().put("id", "m1").put("text", "Ertaga dars 15:00 da. Uyga vazifa: 12-mashq.").put("recipients", 6).put("createdAt", "2026-12-10T08:00:00Z")))
                path.startsWith("/api/school/teacher/questions") -> JSONObject().put("questions", JSONArray().put(JSONObject().put("id", "q1").put("studentName", "Mohinur Karimova").put("groupName", g.name).put("text", "5-masalada nega 22,4 l chiqadi?").put("status", "open").put("createdAt", "2026-12-11T08:00:00Z").put("aiAt", "2026-12-11T10:00:00Z")).put(JSONObject().put("id", "q2").put("studentName", "Bekzod Ergashev").put("groupName", g.name).put("text", "Etanol oksidlanganda nima hosil bo‘ladi?").put("status", "ai").put("answer", "1) Etanol yumshoq oksidlanganda etanal hosil bo‘ladi...\nJavob: CH3CHO").put("createdAt", "2026-12-11T05:00:00Z")))
                path.startsWith("/api/school/teacher/group?") -> JSONObject().put("results", JSONArray()).put("lessons", JSONArray()).put("reviews", JSONArray())
                path.startsWith("/api/school/teacher/schedule") -> JSONObject("""{"lessons":[{"id":"a","title":"Kimyo darsi","weekdays":[1,3,5],"time":"15:00"}]}""")
                path.startsWith("/api/school/teacher/tests") -> JSONObject().put("tests", JSONArray().put(JSONObject().put("id", "t1").put("title", "Haftalik test №12 — organik kimyo").put("startsAt", "2026-12-14T05:00:00Z")))
                path.startsWith("/api/school/teacher/ai-tests") -> JSONObject("""{"tests":[{"id":"t1","title":"Alkenlar — 12-test","variants":2,"questions":[30,30],"sheets":24,"done":21,"average":78.4}]}""")
                path.startsWith("/api/school/teacher/topics") -> JSONObject("""{"topics":[{"id":"p1","title":"Alkenlar","plannedOn":"2026-12-14","tests":1,"mastery":78,"checked":21,"students":[]},{"id":"p2","title":"Spirtlar va fenollar","plannedOn":"2026-12-18","tests":0,"mastery":null,"checked":0,"students":[]}]}""")
                path.startsWith("/api/school/teacher/ai") -> JSONObject().put("tasks", JSONArray().put(JSONObject().put("id", "a1").put("agent", 1).put("kind", "analyze").put("prompt", "9-B guruh natijalarini tahlil qil va keyingi haftaga reja tuz").put("status", "done").put("result", "Guruh o‘rtacha natijasi 74%. Mohinur va Javohir o‘sishda...").put("createdAt", "2026-12-10T08:00:00Z")))
                path.startsWith("/api/school/teacher/tracker") -> JSONObject().put("rows", JSONArray().put(JSONObject().put("name", "Mohinur Karimova").put("candidateId", "MM-26-000122").put("apps", JSONArray().put(JSONObject().put("app", "student").put("lastSeenAt", "2026-12-10T08:00:00Z").put("opens", 12))).put("location", JSONObject().put("lat", 41.3).put("lng", 69.2).put("at", "2026-12-10T08:00:00Z"))))
                path == "/api/school/teacher" -> JSONObject().put("me", JSONObject().put("name", "Dilnoza Karimova").put("login", "dilnoza.karimova")).put("groups", JSONArray().put(JSONObject().put("id", "g1").put("name", g.name).put("subject", "Kimyo").put("students", JSONArray(students.map { JSONObject().put("id", it.id).put("name", it.name).put("candidateId", it.candidateId) }))))
                path.startsWith("/api/school/teacher/exam") -> JSONObject("""{"subjects":[{"code":"kimyo","total":214,"topics":[{"name":"Organik kimyo","count":96},{"name":"Eritmalar","count":48},{"name":"Elektroliz","count":40},{"name":"Aralash","count":30}]},{"code":"biologiya","total":120,"topics":[{"name":"Hujayra","count":120}]}]}""")
                else -> JSONObject()
            }
        }
    }

    private fun shot(name: String, content: @Composable (SessionStore) -> Unit) {
        fake()
        val store = SessionStore(ApplicationProvider.getApplicationContext())
        rule.setContent { MilliyTheme(Brands.Teacher) { Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) { Box(Modifier.fillMaxSize()) { content(store) } } } }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("../shots/teacher-$name.png")
    }

    @Test fun login() = shot("0-login") { uz.milliymock.core.LoginScreen("Teacher", "📘", "Natijalar, darslar, AI agentlar va o‘quvchilar — hammasi bir joyda.", "Login", "masalan: t.dilnozak42", "Parol", "Login va parolni administrator beradi.") { _, _ -> } }
    @Test fun home() = shot("0-home") { Column { uz.milliymock.core.HeroHeader("O‘qituvchi paneli", "Dilnoza Karimova", "9-B kimyo · 24 o‘quvchi"); Row(Modifier.padding(16.dp)) { uz.milliymock.core.StatTile("O‘rtacha", "78%", Modifier.weight(1f)); Spacer(Modifier.width(10.dp)); uz.milliymock.core.StatTile("Davomat", "96%", Modifier.weight(1f), uz.milliymock.core.Good) }; uz.milliymock.core.PremiumLoading(2) } }
    @Test fun dashboard() = shot("0-dashboard") { TeacherApp(it) {} }
    @Test fun exam() = shot("7-exam") { ExamScreen(it, listOf(TGroup("g1", g.name, "Kimyo", students))) {} }
    @Test fun qr() = shot("8-qr") { Column(Modifier.padding(48.dp)) { uz.milliymock.core.QrImage("BEST-ATT|0f8fad5b-d9cb-469f-a165-70867728950e|58833333|482913"); Text("482 913", fontSize = 34.sp) } }
    @Test fun attendance() = shot("5-attendance") { uz.milliymock.core.AttendanceTab(g.id, it) }
    @Test fun aiTests() = shot("8-ai-tests") { uz.milliymock.core.AiTestsTab(g.id, it, canSms = true) }
    @Test fun topics() = shot("9-topics") { uz.milliymock.core.TopicsTab(g.id, it, canEdit = true, canSms = true) }
    @Test fun assistants() = shot("10-assistants") { AssistantsScreen(it) {} }
    @Test fun messages() = shot("6-messages") { MessagesTab(g, it) }
    @Test fun questions() = shot("7-questions") { QuestionsScreen(it) {} }
    @Test fun enter() = shot("1-enter") { GroupScreen(g, it, listOf(g), {}) {} }
    @Test fun members() = shot("2-members") { Members(g, it, listOf(g)) {} }
    @Test fun lessons() = shot("3-lessons") { Lessons(g, emptyList(), it) {} }
    @Test fun review() = shot("4-review") { ReviewScreen(g, emptyList(), it) {} }
    @Test fun test() = shot("5-testdate") { TestDateTab(g, it) }
    @Test fun ai() = shot("6-ai") { AiScreen(it, listOf(g)) {} }
    @Test fun tracker() = shot("7-tracker") { TrackerScreen(it) {} }
    @Test fun schedule() = shot("8-schedule") { ScheduleTab(g, it) }
}

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w393dp-h852dp-xxhdpi")
class StudentShots {
    @get:Rule val rule = createComposeRule()

    @Test fun level() {
        val rs = listOf(62.0, 71.0, 88.0).mapIndexed { i, p -> uz.milliymock.core.WeeklyResult("r$i", "9-B", "2026-11-${10 + i * 7}", "Test", p, 100.0, p, null, null) }
        rule.setContent {
            MilliyTheme(Brands.Student) {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    androidx.compose.foundation.layout.Column {
                        uz.milliymock.core.HeroHeader("Salom, Mohinur", "Haftalik natijalar", "9-B kimyo") { uz.milliymock.core.AtomBadge(Modifier.size(64.dp)) }
                        uz.milliymock.core.LevelCard(rs, "Mohinur Karimova")
                        uz.milliymock.core.CountdownCard(uz.milliymock.core.TestItem("t", "9-B kimyo", "Haftalik test 12", System.currentTimeMillis() + 2 * 86_400_000L + 3_600_000L))
                        uz.milliymock.core.MotivationCard()
                        uz.milliymock.core.EmptyBox("📝", "Hali natija yo‘q", "O‘qituvchi natijani kiritgach shu yerda ko‘rasiz.")
                    }
                }
            }
        }
        rule.mainClock.advanceTimeBy(2000)
        rule.onRoot().captureRoboImage("../shots/student-home.png")
    }
}


@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w393dp-h852dp-xxhdpi")
class BentoShots {
    @get:Rule val rule = createComposeRule()

    private fun student(name: String) {
        val now = System.currentTimeMillis()
        val rs = listOf(62.0, 71.0, 84.0).mapIndexed { i, p -> uz.milliymock.core.WeeklyResult("r$i", "9-B", "2026-11-${10 + i * 7}", "Haftalik test ${10 + i}", p, 100.0, p, null, null) }
        val today = java.time.LocalDate.now(uz.milliymock.core.TASHKENT).dayOfWeek.value
        val lessons = listOf(uz.milliymock.core.LessonItem("l1", "9-B kimyo", "Organik kimyo", listOf(today, (today % 7) + 1), "18:30"))
        val inbox = listOf(uz.milliymock.core.InboxItem("n1", "note", "Ertaga nazorat testi", "Alkenlar mavzusi, 20 ta savol. Kalkulyator olib keling.", "2026-12-12"))
        rule.setContent {
            MilliyTheme(Brands.Student) {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    Column {
                        uz.milliymock.core.ProHeader("Mohinur Karimova", "ID 1043 · 9-B kimyo", listOf(uz.milliymock.core.ProStat("O‘rtacha", "72%", "📊"), uz.milliymock.core.ProStat("Testlar", "3", "🧾"), uz.milliymock.core.ProStat("Darslar", "8", "🎬"), uz.milliymock.core.ProStat("Guruh", "1", "👥")))
                        Spacer(Modifier.padding(5.dp))
                        uz.milliymock.core.BentoWide { m -> uz.milliymock.core.NextLessonBento(lessons, m) }
                        uz.milliymock.core.BentoPair({ m -> uz.milliymock.core.LastResultBento(rs, m) }, { m -> uz.milliymock.core.AttendanceBento(uz.milliymock.core.Attendance(18, 2, 90, emptyList()), m) })
                        uz.milliymock.core.BentoPair({ m -> uz.milliymock.core.NextTestBento(listOf(uz.milliymock.core.TestItem("t", "9-B", "Haftalik test №13", now + 2 * 86_400_000L + 3_600_000L)), m) }, { m -> uz.milliymock.core.APlusBento(0.64f, false, "Sertifikat sari", m) })
                        uz.milliymock.core.BentoWide { m -> uz.milliymock.core.AnnouncementsBento(inbox, m) }
                    }
                }
            }
        }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("../shots/$name.png")
    }

    @Test fun studentLight() = student("student-bento")
    @Test @Config(qualifiers = "+night") fun studentDark() = student("student-bento-dark")
    @Test fun login() {
        rule.setContent { MilliyTheme(Brands.Student) { uz.milliymock.core.LoginScreen("Student", "🎓", "Natijalar, darslar, AI ustoz va laboratoriyalar — bir joyda.", "Login", "masalan: 1043", "Parol", "Login va parolni o‘qituvchingiz beradi.") { _, _ -> } } }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("../shots/student-login.png")
    }
    private val cab = """{"teachers":[{"teacherId":"00000000-0000-0000-0000-000000000001","teacher":"Dilnoza Karimova","sid":"s1","name":"Karimova Mohinur","fans":{"kimyo":{"name":"Kimyo","imtihon":{"at":"2027-05-20T09:00","l":"Milliy sertifikat imtihoni (kimyo)"},"aloqa":{"tel1":"+998 90 123 45 67","tg":"best_kimyo"}}},"groups":[{"gid":"g1","fan":"kimyo","name":"9-B kimyo","elon":[],"closed":false,"muted":false}],
      "natija":[{"fanName":"Kimyo","group":"9-B kimyo","overall":{"N":{"avg":78.5,"place":3,"of":14,"took":6,"n":7},"X":{"avg":71,"place":5,"of":14,"took":2,"n":2}},"items":{"N12":{"k":"N","label":"12-nazorat · Alkenlar","date":"2026-12-10","val":84,"ball":84,"max":100,"place":2,"of":14,"avg":69.4},"X1":{"k":"X","label":"Titul test №4","date":"2026-12-06","val":71,"ball":32,"max":45,"place":5,"of":14,"avg":64.2,"rasch":{"ball":68.4,"lvl":"B"}}},"dav":{"2026-12-10":"k","2026-12-08":"y","2026-12-06":"k"},"tol":{"2026-12":{"narx":400000,"s":250000}},"elon":[{"at":"2026-12-11T10:00","x":"Juma kuni nazorat ishi: alkenlar va alkinlar.","by":"Dilnoza Karimova"}],"naz":[{"d":"2026-12-19","t":"15:00","x":"13-nazorat"}]}],
      "savol":[{"k":"N","t":"12","fan":"kimyo","label":"12-nazorat · Alkenlar","q":{"3":{"s":"Etilen gidratlanganda nima hosil bo‘ladi?","o":["Etanal","Etanol","Etan","Sirka kislota"],"a":"B","y":"CH<sub>2</sub>=CH<sub>2</sub> + H<sub>2</sub>O → C<sub>2</sub>H<sub>5</sub>OH","lv":2}},"img":{},"at":"2026-12-11"}],
      "mashq":[],"chat":[{"id":"c1","k":"d","t":"Ustoz, 3-savolni tushunmadim","at":"2026-12-11T08:00","nm":"Karimova Mohinur","mine":true,"staff":false},{"id":"c2","k":"d","t":"Ertaga darsdan keyin qolib ketgin, tushuntiraman","at":"2026-12-11T09:00","nm":"Dilnoza Karimova","mine":false,"staff":true}]}]}"""
    private fun cabShot(name: String, tab: Int) {
        rule.setContent { MilliyTheme(Brands.Student) { Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) { uz.milliymock.core.UstozCabinetScreen("/x", parent = false, call = { _, _, _ -> JSONObject(cab) }) {} } } }
        rule.waitForIdle()
        if (tab > 0) { rule.onNodeWithText(listOf("Natijalar", "Xatolarim", "Davomat", "Suhbat")[tab]).performClick(); rule.waitForIdle() }
        rule.onRoot().captureRoboImage("../shots/$name.png")
    }
    @Test fun cabinetResults() = cabShot("student-cabinet", 0)
    @Test fun cabinetChat() = cabShot("student-cabinet-chat", 3)
}

package uz.milliymock.core

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.util.Calendar
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume

data class TestItem(val id: String, val groupName: String, val title: String, val startsAt: Long)

data class InboxItem(val id: String, val kind: String, val title: String, val body: String, val createdAt: String)

fun parseTests(o: JSONObject) = o.optJSONArray("tests").mapObj { TestItem(it.getString("id"), it.optString("groupName"), it.optString("title"), java.time.Instant.parse(it.getString("startsAt")).toEpochMilli()) }

/** Weekly lesson: weekdays 1=Mon..7=Sun, time "HH:MM" in Tashkent time. */
data class LessonItem(val id: String, val groupName: String, val title: String, val weekdays: List<Int>, val time: String)

fun parseLessons(o: JSONObject) = o.optJSONArray("lessons").mapObj { l ->
    val d = l.optJSONArray("weekdays")
    LessonItem(l.getString("id"), l.optString("groupName"), l.optString("title"), (0 until (d?.length() ?: 0)).map { d!!.getInt(it) }, l.optString("time"))
}

val TASHKENT: java.time.ZoneId = java.time.ZoneId.of("Asia/Tashkent")
val WEEKDAYS = listOf("Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya")

/** Next start of a weekly lesson strictly after [from] (epoch ms), or null if malformed. */
fun nextLessonStart(l: LessonItem, from: Long = System.currentTimeMillis()): Long? {
    val t = runCatching { java.time.LocalTime.parse(l.time) }.getOrNull() ?: return null
    val now = java.time.Instant.ofEpochMilli(from).atZone(TASHKENT)
    return (0..7).asSequence().map { now.toLocalDate().plusDays(it.toLong()) }
        .filter { it.dayOfWeek.value in l.weekdays }
        .map { it.atTime(t).atZone(TASHKENT).toInstant().toEpochMilli() }
        .firstOrNull { it > from }
}

fun parseInbox(o: JSONObject) = o.optJSONArray("inbox").mapObj { InboxItem(it.getString("id"), it.optString("kind"), it.optString("title"), it.optString("body"), it.optString("createdAt")) }

val MOTIVATION = listOf(
    "Har kuni 1% yaxshilansangiz, bir yilda 37 barobar kuchliroq bo‘lasiz. 💪",
    "Bugungi 30 daqiqa — ertangi A+ sertifikat. 🎯",
    "Xato — bu mag‘lubiyat emas, o‘rganishning eng tez yo‘li. 🧠",
    "Kichik qadamlar ham oldinga olib boradi. Bugun bitta mavzuni tugating! ✅",
    "Muvaffaqiyat — har kuni takrorlanadigan kichik harakatlar yig‘indisi. 🔁",
    "O‘zingizni kecha bilan solishtiring, boshqalar bilan emas. 🌱",
    "Qiyin savol — miyangiz o‘sayotganining belgisi. 🚀",
    "Bilim — hech kim tortib ololmaydigan boylik. 📚",
    "Bugun boshlamagan ish ertaga ham boshlanmaydi. Hozir! ⏱️",
    "Siz o‘ylagandan kuchliroqsiz. Davom eting! ⭐",
)

fun dailyMotivation(now: Long = System.currentTimeMillis()): String = MOTIVATION[((now / 86_400_000L) % MOTIVATION.size).toInt()]

object Live {
    private const val CH_DAILY = "daily"
    private const val CH_TEST = "tests"
    private const val CH_NEWS = "news"

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences("mm_live", Context.MODE_PRIVATE)

    fun channels(ctx: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_DAILY, "Kunlik motivatsiya", NotificationManager.IMPORTANCE_DEFAULT))
        nm.createNotificationChannel(NotificationChannel(CH_TEST, "Haftalik test", NotificationManager.IMPORTANCE_HIGH))
        nm.createNotificationChannel(NotificationChannel(CH_NEWS, "Natija va xabarlar", NotificationManager.IMPORTANCE_HIGH))
    }

    @SuppressLint("MissingPermission")
    fun notify(ctx: Context, id: Int, channel: String, title: String, text: String) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        channels(ctx)
        val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
        val pi = launch?.let { PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
        val n = NotificationCompat.Builder(ctx, channel)
            .setSmallIcon(ctx.applicationInfo.icon)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        NotificationManagerCompat.from(ctx).notify(id, n)
    }

    /** Background jobs: periodic sync (news + test timers) and, for students, a daily motivation at 08:00. */
    fun setup(ctx: Context, app: String) {
        channels(ctx)
        prefs(ctx).edit().putString("app", app).apply()
        val wm = WorkManager.getInstance(ctx)
        wm.enqueueUniquePeriodicWork("sync", ExistingPeriodicWorkPolicy.UPDATE, PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES).build())
        if (app == "student" || app == "parent") enqueueSync(ctx)
        if (app == "student") {
            val c = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, 8); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1) }
            wm.enqueueUniquePeriodicWork(
                "motivation",
                ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<MotivationWorker>(24, TimeUnit.HOURS).setInitialDelay(c.timeInMillis - System.currentTimeMillis(), TimeUnit.MILLISECONDS).build(),
            )
        }
    }

    fun stop(ctx: Context) {
        Push.forget(ctx)
        val p = prefs(ctx)
        p.getStringSet("lsn", emptySet())!!.forEach { Alarms.cancel(ctx, "lsn-$it-pre"); Alarms.cancel(ctx, "lsn-$it-go") }
        p.getStringSet("tst", emptySet())!!.forEach { Alarms.cancel(ctx, "test-$it") }
        WorkManager.getInstance(ctx).cancelAllWork()
        prefs(ctx).edit().clear().apply()
    }

    /** A "test started" notification exactly when each countdown ends (exact alarm, works with the app closed). */
    fun scheduleTests(ctx: Context, tests: List<TestItem>) {
        val p = prefs(ctx)
        val now = System.currentTimeMillis()
        val wm = WorkManager.getInstance(ctx)
        val ids = tests.filter { it.startsAt > now }.map { it.id }.toSet()
        (p.getStringSet("tst", emptySet())!! - ids).forEach { Alarms.cancel(ctx, "test-$it") }
        for (t in tests) {
            if (t.startsAt <= now) continue
            wm.cancelUniqueWork("test-${t.id}") // older versions used WorkManager for this
            Alarms.set(ctx, "test-${t.id}", t.startsAt, mapOf("kind" to "test", "title" to t.title, "group" to t.groupName, "id" to t.id))
        }
        val arr = org.json.JSONArray(tests.filter { it.startsAt > now }.map { JSONObject().put("id", it.id).put("groupName", it.groupName).put("title", it.title).put("startsAt", java.time.Instant.ofEpochMilli(it.startsAt).toString()) })
        p.edit().putStringSet("tst", ids).putString("tstJson", JSONObject().put("tests", arr).toString()).apply()
    }

    /** Reminder 1 hour before each lesson and another when it starts (exact alarms, re-armed after each one fires). */
    fun scheduleLessons(ctx: Context, lessons: List<LessonItem>) {
        val p = prefs(ctx)
        val wm = WorkManager.getInstance(ctx)
        val now = System.currentTimeMillis()
        val ids = lessons.map { it.id }.toSet()
        (p.getStringSet("lsn", emptySet())!! - ids).forEach { Alarms.cancel(ctx, "lsn-$it-pre"); Alarms.cancel(ctx, "lsn-$it-go") }
        for (l in lessons) {
            wm.cancelUniqueWork("lsn-${l.id}-pre"); wm.cancelUniqueWork("lsn-${l.id}-go") // older versions
            val start = nextLessonStart(l, now) ?: continue
            val base = mapOf("title" to l.title, "group" to l.groupName, "time" to l.time, "id" to l.id)
            // Already inside the last hour: this lesson's 1-hour reminder has passed, so arm the next one's.
            val pre = (start - 3_600_000L).let { if (it > now) it else (nextLessonStart(l, start) ?: 0L) - 3_600_000L }
            if (pre > now) Alarms.set(ctx, "lsn-${l.id}-pre", pre, base + ("kind" to "pre"))
            Alarms.set(ctx, "lsn-${l.id}-go", start, base + ("kind" to "go"))
        }
        val arr = org.json.JSONArray(lessons.map { JSONObject().put("id", it.id).put("groupName", it.groupName).put("title", it.title).put("weekdays", org.json.JSONArray(it.weekdays)).put("time", it.time) })
        p.edit().putStringSet("lsn", ids).putString("lsnJson", JSONObject().put("lessons", arr).toString()).apply()
    }

    /** Re-arms every alarm from the last saved schedule (after a reboot, or after a lesson alarm fired). */
    fun rearmFromCache(ctx: Context) {
        val p = prefs(ctx)
        p.getString("lsnJson", null)?.let { runCatching { scheduleLessons(ctx, parseLessons(JSONObject(it))) } }
        p.getString("tstJson", null)?.let { runCatching { scheduleTests(ctx, parseTests(JSONObject(it))) } }
    }

    fun app(ctx: Context): String? = prefs(ctx).getString("app", null)

    fun syncNow(ctx: Context) = enqueueSync(ctx)

    /** Marks an inbox item as shown; false if it was shown already (push and sync never double-notify). */
    fun markSeen(ctx: Context, id: String): Boolean {
        val p = prefs(ctx)
        val seen = p.getStringSet("seen", null) ?: emptySet()
        if (id in seen) return false
        p.edit().putStringSet("seen", (seen + id).toList().takeLast(300).toSet()).apply()
        return true
    }

    /** Shows notifications for inbox items not seen yet (the very first sync only marks them as seen). */
    fun deliverInbox(ctx: Context, items: List<InboxItem>) {
        val p = prefs(ctx)
        val seen = p.getStringSet("seen", null)
        if (seen != null) {
            items.filter { it.id !in seen }.take(5).forEach { notify(ctx, it.id.hashCode(), CH_NEWS, it.title, it.body) }
        }
        p.edit().putStringSet("seen", ((seen ?: emptySet()) + items.map { it.id }).toList().takeLast(300).toSet()).apply()
    }

    fun locationConsent(ctx: Context): Boolean? = prefs(ctx).let { if (it.contains("loc")) it.getBoolean("loc", false) else null }

    fun setLocationConsent(ctx: Context, v: Boolean) = prefs(ctx).edit().putBoolean("loc", v).apply()

    fun hasLocationPermission(ctx: Context) =
        ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("MissingPermission")
    suspend fun currentLocation(ctx: Context): Location? {
        if (!hasLocationPermission(ctx)) return null
        val lm = ctx.getSystemService(LocationManager::class.java) ?: return null
        val providers = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER).filter { runCatching { lm.isProviderEnabled(it) }.getOrDefault(false) }
        if (Build.VERSION.SDK_INT >= 30) {
            for (p in providers) {
                val l = withTimeoutOrNull(8_000) {
                    suspendCancellableCoroutine<Location?> { cont -> lm.getCurrentLocation(p, null, ctx.mainExecutor) { cont.resume(it) } }
                }
                if (l != null) return l
            }
        }
        return providers.mapNotNull { runCatching { lm.getLastKnownLocation(it) }.getOrNull() }.maxByOrNull { it.time }
    }

    /** Tells the server the app was opened (tracker); students also send location if they allowed it. */
    suspend fun reportPresence(ctx: Context, app: String, call: suspend (JSONObject) -> Unit) {
        val body = JSONObject().put("app", app).put("platform", "android ${Build.VERSION.RELEASE}").put("version", ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: "")
        if (app == "student") {
            val consent = locationConsent(ctx) == true && hasLocationPermission(ctx)
            body.put("consent", consent)
            if (consent) currentLocation(ctx)?.let { body.put("lat", it.latitude).put("lng", it.longitude).put("accuracy", it.accuracy.toDouble()) }
        }
        runCatching { call(body) }
    }
}

class SyncWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val app = applicationContext.getSharedPreferences("mm_live", Context.MODE_PRIVATE).getString("app", null) ?: return Result.success()
        if (app != "student" && app != "parent") return Result.success()
        val store = SessionStore(applicationContext)
        return try {
            val o = when (app) {
                "parent" -> Http.call("GET", "/api/school/parent", bearer = store.parentToken ?: return Result.success())
                else -> store.authed("GET", "/api/school/student")
            } as JSONObject
            Live.scheduleTests(applicationContext, parseTests(o))
            Live.scheduleLessons(applicationContext, parseLessons(o))
            Live.deliverInbox(applicationContext, parseInbox(o))
            Push.register(applicationContext) { body ->
                if (app == "parent") Http.call("POST", "/api/school/push-token", body, bearer = store.parentToken ?: return@register)
                else store.authed("POST", "/api/school/push-token", body)
            }
            Result.success()
        } catch (e: ApiError) {
            if (e.status == 401) Result.success() else Result.retry()
        } catch (_: Exception) {
            Result.retry()
        }
    }
}

class MotivationWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        Live.notify(applicationContext, 7001, "daily", "✨ Bugungi motivatsiya", dailyMotivation())
        return Result.success()
    }
}

class TestStartWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val title = inputData.getString("title") ?: "Haftalik test"
        val group = inputData.getString("group").orEmpty()
        Live.notify(applicationContext, (inputData.getString("id") ?: title).hashCode(), "tests", "🚀 Haftalik test boshlandi!", "$title${if (group.isNotEmpty()) " · $group" else ""}. Omad tilaymiz!")
        return Result.success()
    }
}

class LessonWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val title = inputData.getString("title") ?: "Dars"
        val group = inputData.getString("group").orEmpty()
        val time = inputData.getString("time").orEmpty()
        val id = inputData.getString("id") ?: title
        val g = if (group.isNotEmpty()) " · $group" else ""
        if (inputData.getBoolean("pre", false)) {
            Live.notify(applicationContext, (id + "pre").hashCode(), "tests", "⏰ 1 soatdan keyin dars", "$title$g — soat $time da boshlanadi. Tayyorlaning!")
        } else {
            Live.notify(applicationContext, (id + "go").hashCode(), "tests", "🔔 Dars boshlandi!", "$title$g — soat $time. Darsga kiring!")
        }
        // Arm next week's reminders right away, even if the app is not opened.
        val days = inputData.getIntArray("days")?.toList().orEmpty()
        if (days.isNotEmpty()) Live.rearmFromCache(applicationContext)
        return Result.success()
    }
}

/** Weekly schedule with the next lesson highlighted. */
@Composable
fun LessonsCard(lessons: List<LessonItem>) {
    if (lessons.isEmpty()) return
    val b = CompositionLocalBrand.brand
    val next = lessons.mapNotNull { l -> nextLessonStart(l)?.let { l to it } }.minByOrNull { it.second }
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("📅 DARS JADVALI", color = b.primary, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            next?.let { (l, at) ->
                val z = java.time.Instant.ofEpochMilli(at).atZone(TASHKENT)
                Text("Keyingi dars: ${WEEKDAYS[z.dayOfWeek.value - 1]}, soat ${l.time}", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
            }
            lessons.forEach { l ->
                val g = if (l.groupName.isNotEmpty()) " · ${l.groupName}" else ""
                Text("${l.title}$g — ${l.weekdays.joinToString(", ") { WEEKDAYS[it - 1] }} ${l.time}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/* ------------------------------------------------------------ UI */

@Composable
fun CountdownCard(t: TestItem) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(t.id) {
        while (true) {
            now = System.currentTimeMillis()
            delay(1000)
        }
    }
    val b = CompositionLocalBrand.brand
    val ms = t.startsAt - now
    Column(
        Modifier.padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth().clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(b.deep, b.primary, b.glow))).padding(16.dp),
    ) {
        Text("⏰ HAFTALIK TEST · ${t.groupName}", color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
        Text(t.title, color = Color.White, fontSize = 19.sp, fontWeight = FontWeight.Bold)
        Text(java.text.SimpleDateFormat("d-MMMM, EEEE HH:mm", java.util.Locale("uz")).format(java.util.Date(t.startsAt)), color = Color.White.copy(alpha = 0.85f), fontSize = 13.sp)
        if (ms > 0) {
            val s = ms / 1000
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(s / 86400 to "kun", s % 86400 / 3600 to "soat", s % 3600 / 60 to "daq", s % 60 to "son").forEach { (v, l) ->
                    Column(Modifier.clip(RoundedCornerShape(12.dp)).background(Color.White.copy(alpha = 0.2f)).padding(horizontal = 10.dp, vertical = 6.dp).widthIn(min = 44.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(v.toString().padStart(2, '0'), color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
                        Text(l, color = Color.White.copy(alpha = 0.8f), fontSize = 10.sp)
                    }
                }
            }
        } else {
            Text("🚀 Haftalik test boshlandi! Omad!", color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 10.dp))
        }
    }
}

@Composable
fun MotivationCard() {
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Column(Modifier.padding(16.dp)) {
            Text("✨ KUN MOTIVATSIYASI", fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp, color = CompositionLocalBrand.brand.primary)
            Text(dailyMotivation(), fontSize = 16.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 4.dp))
        }
    }
}

@Composable
fun InboxCard(n: InboxItem) {
    var open by remember { mutableStateOf(false) }
    val c = when (n.kind) { "progress_up" -> Good; "progress_down", "attendance" -> Low; "answer" -> Good; else -> CompositionLocalBrand.brand.primary }
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
        Column(Modifier.clickable { open = !open }.padding(14.dp)) {
            Text(n.title, fontWeight = FontWeight.SemiBold, color = c)
            Text(n.createdAt.take(10), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (open) Text(n.body, fontSize = 14.sp, modifier = Modifier.padding(top = 6.dp))
        }
    }
}

/**
 * Asks for permissions when the app opens: notifications (Android 13+) and, for students, an explained,
 * optional location-sharing consent. Then starts the background jobs and reports the app open.
 */
@Composable
fun StartupPermissions(app: String, report: suspend (JSONObject) -> Unit) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var step by remember { mutableStateOf(0) }
    val notifLauncher = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { step = 1 }
    val locLauncher = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions()) { r ->
        Live.setLocationConsent(ctx, r.values.any { it })
        step = 3
    }
    LaunchedEffect(step) {
        when (step) {
            0 -> if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) else step = 1
            1 -> step = if (app == "student" && Live.locationConsent(ctx) == null) 2 else 3
            3 -> {
                Live.setup(ctx, app)
                Live.reportPresence(ctx, app, report)
                val asked = ctx.getSharedPreferences("mm_live", Context.MODE_PRIVATE).getBoolean("batAsked", false)
                step = if ((app == "student" || app == "parent") && !asked && !Push.ignoringBattery(ctx)) 5 else 4
            }
        }
    }
    if (step == 5) {
        val done = { ctx.getSharedPreferences("mm_live", Context.MODE_PRIVATE).edit().putBoolean("batAsked", true).apply(); step = 4 }
        androidx.compose.material3.AlertDialog(
            onDismissRequest = {},
            title = { Text("🔔 Bildirishnomalar o‘z vaqtida kelsin") },
            text = { Text("Ilova yopiq bo‘lsa ham dars, test va o‘qituvchi xabarlari kechikmasdan kelishi uchun ilovaga fonda ishlashga ruxsat bering.\n\nXiaomi/Redmi/POCO: Sozlamalar → Ilovalar → shu ilova → «Avtozapusk»ni yoqing va «Batareya» → «Cheklovsiz» ni tanlang.") },
            confirmButton = { androidx.compose.material3.TextButton(onClick = { Push.askBattery(ctx); done() }) { Text("Ruxsat beraman") } },
            dismissButton = { androidx.compose.material3.TextButton(onClick = { done() }) { Text("Keyinroq") } },
        )
    }
    if (step == 2) {
        androidx.compose.material3.AlertDialog(
            onDismissRequest = {},
            title = { Text("📍 Joylashuvni ulashish") },
            text = { Text("Ruxsat bersangiz, ilovani ochganingizda joylashuvingiz o‘qituvchingiz va Best administratoriga ko‘rinadi (xavfsizlik va davomat uchun). Bu ixtiyoriy: istalgan vaqtda Profil bo‘limida o‘chirib qo‘yishingiz mumkin.") },
            confirmButton = { androidx.compose.material3.TextButton(onClick = { step = 9; locLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }) { Text("Ruxsat beraman") } },
            dismissButton = { androidx.compose.material3.TextButton(onClick = { Live.setLocationConsent(ctx, false); step = 3 }) { Text("Yo‘q, rahmat") } },
        )
    }
}

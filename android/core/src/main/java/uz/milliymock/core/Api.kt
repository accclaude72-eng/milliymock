package uz.milliymock.core

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

/** Error from the Milliy Mock API, with an Uzbek message ready to show. */
class ApiError(val status: Int, val code: String, message: String) : Exception(message)

object Http {
    val BASE: String = BuildConfig.BASE_URL.trimEnd('/')

    /** Calls a JSON endpoint ({ ok, data } / { ok:false, error }) and returns `data`. */
    suspend fun call(method: String, path: String, body: JSONObject? = null, bearer: String? = null): Any? = withContext(Dispatchers.IO) {
        val c = (URL(if (path.startsWith("http")) path else BASE + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15_000
            readTimeout = 30_000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("User-Agent", "MilliyMockApp/1.0 (Android)")
            if (bearer != null) setRequestProperty("Authorization", "Bearer $bearer")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null) c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = c.responseCode
            val text = (if (status in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = try {
                JSONObject(text)
            } catch (_: Exception) {
                throw ApiError(status, "bad_response", if (status >= 500) "Serverda vaqtinchalik xatolik ($status). Birozdan so‘ng urinib ko‘ring." else "Server javobi tushunarsiz ($status).")
            }
            if (!json.optBoolean("ok")) {
                val e = json.optJSONObject("error")
                throw ApiError(status, e?.optString("code") ?: "error", e?.optString("message")?.ifBlank { null } ?: "Xatolik yuz berdi.")
            }
            json.opt("data")
        } catch (e: IOException) {
            throw ApiError(0, "network", "Internet aloqasi yo‘q. Ulanishni tekshiring.")
        } finally {
            c.disconnect()
        }
    }

    /** Uploads a file straight to a signed storage URL. */
    suspend fun putFile(url: String, mime: String, size: Long, input: InputStream, onProgress: (Float) -> Unit) = withContext(Dispatchers.IO) {
        val c = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "PUT"
            doOutput = true
            connectTimeout = 15_000
            readTimeout = 120_000
            setRequestProperty("Content-Type", mime)
            setRequestProperty("x-upsert", "false")
            if (size > 0) setFixedLengthStreamingMode(size) else setChunkedStreamingMode(64 * 1024)
        }
        try {
            c.outputStream.use { out ->
                input.use { inp ->
                    val buf = ByteArray(64 * 1024)
                    var sent = 0L
                    while (true) {
                        val n = inp.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        sent += n
                        if (size > 0) onProgress((sent.toFloat() / size).coerceIn(0f, 1f))
                    }
                }
            }
            val status = c.responseCode
            if (status !in 200..299) throw ApiError(status, "upload_failed", "Fayl yuklanmadi ($status). Qayta urinib ko‘ring.")
        } catch (e: IOException) {
            throw ApiError(0, "network", "Fayl yuklanayotganda aloqa uzildi.")
        } finally {
            c.disconnect()
        }
    }
}

/**
 * Stores the sign-in of one app in its private SharedPreferences.
 * Students/teachers keep a Supabase session (refreshed when close to expiry);
 * parents keep only the read-only parent token.
 */
class SessionStore(context: Context) {
    companion object {
        /** Screenshot tests only: canned API answers instead of the network. */
        @androidx.annotation.VisibleForTesting
        var fake: ((method: String, path: String) -> Any?)? = null
    }

    private val prefs = context.applicationContext.getSharedPreferences("mm_session", Context.MODE_PRIVATE)
    private val lock = Mutex()

    val signedIn: Boolean get() = prefs.contains("access") || prefs.contains("parent")
    val name: String get() = prefs.getString("name", "").orEmpty()

    /** Full session JSON (used to sign the in-app browser in for the 3D labs). */
    val sessionJson: String? get() = prefs.getString("session", null)

    fun saveSession(session: JSONObject, name: String? = null) {
        prefs.edit()
            .putString("session", session.toString())
            .putString("access", session.getString("access_token"))
            .putString("refresh", session.getString("refresh_token"))
            .putLong("expires", session.optLong("expires_at"))
            .apply { if (name != null) putString("name", name) }
            .apply()
    }

    fun saveParent(token: String, childName: String) {
        prefs.edit().putString("parent", token).putString("name", childName).apply()
    }

    val parentToken: String? get() = prefs.getString("parent", null)

    fun clear() = prefs.edit().clear().apply()

    /** A valid access token, refreshing it first when it expires within two minutes. */
    suspend fun accessToken(): String = lock.withLock {
        val access = prefs.getString("access", null) ?: throw ApiError(401, "unauthenticated", "Qayta kiring.")
        val exp = prefs.getLong("expires", 0)
        if (exp * 1000 > System.currentTimeMillis() + 120_000) return access
        val refresh = prefs.getString("refresh", null) ?: throw ApiError(401, "unauthenticated", "Qayta kiring.")
        val data = try {
            Http.call("POST", "/api/school/refresh", JSONObject().put("refreshToken", refresh)) as JSONObject
        } catch (e: ApiError) {
            if (e.status == 401) clear()
            throw e
        }
        val s = data.getJSONObject("session")
        saveSession(s)
        s.getString("access_token")
    }

    /** Calls the API with the stored student/teacher session. */
    suspend fun authed(method: String, path: String, body: JSONObject? = null): Any? {
        fake?.let { return it(method, path) }
        return try {
            Http.call(method, path, body, accessToken())
        } catch (e: ApiError) {
            if (e.status == 401) clear()
            throw e
        }
    }
}

/* ------------------------------------------------------------------ models */

data class WeeklyResult(val id: String, val groupName: String, val weekStart: String, val title: String, val score: Double, val maxScore: Double, val percent: Double, val note: String?, val studentId: String?)

data class Group(val id: String, val name: String, val subject: String?, val teacher: String?)

data class Lesson(val id: String, val groupName: String, val title: String, val body: String?, val kind: String, val url: String?, val hasFile: Boolean, val fileName: String?, val size: Long?, val createdAt: String, val hasSolution: Boolean = false, val solutionText: String? = null)

data class ReviewItem(val q: String, val ok: Boolean, val correct: String?, val note: String?, val image: String?)

data class Review(val id: String, val studentId: String, val groupName: String, val title: String, val sheets: List<String>, val items: List<ReviewItem>, val correct: Int, val wrong: Int, val createdAt: String)

data class APlusStep(val title: String, val detail: String, val done: Boolean, val progress: Float)

data class SubjectPath(val title: String, val mocks: Int, val best: Double, val last: Double, val pointsToAPlus: Int, val stage: String)

data class APlus(val steps: List<APlusStep>, val subjects: List<SubjectPath>, val earned: Boolean, val progress: Float, val hint: String)

data class MockScore(val title: String, val percent: Double, val at: Long)

fun JSONObject.str(k: String): String? = if (isNull(k)) null else optString(k).ifEmpty { null }

inline fun <T> JSONArray?.mapObj(f: (JSONObject) -> T): List<T> = if (this == null) emptyList() else (0 until length()).map { f(getJSONObject(it)) }

object Parse {
    fun result(o: JSONObject) = WeeklyResult(
        id = o.getString("id"),
        groupName = o.optString("groupName"),
        weekStart = o.getString("weekStart"),
        title = o.optString("title"),
        score = o.optDouble("score"),
        maxScore = o.optDouble("maxScore"),
        percent = o.optDouble("percent"),
        note = o.str("note"),
        studentId = o.str("studentId"),
    )

    fun group(o: JSONObject) = Group(o.getString("id"), o.optString("name"), o.str("subject"), o.str("teacher"))

    fun lesson(o: JSONObject) = Lesson(
        id = o.getString("id"),
        groupName = o.optString("groupName"),
        title = o.optString("title"),
        body = o.str("body"),
        kind = o.optString("kind"),
        url = o.str("url"),
        hasFile = o.optBoolean("hasFile"),
        fileName = o.str("fileName"),
        size = if (o.isNull("size")) null else o.optLong("size"),
        createdAt = o.optString("createdAt"),
        hasSolution = o.optBoolean("hasSolution"),
        solutionText = o.str("solutionText"),
    )

    fun review(o: JSONObject) = Review(
        id = o.getString("id"),
        studentId = o.optString("studentId"),
        groupName = o.optString("groupName"),
        title = o.optString("title"),
        sheets = o.optJSONArray("sheets")?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList(),
        items = o.optJSONArray("items").mapObj { ReviewItem(it.optString("q"), it.optBoolean("ok"), it.str("correct"), it.str("note"), it.str("image")) },
        correct = o.optInt("correct"),
        wrong = o.optInt("wrong"),
        createdAt = o.optString("createdAt"),
    )

    fun aPlus(o: JSONObject) = APlus(
        steps = o.optJSONArray("steps").mapObj { APlusStep(it.optString("title"), it.optString("detail"), it.optBoolean("done"), it.optDouble("progress").toFloat()) },
        subjects = o.optJSONArray("subjects").mapObj {
            val best = it.getJSONObject("best")
            SubjectPath(best.optString("title"), it.optInt("mocks"), best.optDouble("percent"), it.getJSONObject("last").optDouble("percent"), it.optInt("pointsToAPlus"), it.optString("stage"))
        },
        earned = o.optBoolean("earned"),
        progress = o.optDouble("progress").toFloat(),
        hint = o.optString("nextHint"),
    )

    fun mock(o: JSONObject) = MockScore(o.optString("title"), o.optDouble("percent"), o.optLong("at"))
}

/* ----------------------------------------------------------------- helpers */

private val MONTHS = listOf("yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr")

/** "2026-12-07" → "7–13 dekabr". */
fun weekLabel(monday: String): String {
    val d = java.time.LocalDate.parse(monday.take(10))
    val e = d.plusDays(6)
    return if (d.month == e.month) "${d.dayOfMonth}–${e.dayOfMonth} ${MONTHS[e.monthValue - 1]}" else "${d.dayOfMonth} ${MONTHS[d.monthValue - 1]} – ${e.dayOfMonth} ${MONTHS[e.monthValue - 1]}"
}

fun mondayOf(date: java.time.LocalDate): java.time.LocalDate = date.minusDays((date.dayOfWeek.value - 1).toLong())

fun fmtNum(x: Double): String = if (x == Math.floor(x)) x.toLong().toString() else "%.1f".format(java.util.Locale.US, x)

fun fmtSize(b: Long?): String = when {
    b == null -> ""
    b > 1_048_576 -> "%.1f MB".format(java.util.Locale.US, b / 1_048_576.0)
    else -> "${maxOf(1, b / 1024)} KB"
}

data class Summary(val average: Double?, val last: Double?, val change: Double?, val tests: Int)

fun summarize(results: List<WeeklyResult>): Summary {
    if (results.isEmpty()) return Summary(null, null, null, 0)
    val weeks = results.groupBy { it.weekStart }.toSortedMap().map { (_, xs) -> xs.map { it.percent }.average() }
    val last = weeks.last()
    val prev = weeks.getOrNull(weeks.size - 2)
    return Summary(results.map { it.percent }.average(), last, prev?.let { last - it }, results.size)
}

/** Weekly averages, oldest first: (weekStart, percent). */
fun weeklySeries(results: List<WeeklyResult>): List<Pair<String, Double>> =
    results.groupBy { it.weekStart }.toSortedMap().map { (w, xs) -> w to xs.map { it.percent }.average() }

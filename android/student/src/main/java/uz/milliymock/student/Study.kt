package uz.milliymock.student

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.AppCard
import uz.milliymock.core.Confetti
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.ErrorBox
import uz.milliymock.core.Good
import uz.milliymock.core.Group
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Http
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
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

/* ======================================================= ⚡ Kimyo chaqmoq */

class QuizQ(val id: String, val idx: Int, val topic: String, val question: String, val options: List<String>, choice: Int?, correct: Boolean?, answer: Int?, explanation: String?) {
    var choice by mutableStateOf(choice)
    var correct by mutableStateOf(correct)
    var answer by mutableStateOf(answer)
    var explanation by mutableStateOf(explanation)
}

data class Leader(val rank: Int, val name: String, val points: Int)
data class QuizStats(val points: Int, val answered: Int, val accuracy: Int?, val today: Int, val streak: Int, val leaders: List<Leader>)
data class Quiz(val nextAt: Long, val questions: List<QuizQ>, val stats: QuizStats)

private fun iso(s: String?) = runCatching { java.time.Instant.parse(s).toEpochMilli() }.getOrDefault(0L)

private fun parseQuiz(o: JSONObject): Quiz {
    val s = o.getJSONObject("stats")
    return Quiz(
        nextAt = iso(o.optString("nextAt")),
        questions = o.optJSONArray("questions").mapObj { q ->
            val opts = q.getJSONArray("options")
            QuizQ(
                q.getString("id"), q.optInt("idx"), q.optString("topic"), q.optString("question"), (0 until opts.length()).map { opts.getString(it) },
                if (q.isNull("choice")) null else q.optInt("choice"), if (q.isNull("correct")) null else q.optBoolean("correct"),
                if (q.isNull("answer")) null else q.optInt("answer"), q.str("explanation"),
            )
        },
        stats = QuizStats(s.optInt("points"), s.optInt("answered"), if (s.isNull("accuracy")) null else s.optInt("accuracy"), s.optInt("today"), s.optInt("streak"), s.optJSONArray("leaders").mapObj { Leader(it.optInt("rank"), it.optString("name"), it.optInt("points")) }),
    )
}

@Composable
fun QuizTab(store: SessionStore) {
    var quiz by remember { mutableStateOf<Quiz?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var party by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(nonce) {
        try {
            quiz = parseQuiz(store.authed("GET", "/api/school/student/quiz") as JSONObject)
            error = null
        } catch (e: ApiError) {
            error = e.message
        }
    }
    LaunchedEffect(Unit) {
        while (true) {
            delay(1000)
            now = System.currentTimeMillis()
            val q = quiz
            // A new hour: fetch the fresh questions (the AI needs a minute, so retry a little later too).
            if (q != null && now > q.nextAt + 5_000 && (now - q.nextAt) % 60_000 < 1000) nonce++
        }
    }
    val q = quiz
    when {
        q == null && error != null -> ErrorBox(error!!) { nonce++ }
        q == null -> Loading()
        else -> Box(Modifier.fillMaxSize()) {
            LazyColumn(Modifier.fillMaxSize()) {
                item { HeroHeader("⚡ Kimyo chaqmoq", "Har soatda 5 ta yangi savol", "AI organik va aralash kimyodan savol tuzadi. Har to‘g‘ri javob +10 ball, 5/5 — yana +10!") }
                item {
                    Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatTile("Ball", "${q.stats.points}", Modifier.weight(1f))
                        StatTile("🔥 Seriya", "${q.stats.streak} kun", Modifier.weight(1f), if (q.stats.streak >= 3) Mid else null)
                        StatTile("Bugun", "${q.stats.today} ✓", Modifier.weight(1f), Good)
                        StatTile("Aniqlik", q.stats.accuracy?.let { "$it%" } ?: "—", Modifier.weight(1f))
                    }
                }
                item {
                    val left = ((q.nextAt - now) / 1000).coerceAtLeast(0)
                    AppCard(Modifier.padding(horizontal = 16.dp)) {
                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("⏱", fontSize = 26.sp)
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text("Keyingi savollar", fontWeight = FontWeight.SemiBold)
                                Text(if (left > 0) "%02d:%02d dan keyin".format(left / 60, left % 60) else "Tayyorlanmoqda… biroz kuting", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            val done = q.questions.count { it.choice != null }
                            if (q.questions.isNotEmpty()) Pill("$done/${q.questions.size}")
                        }
                    }
                }
                if (q.questions.isEmpty()) item { EmptyBox("🧪", "Savollar tayyorlanmoqda", "AI agent birinchi savollarni yozyapti. 1–2 daqiqadan so‘ng pastga tortib yangilang.") }
                itemsIndexed(q.questions, key = { _, it -> it.id }) { _, item ->
                    QuestionCard(item) { choice ->
                        scope.launch {
                            try {
                                val r = store.authed("POST", "/api/school/student/quiz", JSONObject().put("questionId", item.id).put("choice", choice)) as JSONObject
                                item.choice = r.optInt("choice")
                                item.correct = r.optBoolean("correct")
                                item.answer = r.optInt("answer")
                                item.explanation = r.str("explanation")
                                if (item.correct == true) party++
                                if (q.questions.all { it.choice != null }) nonce++ // refresh points & leaders
                            } catch (e: ApiError) {
                                error = e.message
                            }
                        }
                    }
                }
                if (q.stats.leaders.isNotEmpty()) {
                    item { SectionTitle("🏆 Haftalik reyting") }
                    items(q.stats.leaders, key = { "l" + it.rank }) { l ->
                        Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(when (l.rank) { 1 -> "🥇"; 2 -> "🥈"; 3 -> "🥉"; else -> "${l.rank}." }, fontSize = 18.sp, modifier = Modifier.width(36.dp))
                            Text(l.name, Modifier.weight(1f), fontWeight = if (l.rank <= 3) FontWeight.SemiBold else FontWeight.Normal)
                            Text("${l.points}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
                item { Spacer(Modifier.height(24.dp)) }
            }
            if (party > 0) key(party) { Confetti() }
        }
    }
}

@Composable
private fun key(k: Any, content: @Composable () -> Unit) = androidx.compose.runtime.key(k) { content() }

@Composable
private fun QuestionCard(q: QuizQ, onPick: (Int) -> Unit) {
    var sending by remember(q.id) { mutableStateOf(false) }
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(30.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary), contentAlignment = Alignment.Center) { Text("${q.idx}", color = Color.White, fontWeight = FontWeight.Bold) }
                Spacer(Modifier.width(8.dp))
                Pill(if (q.topic == "organik") "🧬 Organik" else "⚗️ Aralash", if (q.topic == "organik") Good else Mid)
                Spacer(Modifier.weight(1f))
                when (q.correct) {
                    true -> Text("✅ +10", color = Good, fontWeight = FontWeight.Bold)
                    false -> Text("❌", fontSize = 18.sp)
                    null -> {}
                }
            }
            Spacer(Modifier.height(10.dp))
            Text(q.question, fontSize = 16.sp, lineHeight = 22.sp)
            Spacer(Modifier.height(10.dp))
            q.options.forEachIndexed { i, opt ->
                val answered = q.choice != null
                val isRight = answered && q.answer == i
                val isMine = q.choice == i
                val color = when {
                    isRight -> Good
                    isMine -> Low
                    else -> MaterialTheme.colorScheme.outlineVariant
                }
                Row(
                    Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(12.dp))
                        .border(BorderStroke(if (isRight || isMine) 2.dp else 1.dp, color), RoundedCornerShape(12.dp))
                        .background(if (isRight) Good.copy(alpha = 0.10f) else if (isMine) Low.copy(alpha = 0.08f) else Color.Transparent)
                        .clickable(enabled = !answered && !sending) { sending = true; onPick(i) }
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("ABCD"[i].toString(), fontWeight = FontWeight.Bold, color = if (isRight || isMine) color else MaterialTheme.colorScheme.primary, modifier = Modifier.width(24.dp))
                    Text(opt, Modifier.weight(1f))
                    if (isRight) Text("✓", color = Good, fontWeight = FontWeight.Bold)
                }
            }
            if (sending && q.choice == null) LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 6.dp))
            q.explanation?.takeIf { it.isNotBlank() && q.choice != null }?.let {
                Spacer(Modifier.height(8.dp))
                Text("💡 $it", fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/* ======================================================= ❓ Ustozga savol */

data class MyQuestion(val id: String, val groupName: String, val text: String, val imageUrl: String?, val status: String, val answer: String?, val createdAt: String, val aiAt: String?)

/** Picked photo → JPEG, longest side ≤ 1600 px (keeps uploads small on mobile data). */
private suspend fun compress(ctx: android.content.Context, uri: Uri): ByteArray = withContext(Dispatchers.IO) {
    val src = ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) } ?: throw ApiError(0, "bad_image", "Rasmni o‘qib bo‘lmadi.")
    val scale = minOf(1f, 1600f / maxOf(src.width, src.height))
    val bmp = if (scale < 1f) Bitmap.createScaledBitmap(src, (src.width * scale).toInt(), (src.height * scale).toInt(), true) else src
    ByteArrayOutputStream().also { bmp.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
}

@Composable
fun AskTab(groups: List<Group>, store: SessionStore) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<MyQuestion>?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var groupId by remember { mutableStateOf(groups.firstOrNull()?.id) }
    var text by remember { mutableStateOf("") }
    var image by remember { mutableStateOf<Uri?>(null) }
    var preview by remember { mutableStateOf<Bitmap?>(null) }
    var busy by remember { mutableStateOf(false) }
    var progress by remember { mutableStateOf(0f) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { u -> image = u }
    LaunchedEffect(image) {
        preview = image?.let { u -> withContext(Dispatchers.IO) { runCatching { ctx.contentResolver.openInputStream(u)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = 4 }) } }.getOrNull() } }
    }
    LaunchedEffect(nonce) {
        try {
            val o = store.authed("GET", "/api/school/student/questions") as JSONObject
            list = o.optJSONArray("questions").mapObj { MyQuestion(it.getString("id"), it.optString("groupName"), it.optString("text"), it.str("imageUrl"), it.optString("status"), it.str("answer"), it.optString("createdAt"), it.str("aiAt")) }
        } catch (e: ApiError) {
            msg = false to (e.message ?: "Xatolik")
            if (list == null) list = emptyList()
        }
    }
    LazyColumn(Modifier.fillMaxSize().imePadding()) {
        item { HeroHeader("❓ Ustozga savol", "Tushunmagan masalangizni yuboring", "Rasmga olib, savolingizni yozing. Ustoz 2 soat ichida javob bera olmasa, AI yordamchi yechib beradi.") }
        if (groups.isEmpty()) {
            item { EmptyBox("👥", "Guruh yo‘q", "Savol yuborish uchun avval o‘qituvchingiz sizni guruhga qo‘shishi kerak.") }
            return@LazyColumn
        }
        item {
            AppCard(Modifier.padding(16.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (groups.size > 1) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        groups.forEach { g -> FilterChip(selected = groupId == g.id, onClick = { groupId = g.id }, label = { Text(g.name) }) }
                    }
                    OutlinedTextField(text, { text = it.take(2000) }, placeholder = { Text("Masalan: 5-masalada nega javob 22,4 l chiqadi?") }, modifier = Modifier.fillMaxWidth(), minLines = 3, shape = RoundedCornerShape(12.dp))
                    preview?.let {
                        Box {
                            Image(it.asImageBitmap(), null, Modifier.fillMaxWidth().height(180.dp).clip(RoundedCornerShape(12.dp)), contentScale = ContentScale.Crop)
                            TextButton(onClick = { image = null }, modifier = Modifier.align(Alignment.TopEnd)) { Text("✕ Olib tashlash") }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { pick.launch("image/*") }, enabled = !busy, shape = RoundedCornerShape(12.dp)) { Text(if (image == null) "📷 Rasm qo‘shish" else "📷 Boshqa rasm") }
                        Button(
                            enabled = !busy && text.isNotBlank() && groupId != null,
                            onClick = {
                                busy = true
                                msg = null
                                progress = 0f
                                scope.launch {
                                    try {
                                        var path: String? = null
                                        image?.let { u ->
                                            val bytes = compress(ctx, u)
                                            val up = store.authed("POST", "/api/school/student/questions", JSONObject().put("action", "upload").put("mime", "image/jpeg").put("size", bytes.size)) as JSONObject
                                            Http.putFile(up.getString("uploadUrl"), "image/jpeg", bytes.size.toLong(), ByteArrayInputStream(bytes)) { progress = it }
                                            path = up.getString("path")
                                        }
                                        store.authed("POST", "/api/school/student/questions", JSONObject().put("action", "ask").put("groupId", groupId).put("text", text.trim()).put("imagePath", path ?: JSONObject.NULL))
                                        text = ""
                                        image = null
                                        msg = true to "Yuborildi! Javob kelganda bildirishnoma olasiz."
                                        nonce++
                                    } catch (e: ApiError) {
                                        msg = false to (e.message ?: "Xatolik")
                                    } finally {
                                        busy = false
                                    }
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                        ) { Text("Yuborish") }
                    }
                    if (busy && image != null) LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
                    msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                }
            }
        }
        val l = list
        if (l == null) item { Loading() }
        else if (l.isNotEmpty()) item { SectionTitle("Savollarim") }
        items(l.orEmpty(), key = { it.id }) { q ->
            AppCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        when (q.status) {
                            "answered" -> Pill("👩‍🏫 Ustoz javobi", Good)
                            "ai" -> Pill("🤖 AI yechimi", MaterialTheme.colorScheme.primary)
                            else -> Pill("⏳ Kutilmoqda", Mid)
                        }
                        Spacer(Modifier.weight(1f))
                        Text("${q.groupName} · ${shortTime(q.createdAt)}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(q.text)
                    q.imageUrl?.let { Spacer(Modifier.height(8.dp)); NetImage(it, 200.dp, Modifier.fillMaxWidth()) }
                    if (q.answer != null) {
                        Spacer(Modifier.height(10.dp))
                        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant).padding(12.dp)) { Text(q.answer, fontSize = 15.sp) }
                    } else {
                        Text("Ustoz ${shortTime(q.aiAt)} gacha javob bermasa, AI yechib beradi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
                        TextButton(onClick = {
                            scope.launch {
                                try { store.authed("POST", "/api/school/student/questions", JSONObject().put("action", "delete").put("id", q.id)); nonce++ } catch (e: ApiError) { msg = false to (e.message ?: "Xatolik") }
                            }
                        }) { Text("O‘chirish") }
                    }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
}

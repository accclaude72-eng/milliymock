package uz.milliymock.teacher

import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.BentoCard
import uz.milliymock.core.EmptyBox
import uz.milliymock.core.ErrorBox
import uz.milliymock.core.Http
import uz.milliymock.core.PremiumLoading
import uz.milliymock.core.ProTopBar
import uz.milliymock.core.SessionStore
import uz.milliymock.core.mapObj

private data class Subj(val code: String, val total: Int, val topics: List<Pair<String, Int>>)

/** Keeps the print WebView alive until the system print dialog has taken the document. */
private var printing: WebView? = null

/** Opens the system print dialog for [html]: the teacher prints it or saves it as PDF. */
fun printHtml(ctx: Context, title: String, html: String) {
    val wv = WebView(ctx)
    printing = wv
    wv.webViewClient = object : WebViewClient() {
        override fun onPageFinished(view: WebView, url: String?) {
            val pm = ctx.getSystemService(Context.PRINT_SERVICE) as PrintManager
            val name = "BEST · $title"
            pm.print(name, view.createPrintDocumentAdapter(name), PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
        }
    }
    wv.loadDataWithBaseURL(Http.BASE + "/", html, "text/html", "utf-8", null)
}

private val SUBJECT_NAMES = mapOf("kimyo" to "Kimyo", "biologiya" to "Biologiya")

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ExamScreen(store: SessionStore, groups: List<TGroup>, onBack: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var subjects by remember { mutableStateOf<List<Subj>?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var nonce by remember { mutableIntStateOf(0) }
    var groupId by remember { mutableStateOf(groups.firstOrNull()?.id) }
    var subject by remember { mutableStateOf<String?>(null) }
    var topics by remember { mutableStateOf(setOf<String>()) }
    var title by remember { mutableStateOf("Nazorat ishi") }
    var count by remember { mutableIntStateOf(20) }
    var variants by remember { mutableIntStateOf(2) }
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    val tick = uz.milliymock.core.rememberTick()

    LaunchedEffect(nonce) {
        err = null
        subjects = null
        try {
            val o = store.authed("GET", "/api/school/teacher/exam") as JSONObject
            val list = o.optJSONArray("subjects").mapObj { s -> Subj(s.getString("code"), s.optInt("total"), s.optJSONArray("topics").mapObj { it.optString("name") to it.optInt("count") }) }
            subjects = list
            val gs = groups.find { it.id == groupId }?.subject?.lowercase()
            subject = list.find { gs != null && (it.code == gs || gs.startsWith(it.code.take(4))) }?.code ?: list.firstOrNull()?.code
        } catch (e: ApiError) {
            err = e.message
        } catch (_: Exception) {
            err = "Internet aloqasini tekshiring"
        }
    }

    Column(Modifier.fillMaxSize()) {
        ProTopBar("PDF imtihon", "Bazadagi haqiqiy savollardan, variantlar bilan", onBack = onBack)
        val list = subjects
        when {
            err != null -> ErrorBox(err!!) { nonce++ }
            list == null -> PremiumLoading()
            groups.isEmpty() -> EmptyBox("👥", "Guruh yo‘q", "Avval guruh yarating — imtihon guruh nomi bilan chiqadi.")
            list.isEmpty() -> EmptyBox("📄", "Bazada ochiq savol yo‘q", "Imtihon faqat javoblari ochilgan kitobchalardagi savollardan tuziladi. Admin kitobchani nashr qilib, javoblarini ochgach shu yerda chiqadi.")
            else -> {
                val s = list.find { it.code == subject } ?: list.first()
                val available = if (topics.isEmpty()) s.total else s.topics.filter { it.first in topics }.sumOf { it.second }
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item { Spacer(Modifier.height(4.dp)) }
                    if (groups.size > 1) item {
                        BentoCard(Modifier.fillMaxWidth(), eyebrow = "Guruh") {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                groups.forEach { g -> FilterChip(selected = g.id == groupId, onClick = { groupId = g.id }, label = { Text(g.name) }) }
                            }
                        }
                    }
                    item {
                        BentoCard(Modifier.fillMaxWidth(), eyebrow = "Fan va mavzular") {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                list.forEach { x -> FilterChip(selected = x.code == s.code, onClick = { subject = x.code; topics = emptySet() }, label = { Text("${SUBJECT_NAMES[x.code] ?: x.code} · ${x.total}") }) }
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(if (topics.isEmpty()) "Hamma mavzulardan aralash. Tanlash uchun bosing:" else "${topics.size} ta mavzu tanlandi", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                s.topics.forEach { (t, n) -> FilterChip(selected = t in topics, onClick = { topics = if (t in topics) topics - t else topics + t }, label = { Text("$t · $n") }) }
                            }
                        }
                    }
                    item {
                        BentoCard(Modifier.fillMaxWidth(), eyebrow = "Imtihon") {
                            OutlinedTextField(title, { title = it.take(140) }, label = { Text("Sarlavha") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                            Spacer(Modifier.height(10.dp))
                            Stepper("Savollar soni", count.coerceAtMost(available.coerceAtLeast(5)), 5, available.coerceIn(5, 100), 5) { count = it }
                            Stepper("Variantlar", variants, 1, 6, 1) { variants = it }
                            Text("Har variantda savollar va javob variantlari aralashadi. Oxirgi sahifa — faqat sizga: javoblar kaliti.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    item {
                        Button(
                            onClick = {
                                busy = true
                                msg = null
                                scope.launch {
                                    try {
                                        val body = JSONObject().put("groupId", groupId).put("title", title.ifBlank { "Nazorat ishi" }).put("subject", s.code).put("topics", JSONArray(topics.toList())).put("count", count.coerceAtMost(available.coerceAtLeast(5))).put("variants", variants)
                                        val r = store.authed("POST", "/api/school/teacher/exam", body) as JSONObject
                                        tick()
                                        printHtml(ctx, title, r.getString("html"))
                                        msg = true to "${r.optInt("questions")} ta savol × ${r.optInt("variants")} variant tayyor. Ochilgan oynada «PDF sifatida saqlash» yoki printerni tanlang."
                                    } catch (e: ApiError) {
                                        msg = false to (e.message ?: "Xatolik")
                                    } catch (_: Exception) {
                                        msg = false to "Internet aloqasini tekshiring"
                                    }
                                    busy = false
                                }
                            },
                            enabled = !busy && groupId != null && available >= 1,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth().height(54.dp),
                        ) {
                            if (busy) CircularProgressIndicator(Modifier.width(20.dp).height(20.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                            else { Icon(Icons.Rounded.PictureAsPdf, null); Spacer(Modifier.width(8.dp)); Text("PDF tayyorlash", fontWeight = FontWeight.SemiBold) }
                        }
                    }
                    item { msg?.let { (ok, t) -> Text(t, color = if (ok) uz.milliymock.core.Good else MaterialTheme.colorScheme.error, fontSize = 13.sp) } }
                    item { Spacer(Modifier.height(24.dp)) }
                }
            }
        }
    }
}

@Composable
private fun Stepper(label: String, value: Int, min: Int, max: Int, step: Int, onChange: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f), fontWeight = FontWeight.Medium)
        FilledTonalIconButton(onClick = { onChange((value - step).coerceAtLeast(min)) }, enabled = value > min) { Icon(Icons.Rounded.Remove, "Kamaytirish") }
        Text("$value", Modifier.width(44.dp), fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        FilledTonalIconButton(onClick = { onChange((value + step).coerceAtMost(max)) }, enabled = value < max) { Icon(Icons.Rounded.Add, "Ko‘paytirish") }
    }
}

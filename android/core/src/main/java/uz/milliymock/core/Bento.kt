package uz.milliymock.core

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

/*
 * Bento dashboard cards built only from real data the apps already load (schedule, attendance,
 * results, tests, A+ path, announcements). A card with no data says so plainly — no fake numbers.
 */

/** Ticks once a minute so countdowns stay fresh without redrawing every frame. */
@Composable
fun rememberNow(): Long {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(60_000); now = System.currentTimeMillis() } }
    return now
}

fun untilText(ms: Long): String {
    val m = (ms / 60_000).coerceAtLeast(0)
    return when {
        m < 1 -> "hozir"
        m < 60 -> "$m daqiqa"
        m < 24 * 60 -> "${m / 60} soat ${m % 60} daq"
        else -> "${m / (24 * 60)} kun ${(m / 60) % 24} soat"
    }
}

private fun dayTime(ms: Long): String {
    val z = java.time.Instant.ofEpochMilli(ms).atZone(TASHKENT)
    val today = java.time.LocalDate.now(TASHKENT)
    val d = when (z.toLocalDate()) { today -> "Bugun"; today.plusDays(1) -> "Ertaga"; else -> "${WEEKDAYS[z.dayOfWeek.value - 1]}, ${z.dayOfMonth}.${"%02d".format(z.monthValue)}" }
    return "$d ${"%02d:%02d".format(z.hour, z.minute)}"
}

/** Wide card: the next lesson from the weekly schedule with a live countdown. */
@Composable
fun NextLessonBento(lessons: List<LessonItem>, modifier: Modifier = Modifier) {
    val now = rememberNow()
    val next = lessons.mapNotNull { l -> nextLessonStart(l, now)?.let { l to it } }.minByOrNull { it.second }
    BentoCard(modifier, eyebrow = "Keyingi dars", accent = MaterialTheme.colorScheme.primary) {
        if (next == null) {
            Text("Jadval hali kiritilmagan", fontWeight = FontWeight.SemiBold)
            Text("O‘qituvchi dars kunlarini belgilagach shu yerda chiqadi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            val (l, at) = next
            Text(l.title.ifBlank { "Dars" }, fontSize = 19.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("${l.groupName} · ${dayTime(at)}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                Text("⏱", fontSize = 15.sp)
                Spacer(Modifier.padding(3.dp))
                Text("${untilText(at - now)} qoldi", fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
            }
        }
    }
}

/** Attendance rate with present/absent counts. */
@Composable
fun AttendanceBento(a: Attendance?, modifier: Modifier = Modifier) {
    BentoCard(modifier.heightIn(min = 128.dp), eyebrow = "Davomat", accent = Good) {
        if (a == null || a.rate == null) {
            BigNumber("—", "Hali yo‘qlama olinmagan")
        } else {
            BigNumber("${a.rate}%", "${a.present} keldi · ${a.absent} kelmadi", if (a.rate >= 85) Good else if (a.rate >= 60) Mid else Low)
            Spacer(Modifier.height(8.dp))
            ProgressLine(a.rate / 100f, if (a.rate >= 85) Good else if (a.rate >= 60) Mid else Low)
        }
    }
}

/** The latest weekly result and its change against the week before. */
@Composable
fun LastResultBento(results: List<WeeklyResult>, modifier: Modifier = Modifier) {
    val s = summarize(results)
    val last = results.maxByOrNull { it.weekStart }
    BentoCard(modifier.heightIn(min = 128.dp), eyebrow = "So‘nggi natija", accent = MaterialTheme.colorScheme.primary) {
        if (s.last == null || last == null) {
            BigNumber("—", "Hali natija yo‘q")
        } else {
            BigNumber("${Math.round(s.last)}%", last.title.ifBlank { weekLabel(last.weekStart) }, scoreColor(s.last))
            s.change?.let { c ->
                Spacer(Modifier.height(6.dp))
                Text((if (c > 0) "▲ +" else if (c < 0) "▼ " else "• ") + fmtNum(Math.round(c * 10) / 10.0) + "% o‘tgan haftaga", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (c > 0) Good else if (c < 0) Low else MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** The nearest upcoming test with its countdown. */
@Composable
fun NextTestBento(tests: List<TestItem>, modifier: Modifier = Modifier) {
    val now = rememberNow()
    val t = tests.filter { it.startsAt > now }.minByOrNull { it.startsAt }
    BentoCard(modifier.heightIn(min = 128.dp), eyebrow = "Yaqin test", accent = Mid) {
        if (t == null) {
            BigNumber("—", "Rejalashtirilgan test yo‘q")
        } else {
            Text(untilText(t.startsAt - now), fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.4).sp, maxLines = 1)
            Text(t.title, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** Progress along the A+ certificate path. */
@Composable
fun APlusBento(progress: Float, earned: Boolean, hint: String, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null) {
    BentoCard(modifier.heightIn(min = 128.dp), eyebrow = "A+ yo‘li", accent = BA.Violet, onClick = onClick) {
        BigNumber(if (earned) "A+" else "${Math.round(progress * 100)}%", hint, if (earned) Good else MaterialTheme.colorScheme.onSurface)
        Spacer(Modifier.height(8.dp))
        ProgressLine(progress, BA.Violet)
    }
}

/** Latest announcements from teachers and the centre. */
@Composable
fun AnnouncementsBento(inbox: List<InboxItem>, modifier: Modifier = Modifier) {
    if (inbox.isEmpty()) return
    BentoCard(modifier, eyebrow = "E’lonlar", accent = BA.Teal) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            inbox.take(3).forEach { n ->
                Column {
                    Text(n.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (n.body.isNotBlank()) Text(n.body, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

/** Standard Bento layout helpers: a full-width row and a two-column row with even gaps. */
@Composable
fun BentoWide(content: @Composable (Modifier) -> Unit) {
    content(Modifier.padding(horizontal = 16.dp, vertical = 5.dp).fillMaxWidth())
}

@Composable
fun BentoPair(left: @Composable (Modifier) -> Unit, right: @Composable (Modifier) -> Unit) {
    Row(Modifier.padding(horizontal = 16.dp, vertical = 5.dp).height(androidx.compose.foundation.layout.IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        left(Modifier.weight(1f).fillMaxHeight())
        right(Modifier.weight(1f).fillMaxHeight())
    }
}

/** Teacher: today's lessons across all groups, in time order, with what is next highlighted. */
@Composable
fun TodayLessonsBento(lessons: List<LessonItem>, modifier: Modifier = Modifier, onOpen: (LessonItem) -> Unit = {}) {
    val now = rememberNow()
    val today = java.time.LocalDate.now(TASHKENT).dayOfWeek.value
    val list = lessons.filter { today in it.weekdays }.sortedBy { it.time }
    val nowHm = java.time.Instant.ofEpochMilli(now).atZone(TASHKENT).let { "%02d:%02d".format(it.hour, it.minute) }
    BentoCard(modifier, eyebrow = "Bugungi darslar · ${list.size}", accent = MaterialTheme.colorScheme.primary) {
        if (list.isEmpty()) {
            Text("Bugun jadvalda dars yo‘q", fontWeight = FontWeight.SemiBold)
            Text("Dars kunlarini guruh → «Jadval» bo‘limida belgilang.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            val nextIdx = list.indexOfFirst { it.time >= nowHm }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                list.forEachIndexed { i, l ->
                    val past = l.time < nowHm
                    Row(Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(14.dp)).background(if (i == nextIdx) MaterialTheme.colorScheme.primary.copy(alpha = 0.08f) else androidx.compose.ui.graphics.Color.Transparent).clickable { onOpen(l) }.padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                        Text(l.time, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, color = if (past) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface, modifier = Modifier.width(58.dp))
                        Column(Modifier.weight(1f)) {
                            Text(l.groupName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, color = if (past) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface)
                            Text(l.title, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Text(if (past) "o‘tdi" else if (i == nextIdx) "keyingi" else "", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = if (i == nextIdx) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

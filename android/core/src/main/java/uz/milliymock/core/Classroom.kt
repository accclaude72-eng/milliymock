package uz.milliymock.core

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

/* ---------------------------------------------------------------- attendance */

data class AttendanceDay(val day: String, val present: Boolean)
data class Attendance(val present: Int, val absent: Int, val rate: Int?, val recent: List<AttendanceDay>)

fun parseAttendance(o: JSONObject?): Attendance? {
    if (o == null) return null
    return Attendance(
        present = o.optInt("present"),
        absent = o.optInt("absent"),
        rate = if (o.isNull("rate")) null else o.optInt("rate"),
        recent = o.optJSONArray("recent").mapObj { AttendanceDay(it.optString("day"), it.optBoolean("present")) },
    )
}

/** Last 30 days of attendance: rate + a row of dots (green = came, red = missed), newest on the right. */
@Composable
fun AttendanceCard(a: Attendance, who: String = "Davomat") {
    if (a.present + a.absent == 0) return
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("📅 $who · 30 kun", fontWeight = FontWeight.SemiBold)
                    Text("Keldi: ${a.present} · Kelmadi: ${a.absent}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                a.rate?.let { Text("$it%", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = if (it >= 90) Good else if (it >= 75) Mid else Low) }
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                a.recent.reversed().forEach { d ->
                    Box(Modifier.size(14.dp).clip(CircleShape).background(if (d.present) Good else Low))
                }
            }
        }
    }
}

/* ---------------------------------------------------------------- credentials */

fun copyText(ctx: Context, label: String, text: String) {
    (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText(label, text))
}

fun shareText(ctx: Context, text: String) {
    ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Ulashish"))
}

/** Shown once after a login is generated: copy or share it (Telegram, SMS…). */
@Composable
fun CredentialsDialog(name: String, login: String, password: String, forStudent: Boolean, onClose: () -> Unit) {
    val ctx = LocalContext.current
    val text = if (forStudent) "Best — o‘quvchi ilovasi\nO‘quvchi: $name\nLogin: $login\nParol: $password\nOta-ona ilovasiga ham shu login va parol bilan kiriladi.\nIlova: ${Http.BASE}/ilovalar"
    else "Best — o‘qituvchi ilovasi\nO‘qituvchi: $name\nLogin: $login\nParol: $password"
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("✅ $name") },
        text = {
            Column {
                Text("Parol faqat hozir ko‘rsatiladi. Nusxa oling yoki ulashing.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(12.dp))
                OutlineBox(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp)) {
                        Text("Login", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(login, fontSize = 22.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                        Spacer(Modifier.height(8.dp))
                        Text("Parol", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(password, fontSize = 22.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { shareText(ctx, text) }) { Text("Ulashish") } },
        dismissButton = {
            Row {
                TextButton(onClick = { copyText(ctx, "login", text) }) { Text("Nusxa") }
                TextButton(onClick = onClose) { Text("Yopish") }
            }
        },
    )
}

/** "2026-12-11T09:30:00Z" → "11.12 14:30" in Tashkent time. */
fun shortTime(iso: String?): String = runCatching {
    val t = java.time.Instant.parse(iso).atZone(java.time.ZoneId.of("Asia/Tashkent"))
    "%02d.%02d %02d:%02d".format(t.dayOfMonth, t.monthValue, t.hour, t.minute)
}.getOrDefault("")

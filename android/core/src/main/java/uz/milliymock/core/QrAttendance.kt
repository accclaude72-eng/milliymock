package uz.milliymock.core

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import kotlinx.coroutines.delay
import org.json.JSONObject

/** Draws [text] as a QR code (black on white, with a quiet zone). */
@Composable
fun QrImage(text: String, modifier: Modifier = Modifier) {
    val m = remember(text) { QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M, EncodeHintType.MARGIN to 2)) }
    Canvas(modifier.aspectRatio(1f).background(Color.White)) {
        val cell = size.width / m.width
        for (y in 0 until m.height) for (x in 0 until m.width) if (m[x, y]) drawRect(Color.Black, Offset(x * cell, y * cell), Size(cell + 0.6f, cell + 0.6f))
    }
}

/** Button shown above the roll call (today only). */
@Composable
fun QrRollCallButton(onClick: () -> Unit) {
    Button(onClick = onClick, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp).height(52.dp), shape = RoundedCornerShape(14.dp)) {
        Icon(Icons.Rounded.QrCode2, null)
        Spacer(Modifier.width(8.dp))
        Text("QR yo‘qlama — o‘quvchilar o‘zi belgilaydi", fontWeight = FontWeight.SemiBold)
    }
}

/**
 * Full-screen QR roll call: the code changes every 30 s, students scan it in their app (or type the 6
 * digits) and appear in the list live. The screen stays on while it is open.
 */
@Composable
fun QrRollCall(groupId: String, store: SessionStore, onClose: () -> Unit) {
    var qr by remember { mutableStateOf<String?>(null) }
    var code by remember { mutableStateOf("") }
    var refreshAt by remember { mutableLongStateOf(0L) }
    var present by remember { mutableStateOf<List<String>>(emptyList()) }
    var total by remember { mutableStateOf(0) }
    var err by remember { mutableStateOf<String?>(null) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val view = LocalView.current
    DisposableEffect(Unit) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }
    LaunchedEffect(Unit) {
        while (true) {
            try {
                val o = store.authed("GET", "/api/school/teacher/attendance?groupId=$groupId&qr=1") as JSONObject
                qr = o.getString("qr")
                code = o.optString("code")
                refreshAt = System.currentTimeMillis() + o.optLong("refreshInMs", 30_000)
                val roll = o.optJSONObject("roll")
                val rows = roll?.optJSONArray("rows").mapObj { it }
                total = rows.size
                present = rows.filter { !it.isNull("present") && it.optBoolean("present") }.map { it.optString("name") }
                err = null
            } catch (e: ApiError) {
                err = e.message ?: "Xatolik"
            } catch (_: Exception) {
                err = "Internet aloqasini tekshiring"
            }
            // Poll every 3 s for new arrivals; fetch right after the code turns over.
            val wait = (refreshAt - System.currentTimeMillis()).coerceIn(300, 3_000)
            delay(wait)
        }
    }
    LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(250) } }
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(Modifier.fillMaxSize()) {
                Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f).padding(start = 8.dp)) {
                        Text("QR yo‘qlama", fontWeight = FontWeight.Bold, fontSize = 20.sp)
                        Text("O‘quvchilar ilovada «Keldim» → skanerlaydi", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    IconButton(onClick = onClose) { Icon(Icons.Rounded.Close, "Yopish") }
                }
                Box(Modifier.fillMaxWidth().padding(horizontal = 32.dp, vertical = 8.dp), contentAlignment = Alignment.Center) {
                    val q = qr
                    if (q == null) {
                        Box(Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(24.dp)).shimmer(MaterialTheme.colorScheme.surfaceVariant))
                    } else {
                        Box(Modifier.clip(RoundedCornerShape(24.dp)).background(Color.White).padding(12.dp)) { QrImage(q, Modifier.fillMaxWidth()) }
                    }
                }
                Text(code.chunked(3).joinToString(" "), fontFamily = FontFamily.Monospace, fontWeight = FontWeight.ExtraBold, fontSize = 34.sp, letterSpacing = 4.sp, modifier = Modifier.align(Alignment.CenterHorizontally))
                val left = ((refreshAt - now).coerceAtLeast(0) / 1000f)
                LinearProgressIndicator(progress = { (left / 30f).coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth().padding(horizontal = 48.dp, vertical = 8.dp).height(4.dp).clip(RoundedCornerShape(2.dp)))
                Text("Kod ${left.toInt()} soniyadan so‘ng yangilanadi — rasmga olib yuborish ishlamaydi", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.align(Alignment.CenterHorizontally))
                err?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 6.dp)) }
                Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile("Keldi", "${present.size}", Modifier.weight(1f), Good)
                    StatTile("Hali yo‘q", "${(total - present.size).coerceAtLeast(0)}", Modifier.weight(1f))
                }
                LazyColumn(Modifier.weight(1f).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(present) { n ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(8.dp).clip(RoundedCornerShape(4.dp)).background(Good))
                            Spacer(Modifier.width(10.dp))
                            Text(n, fontWeight = FontWeight.Medium)
                        }
                    }
                }
                Text("Kelmaganlarni yopgandan so‘ng ro‘yxatda «Kelmadi» deb belgilang — ota-onaga xabar shunda boradi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(16.dp))
            }
        }
    }
}

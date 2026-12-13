package uz.milliymock.student

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.launch
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.BentoCard
import uz.milliymock.core.Good
import uz.milliymock.core.SessionStore

/**
 * "I'm here": the student scans the QR on the teacher's screen (Google's scanner, no camera permission
 * needed) or types its 6 digits, and is marked present at once.
 */
@Composable
fun CheckInBento(store: SessionStore, modifier: Modifier = Modifier, onDone: () -> Unit = {}) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var manual by remember { mutableStateOf(false) }
    var code by remember { mutableStateOf("") }
    val tick = uz.milliymock.core.rememberTick()

    fun send(body: JSONObject) {
        busy = true
        scope.launch {
            msg = try {
                val r = store.authed("POST", "/api/school/student/checkin", body) as JSONObject
                tick()
                onDone()
                true to (if (r.optBoolean("already")) "Siz bugun allaqachon belgilangansiz · ${r.optString("group")}" else "Belgilandi: ${r.optString("group")} — darsga keldingiz ✓")
            } catch (e: ApiError) {
                false to (e.message ?: "Xatolik")
            } catch (_: Exception) {
                false to "Internet aloqasini tekshiring"
            }
            busy = false
            if (msg?.first == true) { manual = false; code = "" }
        }
    }

    fun scan() {
        val opts = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
        GmsBarcodeScanning.getClient(ctx, opts).startScan()
            .addOnSuccessListener { b -> b.rawValue?.let { send(JSONObject().put("qr", it)) } }
            .addOnFailureListener { msg = false to "Skaner ochilmadi. Kodni qo‘lda kiriting." ; manual = true }
    }

    BentoCard(modifier, eyebrow = "Darsga keldim", accent = Good) {
        Text("O‘qituvchi ekranidagi QR kodni skanerlang — yo‘qlama o‘zi belgilanadi.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(10.dp))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { scan() }, enabled = !busy, shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(1f).height(48.dp)) {
                if (busy) CircularProgressIndicator(Modifier.padding(2.dp).width(18.dp).height(18.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                else { Icon(Icons.Rounded.QrCodeScanner, null); Spacer(Modifier.width(8.dp)); Text("Skanerlash", fontWeight = FontWeight.SemiBold) }
            }
            TextButton(onClick = { manual = !manual }) { Text("Kod bilan") }
        }
        if (manual) {
            Column(Modifier.padding(top = 8.dp)) {
                OutlinedTextField(
                    value = code,
                    onValueChange = { v -> code = v.filter(Char::isDigit).take(6); if (code.length == 6 && !busy) send(JSONObject().put("code", code)) },
                    label = { Text("6 xonali kod") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
        msg?.let { (ok, t) -> Text(t, color = if (ok) Good else MaterialTheme.colorScheme.error, fontSize = 13.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 8.dp)) }
    }
}

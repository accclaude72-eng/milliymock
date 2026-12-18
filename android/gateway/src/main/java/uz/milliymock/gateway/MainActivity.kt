package uz.milliymock.gateway

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import org.json.JSONObject
import uz.milliymock.core.AppCard
import uz.milliymock.core.Brands
import uz.milliymock.core.Good
import uz.milliymock.core.HeroHeader
import uz.milliymock.core.Http
import uz.milliymock.core.LoginScreen
import uz.milliymock.core.Low
import uz.milliymock.core.MilliyTheme
import uz.milliymock.core.StatTile

/** "BA SMS": turns the centre's always-online Android phone into the SMS sender for attendance, results and parent messages. */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            uz.milliymock.core.DesignedTheme("sms", Brands.Sms) {
                var linked by remember { mutableStateOf(Gateway.token(this) != null) }
                var deviceName by remember { mutableStateOf("${Build.MANUFACTURER} ${Build.MODEL}".take(60)) }
                if (!linked) {
                    LoginScreen(
                        appName = "SMS",
                        emoji = "📨",
                        intro = "Bu telefon markaz nomidan ota-onalarga SMS yuboradi: “Kelmadi”, test natijalari, mavzu o‘zlashtirish va ustoz xabarlari. Telefon doim zaryadda va internetda bo‘lsin.",
                        loginLabel = "Telefon nomi",
                        loginHint = deviceName,
                        passwordLabel = "Admin kodi",
                        footnote = "Faqat CEO (admin kodi egasi) ulay oladi. Kod telefonda saqlanmaydi.",
                    ) { name, code ->
                        val a = Http.call("POST", "/api/school/admin/login", JSONObject().put("code", code)) as JSONObject
                        val n = name.ifBlank { deviceName }
                        val r = Http.call("POST", "/api/sms/gateway", JSONObject().put("action", "register").put("adminToken", a.getString("token")).put("name", n)) as JSONObject
                        Gateway.save(this@MainActivity, r.getString("token"), n)
                        linked = true
                    }
                } else Dashboard { Gateway.stop(this); Gateway.forget(this); linked = false }
            }
        }
    }
}

@SuppressLint("BatteryLife")
@Composable
private fun Dashboard(onUnlink: () -> Unit) {
    val ctx = LocalContext.current
    val s by Gateway.state.collectAsState()
    var hasSms by remember { mutableStateOf(ContextCompat.checkSelfPermission(ctx, Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        hasSms = r[Manifest.permission.SEND_SMS] == true
        if (hasSms) Gateway.start(ctx)
    }
    val pm = ctx.getSystemService(PowerManager::class.java)
    var battery by remember { mutableStateOf(pm.isIgnoringBatteryOptimizations(ctx.packageName)) }
    var confirm by remember { mutableStateOf(false) }
    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        LazyColumn {
            item { HeroHeader("Markaz SMS telefoni", "📨 ${Gateway.name(ctx) ?: "BA SMS"}", if (s.running) "Ishlayapti — navbat har 10 soniyada tekshiriladi" else "To‘xtagan") }
            item {
                Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatTile("Yuborildi", "${s.sentToday}", Modifier.weight(1f), Good)
                    StatTile("Xato", "${s.failedToday}", Modifier.weight(1f), if (s.failedToday > 0) Low else MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            item {
                AppCard(Modifier.padding(horizontal = 16.dp)) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Sozlash", fontWeight = FontWeight.SemiBold)
                        Check(hasSms, "SMS yuborish ruxsati") {
                            ask.launch(buildList { add(Manifest.permission.SEND_SMS); if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS) }.toTypedArray())
                        }
                        Check(battery, "Batareya tejash o‘chirilgan (fonda ishlashi uchun)") {
                            ctx.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}")))
                            battery = true
                        }
                        Text("Maslahat: telefonni zaryadda qoldiring, Wi-Fi yoki mobil internet doim yoniq bo‘lsin. SIM-kartada SMS paketi bo‘lsin — kuniga 2000 tagacha SMS navbatga qo‘yiladi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        if (s.running) OutlinedButton(onClick = { Gateway.stop(ctx) }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("To‘xtatish") }
                        else Button(enabled = hasSms, onClick = { Gateway.start(ctx) }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Ishga tushirish") }
                        s.lastError?.let { Text("⚠️ $it", color = Low, fontSize = 13.sp) }
                    }
                }
            }
            item { SmsLimitCard() }
            item { Text("Oxirgi amallar", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(16.dp)) }
            items(s.log) { Text(it, fontFamily = FontFamily.Monospace, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp)) }
            item {
                TextButton(onClick = { confirm = true }, modifier = Modifier.padding(16.dp)) { Text(if (confirm) "Rostdan uzilsinmi? Yana bosing" else "Telefonni uzish", color = Low) }
                if (confirm) TextButton(onClick = onUnlink, modifier = Modifier.padding(horizontal = 16.dp)) { Text("Ha, uzish") }
            }
        }
    }
    androidx.compose.runtime.LaunchedEffect(hasSms) { if (hasSms && !s.running) Gateway.start(ctx) }
}

@Composable
private fun Check(ok: Boolean, label: String, fix: () -> Unit) {
    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
        Text(if (ok) "✅" else "⚠️", modifier = Modifier.padding(end = 8.dp))
        Text(label, Modifier.weight(1f), fontSize = 14.sp)
        if (!ok) TextButton(onClick = fix) { Text("Yoqish") }
    }
}

/**
 * Android asks "this app is sending a large number of SMS" after 30 SMS in 30 minutes. An app cannot
 * switch that off; it is a phone setting that can be raised once over USB (ADB). This card shows the
 * phone's current limit and the exact commands.
 */
@androidx.compose.runtime.Composable
private fun SmsLimitCard() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val max = remember { runCatching { Settings.Global.getString(ctx.contentResolver, "sms_outgoing_check_max_count") }.getOrNull()?.toIntOrNull() ?: 30 }
    val raised = max >= 1000
    AppCard(Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(if (raised) "✅ Android SMS chegarasi olib tashlangan ($max ta / 30 daqiqa)" else "⚠️ Android chegarasi: $max ta SMS / 30 daqiqa", fontWeight = FontWeight.SemiBold, color = if (raised) Good else Low)
            if (!raised) {
                Text("Undan ko‘p yuborilganda telefon «Ruxsat berish»ni so‘raydi — ekranda chiqqan oynada «Ruxsat berish»ni bosing. Chegarani butunlay olib tashlash uchun telefonni kompyuterga USB bilan ulab (USB debugging yoqilgan), bir marta quyidagilarni bajaring:", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("adb shell settings put global sms_outgoing_check_max_count 100000\nadb shell settings put global sms_outgoing_check_interval_ms 60000", fontFamily = FontFamily.Monospace, fontSize = 11.sp)
                Text("Sozlama telefon zavod holatiga qaytarilmaguncha saqlanadi. Operator ham juda tez yuborilgan SMSlarni to‘sishi mumkin, shuning uchun ilova har SMS orasida 1,5 soniya kutadi.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

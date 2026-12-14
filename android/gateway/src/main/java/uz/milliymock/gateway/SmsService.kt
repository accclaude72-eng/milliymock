package uz.milliymock.gateway

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.telephony.SmsManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import uz.milliymock.core.ApiError
import uz.milliymock.core.Http
import java.util.concurrent.ConcurrentHashMap

/** What the screen shows. */
data class GatewayState(val running: Boolean = false, val lastPoll: Long = 0, val sentToday: Int = 0, val failedToday: Int = 0, val lastError: String? = null, val log: List<String> = emptyList())

object Gateway {
    val state = MutableStateFlow(GatewayState())
    private fun prefs(c: Context) = c.getSharedPreferences("gateway", Context.MODE_PRIVATE)
    fun token(c: Context): String? = prefs(c).getString("token", null)
    fun name(c: Context): String? = prefs(c).getString("name", null)
    fun save(c: Context, token: String, name: String) = prefs(c).edit().putString("token", token).putString("name", name).apply()
    fun forget(c: Context) = prefs(c).edit().clear().apply()
    fun start(c: Context) { if (token(c) != null) ContextCompat.startForegroundService(c, Intent(c, SmsService::class.java)) }
    fun stop(c: Context) = c.stopService(Intent(c, SmsService::class.java))
    fun note(line: String) {
        val t = java.time.LocalTime.now().withNano(0)
        state.value = state.value.copy(log = (listOf("$t  $line") + state.value.log).take(60))
    }
}

/** Foreground service: every 10 s takes up to 10 queued SMS from the server, sends them from this SIM and reports back. */
class SmsService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val waits = ConcurrentHashMap<String, CompletableDeferred<Int>>()
    private var wake: PowerManager.WakeLock? = null
    private val sentReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            waits.remove(i.getStringExtra("key") ?: return)?.complete(resultCode)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("gw", "SMS shlyuz", NotificationManager.IMPORTANCE_LOW))
        ServiceCompat.startForeground(this, 7, notif("Ishga tushmoqda…"), if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING else 0)
        ContextCompat.registerReceiver(this, sentReceiver, IntentFilter(ACTION_SENT), ContextCompat.RECEIVER_NOT_EXPORTED)
        wake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ba:sms").apply { setReferenceCounted(false) }
        Gateway.state.value = Gateway.state.value.copy(running = true)
        scope.launch { loop() }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int) = START_STICKY

    override fun onDestroy() {
        scope.cancel()
        runCatching { unregisterReceiver(sentReceiver) }
        wake?.let { if (it.isHeld) it.release() }
        Gateway.state.value = Gateway.state.value.copy(running = false)
        super.onDestroy()
    }

    private fun notif(text: String): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, "gw").setSmallIcon(android.R.drawable.stat_notify_chat).setContentTitle("BA SMS ishlayapti").setContentText(text).setOngoing(true).setContentIntent(open).build()
    }

    private suspend fun loop() {
        var idle = 10_000L
        while (scope.isActive) {
            val token = Gateway.token(this) ?: run { stopSelf(); return }
            try {
                val o = Http.call("POST", "/api/sms/gateway", JSONObject().put("action", "pull"), bearer = token) as JSONObject
                val msgs = o.optJSONArray("messages") ?: JSONArray()
                Gateway.state.value = Gateway.state.value.copy(lastPoll = System.currentTimeMillis(), lastError = null)
                if (msgs.length() > 0) {
                    wake?.acquire(5 * 60_000L)
                    val results = JSONArray()
                    for (i in 0 until msgs.length()) {
                        val m = msgs.getJSONObject(i)
                        val err = send(m.getString("id"), m.getString("phone"), m.getString("body"))
                        results.put(JSONObject().put("id", m.getString("id")).put("ok", err == null).apply { if (err != null) put("error", err) })
                        val s = Gateway.state.value
                        Gateway.state.value = if (err == null) s.copy(sentToday = s.sentToday + 1) else s.copy(failedToday = s.failedToday + 1)
                        Gateway.note(if (err == null) "✓ ${mask(m.getString("phone"))}" else "✗ ${mask(m.getString("phone"))}: $err")
                        delay(1500) // operators block SIMs that send too fast
                    }
                    Http.call("POST", "/api/sms/gateway", JSONObject().put("action", "report").put("results", results), bearer = token)
                    wake?.let { if (it.isHeld) it.release() }
                }
                idle = if (msgs.length() > 0) 2_000L else 10_000L
                val s = Gateway.state.value
                getSystemService(NotificationManager::class.java).notify(7, notif("Bugun: ${s.sentToday} yuborildi, ${s.failedToday} xato"))
            } catch (e: ApiError) {
                Gateway.state.value = Gateway.state.value.copy(lastError = e.message)
                if (e.status == 401) { Gateway.note("Qurilma ulanishi bekor qilindi — qayta ulang."); Gateway.forget(this); stopSelf(); return }
                idle = 30_000L
            } catch (e: Exception) {
                Gateway.state.value = Gateway.state.value.copy(lastError = e.message ?: "Internet yo‘q")
                idle = 30_000L
            }
            delay(idle)
        }
    }

    private fun mask(p: String) = if (p.length > 6) p.take(5) + "***" + p.takeLast(2) else p

    @Suppress("DEPRECATION")
    private fun sms(): SmsManager = if (Build.VERSION.SDK_INT >= 31) getSystemService(SmsManager::class.java) else SmsManager.getDefault()

    /** Sends one (maybe multi-part) SMS and waits for the network's answer; null = sent. */
    private suspend fun send(id: String, phone: String, body: String): String? {
        val parts = runCatching { sms().divideMessage(body) }.getOrElse { return "SMS bo‘lib bo‘lmadi" }
        val keys = parts.indices.map { "$id:$it" }
        val waitsFor = keys.map { k -> CompletableDeferred<Int>().also { waits[k] = it } }
        val intents = ArrayList(keys.mapIndexed { i, k ->
            PendingIntent.getBroadcast(this, (id.hashCode() * 31 + i), Intent(ACTION_SENT).setPackage(packageName).putExtra("key", k), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_ONE_SHOT)
        })
        try {
            if (parts.size == 1) sms().sendTextMessage(phone, null, body, intents[0], null)
            else sms().sendMultipartTextMessage(phone, null, parts, intents, null)
        } catch (e: SecurityException) {
            return "SMS ruxsati yo‘q"
        } catch (e: Exception) {
            return e.message ?: "Yuborilmadi"
        }
        val codes = withTimeoutOrNull(60_000) { waitsFor.map { it.await() } }
        keys.forEach { waits.remove(it) }
        return when {
            codes == null -> "Javob kelmadi (telefonda «Ruxsat berish» oynasi ochiq turgan bo‘lishi mumkin)"
            codes.all { it == android.app.Activity.RESULT_OK } -> null
            codes.any { it == SmsManager.RESULT_ERROR_NO_SERVICE } -> "Aloqa yo‘q"
            codes.any { it == SmsManager.RESULT_ERROR_RADIO_OFF } -> "Telefon parvoz rejimida"
            codes.any { it == SmsManager.RESULT_ERROR_LIMIT_EXCEEDED } -> "Android 30 ta SMS chegarasi — telefonda «Ruxsat berish»ni bosing"
            else -> "Operator rad etdi (kod ${codes.first { it != android.app.Activity.RESULT_OK }})"
        }
    }

    companion object { const val ACTION_SENT = "uz.milliymock.sms.SENT" }
}

class Boot : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { runCatching { Gateway.start(c) } }
}

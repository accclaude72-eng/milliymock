package uz.milliymock.core

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONObject
import kotlin.coroutines.resume

/**
 * Exact alarms for lesson and test reminders: they fire on time even when the app is closed and the phone is idle.
 * Each alarm is keyed by a string; the request code is its hash, so setting the same key again replaces it.
 */
object Alarms {
    private fun pi(ctx: Context, key: String, extras: Map<String, String>?, create: Boolean): PendingIntent? {
        val i = Intent(ctx, AlarmReceiver::class.java).setAction("mm.alarm.$key")
        extras?.forEach { (k, v) -> i.putExtra(k, v) }
        val flags = PendingIntent.FLAG_IMMUTABLE or if (create) PendingIntent.FLAG_UPDATE_CURRENT else PendingIntent.FLAG_NO_CREATE
        return PendingIntent.getBroadcast(ctx, key.hashCode(), i, flags)
    }

    @SuppressLint("MissingPermission")
    fun set(ctx: Context, key: String, at: Long, extras: Map<String, String>) {
        val am = ctx.getSystemService(AlarmManager::class.java) ?: return
        val p = pi(ctx, key, extras, true) ?: return
        val exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
        if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p) else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p)
    }

    fun cancel(ctx: Context, key: String) {
        val p = pi(ctx, key, null, false) ?: return
        ctx.getSystemService(AlarmManager::class.java)?.cancel(p)
        p.cancel()
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        val title = i.getStringExtra("title") ?: return
        val group = i.getStringExtra("group").orEmpty()
        val time = i.getStringExtra("time").orEmpty()
        val id = i.getStringExtra("id") ?: title
        val g = if (group.isNotEmpty()) " · $group" else ""
        when (i.getStringExtra("kind")) {
            "test" -> Live.notify(ctx, ("test" + id).hashCode(), "tests", "🚀 Haftalik test boshlandi!", "$title$g. Omad tilaymiz!")
            "pre" -> Live.notify(ctx, (id + "pre").hashCode(), "tests", "⏰ 1 soatdan keyin dars", "$title$g — soat $time da boshlanadi. Tayyorlaning!")
            "go" -> Live.notify(ctx, (id + "go").hashCode(), "tests", "🔔 Dars boshlandi!", "$title$g — soat $time. Darsga kiring!")
        }
        // Lessons repeat weekly: arm the next one straight away from the saved schedule.
        if (i.getStringExtra("kind") != "test") Live.rearmFromCache(ctx)
    }
}

/** After a reboot or an app update alarms are gone: re-arm them from the saved schedule and sync. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (Live.app(ctx) !in listOf("student", "parent")) return
        Live.rearmFromCache(ctx)
        Live.syncNow(ctx)
    }
}

object Push {
    fun available(ctx: Context) = runCatching { FirebaseApp.getApps(ctx).isNotEmpty() }.getOrDefault(false)

    private suspend fun token(): String? = suspendCancellableCoroutine { c ->
        FirebaseMessaging.getInstance().token.addOnCompleteListener { t -> c.resume(if (t.isSuccessful) t.result else null) }
    }

    /** Sends the Firebase token to the server when it is new, or once a day. */
    suspend fun register(ctx: Context, send: suspend (JSONObject) -> Unit) {
        if (!available(ctx)) return
        val t = token() ?: return
        val p = ctx.getSharedPreferences("mm_live", Context.MODE_PRIVATE)
        if (p.getString("push", null) == t && System.currentTimeMillis() - p.getLong("pushAt", 0) < 86_400_000L) return
        runCatching { send(JSONObject().put("token", t)) }.onSuccess { p.edit().putString("push", t).putLong("pushAt", System.currentTimeMillis()).apply() }
    }

    /** Logout: the old token is invalidated, so this phone gets nothing for that account any more. */
    fun forget(ctx: Context) {
        if (available(ctx)) runCatching { FirebaseMessaging.getInstance().deleteToken() }
    }

    fun ignoringBattery(ctx: Context) = ctx.getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(ctx.packageName) == true

    @SuppressLint("BatteryLife")
    fun askBattery(ctx: Context) {
        runCatching {
            ctx.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).setData(android.net.Uri.parse("package:${ctx.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}

/** Instant notifications from the server (teacher messages, progress alerts, new test dates), even when the app is closed. */
class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        applicationContext.getSharedPreferences("mm_live", Context.MODE_PRIVATE).edit().remove("push").apply()
        Live.syncNow(applicationContext)
    }

    override fun onMessageReceived(m: RemoteMessage) {
        val d = m.data
        val ctx = applicationContext
        if (Live.app(ctx) !in listOf("student", "parent")) return
        when (val type = d["type"]) {
            "sync" -> Live.syncNow(ctx)
            else -> {
                val id = d["id"].orEmpty().ifEmpty { m.messageId ?: System.currentTimeMillis().toString() }
                val title = d["title"].orEmpty().ifEmpty { m.notification?.title ?: return }
                if (!Live.markSeen(ctx, id)) return
                Live.notify(ctx, id.hashCode(), if (type == "test") "tests" else "news", title, d["body"].orEmpty().ifEmpty { m.notification?.body.orEmpty() })
                if (type == "test") Live.syncNow(ctx)
            }
        }
    }
}

internal fun enqueueSync(ctx: Context) =
    WorkManager.getInstance(ctx).enqueueUniqueWork("sync-now", ExistingWorkPolicy.REPLACE, OneTimeWorkRequestBuilder<SyncWorker>().build())

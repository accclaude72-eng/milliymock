package uz.milliymock.core

import android.content.Context
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

/*
 * Design set online by the CEO (CEO panel → «Ilovalar dizayni»): palette, light/dark, header style and
 * corners. The last design is cached, so the app opens in it at once; a fresh copy is fetched on start
 * and applied live. No design on the server = the app's built-in look.
 */

data class AppLookSpec(val primary: Color, val deep: Color, val glow: Color, val mode: String, val header: String, val corners: String, val snow: Boolean = true)

object AppLook {
    /** "gradient" | "flat" | "glass" */
    var header by mutableStateOf("gradient")
    /** 1 = round (default), 0.6 = soft, 0.25 = sharp */
    var cornerScale by mutableStateOf(1f)
}

/** Corner radius scaled by the CEO's choice. */
fun corner(d: Dp): Dp = d * AppLook.cornerScale

/** Header background in the chosen style (gradient, flat colour or glass). */
fun headerBrush(colors: List<Color>, start: Offset = Offset.Zero, end: Offset = Offset(1400f, 900f)): Brush = when (AppLook.header) {
    "flat" -> SolidColor(colors.last())
    "glass" -> Brush.linearGradient(colors.map { it.copy(alpha = 0.86f) }, start, end)
    else -> Brush.linearGradient(colors, start, end)
}

private fun parse(o: JSONObject?): AppLookSpec? {
    if (o == null) return null
    fun c(k: String) = runCatching { Color(android.graphics.Color.parseColor(o.getString(k))) }.getOrNull()
    val p = c("primary") ?: return null
    val d = c("deep") ?: return null
    val g = c("glow") ?: return null
    return AppLookSpec(p, d, g, o.optString("mode", "system"), o.optString("header", "gradient"), o.optString("corners", "round"), o.optBoolean("snow", true))
}

private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences("mm_design", Context.MODE_PRIVATE)

/**
 * The app's theme with the CEO's online design on top of [base]. [app]: student, teacher, parent,
 * assistant, admin or sms.
 */
@Composable
fun DesignedTheme(app: String, base: Brand, content: @Composable () -> Unit) {
    val ctx = LocalContext.current
    var spec by androidx.compose.runtime.remember { mutableStateOf(parse(prefs(ctx).getString(app, null)?.let { runCatching { JSONObject(it) }.getOrNull() })) }
    LaunchedEffect(app) {
        val fresh = runCatching { withContext(Dispatchers.IO) { Http.call("GET", "/api/app-design?app=$app") as JSONObject } }.getOrNull() ?: return@LaunchedEffect
        val d = fresh.optJSONObject("design")
        if (d == null) prefs(ctx).edit().remove(app).apply() else prefs(ctx).edit().putString(app, d.toString()).apply()
        spec = parse(d)
    }
    val s = spec
    AppLook.header = s?.header ?: "gradient"
    AppLook.cornerScale = when (s?.corners) { "soft" -> 0.6f; "sharp" -> 0.25f; else -> 1f }
    val brand = if (s == null) base else Brand(s.primary, s.deep, s.glow, base.hero)
    val dark = when (s?.mode) { "dark" -> true; "light" -> false; else -> isSystemInDarkTheme() }
    MilliyTheme(brand, dark) { SnowOverlay(enabled = s?.snow ?: true, dark = dark, content = content) }
}

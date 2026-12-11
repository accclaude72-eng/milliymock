package uz.milliymock.core

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.LinearEasing
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.ui.draw.drawBehind
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.em
import kotlinx.coroutines.launch

/* ------------------------------------------------------------------ theme */

/** Each app has its own brand colour; the rest of the palette is shared. */
data class Brand(val primary: Color, val deep: Color, val glow: Color, val hero: Character = Character.Qorbobo)

object Brands {
    // New Year palettes, one per app: Student = Santa red, Teacher = icy blue, Parent = pine green, Admin = violet.
    val Student = Brand(Color(0xFFE11D2E), Color(0xFF3B0614), Color(0xFFFFD166), Character.Qorqiz)
    val Parent = Brand(Color(0xFF1F7A4D), Color(0xFF06231A), Color(0xFFF4C430), Character.Qorqiz)
    val Teacher = Brand(Color(0xFF2563EB), Color(0xFF071637), Color(0xFF9AD7FF), Character.Qorbobo)
    val Admin = Brand(Color(0xFF7C3AED), Color(0xFF0F0B26), Color(0xFFE9C46A), Character.Qorbobo)
    val Assistant = Brand(Color(0xFFEA580C), Color(0xFF2A0D05), Color(0xFFFED7AA), Character.Qorqiz)
    val Sms = Brand(Color(0xFF0F766E), Color(0xFF032522), Color(0xFF99F6E4), Character.Qorbobo)
}

val Good = Color(0xFF1D7A4B)
val Mid = Color(0xFFB7791F)
val Low = Color(0xFFC2361B)

fun scoreColor(p: Double) = if (p >= 85) Good else if (p >= 60) Mid else Low

@Composable
fun MilliyTheme(brand: Brand, content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val scheme: ColorScheme = if (dark) {
        darkColorScheme(primary = brand.glow, onPrimary = Color(0xFF0A0A0A), secondary = brand.glow, background = Color(0xFF0A1330), surface = Color(0xFF111C40), surfaceVariant = Color(0xFF1B2852), onSurface = Color(0xFFECEDEF), onSurfaceVariant = Color(0xFFA9AEB5))
    } else {
        lightColorScheme(primary = brand.primary, onPrimary = Color.White, secondary = brand.deep, background = androidx.compose.ui.graphics.lerp(Color(0xFFF7F8FB), brand.primary, 0.06f), surface = Color.White, surfaceVariant = androidx.compose.ui.graphics.lerp(Color(0xFFEDEFF4), brand.primary, 0.12f), onSurface = Color(0xFF16181B), onSurfaceVariant = Color(0xFF5E6168))
    }
    CompositionLocalBrand.brand = brand
    val base = androidx.compose.material3.Typography()
    val tight = { t: androidx.compose.ui.text.TextStyle -> t.copy(lineHeight = 1.35.em, letterSpacing = 0.1.sp) }
    val typo = base.copy(
        bodyLarge = tight(base.bodyLarge), bodyMedium = tight(base.bodyMedium), bodySmall = tight(base.bodySmall),
        labelLarge = base.labelLarge.copy(letterSpacing = 0.1.sp), labelMedium = base.labelMedium.copy(letterSpacing = 0.2.sp),
        titleMedium = base.titleMedium.copy(letterSpacing = 0.sp, fontWeight = FontWeight.SemiBold),
        titleLarge = base.titleLarge.copy(fontWeight = FontWeight.Bold, letterSpacing = (-0.2).sp),
        headlineMedium = base.headlineMedium.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.4).sp),
    )
    val shapes = androidx.compose.material3.Shapes(
        extraSmall = RoundedCornerShape(10.dp), small = RoundedCornerShape(14.dp), medium = RoundedCornerShape(18.dp),
        large = RoundedCornerShape(24.dp), extraLarge = RoundedCornerShape(30.dp),
    )
    MaterialTheme(colorScheme = scheme, typography = typo, shapes = shapes) {
        Box(Modifier.fillMaxSize()) {
            content()
            // Light snowfall over every screen; draws only, never takes touches.
            Snow(Modifier.fillMaxSize(), if (dark) Color.White.copy(alpha = 0.55f) else Color(0xFF8FB3E8).copy(alpha = 0.45f), count = 26)
        }
    }
}

/** Simple holder so components can reach the current brand without threading it through. */
object CompositionLocalBrand {
    var brand: Brand = Brands.Student
}

/* ---------------------------------------------------------------- pieces */

/**
 * Premium header: slowly breathing night-sky gradient, aurora glow, stars, snowfall, a sleigh that
 * crosses the sky, twinkling garland and the app's waving New Year character in the corner.
 */
@Composable
fun HeroHeader(eyebrow: String, title: String, subtitle: String? = null, trailing: (@Composable () -> Unit)? = null) {
    val b = CompositionLocalBrand.brand
    val shift by rememberInfiniteTransition(label = "hero").animateFloat(0f, 1f, infiniteRepeatable(tween(9000, easing = LinearEasing), RepeatMode.Reverse), label = "shift")
    Box(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(bottomStart = 32.dp, bottomEnd = 32.dp))
            .background(Brush.linearGradient(listOf(b.deep, androidx.compose.ui.graphics.lerp(b.deep, b.primary, 0.55f + 0.25f * shift), b.primary), start = Offset(0f, 0f), end = Offset(900f + 500f * shift, 1100f)))
            .drawBehind {
                // Aurora: two soft moving glows
                drawCircle(Brush.radialGradient(listOf(b.glow.copy(alpha = 0.35f), Color.Transparent), Offset(size.width * (0.2f + 0.5f * shift), 0f), size.width * 0.6f), size.width * 0.6f, Offset(size.width * (0.2f + 0.5f * shift), 0f))
                drawCircle(Brush.radialGradient(listOf(Gold.copy(alpha = 0.18f), Color.Transparent), Offset(size.width, size.height), size.width * 0.5f), size.width * 0.5f, Offset(size.width, size.height))
            }
            .statusBarsPadding()
            .padding(start = 20.dp, end = 12.dp, top = 18.dp, bottom = 22.dp),
    ) {
        StarField(Modifier.matchParentSize(), count = 22, moon = false)
        FlyingSleigh(Modifier.matchParentSize())
        Snow(Modifier.matchParentSize(), Color.White.copy(alpha = 0.85f), count = 30)
        Garland(Modifier.align(Alignment.TopCenter).fillMaxWidth().height(18.dp).offset(y = (-16).dp))
        NewYearCharacter(b.hero, Modifier.align(Alignment.BottomEnd).offset(x = 4.dp, y = 16.dp), height = 88.dp)
        Row(verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f).padding(end = 56.dp).enterAnim()) {
                Text("✦ YANGI YIL MUBORAK · BEST ✦", style = goldText(10, FontWeight.Bold).copy(letterSpacing = 1.6.sp))
                Spacer(Modifier.height(2.dp))
                Text(eyebrow.uppercase(), color = Color.White.copy(alpha = 0.72f), fontSize = 12.sp, letterSpacing = 1.4.sp, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(6.dp))
                val big = title.length <= 18
                Text(title, color = Color.White, fontSize = if (big) 29.sp else 22.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.3).sp, lineHeight = if (big) 33.sp else 27.sp, maxLines = 3, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                if (subtitle != null) {
                    Spacer(Modifier.height(4.dp))
                    Text(subtitle, color = Color.White.copy(alpha = 0.85f), fontSize = 14.sp)
                }
            }
            trailing?.invoke()
        }
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, modifier = modifier.padding(horizontal = 20.dp, vertical = 8.dp), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
}

/** Card with a soft brand-to-gold hairline border, deeper shadow and a springy entrance. */
@Composable
fun AppCard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val b = CompositionLocalBrand.brand
    Card(
        modifier = modifier.fillMaxWidth().enterAnim(),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 6.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, Brush.linearGradient(listOf(b.primary.copy(alpha = 0.22f), Gold.copy(alpha = 0.35f), b.primary.copy(alpha = 0.10f)))),
    ) { content() }
}

@Composable
fun StatTile(label: String, value: String, modifier: Modifier = Modifier, color: Color? = null) {
    val accent = color ?: CompositionLocalBrand.brand.primary
    AppCard(modifier) {
        Column(Modifier.fillMaxWidth().drawBehind { drawRect(Brush.verticalGradient(listOf(accent.copy(alpha = 0.10f), Color.Transparent)), size = size.copy(height = size.height * 0.7f)) }.padding(14.dp)) {
            Box(Modifier.width(22.dp).height(3.dp).clip(CircleShape).background(Brush.horizontalGradient(listOf(accent, Gold))))
            Spacer(Modifier.height(8.dp))
            Text(label.uppercase(), fontSize = 10.sp, letterSpacing = 0.6.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, softWrap = false, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
            Text(value, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.3).sp, color = color ?: MaterialTheme.colorScheme.onSurface)
        }
    }
}

@Composable
fun StatsRow(results: List<WeeklyResult>) {
    val s = summarize(results)
    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile("O‘rtacha", s.average?.let { "${fmtNum(Math.round(it * 10) / 10.0)}%" } ?: "—", Modifier.weight(1f), s.average?.let(::scoreColor))
            StatTile("Oxirgi hafta", s.last?.let { "${fmtNum(Math.round(it * 10) / 10.0)}%" } ?: "—", Modifier.weight(1f), s.last?.let(::scoreColor))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            val ch = s.change
            StatTile("O‘zgarish", ch?.let { (if (it > 0) "▲ +" else if (it < 0) "▼ " else "") + fmtNum(Math.round(it * 10) / 10.0) + "%" } ?: "—", Modifier.weight(1f), ch?.let { if (it > 2) Good else if (it < -2) Low else null })
            StatTile("Testlar", s.tests.toString(), Modifier.weight(1f))
        }
    }
}

/** Line chart of weekly averages with an 85 % guide line. */
@Composable
fun WeeklyChart(results: List<WeeklyResult>) {
    val series = weeklySeries(results).takeLast(12)
    if (series.size < 2) return
    val primary = MaterialTheme.colorScheme.primary
    val grid = MaterialTheme.colorScheme.surfaceVariant
    val bg = MaterialTheme.colorScheme.surface
    val grow by animateFloatAsState(1f, tween(900), label = "chart")
    AppCard(Modifier.padding(horizontal = 16.dp)) {
        Column(Modifier.padding(16.dp)) {
            Text("Haftalik o‘rtacha", fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(10.dp))
            Canvas(Modifier.fillMaxWidth().height(150.dp)) {
                val w = size.width
                val h = size.height
                fun x(i: Int) = i * w / (series.size - 1)
                fun y(p: Double) = (h - (p / 100.0 * h) * grow).toFloat()
                for (g in listOf(0.0, 50.0, 100.0)) drawLine(grid, Offset(0f, y(g)), Offset(w, y(g)), 2f)
                drawLine(Good.copy(alpha = 0.7f), Offset(0f, y(85.0)), Offset(w, y(85.0)), 3f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 10f)))
                val path = Path().apply { series.forEachIndexed { i, (_, p) -> if (i == 0) moveTo(x(i), y(p)) else lineTo(x(i), y(p)) } }
                val fill = Path().apply { addPath(path); lineTo(w, h); lineTo(0f, h); close() }
                drawPath(fill, Brush.verticalGradient(listOf(primary.copy(alpha = 0.28f), primary.copy(alpha = 0f))))
                drawPath(path, primary, style = Stroke(6f, cap = StrokeCap.Round))
                series.forEachIndexed { i, (_, p) ->
                    drawCircle(bg, 9f, Offset(x(i), y(p)))
                    drawCircle(primary, 9f, Offset(x(i), y(p)), style = Stroke(5f))
                }
            }
            Spacer(Modifier.height(6.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(weekLabel(series.first().first), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(weekLabel(series.last().first), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** One weekly test result. */
@Composable
fun ResultCard(r: WeeklyResult, subtitle: String = r.groupName, trailing: (@Composable () -> Unit)? = null) {
    val c = scoreColor(r.percent)
    AppCard(Modifier.padding(horizontal = 16.dp)) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(46.dp).clip(CircleShape).background(c.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
                    Text("${Math.round(r.percent)}", color = c, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(r.title, fontWeight = FontWeight.SemiBold)
                    if (subtitle.isNotBlank()) Text(subtitle, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Text("${fmtNum(r.score)}/${fmtNum(r.maxScore)}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.SemiBold, color = c)
                trailing?.invoke()
            }
            Spacer(Modifier.height(10.dp))
            LinearProgressIndicator(progress = { (r.percent / 100).toFloat().coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape), color = c, trackColor = MaterialTheme.colorScheme.surfaceVariant, drawStopIndicator = {})
            if (r.note != null) {
                Spacer(Modifier.height(8.dp))
                Text("💬 ${r.note}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** Week heading used between result cards. */
@Composable
fun WeekHeading(monday: String) {
    Text(weekLabel(monday).uppercase(), modifier = Modifier.padding(start = 22.dp, top = 14.dp, bottom = 6.dp), fontSize = 12.sp, letterSpacing = 1.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
fun EmptyBox(icon: String, title: String, text: String) {
    Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        val y by androidx.compose.animation.core.rememberInfiniteTransition(label = "float").animateFloat(0f, -10f, androidx.compose.animation.core.infiniteRepeatable(tween(1200), androidx.compose.animation.core.RepeatMode.Reverse), label = "y")
        Box(contentAlignment = Alignment.Center) {
            Halo(CompositionLocalBrand.brand.primary, Modifier.size(120.dp))
            Text(icon, fontSize = 52.sp, modifier = Modifier.graphicsLayer { translationY = y * density })
        }
        Spacer(Modifier.height(8.dp))
        Text(title, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
        Spacer(Modifier.height(4.dp))
        Text(text, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
    }
}

@Composable
fun Loading() {
    PremiumLoading()
}

@Composable
fun ErrorBox(message: String, onRetry: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("⚠️", fontSize = 44.sp)
        Spacer(Modifier.height(8.dp))
        Text(message, textAlign = TextAlign.Center)
        Spacer(Modifier.height(16.dp))
        OutlinedButton(onClick = onRetry) {
            Icon(Icons.Default.Refresh, null)
            Spacer(Modifier.width(6.dp))
            Text("Qayta urinish")
        }
    }
}

@Composable
fun Pill(text: String, color: Color = MaterialTheme.colorScheme.primary) {
    Text(text, modifier = Modifier.clip(CircleShape).background(Brush.horizontalGradient(listOf(color.copy(alpha = 0.16f), color.copy(alpha = 0.07f)))).border(1.dp, color.copy(alpha = 0.18f), CircleShape).padding(horizontal = 10.dp, vertical = 4.dp), color = color, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
}

/* ----------------------------------------------------------------- login */

/**
 * Shared sign-in screen. [submit] performs the API call and throws ApiError with a
 * ready-to-show message on failure.
 */
@Composable
fun LoginScreen(appName: String, emoji: String, intro: String, loginLabel: String, loginHint: String, passwordLabel: String, footnote: String, submit: suspend (login: String, password: String) -> Unit) {
    val b = CompositionLocalBrand.brand
    var login by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    fun go() {
        if (busy || login.isBlank() || password.isBlank()) return
        busy = true
        error = null
        scope.launch {
            try {
                submit(login.trim(), password)
            } catch (e: ApiError) {
                error = e.message
            } catch (e: Exception) {
                error = "Kutilmagan xatolik: ${e.message}"
            } finally {
                busy = false
            }
        }
    }
    val bg = MaterialTheme.colorScheme.background
    val shift by rememberInfiniteTransition(label = "login").animateFloat(0f, 1f, infiniteRepeatable(tween(10000, easing = LinearEasing), RepeatMode.Reverse), label = "shift")
    var showPass by remember { mutableStateOf(false) }
    Surface(color = bg, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding()) {
            // Night-sky stage: stars, moon, aurora, sleigh, snow, hills and both characters.
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(430.dp)
                    .background(Brush.verticalGradient(listOf(Color(0xFF050A1F), b.deep, androidx.compose.ui.graphics.lerp(b.deep, b.primary, 0.55f))))
                    .drawBehind {
                        drawCircle(Brush.radialGradient(listOf(b.glow.copy(alpha = 0.30f), Color.Transparent), Offset(size.width * (0.25f + 0.5f * shift), size.height * 0.25f), size.width * 0.7f), size.width * 0.7f, Offset(size.width * (0.25f + 0.5f * shift), size.height * 0.25f))
                        drawCircle(Brush.radialGradient(listOf(Color(0xFF34D399).copy(alpha = 0.16f), Color.Transparent), Offset(size.width * (0.8f - 0.4f * shift), size.height * 0.1f), size.width * 0.5f), size.width * 0.5f, Offset(size.width * (0.8f - 0.4f * shift), size.height * 0.1f))
                    },
            ) {
                StarField(Modifier.matchParentSize(), count = 40)
                FlyingSleigh(Modifier.fillMaxWidth().height(200.dp), periodMs = 11000)
                Snow(Modifier.matchParentSize(), Color.White.copy(alpha = 0.9f), count = 44)
                Canvas(Modifier.matchParentSize()) { snowHills(bg) }
                NewYearCharacter(Character.Qorbobo, Modifier.align(Alignment.BottomStart).padding(start = 10.dp, bottom = 30.dp), height = 132.dp)
                NewYearCharacter(Character.Qorqiz, Modifier.align(Alignment.BottomEnd).padding(end = 12.dp, bottom = 34.dp), height = 122.dp)
                Column(Modifier.fillMaxWidth().statusBarsPadding().padding(top = 28.dp, start = 24.dp, end = 24.dp).enterAnim(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(78.dp).clip(RoundedCornerShape(24.dp)).background(Color.White).border(2.dp, GoldFoil, RoundedCornerShape(24.dp)), contentAlignment = Alignment.Center) {
                        androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(R.drawable.best_newyear), "Best", Modifier.size(72.dp))
                    }
                    Spacer(Modifier.height(14.dp))
                    Text("BEST", style = goldText(30).copy(letterSpacing = 8.sp))
                    Text("THE BEST OR NOTHING", color = Color.White.copy(alpha = 0.7f), fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 3.sp)
                    Spacer(Modifier.height(10.dp))
                    Text("$emoji  $appName", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.3).sp)
                    Spacer(Modifier.height(6.dp))
                    Text(intro, color = Color.White.copy(alpha = 0.85f), fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(horizontal = 8.dp))
                }
            }
            // Sign-in card lifted over the hills
            Card(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp).offset(y = (-26).dp).enterAnim(120),
                shape = RoundedCornerShape(28.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 12.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, Brush.linearGradient(listOf(Gold.copy(alpha = 0.6f), b.primary.copy(alpha = 0.25f), Gold.copy(alpha = 0.4f)))),
            ) {
                Column(Modifier.padding(20.dp)) {
                    Text("Xush kelibsiz! ❄️", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
                    Text("Hisobingizga kiring", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.height(16.dp))
                    OutlinedTextField(
                        value = login,
                        onValueChange = { login = it },
                        label = { Text(loginLabel) },
                        placeholder = { Text(loginHint) },
                        leadingIcon = { Icon(Icons.Default.Person, null) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                    )
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text(passwordLabel) },
                        leadingIcon = { Icon(Icons.Default.Lock, null) },
                        trailingIcon = { androidx.compose.material3.TextButton(onClick = { showPass = !showPass }) { Text(if (showPass) "Yashir" else "Ko‘rsat", fontSize = 12.sp) } },
                        singleLine = true,
                        visualTransformation = if (showPass) androidx.compose.ui.text.input.VisualTransformation.None else PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                        keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { go() }),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                    )
                    if (error != null) {
                        Spacer(Modifier.height(12.dp))
                        Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.error.copy(alpha = 0.08f)).padding(12.dp))
                    }
                    Spacer(Modifier.height(20.dp))
                    val ready = !busy && login.isNotBlank() && password.isNotBlank()
                    val src = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(56.dp)
                            .pressScale(src)
                            .clip(RoundedCornerShape(18.dp))
                            .background(if (ready) Brush.linearGradient(listOf(b.deep, b.primary, androidx.compose.ui.graphics.lerp(b.primary, Gold, 0.35f))) else Brush.linearGradient(listOf(MaterialTheme.colorScheme.surfaceVariant, MaterialTheme.colorScheme.surfaceVariant)))
                            .then(if (ready) Modifier.shimmer(Color.Transparent, Color.White.copy(alpha = 0.28f), 2200) else Modifier)
                            .clickable(interactionSource = src, indication = androidx.compose.material3.ripple(color = Color.White), enabled = ready, onClick = ::go),
                        contentAlignment = Alignment.Center,
                    ) {
                        if (busy) CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.5.dp)
                        else Text("Kirish  →", fontSize = 16.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.5.sp, color = if (ready) Color.White else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Spacer(Modifier.height(14.dp))
                    GoldDivider()
                    Spacer(Modifier.height(10.dp))
                    Text(footnote, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                }
            }
            Text("🎄 2027-yil muborak bo‘lsin!", modifier = Modifier.fillMaxWidth().padding(bottom = 24.dp), textAlign = TextAlign.Center, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** Results grouped by week, for LazyColumn-free simple screens. */
@Composable
fun ResultsByWeek(results: List<WeeklyResult>, subtitle: (WeeklyResult) -> String = { it.groupName }) {
    results.groupBy { it.weekStart }.toSortedMap(compareByDescending { it }).forEach { (w, xs) ->
        WeekHeading(w)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { xs.forEach { ResultCard(it, subtitle(it)) } }
    }
}

val ScreenPadding = PaddingValues(bottom = 24.dp)

@Composable
fun Ring(progress: Float, label: String, modifier: Modifier = Modifier) {
    val p by animateFloatAsState(progress.coerceIn(0f, 1f), tween(900), label = "ring")
    val track = Color.White.copy(alpha = 0.25f)
    Box(modifier.size(84.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.matchParentSize()) {
            drawArc(track, -90f, 360f, false, style = Stroke(14f))
            drawArc(Color.White, -90f, 360f * p, false, style = Stroke(14f, cap = StrokeCap.Round))
        }
        Text(label, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 20.sp)
    }
}

@Composable
fun Divider() {
    Box(Modifier.fillMaxWidth().height(1.dp).background(MaterialTheme.colorScheme.surfaceVariant))
}

@Composable
fun OutlineBox(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Box(modifier.border(1.dp, MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(16.dp)).padding(12.dp)) { content() }
}

/** Slowly drifting glowing bubbles behind headers. */
/** Falling snowflakes: each flake has its own speed, size and sway, seeded so they don't jump between frames. */
@Composable
fun Snow(modifier: Modifier = Modifier, color: Color = Color.White, count: Int = 30) {
    val flakes = remember(count) { val r = java.util.Random(7L + count); List(count) { floatArrayOf(r.nextFloat(), r.nextFloat(), 0.6f + r.nextFloat() * 1.4f, 1.2f + r.nextFloat() * 2.6f, r.nextFloat() * 6.28f) } }
    val t by rememberInfiniteTransition(label = "snow").animateFloat(0f, 1f, infiniteRepeatable(tween(16000, easing = LinearEasing), RepeatMode.Restart), label = "t")
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        flakes.forEach { f ->
            val y = ((f[1] + t * f[2]) % 1f) * (h + 20f) - 10f
            val x = (f[0] * w + 18f * kotlin.math.sin(t * 6.2832f * f[2] + f[4])) % w
            drawCircle(color, radius = f[3] * density / 2.2f, center = Offset(x, y))
        }
    }
}

/** A string of twinkling Christmas-tree lights. */
@Composable
fun Garland(modifier: Modifier = Modifier) {
    val t by rememberInfiniteTransition(label = "garland").animateFloat(0f, 1f, infiniteRepeatable(tween(1600, easing = LinearEasing), RepeatMode.Restart), label = "t")
    val bulbs = listOf(Color(0xFFFF4D5E), Color(0xFFFFD166), Color(0xFF4ADE80), Color(0xFF60A5FA), Color(0xFFF472B6))
    Canvas(modifier) {
        val step = 26.dp.toPx()
        val n = (size.width / step).toInt() + 1
        val mid = size.height * 0.25f
        val path = androidx.compose.ui.graphics.Path().apply {
            moveTo(0f, mid)
            for (i in 0 until n) quadraticTo(i * step + step / 2, mid + size.height * 0.35f, (i + 1) * step, mid)
        }
        drawPath(path, Color(0xFF14361F), style = Stroke(1.5f.dp.toPx()))
        for (i in 0 until n) {
            val on = ((i + (t * 3).toInt()) % 3) != 0
            val c = bulbs[i % bulbs.size]
            val center = Offset(i * step + step / 2, mid + size.height * 0.42f)
            if (on) drawCircle(c.copy(alpha = 0.35f), radius = 7.dp.toPx(), center = center)
            drawCircle(if (on) c else c.copy(alpha = 0.45f), radius = 3.5f.dp.toPx(), center = center)
        }
    }
}

@Composable
fun Bubbles(modifier: Modifier = Modifier) {
    val t by rememberInfiniteTransition(label = "bubbles").animateFloat(0f, 6.2832f, infiniteRepeatable(tween(14000, easing = LinearEasing), RepeatMode.Restart), label = "t")
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        drawCircle(Color.White.copy(alpha = 0.10f), radius = size.minDimension * 0.8f, center = Offset(w * (1.0f + 0.05f * kotlin.math.sin(t)), h * (-0.1f + 0.08f * kotlin.math.cos(t))))
        drawCircle(Color.White.copy(alpha = 0.08f), radius = size.minDimension * 0.45f, center = Offset(w * (0.85f + 0.06f * kotlin.math.cos(t)), h * (1.05f + 0.06f * kotlin.math.sin(t))), style = Stroke(10f))
        drawCircle(Color.White.copy(alpha = 0.12f), radius = 14f, center = Offset(w * (0.55f + 0.2f * kotlin.math.sin(t * 2)), h * (0.25f + 0.15f * kotlin.math.cos(t))))
        drawCircle(Color.White.copy(alpha = 0.10f), radius = 8f, center = Offset(w * (0.7f + 0.15f * kotlin.math.cos(t * 3)), h * (0.7f + 0.1f * kotlin.math.sin(t * 2))))
        drawCircle(Color.White.copy(alpha = 0.09f), radius = 22f, center = Offset(w * (0.35f + 0.1f * kotlin.math.cos(t)), h * (0.85f + 0.08f * kotlin.math.sin(t * 2))))
    }
}

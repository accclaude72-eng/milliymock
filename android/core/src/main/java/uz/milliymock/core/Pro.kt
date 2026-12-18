package uz.milliymock.core

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/*
 * "Pro" kit: a calm, professional look for staff screens (teacher, assistant) — like the best
 * productivity apps: clean gradient header with glass stats, icon tiles, pill tabs, soft cards.
 */

private val WEEK = listOf("Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba")
private val MONTHS = listOf("yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr")

fun greeting(): String {
    val h = LocalTime.now(ZoneId.of("Asia/Tashkent")).hour
    return when (h) { in 5..10 -> "Xayrli tong"; in 11..16 -> "Xayrli kun"; in 17..21 -> "Xayrli kech"; else -> "Xayrli tun" }
}

fun todayLabel(): String {
    val d = LocalDate.now(ZoneId.of("Asia/Tashkent"))
    return "${WEEK[d.dayOfWeek.value - 1]}, ${d.dayOfMonth}-${MONTHS[d.monthValue - 1]}"
}

fun initials(name: String) = name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.take(2).joinToString("") { it.take(1).uppercase() }.ifEmpty { "?" }

data class ProStat(val label: String, val value: String, val icon: String, val vector: androidx.compose.ui.graphics.vector.ImageVector? = null, val onClick: (() -> Unit)? = null)

/** Header: date, greeting with the person's name, avatar, actions and a row of glass stat chips. */
@Composable
fun ProHeader(name: String, role: String, stats: List<ProStat>, actions: @Composable () -> Unit = {}) {
    val b = CompositionLocalBrand.brand
    Box(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(bottomStart = corner(34.dp), bottomEnd = corner(34.dp)))
            .background(headerBrush(listOf(b.deep, lerp(b.deep, b.primary, 0.7f), b.primary), Offset.Zero, Offset(1200f, 1400f)))
            .drawBehind {
                drawCircle(Brush.radialGradient(listOf(b.glow.copy(alpha = 0.28f), Color.Transparent), Offset(size.width * 0.9f, 0f), size.width * 0.7f), size.width * 0.7f, Offset(size.width * 0.9f, 0f))
                drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.07f), Color.Transparent), Offset(0f, size.height), size.width * 0.6f), size.width * 0.6f, Offset(0f, size.height))
            }
            .statusBarsPadding()
            .padding(start = 20.dp, end = 12.dp, top = 14.dp, bottom = 20.dp),
    ) {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(50.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.22f)).padding(2.dp).clip(CircleShape).background(b.deep), contentAlignment = Alignment.Center) {
                    Text(initials(name), color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(todayLabel(), color = Color.White.copy(alpha = 0.7f), fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    Text("${greeting()}, ${name.split(" ").firstOrNull().orEmpty()}", color = Color.White, fontSize = 21.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(role, color = Color.White.copy(alpha = 0.72f), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                actions()
            }
            if (stats.isNotEmpty()) {
                Spacer(Modifier.height(16.dp))
                Row(Modifier.padding(end = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    stats.forEach { s ->
                        Column(
                            Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.12f))
                                .border(1.dp, Color.White.copy(alpha = 0.16f), RoundedCornerShape(16.dp))
                                .then(if (s.onClick != null) Modifier.clickable(onClick = s.onClick) else Modifier)
                                .padding(horizontal = 10.dp, vertical = 10.dp),
                        ) {
                            if (s.vector != null) androidx.compose.material3.Icon(s.vector, null, tint = Color.White.copy(alpha = 0.85f), modifier = Modifier.size(18.dp)) else Text(s.icon, fontSize = 15.sp)
                            Text(s.value, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                            Text(s.label, color = Color.White.copy(alpha = 0.75f), fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
    }
}

/** Compact header for inner screens: back button, title, subtitle, optional actions. */
@Composable
fun ProTopBar(title: String, subtitle: String? = null, onBack: (() -> Unit)?, actions: @Composable () -> Unit = {}) {
    val b = CompositionLocalBrand.brand
    Box(
        Modifier.fillMaxWidth()
            .clip(RoundedCornerShape(bottomStart = corner(28.dp), bottomEnd = corner(28.dp)))
            .background(headerBrush(listOf(b.deep, b.primary), Offset.Zero, Offset(1400f, 600f)))
            .statusBarsPadding()
            .padding(start = 6.dp, end = 10.dp, top = 6.dp, bottom = 16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (onBack != null) {
                Box(Modifier.padding(6.dp).size(40.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.14f)).clickable(onClick = onBack), contentAlignment = Alignment.Center) {
                    Text("←", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                }
            } else Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f).padding(start = 6.dp)) {
                Text(title, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (subtitle != null) Text(subtitle, color = Color.White.copy(alpha = 0.75f), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            actions()
        }
    }
}

/** Section heading with an optional action on the right ("Hammasi →"). */
@Composable
fun ProSection(title: String, action: String? = null, onAction: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 12.dp, top = 18.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, fontSize = 17.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        if (action != null && onAction != null) Text(action, color = MaterialTheme.colorScheme.primary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.clip(RoundedCornerShape(10.dp)).clickable(onClick = onAction).padding(8.dp))
    }
}

/** A tap tile with a gradient icon bubble, title, hint and an optional badge. */
@Composable
fun ActionTile(icon: String, title: String, hint: String, tint: Color, modifier: Modifier = Modifier, badge: Int = 0, vector: androidx.compose.ui.graphics.vector.ImageVector? = null, onClick: () -> Unit) {
    val src = remember { MutableInteractionSource() }
    val tick = rememberTick()
    Surface(
        modifier = modifier.pressScale(src).clip(RoundedCornerShape(corner(22.dp))).clickable(interactionSource = src, indication = androidx.compose.foundation.LocalIndication.current) { tick(); onClick() },
        shape = RoundedCornerShape(corner(22.dp)),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                Box(Modifier.size(44.dp).clip(RoundedCornerShape(14.dp)).background(tint.copy(alpha = 0.13f)), contentAlignment = Alignment.Center) {
                    if (vector != null) androidx.compose.material3.Icon(vector, null, tint = tint, modifier = Modifier.size(22.dp)) else Text(icon, fontSize = 21.sp)
                }
                Spacer(Modifier.weight(1f))
                if (badge > 0) Badge(containerColor = Low) { Text(if (badge > 99) "99+" else "$badge", color = Color.White) }
            }
            Spacer(Modifier.height(10.dp))
            Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(hint, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 15.sp)
        }
    }
}

/** Two tiles per row. */
@Composable
fun TileGrid(tiles: List<@Composable (Modifier) -> Unit>) {
    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        tiles.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { it(Modifier.weight(1f)) }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/** Horizontally scrolling pill tabs with icons; the selected one is filled with the brand colour. */
@Composable
fun PillTabs(items: List<Pair<String, String>>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    val state = rememberLazyListState()
    val tick = rememberTick()
    LaunchedEffect(selected) { state.animateScrollToItem((selected - 1).coerceAtLeast(0)) }
    LazyRow(modifier.fillMaxWidth(), state = state, contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        itemsIndexed(items) { i, (icon, label) ->
            val on = i == selected
            val bg by animateColorAsState(if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface, label = "pill")
            val s by animateFloatAsState(if (on) 1f else 0.97f, spring(), label = "pillScale")
            Row(
                Modifier.scale(s).clip(RoundedCornerShape(50)).background(bg)
                    .border(1.dp, if (on) Color.Transparent else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f), RoundedCornerShape(50))
                    .clickable { tick(); onSelect(i) }.padding(horizontal = 14.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(icon, fontSize = 15.sp)
                Spacer(Modifier.width(6.dp))
                Text(label, color = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium, fontSize = 14.sp, maxLines = 1)
            }
        }
    }
}

/** List row card: avatar initials, title, subtitle, trailing text/chevron. */
@Composable
fun ProRow(title: String, subtitle: String, avatar: String, modifier: Modifier = Modifier, trailing: String? = null, tint: Color? = null, onClick: () -> Unit) {
    val c = tint ?: MaterialTheme.colorScheme.primary
    val tick = rememberTick()
    Surface(
        modifier = modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 5.dp).clip(RoundedCornerShape(corner(20.dp))).clickable { tick(); onClick() },
        shape = RoundedCornerShape(corner(20.dp)), color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(48.dp).clip(RoundedCornerShape(15.dp)).background(Brush.linearGradient(listOf(c.copy(alpha = 0.20f), c.copy(alpha = 0.08f)))), contentAlignment = Alignment.Center) {
                Text(avatar, fontWeight = FontWeight.ExtraBold, color = c, fontSize = 16.sp)
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(title, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(subtitle, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (trailing != null) Text(trailing, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = c, modifier = Modifier.padding(end = 6.dp))
            Text("›", fontSize = 24.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

data class NavTab(val icon: String, val label: String, val badge: Int = 0, val vector: androidx.compose.ui.graphics.vector.ImageVector? = null, val selectedVector: androidx.compose.ui.graphics.vector.ImageVector? = null)

/** Bottom navigation with emoji icons, badges and the brand indicator. */
@Composable
fun ProBottomBar(tabs: List<NavTab>, selected: Int, onSelect: (Int) -> Unit) {
    val tick = rememberTick()
    androidx.compose.foundation.layout.Column {
    androidx.compose.material3.HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    NavigationBar(containerColor = MaterialTheme.colorScheme.surface, tonalElevation = 0.dp) {
        tabs.forEachIndexed { i, t ->
            NavigationBarItem(
                selected = i == selected,
                onClick = { if (i != selected) tick(); onSelect(i) },
                icon = {
                    BadgedBox(badge = { if (t.badge > 0) Badge(containerColor = Low) { Text("${t.badge}", color = Color.White) } }) {
                        val v = if (i == selected) t.selectedVector ?: t.vector else t.vector
                        if (v != null) androidx.compose.material3.Icon(v, null) else Text(t.icon, fontSize = 21.sp)
                    }
                },
                label = { Text(t.label, fontSize = 11.sp, fontWeight = if (i == selected) FontWeight.Bold else FontWeight.Medium, maxLines = 1) },
                colors = NavigationBarItemDefaults.colors(indicatorColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f), selectedTextColor = MaterialTheme.colorScheme.primary, selectedIconColor = MaterialTheme.colorScheme.primary),
            )
        }
    }
    }
}

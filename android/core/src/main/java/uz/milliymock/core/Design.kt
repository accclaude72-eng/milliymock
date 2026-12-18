package uz.milliymock.core

import android.provider.Settings
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/*
 * BEST Academy design system — one source for colours, spacing, radii, motion and the Bento card.
 * Calm UI: generous whitespace, one accent per surface, hairline borders instead of heavy shadows,
 * purposeful motion (150–250 ms) that switches off when the phone's "remove animations" is on.
 */
object BA {
    // Palette (brand references from the BEST Academy identity)
    val Navy = Color(0xFF101B36)
    val Blue = Color(0xFF3868E8)
    val SoftBlue = Color(0xFFEAF0FA)
    val Green = Color(0xFF17A77B)
    val Amber = Color(0xFFD9822B)
    val Red = Color(0xFFD64545)
    val Violet = Color(0xFF6A5AE0)
    val Teal = Color(0xFF0E9AA7)

    // Light theme surfaces
    val Bg = Color(0xFFF4F7FC)
    val Line = Color(0xFFE1E7F2)
    val Ink = Color(0xFF101B36)
    val Muted = Color(0xFF5E6A82)

    // Dark "luxe" surfaces
    val DBg = Color(0xFF0A1226)
    val DSurface = Color(0xFF111B33)
    val DRaised = Color(0xFF17233F)
    val DLine = Color(0xFF233154)
    val DInk = Color(0xFFE8EDF7)
    val DMuted = Color(0xFF9AA6BF)

    // Spacing and radii
    val S1 = 4.dp
    val S2 = 8.dp
    val S3 = 12.dp
    val S4 = 16.dp
    val S5 = 20.dp
    val S6 = 24.dp
    val RSmall = 12.dp
    val RCard = 22.dp
    val RLarge = 28.dp

    // Motion
    const val FAST = 150
    const val BASE = 220
}

/** True when the phone has animations turned off (Accessibility → Remove animations). */
@Composable
fun reducedMotion(): Boolean {
    val ctx = LocalContext.current
    return remember { runCatching { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false) }
}

/** A light haptic tick for taps on tiles, tabs and navigation. */
@Composable
fun rememberTick(): () -> Unit {
    val h = LocalHapticFeedback.current
    return remember(h) { { h.performHapticFeedback(HapticFeedbackType.TextHandleMove) } }
}

/**
 * Bento card: one clear purpose per card. Optional eyebrow (small caps label), accent colour for the
 * eyebrow dot and a tap action. Content decides its own size; rows mix wide and narrow cards.
 */
@Composable
fun BentoCard(
    modifier: Modifier = Modifier,
    eyebrow: String? = null,
    accent: Color = MaterialTheme.colorScheme.primary,
    container: Color = MaterialTheme.colorScheme.surface,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val tick = rememberTick()
    val src = remember { MutableInteractionSource() }
    Surface(
        modifier = modifier
            .pressScale(src)
            .clip(RoundedCornerShape(corner(BA.RCard)))
            .then(if (onClick != null) Modifier.clickable(interactionSource = src, indication = androidx.compose.foundation.LocalIndication.current) { tick(); onClick() } else Modifier),
        shape = RoundedCornerShape(corner(BA.RCard)),
        color = container,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        shadowElevation = 0.dp,
    ) {
        Column(Modifier.padding(BA.S4)) {
            if (eyebrow != null) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(7.dp).clip(CircleShape).background(accent))
                    Spacer(Modifier.width(7.dp))
                    Text(eyebrow.uppercase(), fontSize = 11.sp, letterSpacing = 0.8.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Spacer(Modifier.height(10.dp))
            }
            content()
        }
    }
}

/** Big number with a small unit/caption — the core of stat cards. */
@Composable
fun BigNumber(value: String, caption: String? = null, color: Color = MaterialTheme.colorScheme.onSurface) {
    Text(value, fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.6).sp, color = color, maxLines = 1)
    if (caption != null) Text(caption, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
}

/** Thin progress bar with rounded ends. */
@Composable
fun ProgressLine(progress: Float, color: Color = MaterialTheme.colorScheme.primary, modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant)) {
        Box(Modifier.fillMaxWidth(progress.coerceIn(0f, 1f)).height(6.dp).clip(CircleShape).background(color))
    }
}

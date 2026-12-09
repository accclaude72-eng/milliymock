package uz.milliymock.core

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.URL

private val cache = android.util.LruCache<String, Bitmap>(24)

private suspend fun loadBitmap(url: String, maxSide: Int = 1400): Bitmap? = withContext(Dispatchers.IO) {
    cache.get(url)?.let { return@withContext it }
    try {
        val bytes = URL(url).openStream().use { it.readBytes() }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > maxSide) sample *= 2
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })?.also { cache.put(url, it) }
    } catch (_: Exception) {
        null
    }
}

/** Image from a (signed) URL; tap opens it full size in the phone's viewer/browser. */
@Composable
fun NetImage(url: String, height: Dp, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    var bmp by remember(url) { mutableStateOf<Bitmap?>(null) }
    var failed by remember(url) { mutableStateOf(false) }
    LaunchedEffect(url) {
        bmp = loadBitmap(url)
        failed = bmp == null
    }
    Box(
        modifier.height(height).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant).clickable { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) },
        contentAlignment = Alignment.Center,
    ) {
        val b = bmp
        when {
            b != null -> Image(b.asImageBitmap(), null, contentScale = ContentScale.Fit, modifier = Modifier.heightIn(max = height))
            failed -> Text("Rasm ochilmadi", fontSize = 12.sp)
            else -> CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
        }
    }
}

/** A checked answer sheet: photos + each question right/wrong with correct answer and solution photo. */
@Composable
fun ReviewCard(r: Review, subtitle: String = r.groupName, onDelete: (() -> Unit)? = null) {
    var open by remember { mutableStateOf(false) }
    val total = r.items.size
    AppCard(Modifier.padding(horizontal = 16.dp, vertical = 5.dp)) {
        Column(Modifier.clickable { open = !open }.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(r.title, fontWeight = FontWeight.SemiBold)
                    Text("$subtitle · ${r.createdAt.take(10)}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Pill("✓ ${r.correct}", Good)
                Spacer(Modifier.width(4.dp))
                if (r.wrong > 0) Pill("✗ ${r.wrong}", Low)
                Spacer(Modifier.width(4.dp))
                Pill("${if (total > 0) r.correct * 100 / total else 0}%")
            }
            if (open) {
                if (r.sheets.isNotEmpty()) {
                    Spacer(Modifier.height(10.dp))
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        r.sheets.forEach { NetImage(it, 200.dp, Modifier.width(150.dp)) }
                    }
                }
                Spacer(Modifier.height(8.dp))
                r.items.forEach { it ->
                    val c = if (it.ok) Good else Low
                    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(12.dp)).background(c.copy(alpha = 0.08f)).padding(10.dp)) {
                        Text("${if (it.ok) "✓" else "✗"} ${it.q}-savol — ${if (it.ok) "to‘g‘ri" else "xato"}", color = c, fontWeight = FontWeight.SemiBold)
                        if (!it.ok && it.correct != null) Text("To‘g‘ri javob: ${it.correct}", fontWeight = FontWeight.Medium)
                        if (it.note != null) Text(it.note, fontSize = 13.sp)
                        if (it.image != null) {
                            Spacer(Modifier.height(6.dp))
                            NetImage(it.image, 220.dp, Modifier.fillMaxWidth())
                        }
                    }
                }
                if (onDelete != null) TextButton(onClick = onDelete) { Text("O‘chirish") }
            }
        }
    }
}

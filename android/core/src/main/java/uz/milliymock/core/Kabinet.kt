package uz.milliymock.core

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * "Ustoz kabineti" — the original USTOZ program (titul, scanner, results, rating, payments, keys, tests…)
 * running 1:1 inside the app. It signs in with this app's own session (no Firebase, no code passwords);
 * its data is saved on our server per teacher. The program holds book answer keys, so it is never
 * bundled in the APK: it is downloaded with a short-lived link after sign-in and kept in private storage.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun KabinetScreen(store: SessionStore, onBack: () -> Unit) {
    val ctx = LocalContext.current
    var html by remember { mutableStateOf<String?>(null) }
    var meta by remember { mutableStateOf<JSONObject?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var nonce by remember { mutableStateOf(0) }
    var web by remember { mutableStateOf<WebView?>(null) }
    var pending by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }
    var shot by remember { mutableStateOf<File?>(null) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val cam = shot?.takeIf { it.exists() && it.length() > 0 }
        val picked = WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data)
            ?: r.data?.clipData?.let { c -> Array(c.itemCount) { c.getItemAt(it).uri } }
        pending?.onReceiveValue(picked ?: cam?.let { arrayOf(FileProvider.getUriForFile(ctx, "${ctx.packageName}.files", it)) })
        pending = null
        shot = null
    }
    BackHandler {
        val w = web
        if (w != null && w.canGoBack()) w.goBack() else onBack()
    }
    DisposableEffect(Unit) { onDispose { web?.destroy() } }
    LaunchedEffect(nonce) {
        error = null
        try {
            val m = store.authed("GET", "/api/school/teacher/kabinet") as JSONObject
            meta = m
            html = withContext(Dispatchers.IO) { cached(ctx, m.getString("version")) { download(m.getString("url")) } }
        } catch (e: ApiError) {
            error = e.message
        } catch (e: Exception) {
            error = "Kabinetni yuklab bo‘lmadi. Internetni tekshiring."
        }
    }
    val page = html
    val m = meta
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        when {
            error != null -> ErrorBox(error!!) { nonce++ }
            page == null || m == null -> Loading()
            else -> Box(Modifier.fillMaxSize()) {
                AndroidView(modifier = Modifier.fillMaxSize(), factory = { c ->
                    WebView(c).apply {
                        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.databaseEnabled = true
                        settings.allowFileAccess = false
                        settings.allowContentAccess = true
                        settings.mediaPlaybackRequiresUserGesture = false
                        addJavascriptInterface(Bridge(c.applicationContext, store, m.getString("owner")), "BestAndroid")
                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                                val u = r.url
                                if (u.scheme == "http" || u.scheme == "https" || u.scheme == "tel" || u.scheme == "sms" || u.scheme == "tg") {
                                    if (u.host == Uri.parse(Http.BASE).host && u.fragment != null) return false
                                    runCatching { c.startActivity(Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                                    return true
                                }
                                return false
                            }
                        }
                        webChromeClient = object : WebChromeClient() {
                            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                                pending?.onReceiveValue(null)
                                pending = cb
                                val pick = params.createIntent().apply {
                                    if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                                    type = "*/*"
                                    putExtra(Intent.EXTRA_MIME_TYPES, params.acceptTypes.filter { it.contains('/') }.ifEmpty { listOf("*/*") }.toTypedArray())
                                }
                                val extra = mutableListOf<Intent>()
                                if (params.acceptTypes.any { it.startsWith("image") || it.isBlank() }) {
                                    val f = File(File(c.cacheDir, "shots").apply { mkdirs() }, "kab-${System.currentTimeMillis()}.jpg")
                                    shot = f
                                    extra += Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, FileProvider.getUriForFile(c, "${c.packageName}.files", f))
                                        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                }
                                val chooser = Intent.createChooser(pick, "Varaq rasmi").putExtra(Intent.EXTRA_INITIAL_INTENTS, extra.toTypedArray())
                                return try { picker.launch(chooser); true } catch (e: Exception) { pending = null; false }
                            }
                        }
                        loadDataWithBaseURL("${Http.BASE}/ustoz-kabineti", page, "text/html", "utf-8", null)
                        web = this
                    }
                })
            }
        }
    }
}

/** What the program may ask the app for. The token is our own session's, handed over per request. */
private class Bridge(private val ctx: Context, private val store: SessionStore, private val owner: String) {
    @JavascriptInterface fun base(): String = Http.BASE
    @JavascriptInterface fun user(): String = owner
    @JavascriptInterface fun token(): String = try { runBlocking { store.accessToken() } } catch (e: Exception) { "" }
    @JavascriptInterface fun toast(m: String) { android.os.Handler(ctx.mainLooper).post { Toast.makeText(ctx, m, Toast.LENGTH_LONG).show() } }

    /** Excel, PDF titul, PNG rating… → Download/BEST. Returns "ok" or an error text. */
    @JavascriptInterface fun save(name: String, b64: String): String = try {
        val bytes = Base64.decode(b64, Base64.DEFAULT)
        val safe = name.replace(Regex("[\\\\/:*?\"<>|]"), "_")
        if (Build.VERSION.SDK_INT >= 29) {
            val v = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, safe)
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/BEST")
            }
            val u = ctx.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: error("no uri")
            ctx.contentResolver.openOutputStream(u)!!.use { it.write(bytes) }
            toast("Saqlandi: Download/BEST/$safe")
        } else {
            val dir = File(ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "BEST").apply { mkdirs() }
            File(dir, safe).writeBytes(bytes)
            toast("Saqlandi: ${dir.absolutePath}/$safe")
        }
        "ok"
    } catch (e: Exception) {
        "Faylni saqlab bo‘lmadi"
    }
}

private fun download(url: String): String {
    val c = URL(url).openConnection() as HttpURLConnection
    c.connectTimeout = 20_000
    c.readTimeout = 120_000
    try {
        if (c.responseCode != 200) throw IllegalStateException("HTTP ${c.responseCode}")
        return c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
    } finally {
        c.disconnect()
    }
}

/** Keeps one copy of the program in private storage; a new server version replaces it. */
private fun cached(ctx: Context, version: String, fetch: () -> String): String {
    val tag = MessageDigest.getInstance("SHA-256").digest(version.toByteArray()).joinToString("") { "%02x".format(it) }.take(16)
    val dir = File(ctx.filesDir, "kabinet").apply { mkdirs() }
    val f = File(dir, "$tag.html")
    if (f.exists() && f.length() > 0) return f.readText()
    val s = fetch()
    dir.listFiles()?.forEach { it.delete() }
    f.writeText(s)
    return s
}

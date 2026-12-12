package uz.milliymock.admin

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.URLUtil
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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import uz.milliymock.core.Http

private const val ADMIN_COOKIE = "mm_admin"

/** Puts the app's admin session into the WebView as the website's own admin cookie (same signed token). */
fun putAdminCookie(token: String, exp: Long) {
    val cm = CookieManager.getInstance()
    cm.setAcceptCookie(true)
    val maxAge = ((exp - System.currentTimeMillis()) / 1000).coerceAtLeast(60)
    cm.setCookie(Http.BASE, "$ADMIN_COOKIE=$token; Path=/; Max-Age=$maxAge; Secure; HttpOnly; SameSite=Strict")
    cm.flush()
}

/** Removes the admin cookie from the WebView (on sign-out). */
fun clearAdminCookie() {
    val cm = CookieManager.getInstance()
    cm.setCookie(Http.BASE, "$ADMIN_COOKIE=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict")
    cm.flush()
}

private fun isLogin(u: Uri?) = u?.path?.startsWith("/admin/kirish") == true

/**
 * The full website admin panel (materials, results, users, payments, design, AI agent, …) inside the app.
 * The WebView is kept in [holder] so switching tabs does not reload it. Only this site opens inside;
 * other links go to the phone's browser. When the session ends the app shows its own sign-in.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WebPanel(token: String, exp: Long, holder: MutableState<WebView?>, onExpired: () -> Unit, start: String = "/admin") {
    // The "Titul" tab opens the same panel straight on the answer-sheet tests page.
    androidx.compose.runtime.LaunchedEffect(start) { holder.value?.let { if (it.url?.contains(start) != true) it.loadUrl("${Http.BASE}$start") } }
    val expired by rememberUpdatedState(onExpired)
    var progress by remember { mutableIntStateOf(100) }
    var canBack by remember { mutableStateOf(holder.value?.canGoBack() == true) }
    var pending by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        pending?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        pending = null
    }
    BackHandler(enabled = canBack) { holder.value?.goBack() }
    val host = Uri.parse(Http.BASE).host
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        if (progress < 100) LinearProgressIndicator(progress = { progress / 100f }, modifier = Modifier.fillMaxWidth())
        Box(Modifier.fillMaxSize()) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { c ->
                    holder.value?.also { (it.parent as? ViewGroup)?.removeView(it) } ?: WebView(c).apply {
                        putAdminCookie(token, exp)
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.allowFileAccess = false
                        settings.allowContentAccess = false
                        settings.userAgentString = settings.userAgentString + " BAAdmin"
                        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                        loadUrl("${Http.BASE}$start")
                        holder.value = this
                    }.also { w ->
                        // Clients are (re)attached each time so they talk to the current composition.
                        w.webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                                val u = r.url
                                if (u.host == host) {
                                    if (isLogin(u)) { expired(); return true }
                                    return false
                                }
                                runCatching { c.startActivity(Intent(Intent.ACTION_VIEW, u)) }
                                return true
                            }

                            override fun doUpdateVisitedHistory(v: WebView, url: String?, isReload: Boolean) {
                                canBack = v.canGoBack()
                                if (isLogin(url?.let(Uri::parse))) expired()
                            }
                        }
                        w.webChromeClient = object : WebChromeClient() {
                            override fun onProgressChanged(v: WebView, p: Int) { progress = p }
                            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                                pending?.onReceiveValue(null)
                                pending = cb
                                return runCatching { picker.launch(params.createIntent()); true }.getOrElse { pending = null; cb.onReceiveValue(null); false }
                            }
                        }
                        w.setDownloadListener { url, ua, cd, mime, _ -> download(c, url, ua, cd, mime) }
                        canBack = w.canGoBack()
                    }
                },
            )
        }
    }
}

private fun download(c: Context, url: String, ua: String?, cd: String?, mime: String?) {
    if (!url.startsWith("https://")) {
        Toast.makeText(c, "Bu faylni ilovada yuklab bo‘lmaydi. Saytda oching.", Toast.LENGTH_LONG).show()
        return
    }
    val name = URLUtil.guessFileName(url, cd, mime)
    val req = DownloadManager.Request(Uri.parse(url))
        .addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url) ?: "")
        .setTitle(name)
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
    ua?.let { req.addRequestHeader("User-Agent", it) }
    mime?.let { req.setMimeType(it) }
    runCatching { (c.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req) }
        .onSuccess { Toast.makeText(c, "Yuklab olinmoqda: $name", Toast.LENGTH_SHORT).show() }
        .onFailure { Toast.makeText(c, "Yuklab bo‘lmadi: ${it.message}", Toast.LENGTH_LONG).show() }
}

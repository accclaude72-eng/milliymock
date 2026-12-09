package uz.milliymock.student

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ProgressBar
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import org.json.JSONTokener
import uz.milliymock.core.Http
import uz.milliymock.core.SessionStore
import java.util.UUID

/**
 * Opens a 3D lab of the website inside the app, already signed in: the app's Supabase
 * session is written to the site's localStorage before the page's scripts run. When the
 * lab is closed, a session the site refreshed meanwhile is copied back to the app.
 */
class LabActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var store: SessionStore
    private var storageKey: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = SessionStore(this)
        storageKey = intent.getStringExtra("key")
        val path = intent.getStringExtra("path") ?: "/lab"
        val target = Http.BASE + path

        val root = FrameLayout(this)
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.userAgentString = settings.userAgentString + " MilliyMockApp/1.0"
            webChromeClient = WebChromeClient()
        }
        val bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { isIndeterminate = true }
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(bar, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 12))
        setContentView(root)
        root.fitsSystemWindows = true

        val host = Uri.parse(Http.BASE).host
        web.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                bar.visibility = View.VISIBLE
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                bar.visibility = View.GONE
            }

            // Stay on the site; anything else opens in the phone's browser.
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val u = request?.url ?: return false
                if (u.host == host) return false
                startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, u))
                return true
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else finish()
            }
        })

        val key = storageKey
        val session = store.sessionJson
        if (key == null || session == null) {
            web.loadUrl(target)
            return
        }
        // Run once per WebView: later navigations must not overwrite a session the site refreshed.
        val once = UUID.randomUUID().toString()
        val script = "(function(){try{if(sessionStorage.getItem('mm-app-once')!==${JSONObject.quote(once)}){" +
            "localStorage.setItem(${JSONObject.quote(key)},${JSONObject.quote(session)});" +
            "sessionStorage.setItem('mm-app-once',${JSONObject.quote(once)});}}catch(e){}})();"
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, script, setOf(Http.BASE))
            web.loadUrl(target)
        } else {
            // Older WebView: seed storage from a blank page on the site's origin, then go.
            web.loadDataWithBaseURL(Http.BASE + "/", "<script>$script location.replace(${JSONObject.quote(target)});</script>", "text/html", "utf-8", null)
        }
    }

    override fun onPause() {
        super.onPause()
        val key = storageKey ?: return
        web.evaluateJavascript("localStorage.getItem(${JSONObject.quote(key)})") { raw ->
            try {
                val text = JSONTokener(raw).nextValue() as? String ?: return@evaluateJavascript
                val s = JSONObject(text)
                if (s.has("refresh_token") && s.has("access_token")) store.saveSession(s)
            } catch (_: Exception) {
            }
        }
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }
}

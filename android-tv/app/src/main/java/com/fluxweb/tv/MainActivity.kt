package com.fluxweb.tv

import android.annotation.SuppressLint
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null

    private var startUrl: String = "https://french-stream.net/"
    private val blockedDomains = HashSet<String>()
    private var lastBackPressAt = 0L

    private val defaultBlockedDomains = listOf(
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "adservice.google.com",
        "googletagmanager.com",
        "google-analytics.com",
        "adnxs.com",
        "criteo.com",
        "criteo.net",
        "pubmatic.com",
        "rubiconproject.com",
        "openx.net",
        "casalemedia.com",
        "smartadserver.com",
        "adsrvr.org",
        "moatads.com",
        "amazon-adsystem.com",
        "media.net",
        "popads.net",
        "popcash.net",
        "propellerads.com",
        "propellerclick.com",
        "exoclick.com",
        "trafficjunky.net",
        "juicyads.com",
        "adsterra.com",
        "highperformanceformat.com",
        "effectivegatecpm.com",
        "clickadu.com",
        "hilltopads.com",
        "monetag.com",
        "pushground.com",
        "onclickalgo.com",
        "onclkds.com",
        "tsyndicate.com",
        "realsrv.com",
        "a-ads.com",
        "adf.ly",
        "ouo.io",
        "shorte.st",
        "linkvertise.com",
        "taboola.com",
        "outbrain.com",
        "mgid.com",
        "revcontent.com",
        "scorecardresearch.com",
        "quantserve.com",
        "hotjar.com",
        "clarity.ms",
        "mixpanel.com",
        "amplitude.com",
        "segment.io",
        "connect.facebook.net",
        "pixel.facebook.com",
        "ads.tiktok.com",
        "analytics.tiktok.com",
        "bat.bing.com",
        "mc.yandex.ru"
    )

    private val trackingParams = setOf(
        "fbclid", "gclid", "gclsrc", "dclid", "gbraid", "wbraid",
        "msclkid", "yclid", "ttclid", "twclid", "igshid", "mc_cid", "mc_eid",
        "_ga", "_gl", "_hsenc", "_hsmi", "mkt_tok", "spm"
    )

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        loadConfigFromAssets()
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemBars()

        rootContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0B0D11"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B0D11"))
            isFocusable = true
            isFocusableInTouchMode = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                loadWithOverviewMode = true
                useWideViewPort = true
                builtInZoomControls = false
                displayZoomControls = false
                setSupportMultipleWindows(true)
                javaScriptCanOpenWindowsAutomatically = false
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val host = request?.url?.host?.lowercase(Locale.ROOT) ?: return null
                    if (isBlockedHost(host)) {
                        return WebResourceResponse(
                            "text/plain",
                            "UTF-8",
                            ByteArrayInputStream(ByteArray(0))
                        )
                    }
                    return super.shouldInterceptRequest(view, request)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return true
                    val scheme = uri.scheme?.lowercase(Locale.ROOT)
                    if (scheme != "http" && scheme != "https") {
                        return true
                    }
                    val host = uri.host?.lowercase(Locale.ROOT) ?: return true
                    if (isBlockedHost(host)) {
                        return true
                    }
                    val cleaned = stripTrackingParams(uri)
                    if (cleaned.toString() != uri.toString()) {
                        view?.loadUrl(cleaned.toString())
                        return true
                    }
                    return false
                }
            }

            webChromeClient = object : WebChromeClient() {
                // Bloque toutes les fenêtres pop-up et onglets publicitaires
                override fun onCreateWindow(
                    view: WebView?,
                    isDialog: Boolean,
                    isUserGesture: Boolean,
                    resultMsg: Message?
                ): Boolean {
                    return false
                }

                override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                    if (customView != null) {
                        callback?.onCustomViewHidden()
                        return
                    }
                    customView = view
                    customViewCallback = callback
                    webView.visibility = View.GONE
                    rootContainer.addView(
                        view,
                        FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.MATCH_PARENT,
                            FrameLayout.LayoutParams.MATCH_PARENT
                        )
                    )
                    hideSystemBars()
                }

                override fun onHideCustomView() {
                    val view = customView ?: return
                    rootContainer.removeView(view)
                    customView = null
                    customViewCallback?.onCustomViewHidden()
                    customViewCallback = null
                    webView.visibility = View.VISIBLE
                    hideSystemBars()
                }
            }
        }

        rootContainer.addView(webView)
        setContentView(rootContainer)
        webView.loadUrl(startUrl)
    }

    private fun loadConfigFromAssets() {
        blockedDomains.addAll(defaultBlockedDomains)
        try {
            val raw = assets.open("config.json").bufferedReader().use { it.readText() }
            val json = JSONObject(raw)
            val configuredUrl = json.optString("startUrl", "").trim()
            if (configuredUrl.startsWith("https://") || configuredUrl.startsWith("http://")) {
                startUrl = configuredUrl
            }
            val customArray = json.optJSONArray("customBlockedDomains")
            if (customArray != null) {
                for (i in 0 until customArray.length()) {
                    val entry = customArray.optString(i, "").trim().lowercase(Locale.ROOT)
                    if (entry.contains(".")) {
                        blockedDomains.add(entry)
                    }
                }
            }
        } catch (_: Exception) {
            // Fallback sur les paramètres par défaut
        }
    }

    private fun isBlockedHost(host: String): Boolean {
        val clean = host.removePrefix("www.")
        for (rule in blockedDomains) {
            if (clean == rule || clean.endsWith(".$rule")) {
                return true
            }
        }
        return false
    }

    private fun stripTrackingParams(uri: Uri): Uri {
        val names = uri.queryParameterNames
        if (names.isEmpty()) return uri
        var changed = false
        val builder = uri.buildUpon().clearQuery()
        for (name in names) {
            val lower = name.lowercase(Locale.ROOT)
            if (lower.startsWith("utm_") || trackingParams.contains(lower)) {
                changed = true
                continue
            }
            for (value in uri.getQueryParameters(name)) {
                builder.appendQueryParameter(name, value)
            }
        }
        return if (changed) builder.build() else uri
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (customView != null) {
                webView.webChromeClient?.onHideCustomView()
                return true
            }
            if (webView.canGoBack()) {
                webView.goBack()
                return true
            }
            val now = System.currentTimeMillis()
            if (now - lastBackPressAt < 2000L) {
                finish()
                return true
            }
            lastBackPressAt = now
            Toast.makeText(this, "Appuyez encore sur Retour pour quitter", Toast.LENGTH_SHORT).show()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}

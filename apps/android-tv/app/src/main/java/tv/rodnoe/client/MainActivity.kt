package tv.rodnoe.client

import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.media3.common.AudioAttributes
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import okhttp3.Call
import okhttp3.Callback
import okhttp3.FormBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.json.JSONObject
import org.json.JSONTokener
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

class MainActivity : ComponentActivity() {
    private companion object {
        const val APP_ORIGIN = "https://appassets.androidplatform.net"
        const val API_BASE = "https://core.rodnoe.tv/iptv/api/v1/json/"
        const val FIRE_TV_VOD_HOST = "185.97.150.12"
        const val FIRE_TV_VOD_PORT = 9274
        const val MAX_RESPONSE = 4L * 1024L * 1024L
        val allowedFields = mapOf(
            "login" to setOf("login", "pass"),
            "logout" to setOf("sid"),
            "noop" to setOf("sid"),
            "get_account_info" to setOf("sid"),
            "get_channels_tv" to setOf("sid", "with_epg", "with_groups"),
            "get_epg" to setOf("sid", "cid", "from_uts", "hours"),
            "get_genre_movie" to setOf("sid"),
            "get_list_movie" to setOf("sid", "extended", "limit", "page", "type", "parent", "idlist", "word", "genre", "sort", "order"),
            "get_url_movie" to setOf("sid", "cid", "protect_code"),
            "get_url_tv" to setOf("sid", "cid", "uts", "protect_code", "vformat"),
            "get_favorites_tv" to setOf("sid"),
            "get_favorites_movie" to setOf("sid"),
            "set_favorites_tv" to setOf("sid", "val"),
            "set_favorites_movie" to setOf("sid", "val"),
            "get_settings" to setOf("sid"),
            "set" to setOf("sid", "var", "val"),
            "confirm" to setOf("sid", "id", "answer"),
        )
    }

    private val http = OkHttpClient.Builder()
        .followRedirects(false)
        .followSslRedirects(false)
        .callTimeout(12, TimeUnit.SECONDS)
        .build()
    private val fireTvVodHttp by lazy {
        OkHttpClient.Builder()
            .followRedirects(false)
            .followSslRedirects(false)
            .readTimeout(20, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val url = chain.request().url
                if (url.scheme != "http" || url.host != FIRE_TV_VOD_HOST || url.port != FIRE_TV_VOD_PORT ||
                    url.username.isNotEmpty() || url.password.isNotEmpty()
                ) throw IOException("Unapproved Fire TV VOD endpoint")
                chain.proceed(chain.request())
            }
            .build()
    }
    private val calls = ConcurrentHashMap<Long, Call>()
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var web: WebView
    private lateinit var playerView: PlayerView
    private var player: ExoPlayer? = null
    private var reply: JavaScriptReplyProxy? = null
    private var destroyed = false
    private var handlesBack = false
    private val ticker = object : Runnable {
        override fun run() {
            sendProgress()
            if (player != null) handler.postDelayed(this, 5_000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = FrameLayout(this).also { it.setBackgroundColor(Color.BLACK) }
        web = WebView(this)
        playerView = PlayerView(this).also { it.visibility = View.GONE }
        layout.addView(web, FrameLayout.LayoutParams(-1, -1))
        layout.addView(playerView, FrameLayout.LayoutParams(-1, -1))
        setContentView(layout)
        configureWebView()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (player != null) {
                    closePlayer()
                    emit("back")
                } else if (handlesBack) {
                    emit("back")
                } else {
                    finish()
                }
            }
        })
    }

    private fun configureWebView() {
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = true
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                request.isForMainFrame && !isLocalPage(request.url)

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (isLocalPage(request.url)) assetLoader.shouldInterceptRequest(request.url) else null
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "RodnoeNative", setOf(APP_ORIGIN)) { _, message, source, isMainFrame, proxy ->
                if (isMainFrame && source.toString().trimEnd('/') == APP_ORIGIN) {
                    reply = proxy
                    message.data?.takeIf { it.length <= 16_384 }?.let { receive(it, proxy) }
                }
            }
        }
        web.loadUrl("$APP_ORIGIN/assets/index.html")
    }

    private fun isLocalPage(uri: Uri): Boolean =
        uri.scheme == "https" && uri.host == "appassets.androidplatform.net" && uri.port == -1 &&
            uri.path?.startsWith("/assets/") == true

    private fun receive(data: String, proxy: JavaScriptReplyProxy) {
        val request = runCatching { JSONObject(data) }.getOrNull() ?: return
        val id = request.optLong("id", -1)
        val fields = request.optJSONObject("fields") ?: return
        when (request.optString("method")) {
            "backState" -> { handlesBack = fields.optBoolean("enabled"); if (id >= 0) respond(proxy, id, true) }
            "provider" -> if (id >= 0) requestProvider(id, fields, proxy)
            "cancel" -> calls.remove(fields.optLong("id", -1))?.cancel()
            "play" -> if (id >= 0) {
                if (startPlayer(fields)) respond(proxy, id, true) else respond(proxy, id, error = "unsupported")
            }
            "stop" -> { closePlayer(); if (id >= 0) respond(proxy, id, true) }
            else -> if (id >= 0) respond(proxy, id, error = "unsupported")
        }
    }

    private fun requestProvider(id: Long, args: JSONObject, proxy: JavaScriptReplyProxy) {
        val command = args.optString("command")
        val allowed = allowedFields[command]
        val fields = args.optJSONObject("fields")
        if (allowed == null || fields == null || calls.size >= 6 || (command == "set" && fields.optString("var") != "media_server_id")) {
            respond(proxy, id, error = "unsupported")
            return
        }
        val form = FormBody.Builder()
        for (key in fields.keys()) {
            val value = fields.opt(key)
            if (key !in allowed || value !is String || value.length > 4096) {
                respond(proxy, id, error = "unsupported")
                return
            }
            form.add(key, value)
        }
        val request = Request.Builder().url("$API_BASE$command").post(form.build()).build()
        val call = http.newCall(request)
        calls[id] = call
        call.enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                if (calls.remove(id, call)) runOnUiThread { respond(proxy, id, error = "network") }
            }

            override fun onResponse(call: Call, response: Response) {
                response.use {
                    if (!calls.remove(id, call)) return
                    val body = it.body
                    val payload = if (it.isSuccessful && body != null) runCatching {
                        val source = body.source()
                        check(!source.request(MAX_RESPONSE + 1))
                        JSONTokener(source.readUtf8()).nextValue()
                    }.getOrNull() else null
                    runOnUiThread {
                        when {
                            it.code == 429 -> respond(proxy, id, error = "rateLimit")
                            payload != null -> respond(proxy, id, payload)
                            else -> respond(proxy, id, error = "network")
                        }
                    }
                }
            }
        })
    }

    private fun startPlayer(fields: JSONObject): Boolean {
        val source = fields.optString("url")
        val uri = if (source == "./demo.webm") Uri.parse("asset:///demo.mp4") else Uri.parse(source)
        val isHttp = uri.scheme == "http"
        if (isHttp) {
            if (!BuildConfig.FIRE_TV_VOD_TEST || !fields.optBoolean("allowLegacyVod") || fields.optString("kind") != "vod") return false
            val url = source.toHttpUrlOrNull() ?: return false
            if (url.host != FIRE_TV_VOD_HOST || url.port != FIRE_TV_VOD_PORT ||
                url.username.isNotEmpty() || url.password.isNotEmpty() || url.encodedQuery.isNullOrEmpty()
            ) return false
        } else if (source != "./demo.webm" && (uri.scheme != "https" || uri.host.isNullOrBlank() || uri.userInfo != null)) {
            return false
        }
        closePlayer()
        val media = MediaItem.Builder().setUri(uri).apply {
            if (fields.optString("format") == "hls") setMimeType(MimeTypes.APPLICATION_M3U8)
        }.build()
        val builder = ExoPlayer.Builder(this)
        if (isHttp) builder.setMediaSourceFactory(DefaultMediaSourceFactory(OkHttpDataSource.Factory(fireTvVodHttp)))
        val exo = builder.build()
        player = exo
        playerView.player = exo
        exo.setAudioAttributes(AudioAttributes.DEFAULT, true)
        exo.setHandleAudioBecomingNoisy(true)
        exo.addListener(object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
                closePlayer()
                emit("playbackError")
            }
            override fun onIsPlayingChanged(isPlaying: Boolean) { if (!isPlaying) sendProgress() }
        })
        val position = fields.optDouble("resume", 0.0).coerceIn(0.0, 172_800.0)
        exo.setMediaItem(media, (position * 1000).toLong())
        exo.prepare()
        playerView.visibility = View.VISIBLE
        web.visibility = View.INVISIBLE
        playerView.requestFocus()
        exo.play()
        handler.postDelayed(ticker, 5_000)
        return true
    }

    private fun sendProgress() {
        player?.let {
            if (it.duration > 0) emit("progress", JSONObject().put("position", it.currentPosition / 1000.0).put("duration", it.duration / 1000.0))
        }
    }

    private fun closePlayer() {
        sendProgress()
        handler.removeCallbacks(ticker)
        val previous = player
        player = null
        playerView.player = null
        previous?.release()
        playerView.visibility = View.GONE
        web.visibility = View.VISIBLE
        web.requestFocus()
    }

    private fun emit(event: String, fields: JSONObject = JSONObject()) {
        if (!destroyed) reply?.postMessage(fields.put("event", event).toString())
    }

    private fun respond(proxy: JavaScriptReplyProxy, id: Long, result: Any? = null, error: String? = null) {
        if (destroyed) return
        val response = JSONObject().put("id", id)
        if (error == null) response.put("result", result) else response.put("error", error)
        proxy.postMessage(response.toString())
    }

    override fun onStop() {
        player?.pause()
        super.onStop()
    }

    override fun onDestroy() {
        closePlayer()
        destroyed = true
        calls.values.forEach(Call::cancel)
        calls.clear()
        web.destroy()
        super.onDestroy()
    }
}

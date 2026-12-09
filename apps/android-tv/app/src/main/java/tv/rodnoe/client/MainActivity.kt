package tv.rodnoe.client

import android.content.Context

import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.media3.common.AudioAttributes
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.Timeline
import androidx.media3.datasource.HttpDataSource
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
import okhttp3.Dns
import okhttp3.FormBody
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.json.JSONObject
import org.json.JSONTokener
import java.io.ByteArrayInputStream
import java.io.IOException
import java.net.Inet4Address
import java.net.InetAddress
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class MainActivity : ComponentActivity() {
    private class ScreenFrame(context: Context) : FrameLayout(context) {
        var marginPercent = 0
            set(value) {
                if (field == value) return
                field = value
                requestLayout()
            }

        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            val side = MeasureSpec.getSize(widthMeasureSpec) * marginPercent / 100
            val vertical = MeasureSpec.getSize(heightMeasureSpec) * marginPercent / 100
            if (paddingLeft != side || paddingTop != vertical) {
                setPadding(side, vertical, side, vertical)
            }
            super.onMeasure(widthMeasureSpec, heightMeasureSpec)
        }
    }

    private companion object {
        const val APP_ORIGIN = "https://appassets.androidplatform.net"
        const val API_BASE = "https://core.rodnoe.tv/iptv/api/v1/json/"
        const val FIRE_TV_VOD_HOST = "185.97.150.12"
        const val FIRE_TV_VOD_PORT = 9274
        const val ARCHIVE_SKIP_SECONDS = 60L
        const val MAX_RESPONSE = 4L * 1024L * 1024L
        const val DEFAULT_SCREEN_MARGIN = 8
        const val SCREEN_MARGIN = "screen_margin"
        const val HTTP_VOD_APPROVED = "http_vod_approved"
        val screenMargins = setOf(5, DEFAULT_SCREEN_MARGIN, 10)
        val accessWorker = Executors.newSingleThreadExecutor()
        val allowedFields = mapOf(
            "login" to setOf("login", "pass"),
            "logout" to setOf("sid"),
            "noop" to setOf("sid"),
            "get_account_info" to setOf("sid"),
            "get_channels_tv" to setOf("sid", "with_epg", "with_groups", "afilter", "quality"),
            "get_epg" to setOf("sid", "cid", "from_uts", "hours"),
            "get_audio_lang" to setOf("sid"),
            "get_quality_tv" to setOf("sid"),
            "get_type_movie" to setOf("sid"),
            "get_genre_movie" to setOf("sid"),
            "get_lang_movie" to setOf("sid"),
            "get_country_movie" to setOf("sid"),
            "get_quality_movie" to setOf("sid"),
            "get_list_movie" to setOf(
                "sid", "extended", "limit", "page", "type", "parent", "idlist",
                "word", "genre", "lang", "country", "quality", "year", "sort", "order",
            ),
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
        .apply {
            if (BuildConfig.FIRE_TV) dns(object : Dns {
                override fun lookup(hostname: String): List<InetAddress> {
                    val addresses = Dns.SYSTEM.lookup(hostname)
                    // The legacy media endpoint uses an IPv4 address.
                    return addresses.filterIsInstance<Inet4Address>().ifEmpty { addresses }
                }
            })
        }
        .build()
    private val fireTvVodHttp by lazy {
        OkHttpClient.Builder()
            .followRedirects(false)
            .followSslRedirects(false)
            .readTimeout(20, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                var request = chain.request()
                if (!isFireTvVodOrigin(request.url)) throw IOException("Unapproved Fire TV VOD endpoint")
                if (request.header("Range") == null) {
                    request = request.newBuilder().header("Range", "bytes=0-").build()
                }
                repeat(4) {
                    val response = chain.proceed(request)
                    if (response.code !in 300..399) return@addInterceptor response
                    val destination = response.header("Location")?.let(request.url::resolve)
                    if (destination == null || !isFireTvVodOrigin(destination)) {
                        val origin = destination?.let { "${it.scheme}://${it.host}:${it.port}" } ?: "missing"
                        val errorFile = destination?.takeIf { it.host == "errors.file-teleport.com" }
                            ?.pathSegments?.lastOrNull()
                            ?.takeIf { it.matches(Regex("[a-zA-Z_-]{3,30}(\\.(mp4|ts|m3u8))?")) }
                        Log.w("RodnoePlayback", "VOD redirect outside approved origin (${response.code}): $origin ${errorFile.orEmpty()}")
                        return@addInterceptor response
                    }
                    response.close()
                    request = request.newBuilder().url(destination).build()
                }
                throw IOException("Too many Fire TV VOD redirects")
            }
            .build()
    }
    private fun isFireTvVodOrigin(url: HttpUrl): Boolean =
        url.scheme == "http" && url.host == FIRE_TV_VOD_HOST && url.port == FIRE_TV_VOD_PORT &&
            url.username.isEmpty() && url.password.isEmpty()

    private val calls = ConcurrentHashMap<Long, Call>()
    private val savedAccess by lazy { SavedAccessStore(applicationContext) }
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var web: WebView
    private lateinit var playerView: PlayerView
    private lateinit var contentLayout: ScreenFrame
    private var player: ExoPlayer? = null
    private var archivePlayback = false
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
        contentLayout = ScreenFrame(this).also { it.setBackgroundColor(Color.BLACK) }
        if (BuildConfig.FIRE_TV) {
            contentLayout.marginPercent = getPreferences(MODE_PRIVATE).getInt(SCREEN_MARGIN, DEFAULT_SCREEN_MARGIN)
                .takeIf { it in screenMargins } ?: DEFAULT_SCREEN_MARGIN
        }
        web = WebView(this)
        playerView = PlayerView(this).also { it.visibility = View.GONE }
        contentLayout.addView(web, FrameLayout.LayoutParams(-1, -1))
        contentLayout.addView(playerView, FrameLayout.LayoutParams(-1, -1))
        setContentView(contentLayout)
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

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                if (request.url.host != "appassets.androidplatform.net") return null
                // This origin is reserved for bundled assets and the local native bridge.
                return request.url.takeIf(::isLocalPage)?.let(assetLoader::shouldInterceptRequest)
                    ?: WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(byteArrayOf()))
            }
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
            "readSavedAccess" -> if (id >= 0) accessRequest(id, proxy) { accessDetails() ?: JSONObject.NULL }
            "saveAccount" -> if (id >= 0) accessRequest(id, proxy) {
                val username = fields.opt("username") as? String
                val loginDigest = fields.opt("loginDigest") as? String
                require(!username.isNullOrBlank() && username.length <= 128 && loginDigest != null)
                rememberAccount(username, loginDigest)
            }
            "savePin" -> if (id >= 0) accessRequest(id, proxy) {
                val username = fields.opt("username") as? String
                val pin = fields.opt("pin")
                require(!username.isNullOrBlank() && username.length <= 128)
                require(pin == JSONObject.NULL || (pin is String && pin.length in 1..32))
                rememberPin(username, pin as? String, fields.optLong("pinExpiresAt"))
                true
            }
            "clearSavedAccess" -> if (id >= 0) accessRequest(id, proxy) { clear(); true }
            "getHttpVodApproval" -> if (id >= 0 && BuildConfig.FIRE_TV) {
                respond(proxy, id, getPreferences(MODE_PRIVATE).getBoolean(HTTP_VOD_APPROVED, false))
            }
            "setHttpVodApproval" -> if (id >= 0 && BuildConfig.FIRE_TV) {
                val approved = fields.opt("approved") as? Boolean
                if (approved == null) respond(proxy, id, error = "unsupported")
                else saveHttpVodApproval(id, proxy, approved)
            }
            "getScreenMargin" -> if (id >= 0 && BuildConfig.FIRE_TV) respond(proxy, id, contentLayout.marginPercent)
            "setScreenMargin" -> if (id >= 0 && BuildConfig.FIRE_TV) {
                val value = fields.optInt("margin", -1)
                if (value in screenMargins) {
                    contentLayout.marginPercent = value
                    getPreferences(MODE_PRIVATE).edit().putInt(SCREEN_MARGIN, value).apply()
                    respond(proxy, id, value)
                } else respond(proxy, id, error = "unsupported")
            }
            "cancel" -> calls.remove(fields.optLong("id", -1))?.cancel()
            "play" -> if (id >= 0) {
                if (startPlayer(fields)) respond(proxy, id, true) else respond(proxy, id, error = "unsupported")
            }
            "stop" -> { closePlayer(); if (id >= 0) respond(proxy, id, true) }
            else -> if (id >= 0) respond(proxy, id, error = "unsupported")
        }
    }

    private fun saveHttpVodApproval(id: Long, proxy: JavaScriptReplyProxy, approved: Boolean) {
        val preferences = getPreferences(MODE_PRIVATE)
        accessWorker.execute {
            val saved = preferences.edit().putBoolean(HTTP_VOD_APPROVED, approved).commit()
            runOnUiThread {
                if (saved) respond(proxy, id, approved)
                else respond(proxy, id, error = "storage")
            }
        }
    }

    private fun accessRequest(id: Long, proxy: JavaScriptReplyProxy, operation: SavedAccessStore.() -> Any) {
        accessWorker.execute {
            val result = try {
                savedAccess.operation()
            } catch (_: Exception) {
                null
            }
            runOnUiThread {
                if (result == null) respond(proxy, id, error = "storage")
                else respond(proxy, id, result)
            }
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
        if (command == "login" && !fields.has("pass")) {
            requestSavedLogin(id, fields.optString("login"), form, proxy)
            return
        }
        enqueueProvider(id, command, form.build(), proxy)
    }

    private fun requestSavedLogin(id: Long, username: String, form: FormBody.Builder, proxy: JavaScriptReplyProxy) {
        accessWorker.execute {
            val stored = runCatching { savedAccess.loginDigest(username) }
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                val digest = stored.getOrNull()
                when {
                    stored.isFailure -> respond(proxy, id, error = "storage")
                    digest == null -> respond(proxy, id, error = "credentials")
                    else -> enqueueProvider(id, "login", form.add("pass", digest).build(), proxy)
                }
            }
        }
    }

    private fun enqueueProvider(id: Long, command: String, form: FormBody, proxy: JavaScriptReplyProxy) {
        if (calls.size >= 6) {
            respond(proxy, id, error = "unsupported")
            return
        }
        val request = Request.Builder().url("$API_BASE$command").post(form).build()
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
            if (!BuildConfig.FIRE_TV || !fields.optBoolean("allowLegacyVod") || fields.optString("kind") != "vod") return false
            if (!getPreferences(MODE_PRIVATE).getBoolean(HTTP_VOD_APPROVED, false)) return false
            val url = source.toHttpUrlOrNull() ?: return false
            if (!isFireTvVodOrigin(url) || url.encodedQuery.isNullOrEmpty()) return false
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
        archivePlayback = BuildConfig.FIRE_TV && fields.optString("kind") == "archive"
        playerView.player = if (archivePlayback) archiveControls(exo) else exo
        playerView.findViewById<View>(androidx.media3.ui.R.id.exo_progress)?.visibility =
            if (archivePlayback) View.GONE else View.VISIBLE
        playerView.findViewById<View>(androidx.media3.ui.R.id.exo_position)?.visibility =
            if (archivePlayback) View.GONE else View.VISIBLE
        playerView.findViewById<View>(androidx.media3.ui.R.id.exo_duration)?.visibility =
            if (archivePlayback) View.GONE else View.VISIBLE
        exo.setAudioAttributes(AudioAttributes.DEFAULT, true)
        exo.setHandleAudioBecomingNoisy(true)
        exo.addListener(object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
                if (player !== exo) return
                val rejectedVod = isHttp && (error.cause as? HttpDataSource.InvalidResponseCodeException)
                    ?.headerFields?.any { (name, values) ->
                        name.equals("location", ignoreCase = true) && values.any {
                            it.toHttpUrlOrNull()?.host == "errors.file-teleport.com"
                        }
                    } == true
                closePlayer()
                emit("playbackError", JSONObject().put("providerRejectedVod", rejectedVod))
            }
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                if (player !== exo) return
                if (isPlaying) {
                    window.addFlags(FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(FLAG_KEEP_SCREEN_ON)
                    sendProgress()
                }
            }
        })
        val position = fields.optDouble("resume", 0.0).coerceIn(0.0, 172_800.0)
        exo.setMediaItem(media, (position * 1000).toLong())
        exo.prepare()
        playerView.visibility = View.VISIBLE
        web.visibility = View.INVISIBLE
        playerView.requestFocus()
        exo.playWhenReady = fields.optBoolean("playWhenReady", true)
        handler.postDelayed(ticker, 5_000)
        return true
    }

    private fun archiveControls(exo: ExoPlayer): Player = object : ForwardingPlayer(exo) {
        override fun seekBack() = seekArchive(exo, -ARCHIVE_SKIP_SECONDS)
        override fun seekForward() = seekArchive(exo, ARCHIVE_SKIP_SECONDS)
        override fun getSeekBackIncrement(): Long = ARCHIVE_SKIP_SECONDS * 1000
        override fun getSeekForwardIncrement(): Long = ARCHIVE_SKIP_SECONDS * 1000

        override fun isCommandAvailable(command: Int): Boolean = getAvailableCommands().contains(command)

        override fun getAvailableCommands(): Player.Commands = super.getAvailableCommands().buildUpon()
            .add(Player.COMMAND_SEEK_BACK)
            .add(Player.COMMAND_SEEK_FORWARD)
            .remove(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
            .build()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val exo = player
        if (archivePlayback && exo != null) {
            val seconds = when (event.keyCode) {
                KeyEvent.KEYCODE_MEDIA_REWIND -> -ARCHIVE_SKIP_SECONDS
                KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> ARCHIVE_SKIP_SECONDS
                else -> return super.dispatchKeyEvent(event)
            }
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) seekArchive(exo, seconds)
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    private fun archiveElapsedMs(exo: ExoPlayer): Long? {
        val timeline = exo.currentTimeline
        if (timeline.isEmpty) return null
        val window = timeline.getWindow(exo.currentMediaItemIndex, Timeline.Window())
        return (window.positionInFirstPeriodMs + exo.currentPosition).coerceAtLeast(0)
    }

    private fun seekArchive(exo: ExoPlayer, seconds: Long) {
        if (player !== exo) return
        val elapsed = archiveElapsedMs(exo) ?: return
        emit("archiveSeek", JSONObject()
            .put("elapsed", elapsed / 1000.0)
            .put("seconds", seconds)
            .put("playWhenReady", exo.playWhenReady))
    }

    private fun sendProgress() {
        player?.let {
            val position = if (archivePlayback) archiveElapsedMs(it) else it.currentPosition
            if (position != null && (it.duration > 0 || BuildConfig.FIRE_TV)) {
                val report = JSONObject().put("position", position / 1000.0)
                    .put("duration", it.duration.coerceAtLeast(0) / 1000.0)
                if (BuildConfig.FIRE_TV) {
                    val counters = it.videoDecoderCounters
                    counters?.ensureUpdated()
                    report.put("frames", counters?.renderedOutputBufferCount ?: 0)
                    report.put("playing", it.isPlaying)
                }
                emit("progress", report)
            }
        }
    }

    private fun closePlayer() {
        window.clearFlags(FLAG_KEEP_SCREEN_ON)
        sendProgress()
        handler.removeCallbacks(ticker)
        val previous = player
        player = null
        archivePlayback = false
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
        window.clearFlags(FLAG_KEEP_SCREEN_ON)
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

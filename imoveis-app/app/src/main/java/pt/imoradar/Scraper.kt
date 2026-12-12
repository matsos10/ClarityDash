package pt.imoradar

import android.annotation.SuppressLint
import android.content.Context
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import org.json.JSONTokener
import java.io.ByteArrayInputStream
import kotlin.coroutines.resume

data class RawItem(
    val url: String,
    val title: String,
    val price: String,
    val text: String,
    val image: String?,
    val location: String? = null,
    val priceNum: Double? = null,
    val area: Double? = null,
    val rooms: Int? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val endDate: String? = null,
    val baseValue: Double? = null,
    val minValue: Double? = null,
    val currentBid: Double? = null
)

data class ScrapeResult(
    val items: List<RawItem>,
    val blocked: Boolean = false,
    val error: String? = null,
    val totalPages: Int? = null
)

/**
 * Carrega a página de resultados de cada site num WebView invisível (motor Chrome real, com
 * JavaScript e cookies) e extrai os anúncios com o script assets/extract.js.
 */
class Scraper(context: Context) {

    private val ctx = context.applicationContext

    private val extractor: String by lazy {
        ctx.assets.open("extract.js").bufferedReader().use { it.readText() }
    }

    private val scrollJs = """
        (function(){var h=document.body?document.body.scrollHeight:0;window.scrollTo(0,h/3);
        setTimeout(function(){window.scrollTo(0,2*h/3)},200);setTimeout(function(){window.scrollTo(0,h)},400);return h;})()
    """.trimIndent()

    @SuppressLint("SetJavaScriptEnabled")
    suspend fun scrape(url: String, jsConfig: String): ScrapeResult = withContext(Dispatchers.Main) {
        val wv = WebView(ctx)
        try {
            wv.settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                @Suppress("DEPRECATION")
                databaseEnabled = true
                loadsImagesAutomatically = false
                blockNetworkImage = true
                mediaPlaybackRequiresUserGesture = true
            }
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true)
            val w = 1080
            val h = 2400
            wv.measure(
                View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY)
            )
            wv.layout(0, 0, w, h)

            val loaded = CompletableDeferred<Unit>()
            var httpError: String? = null
            wv.webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, u: String) {
                    if (!loaded.isCompleted) loaded.complete(Unit)
                }

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = false

                // Corta publicidade, estatísticas, vídeos e tipos de letra: as páginas carregam muito mais depressa
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (request.isForMainFrame) return null
                    val u = request.url
                    val host = u.host ?: return null
                    val path = u.path?.lowercase() ?: ""
                    if (BLOCKED_HOSTS.any { host == it || host.endsWith(".$it") } ||
                        BLOCKED_EXT.any { path.endsWith(it) }
                    ) return EMPTY()
                    return null
                }

                override fun onReceivedError(
                    view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError
                ) {
                    if (request.isForMainFrame) httpError = error.description?.toString()
                }

                override fun onReceivedHttpError(
                    view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse
                ) {
                    if (request.isForMainFrame && errorResponse.statusCode >= 400 && errorResponse.statusCode != 403)
                        httpError = "HTTP ${errorResponse.statusCode}"
                }
            }

            wv.loadUrl(url)
            withTimeoutOrNull(20_000) { loaded.await() }

            // Extração adaptativa: tenta a cada ~1 s até a lista estabilizar (máx. ~14 s após o carregamento)
            val js = "($extractor)($jsConfig)"
            var result = ScrapeResult(emptyList(), error = httpError)
            var lastCount = -1
            var stable = 0
            delay(1_200)
            for (attempt in 0 until 14) {
                if (attempt % 3 == 0) wv.eval(scrollJs)
                val r = parse(wv.eval(js))
                if (r.pending) { delay(800); continue }
                result = r.result
                val n = result.items.size
                if (result.blocked) break
                // Conta também os itens com preço/foto: páginas que mostram primeiro só a lista (ex.: JSON-LD)
                // e desenham os cartões depois não devem parar antes de os cartões aparecerem
                val good = result.items.count { (it.priceNum != null || Text.parsePrice(it.price) != null) || it.image != null }
                val key = n * 1000 + good
                val poor = good * 2 < n && attempt < 8
                if (n >= 3 && key == lastCount && !poor) { if (++stable >= 1) break } else stable = 0
                lastCount = key
                delay(if (n == 0) 1_200 else 800)
            }
            if (result.items.isEmpty() && result.error == null && httpError != null) result.copy(error = httpError)
            else result
        } catch (e: Exception) {
            ScrapeResult(emptyList(), error = e.message ?: e.javaClass.simpleName)
        } finally {
            wv.stopLoading()
            wv.destroy()
        }
    }

    private suspend fun WebView.eval(js: String): String = suspendCancellableCoroutine { c ->
        evaluateJavascript(js) { if (c.isActive) c.resume(it ?: "null") }
    }

    private class Parsed(val result: ScrapeResult, val pending: Boolean)

    private fun parse(raw: String): Parsed = try {
        // evaluateJavascript devolve o valor codificado em JSON (aqui, uma string JSON)
        val str = JSONTokener(raw).nextValue() as? String
            ?: return Parsed(ScrapeResult(emptyList(), error = "sem resposta"), false)
        Parsed(parseJson(JSONObject(str)), JSONObject(str).optBoolean("pending"))
    } catch (e: Exception) {
        Parsed(ScrapeResult(emptyList(), error = "resposta inválida"), false)
    }

    companion object {
        private val BLOCKED_HOSTS = listOf(
            "doubleclick.net", "googlesyndication.com", "google-analytics.com", "googletagmanager.com",
            "googletagservices.com", "adservice.google.com", "facebook.net", "facebook.com", "hotjar.com",
            "criteo.com", "criteo.net", "taboola.com", "outbrain.com", "clarity.ms", "tiktok.com",
            "cloudflareinsights.com", "newrelic.com", "nr-data.net", "segment.io", "amplitude.com",
            "mixpanel.com", "adnxs.com", "rubiconproject.com", "pubmatic.com", "casalemedia.com",
            "smartadserver.com", "yieldlove.com", "tawk.to", "youtube.com", "ytimg.com", "linkedin.com"
        )
        private val BLOCKED_EXT = listOf(".woff", ".woff2", ".ttf", ".otf", ".mp4", ".webm", ".m3u8", ".gif")
        private fun EMPTY() = WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))

        private fun JSONObject.dbl(k: String): Double? =
            if (has(k) && !isNull(k)) optDouble(k).takeIf { !it.isNaN() && it != 0.0 } else null

        private fun JSONObject.str(k: String): String? =
            if (has(k) && !isNull(k)) optString(k).takeIf { it.isNotBlank() && it != "null" } else null

        fun parseJson(o: JSONObject): ScrapeResult {
            val arr = o.optJSONArray("items")
            val items = if (arr == null) emptyList() else (0 until arr.length()).map {
                val i = arr.getJSONObject(it)
                RawItem(
                    url = i.optString("url"),
                    title = i.optString("title"),
                    price = i.optString("price"),
                    text = i.optString("text"),
                    image = i.str("image"),
                    location = i.str("location"),
                    priceNum = i.dbl("priceNum"),
                    area = i.dbl("area"),
                    rooms = if (i.has("rooms") && !i.isNull("rooms")) i.optInt("rooms") else null,
                    lat = i.dbl("lat"),
                    lng = i.dbl("lng"),
                    endDate = i.str("endDate"),
                    baseValue = i.dbl("baseValue"),
                    minValue = i.dbl("minValue"),
                    currentBid = i.dbl("currentBid")
                )
            }
            return ScrapeResult(
                items, o.optBoolean("blocked"), o.str("error"),
                if (o.has("totalPages") && !o.isNull("totalPages")) o.optInt("totalPages") else null
            )
        }

        private val ROOMS_IN_URL = Regex("""[-/]t(\d{1,2})[-/]""")

        fun toListing(r: RawItem, src: Source, distrito: String? = null, now: Long = System.currentTimeMillis()): Listing? {
            if (r.url.isBlank()) return null
            val text = r.text
            var title = r.title.ifBlank { text.lineSequence().firstOrNull().orEmpty() }.trim()
            val location = r.location?.trim()?.takeIf { it.isNotBlank() } ?: Text.guessLocation(text, distrito)
            // Títulos curtos (ex.: ERA "Apartamento") ganham a localização
            if (title.length < 16 && !location.isNullOrBlank() && !title.contains(location)) title = "$title · $location"
            val price = r.priceNum ?: Text.parsePrice(r.price) ?: Text.parsePrice(text)
            val snippet = text.lineSequence()
                .map { it.trim() }
                .filter { it.isNotEmpty() && it != title && it != r.title }
                .distinct()
                .take(6)
                .joinToString(" · ")
                .take(300)
            val end = r.endDate?.let { Text.parseIso(it) } ?: if (src.auction) Text.parseEndDate(text, now) else null
            return Listing(
                url = r.url,
                sourceId = src.id,
                title = title,
                priceText = r.price.trim(),
                price = price,
                area = r.area ?: Text.parseArea(text),
                rooms = Text.parseRooms(title) ?: Text.parseRooms(text)
                    ?: ROOMS_IN_URL.find(r.url.lowercase())?.groupValues?.get(1)?.toIntOrNull()
                    ?: r.rooms?.let { if (src.mode == Mode.IMOVIRTUAL) (it - 1).coerceAtLeast(0) else it },
                image = r.image,
                snippet = snippet,
                auction = src.auction,
                location = location,
                lat = r.lat,
                lng = r.lng,
                endDate = end,
                baseValue = r.baseValue ?: if (src.auction) Text.parseBase(text) else null,
                minValue = r.minValue ?: if (src.auction) Text.parseMin(text) else null,
                currentBid = r.currentBid ?: if (src.auction) Text.parseBid(text) else null
            )
        }
    }
}

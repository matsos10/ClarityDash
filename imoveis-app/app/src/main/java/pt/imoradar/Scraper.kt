package pt.imoradar

import android.annotation.SuppressLint
import android.app.Activity
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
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
import kotlin.coroutines.resume

data class RawItem(val url: String, val title: String, val price: String, val text: String, val image: String?)

data class ScrapeResult(
    val items: List<RawItem>,
    val blocked: Boolean = false,
    val error: String? = null
)

/**
 * Carrega a página de resultados de cada site num WebView invisível (motor Chrome real, com
 * JavaScript e cookies) e extrai os anúncios com o script assets/extract.js.
 */
class Scraper(private val activity: Activity) {

    private val extractor: String by lazy {
        activity.assets.open("extract.js").bufferedReader().use { it.readText() }
    }

    private val scrollJs = """
        (function(){var h=document.body?document.body.scrollHeight:0;window.scrollTo(0,h/3);
        setTimeout(function(){window.scrollTo(0,2*h/3)},250);setTimeout(function(){window.scrollTo(0,h)},500);return h;})()
    """.trimIndent()

    @SuppressLint("SetJavaScriptEnabled")
    suspend fun scrape(url: String, sel: Selectors): ScrapeResult = withContext(Dispatchers.Main) {
        val wv = WebView(activity)
        try {
            wv.settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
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

                override fun onReceivedError(
                    view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError
                ) {
                    if (request.isForMainFrame) httpError = error.description?.toString()
                }

                override fun onReceivedHttpError(
                    view: WebView, request: WebResourceRequest, errorResponse: android.webkit.WebResourceResponse
                ) {
                    if (request.isForMainFrame && errorResponse.statusCode >= 400 && errorResponse.statusCode != 403)
                        httpError = "HTTP ${errorResponse.statusCode}"
                }
            }

            wv.loadUrl(url)
            withTimeoutOrNull(25_000) { loaded.await() }

            val js = "($extractor)(${sel.toJs()})"
            var result = ScrapeResult(emptyList(), error = httpError)
            for (attempt in 0 until 4) {
                delay(if (attempt == 0) 2_500 else 3_000)
                wv.eval(scrollJs)
                delay(800)
                result = parse(wv.eval(js))
                if (result.items.size >= 3 || result.blocked) break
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

    private fun parse(raw: String): ScrapeResult = try {
        // evaluateJavascript devolve o valor codificado em JSON (aqui, uma string JSON)
        val str = JSONTokener(raw).nextValue() as? String ?: return ScrapeResult(emptyList(), error = "sem resposta")
        val o = JSONObject(str)
        val arr = o.optJSONArray("items")
        val items = if (arr == null) emptyList() else (0 until arr.length()).map {
            val i = arr.getJSONObject(it)
            RawItem(
                url = i.optString("url"),
                title = i.optString("title"),
                price = i.optString("price"),
                text = i.optString("text"),
                image = i.optString("image").takeIf { s -> s.isNotBlank() && s != "null" }
            )
        }
        ScrapeResult(items, o.optBoolean("blocked"), o.optString("error").takeIf { it.isNotBlank() })
    } catch (e: Exception) {
        ScrapeResult(emptyList(), error = "resposta inválida")
    }

    companion object {
        fun toListing(r: RawItem, src: Source): Listing? {
            if (r.url.isBlank()) return null
            val text = r.text
            val title = r.title.ifBlank { text.lineSequence().firstOrNull().orEmpty() }.trim()
            val price = Text.parsePrice(r.price) ?: Text.parsePrice(text)
            val snippet = text.lineSequence()
                .map { it.trim() }
                .filter { it.isNotEmpty() && it != title }
                .take(6)
                .joinToString(" · ")
                .take(300)
            return Listing(
                url = r.url,
                sourceId = src.id,
                title = title,
                priceText = r.price.trim(),
                price = price,
                area = Text.parseArea(text),
                rooms = Text.parseRooms(title) ?: Text.parseRooms(text),
                image = r.image,
                snippet = snippet,
                auction = src.auction
            )
        }
    }
}

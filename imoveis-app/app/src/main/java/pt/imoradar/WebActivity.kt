package pt.imoradar

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import android.widget.Toast
import org.json.JSONArray
import androidx.appcompat.app.AppCompatActivity
import pt.imoradar.databinding.ActivityWebBinding

class WebActivity : AppCompatActivity() {

    private lateinit var b: ActivityWebBinding
    private var pendingHtml: String? = null

    // Diagnóstico: guarda o HTML tal como a app o vê (depois do JavaScript da página)
    private val saveHtml = registerForActivityResult(ActivityResultContracts.CreateDocument("text/html")) { uri ->
        val html = pendingHtml ?: return@registerForActivityResult
        pendingHtml = null
        if (uri == null) return@registerForActivityResult
        val ok = runCatching { contentResolver.openOutputStream(uri)?.use { it.write(html.toByteArray()) } }.isSuccess
        Toast.makeText(this, if (ok) "HTML guardado" else "Falha ao guardar", Toast.LENGTH_SHORT).show()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityWebBinding.inflate(layoutInflater)
        setContentView(b.root)
        setSupportActionBar(b.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        supportActionBar?.title = intent.getStringExtra(EXTRA_TITLE) ?: ""

        b.web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            builtInZoomControls = true
            displayZoomControls = false
            loadWithOverviewMode = true
            useWideViewPort = true
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(b.web, true)
        b.web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val scheme = request.url.scheme ?: return false
                if (scheme == "http" || scheme == "https") return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                supportActionBar?.subtitle = Uri.parse(url).host
                CookieManager.getInstance().flush()
            }
        }
        b.web.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, p: Int) {
                b.progress.progress = p
                b.progress.visibility = if (p < 100) View.VISIBLE else View.GONE
            }
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (b.web.canGoBack()) b.web.goBack() else finish()
            }
        })
        if (savedInstanceState == null) b.web.loadUrl(intent.getStringExtra(EXTRA_URL) ?: "about:blank")
        else b.web.restoreState(savedInstanceState)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        b.web.saveState(outState)
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.web, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        val url = b.web.url ?: intent.getStringExtra(EXTRA_URL)
        when (item.itemId) {
            android.R.id.home -> finish()
            R.id.menu_reload -> b.web.reload()
            R.id.menu_open -> url?.let { runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(it))) } }
            R.id.menu_share -> url?.let {
                startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, it)
                }, "Partilhar"))
            }
            R.id.menu_html -> b.web.evaluateJavascript("document.documentElement.outerHTML") { v ->
                pendingHtml = runCatching { JSONArray("[$v]").getString(0) }.getOrNull() ?: return@evaluateJavascript
                val host = Uri.parse(url ?: "").host ?: "pagina"
                saveHtml.launch("$host.html")
            }
            else -> return super.onOptionsItemSelected(item)
        }
        return true
    }

    override fun onDestroy() {
        b.web.destroy()
        super.onDestroy()
    }

    companion object {
        private const val EXTRA_URL = "url"
        private const val EXTRA_TITLE = "title"
        fun intent(ctx: Context, url: String, title: String) =
            Intent(ctx, WebActivity::class.java).putExtra(EXTRA_URL, url).putExtra(EXTRA_TITLE, title)
    }
}

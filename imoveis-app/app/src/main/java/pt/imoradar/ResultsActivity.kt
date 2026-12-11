package pt.imoradar

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.view.View
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.chip.Chip
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import pt.imoradar.databinding.ActivityResultsBinding

class ResultsActivity : AppCompatActivity() {

    private lateinit var b: ActivityResultsBinding
    private lateinit var store: Store
    private lateinit var adapter: ResultsAdapter
    private val results = LinkedHashMap<String, Listing>()
    private val statusChips = HashMap<String, Chip>()
    private var criteria: SearchCriteria? = null
    private var favoritesMode = false
    private var sort = Sort.RELEVANCIA
    private var job: Job? = null

    enum class Sort(val label: String) {
        RELEVANCIA("Relevância"), PRECO_ASC("Preço ↑"), PRECO_DESC("Preço ↓"),
        AREA_DESC("Área ↓"), M2_ASC("€/m² ↑"), LEILOES("Leilões primeiro")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityResultsBinding.inflate(layoutInflater)
        setContentView(b.root)
        setSupportActionBar(b.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        store = Store(this)

        adapter = ResultsAdapter(
            isFav = { store.isFavorite(it.url) },
            onClick = { startActivity(WebActivity.intent(this, it.url, it.title)) },
            onFav = { l ->
                store.toggleFavorite(l)
                if (favoritesMode) loadFavorites()
            },
            onLong = { share(it) }
        )
        b.list.layoutManager = LinearLayoutManager(this)
        b.list.adapter = adapter

        Sort.entries.forEach { s ->
            b.sortChips.addView(Chip(this).apply {
                id = View.generateViewId()
                text = s.label
                isCheckable = true
                isChecked = s == sort
                setOnClickListener { sort = s; render() }
            })
        }

        favoritesMode = intent.getBooleanExtra(EXTRA_FAV, false)
        if (favoritesMode) {
            supportActionBar?.title = "Favoritos"
            b.statusScroll.visibility = View.GONE
            b.progress.visibility = View.GONE
            loadFavorites()
        } else {
            criteria = SearchCriteria.fromJson(intent.getStringExtra(EXTRA_CRITERIA))
            val c = criteria ?: return finish()
            supportActionBar?.title = "Resultados"
            supportActionBar?.subtitle = c.resumo()
            startSearch(c)
        }
    }

    private fun loadFavorites() {
        results.clear()
        store.favorites().forEach { results[it.url] = it }
        render()
    }

    private fun startSearch(c: SearchCriteria) {
        job?.cancel()
        results.clear()
        statusChips.clear()
        b.statusChips.removeAllViews()
        render()

        val sources = Sources.ALL.filter { it.id in c.fontes }
        sources.forEach { s ->
            val chip = Chip(this).apply {
                id = View.generateViewId()
                text = "${s.name} …"
                setOnClickListener {
                    val url = s.build(c).firstOrNull() ?: s.home
                    startActivity(WebActivity.intent(this@ResultsActivity, url, s.name))
                }
            }
            statusChips[s.id] = chip
            b.statusChips.addView(chip)
        }

        b.progress.visibility = View.VISIBLE
        b.progress.isIndeterminate = false
        b.progress.max = sources.sumOf { it.build(c).size }
        b.progress.progress = 0

        val scraper = Scraper(this)
        val sem = Semaphore(3)
        job = lifecycleScope.launch {
            coroutineScope {
                sources.forEach { src ->
                    launch {
                        var count = 0
                        var blocked = false
                        var error: String? = null
                        for (url in src.build(c)) {
                            val r = sem.withPermit { scraper.scrape(url, src.selectors) }
                            if (r.blocked) blocked = true
                            if (r.error != null) error = r.error
                            r.items.mapNotNull { Scraper.toListing(it, src) }
                                .filter { Filters.accept(it, c, src) }
                                .forEach { if (results.putIfAbsent(it.url, it) == null) count++ }
                            b.progress.progress += 1
                            statusChips[src.id]?.text = "${src.name} · $count…"
                            render()
                        }
                        statusChips[src.id]?.text = when {
                            count > 0 -> "${src.name} ✓ $count"
                            blocked -> "${src.name} ⚠ verificação"
                            error != null -> "${src.name} ✕ erro"
                            else -> "${src.name} · 0"
                        }
                    }
                }
            }
            b.progress.visibility = View.GONE
            render()
        }
    }

    private fun sorted(): List<Listing> {
        val l = results.values.toList()
        return when (sort) {
            Sort.RELEVANCIA -> l
            Sort.PRECO_ASC -> l.sortedWith(compareBy(nullsLast()) { it.price })
            Sort.PRECO_DESC -> l.sortedWith(compareByDescending<Listing> { it.price != null }.thenByDescending { it.price })
            Sort.AREA_DESC -> l.sortedWith(compareByDescending<Listing> { it.area != null }.thenByDescending { it.area })
            Sort.M2_ASC -> l.sortedWith(compareBy(nullsLast()) { it.pricePerM2 })
            Sort.LEILOES -> l.sortedByDescending { it.auction }
        }
    }

    private fun render() {
        adapter.submitList(sorted())
        val n = results.size
        val running = job?.isActive == true
        b.count.text = when {
            favoritesMode -> "$n favorito(s)"
            running -> "$n resultado(s) — a pesquisar…"
            else -> "$n resultado(s). Toque num site acima para o abrir."
        }
        b.empty.visibility = if (n == 0 && !running) View.VISIBLE else View.GONE
        b.empty.text = if (favoritesMode) "Ainda não tem favoritos.\nToque na estrela de um resultado para o guardar."
        else "Sem resultados.\nAlargue os critérios ou toque num site acima para ver a pesquisa diretamente " +
            "(alguns sites pedem uma verificação anti-robô na primeira utilização)."
    }

    private fun share(l: Listing) {
        val text = listOfNotNull(l.title, l.price?.let { Fmt.money(it) }, l.url).joinToString("\n")
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }, "Partilhar"))
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        if (!favoritesMode) menuInflater.inflate(R.menu.results, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean = when (item.itemId) {
        android.R.id.home -> { finish(); true }
        R.id.menu_refresh -> { criteria?.let { startSearch(it) }; true }
        R.id.menu_favorites -> { startActivity(favoritesIntent(this)); true }
        else -> super.onOptionsItemSelected(item)
    }

    override fun onResume() {
        super.onResume()
        if (favoritesMode) loadFavorites() else adapter.notifyDataSetChanged()
    }

    companion object {
        private const val EXTRA_CRITERIA = "criteria"
        private const val EXTRA_FAV = "fav"

        fun searchIntent(ctx: Context, c: SearchCriteria) =
            Intent(ctx, ResultsActivity::class.java).putExtra(EXTRA_CRITERIA, c.toJson().toString())

        fun favoritesIntent(ctx: Context) =
            Intent(ctx, ResultsActivity::class.java).putExtra(EXTRA_FAV, true)
    }
}

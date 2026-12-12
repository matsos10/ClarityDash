package pt.imoradar

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.widget.EditText
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.chip.Chip
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import pt.imoradar.databinding.ActivityResultsBinding
import pt.imoradar.databinding.DialogFiltersBinding

class ResultsActivity : AppCompatActivity() {

    private lateinit var b: ActivityResultsBinding
    private lateinit var prefs: Prefs
    private lateinit var repo: Repo
    private lateinit var adapter: ResultsAdapter
    private val results = LinkedHashMap<String, Listing>()
    private val statuses = LinkedHashMap<String, SourceStatus>()
    private val statusChips = HashMap<String, Chip>()
    private var favUrls = HashSet<String>()
    private var criteria: SearchCriteria? = null
    private var savedId: Long? = null
    private var favoritesMode = false
    private var newsId: Long? = null
    private var newsSince = 0L
    private val staticMode get() = favoritesMode || newsId != null
    private var sort = Sort.RELEVANCIA
    private var job: Job? = null

    // Filtros aplicados à lista (sem nova pesquisa)
    private var fSources: Set<String>? = null
    private var fOnlyAuctions = false
    private var fOnlyDrops = false
    private var fMin: Double? = null
    private var fMax: Double? = null

    private val askNotif = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    private val exportCsv = registerForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) lifecycleScope.launch {
            val items = sorted(filtered())
            try {
                contentResolver.openOutputStream(uri)?.use { it.write(CsvExport.build(items).toByteArray(Charsets.UTF_8)) }
                Toast.makeText(this@ResultsActivity, "${items.size} anúncio(s) exportado(s)", Toast.LENGTH_LONG).show()
            } catch (e: Exception) {
                Toast.makeText(this@ResultsActivity, "Erro ao gravar: ${e.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    enum class Sort(val label: String) {
        RELEVANCIA("Relevância"), PRECO_ASC("Preço ↑"), PRECO_DESC("Preço ↓"),
        AREA_DESC("Área ↓"), M2_ASC("€/m² ↑"), DESCIDAS("Maiores descidas"),
        TERMINA("Leilões a terminar"), RECENTES("Vistos pela 1.ª vez")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityResultsBinding.inflate(layoutInflater)
        setContentView(b.root)
        setSupportActionBar(b.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        b.toolbar.setNavigationOnClickListener { finish() }
        prefs = Prefs(this)
        repo = Repo(this)

        adapter = ResultsAdapter(
            isFav = { it in favUrls },
            onClick = { startActivity(WebActivity.intent(this, it.url, it.title)) },
            onFav = { l -> toggleFav(l) },
            onLong = { actions(it) },
            onAlso = { item -> chooseDuplicate(item) }
        )
        b.list.layoutManager = LinearLayoutManager(this)
        b.list.adapter = adapter

        Sort.entries.forEach { s ->
            b.sortChips.addView(Chip(this).apply {
                id = View.generateViewId()
                text = s.label
                isCheckable = true
                isChecked = s == sort
                setOnClickListener { sort = s; render(scrollTop = true) }
            })
        }
        b.loadMore.setOnClickListener { loadMore() }

        favoritesMode = intent.getBooleanExtra(EXTRA_FAV, false)
        newsId = intent.getLongExtra(EXTRA_NEWS, -1).takeIf { it > 0 }
        savedId = intent.getLongExtra(EXTRA_SAVED, -1).takeIf { it > 0 }
        lifecycleScope.launch {
            favUrls = repo.favoriteUrls()
            when {
                staticMode -> {
                    b.statusScroll.visibility = View.GONE
                    b.progress.visibility = View.GONE
                    if (favoritesMode) supportActionBar?.title = "Favoritos"
                    else {
                        val s = repo.db.searches().get(newsId!!) ?: return@launch finish()
                        newsSince = s.seenUntil
                        supportActionBar?.title = "Novos — ${s.name}"
                        supportActionBar?.subtitle = if (s.seenUntil > 0) "desde ${Fmt.date(s.seenUntil)}" else null
                        sort = Sort.RECENTES
                    }
                    loadStatic()
                }
                savedId != null -> {
                    val s = repo.db.searches().get(savedId!!) ?: return@launch finish()
                    criteria = s.criteria
                    supportActionBar?.title = s.name
                    supportActionBar?.subtitle = criteria?.resumo()
                    criteria?.let { startSearch(it) }
                }
                else -> {
                    criteria = SearchCriteria.fromJson(intent.getStringExtra(EXTRA_CRITERIA))
                    val c = criteria ?: return@launch finish()
                    supportActionBar?.title = "Resultados"
                    supportActionBar?.subtitle = c.resumo()
                    startSearch(c)
                }
            }
            invalidateOptionsMenu()
        }
    }

    private suspend fun loadStatic() {
        results.clear()
        val list = if (favoritesMode) repo.favorites() else repo.db.searches().newListings(newsId!!, newsSince)
        list.forEach { results[it.url] = it }
        render()
    }

    private fun startSearch(c: SearchCriteria) {
        job?.cancel()
        results.clear()
        statuses.clear()
        statusChips.clear()
        b.statusChips.removeAllViews()
        render()

        Sources.ALL.filter { it.id in c.fontes }.forEach { s ->
            val st = SourceStatus(s)
            statuses[s.id] = st
            val chip = Chip(this).apply {
                id = View.generateViewId()
                text = st.label
                setOnClickListener { startActivity(WebActivity.intent(this@ResultsActivity, s.firstUrl(c, prefs), s.name)) }
            }
            statusChips[s.id] = chip
            b.statusChips.addView(chip)
        }
        runPages(c, 1)
    }

    private fun loadMore() {
        val c = criteria ?: return
        val next = (statuses.values.filter { !it.source.linkOnly }.maxOfOrNull { it.lastPage } ?: 0) + 1
        runPages(c, next, pages = 1)
    }

    private fun runPages(c: SearchCriteria, from: Int, pages: Int = prefs.pages) {
        b.progress.visibility = View.VISIBLE
        b.progress.progress = 0
        b.loadMore.visibility = View.GONE
        val runner = SearchRunner(this)
        job = lifecycleScope.launch {
            runner.run(
                c, fromPage = from, pages = pages, statuses = HashMap(statuses),
                onStatus = { st -> statuses[st.source.id] = st; statusChips[st.source.id]?.text = st.label },
                onResults = { list -> list.forEach { results.putIfAbsent(it.url, it) }; render() },
                onProgress = { done, total -> b.progress.max = total; b.progress.progress = done }
            )
            b.progress.visibility = View.GONE
            savedId?.let { id ->
                repo.db.searches().addHits(results.keys.map { SearchHit(id, it, System.currentTimeMillis()) })
            }
            render()
        }
    }

    private fun filtered(): List<Listing> = results.values.filter { l ->
        (fSources == null || l.sourceId in fSources!!) &&
            (!fOnlyAuctions || l.auction) &&
            (!fOnlyDrops || l.priceDrop != null) &&
            (fMin == null || (l.price ?: Double.MAX_VALUE) >= fMin!!) &&
            (fMax == null || (l.price ?: 0.0) <= fMax!!)
    }

    private fun sorted(list: List<Listing>): List<Listing> = when (sort) {
        Sort.RELEVANCIA -> list
        Sort.PRECO_ASC -> list.sortedWith(compareBy(nullsLast()) { it.price })
        Sort.PRECO_DESC -> list.sortedWith(compareByDescending<Listing> { it.price != null }.thenByDescending { it.price })
        Sort.AREA_DESC -> list.sortedWith(compareByDescending<Listing> { it.area != null }.thenByDescending { it.area })
        Sort.M2_ASC -> list.sortedWith(compareBy(nullsLast()) { it.pricePerM2 })
        Sort.DESCIDAS -> list.sortedWith(compareByDescending<Listing> { it.priceDrop != null }.thenByDescending { it.priceDrop })
        Sort.TERMINA -> list.sortedWith(
            compareByDescending<Listing> { it.auction && (it.endDate ?: 0) > System.currentTimeMillis() }
                .thenBy(nullsLast()) { it.endDate }
        )
        Sort.RECENTES -> list.sortedByDescending { it.firstSeen }
    }

    private fun render(scrollTop: Boolean = false) {
        val list = sorted(filtered())
        val items = if (prefs.hideDuplicates) Dedup.group(list) else list.map { ResultItem(it) }
        adapter.submitList(items) { if (scrollTop) b.list.scrollToPosition(0) }
        val running = job?.isActive == true
        val dupHidden = list.size - items.size
        val total = results.size
        b.count.text = when {
            favoritesMode -> "${items.size} favorito(s)"
            newsId != null -> "${items.size} anúncio(s) novo(s)"
            running -> "${items.size} resultado(s) — a pesquisar…"
            else -> buildString {
                append("${items.size} resultado(s)")
                if (items.size < total - dupHidden) append(" (filtrados de $total)")
                if (dupHidden > 0) append(" · $dupHidden duplicado(s) agrupados")
            }
        }
        val canMore = !staticMode && !running && statuses.values.any { !it.source.linkOnly && !it.noMore }
        b.loadMore.visibility = if (canMore && total > 0) View.VISIBLE else View.GONE
        b.empty.visibility = if (items.isEmpty() && !running) View.VISIBLE else View.GONE
        b.empty.text = if (newsId != null) "Não há anúncios novos desde a última vez que os marcou como vistos."
        else if (favoritesMode) "Ainda não tem favoritos.\nToque na estrela de um resultado para o guardar."
        else "Sem resultados.\nAlargue os critérios ou toque num site acima para ver a pesquisa diretamente " +
            "(alguns sites pedem uma verificação anti-robô na primeira utilização)."
    }

    private fun toggleFav(l: Listing) = lifecycleScope.launch {
        val fav = repo.toggleFavorite(l)
        if (fav) favUrls.add(l.url) else favUrls.remove(l.url)
        if (favoritesMode) loadStatic()
        else adapter.currentList.indexOfFirst { it.listing.url == l.url }.takeIf { it >= 0 }?.let { adapter.notifyItemChanged(it) }
    }

    private fun chooseDuplicate(item: ResultItem) {
        val all = listOf(item.listing) + item.alsoIn
        MaterialAlertDialogBuilder(this)
            .setTitle("O mesmo imóvel em")
            .setItems(all.map { "${Sources.byId(it.sourceId)?.name} — ${it.price?.let(Fmt::money) ?: it.priceText}" }.toTypedArray()) { _, i ->
                startActivity(WebActivity.intent(this, all[i].url, all[i].title))
            }
            .show()
    }

    private fun actions(l: Listing) {
        MaterialAlertDialogBuilder(this)
            .setTitle(l.title)
            .setItems(arrayOf("Histórico de preços", "Partilhar", "Abrir no navegador")) { _, i ->
                when (i) {
                    0 -> showHistory(l)
                    1 -> share(l)
                    2 -> runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(l.url))) }
                }
            }
            .show()
    }

    private fun showHistory(l: Listing) = lifecycleScope.launch {
        val h = repo.history(l.url)
        val text = if (h.isEmpty()) "Sem histórico registado." else buildString {
            h.forEachIndexed { i, p ->
                append(Fmt.date(p.ts)).append("  ").append(Fmt.money(p.price))
                if (i > 0) {
                    val d = p.price - h[i - 1].price
                    if (d != 0.0) append(if (d < 0) "  ↓ " else "  ↑ ").append(Fmt.money(kotlin.math.abs(d)))
                }
                append('\n')
            }
            append("\nVisto pela primeira vez: ${Fmt.date(l.firstSeen)}")
        }
        MaterialAlertDialogBuilder(this@ResultsActivity)
            .setTitle("Histórico de preços")
            .setMessage(text)
            .setPositiveButton("OK", null)
            .show()
    }

    private fun showFilters() {
        val d = DialogFiltersBinding.inflate(layoutInflater)
        val present = results.values.map { it.sourceId }.distinct()
        present.forEach { id ->
            d.sources.addView(Chip(this).apply {
                this.id = View.generateViewId()
                tag = id
                text = Sources.byId(id)?.name ?: id
                isCheckable = true
                isChecked = fSources?.contains(id) ?: true
            })
        }
        d.onlyAuctions.isChecked = fOnlyAuctions
        d.onlyDrops.isChecked = fOnlyDrops
        d.hideDup.isChecked = prefs.hideDuplicates
        d.min.setText(fMin?.toLong()?.toString() ?: "")
        d.max.setText(fMax?.toLong()?.toString() ?: "")
        MaterialAlertDialogBuilder(this)
            .setTitle("Filtrar resultados")
            .setView(d.root)
            .setPositiveButton("Aplicar") { _, _ ->
                val chosen = (0 until d.sources.childCount).map { d.sources.getChildAt(it) as Chip }
                    .filter { it.isChecked }.map { it.tag as String }.toSet()
                fSources = if (chosen.size == present.size) null else chosen
                fOnlyAuctions = d.onlyAuctions.isChecked
                fOnlyDrops = d.onlyDrops.isChecked
                prefs.hideDuplicates = d.hideDup.isChecked
                fMin = d.min.text.toString().filter { it.isDigit() }.toDoubleOrNull()
                fMax = d.max.text.toString().filter { it.isDigit() }.toDoubleOrNull()
                render(scrollTop = true)
            }
            .setNeutralButton("Limpar") { _, _ ->
                fSources = null; fOnlyAuctions = false; fOnlyDrops = false; fMin = null; fMax = null
                render(scrollTop = true)
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun saveSearch() {
        val c = criteria ?: return
        val input = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            setText("${c.tipo.label} em ${c.local}")
        }
        MaterialAlertDialogBuilder(this)
            .setTitle("Guardar pesquisa com alertas")
            .setMessage("A app volta a pesquisar periodicamente e avisa quando aparecerem anúncios novos ou descidas de preço.")
            .setView(input)
            .setPositiveButton("Guardar") { _, _ ->
                lifecycleScope.launch {
                    val id = repo.db.searches().insert(
                        SavedSearch(name = input.text.toString().ifBlank { c.resumo() }, criteriaJson = c.toJson().toString())
                    )
                    repo.db.searches().addHits(results.keys.map { SearchHit(id, it, System.currentTimeMillis()) })
                    val now = System.currentTimeMillis()
                    repo.db.searches().get(id)?.let { repo.db.searches().update(it.copy(lastRun = now, seenUntil = now)) }
                    savedId = id
                    AlertWorker.schedule(this@ResultsActivity)
                    if (Build.VERSION.SDK_INT >= 33 && !AlertWorker.canNotify(this@ResultsActivity))
                        askNotif.launch(Manifest.permission.POST_NOTIFICATIONS)
                    Toast.makeText(this@ResultsActivity, "Pesquisa guardada. Alertas ativos.", Toast.LENGTH_LONG).show()
                    invalidateOptionsMenu()
                }
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun share(l: Listing) {
        val text = listOfNotNull(l.title, l.price?.let { Fmt.money(it) }, l.url).joinToString("\n")
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }, "Partilhar"))
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.results, menu)
        menu.findItem(R.id.menu_save)?.isVisible = !staticMode && savedId == null && criteria != null
        menu.findItem(R.id.menu_refresh)?.isVisible = !staticMode
        menu.findItem(R.id.menu_export)?.isVisible = staticMode
        menu.findItem(R.id.menu_seen)?.isVisible = newsId != null
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean = when (item.itemId) {
        R.id.menu_refresh -> { criteria?.let { startSearch(it) }; true }
        R.id.menu_filters -> { showFilters(); true }
        R.id.menu_map -> { startActivity(MapActivity.intent(this, filtered())); true }
        R.id.menu_save -> { saveSearch(); true }
        R.id.menu_seen -> {
            lifecycleScope.launch {
                repo.db.searches().markSeen(newsId!!, System.currentTimeMillis())
                Toast.makeText(this@ResultsActivity, "Marcados como vistos", Toast.LENGTH_SHORT).show()
                finish()
            }
            true
        }
        R.id.menu_export -> {
            if (results.isEmpty()) Toast.makeText(this, "Não há anúncios para exportar", Toast.LENGTH_SHORT).show()
            else exportCsv.launch("imoradar-${if (newsId != null) "novos" else "favoritos"}-${java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(java.util.Date())}.csv")
            true
        }
        else -> super.onOptionsItemSelected(item)
    }

    override fun onResume() {
        super.onResume()
        lifecycleScope.launch {
            favUrls = repo.favoriteUrls()
            if (staticMode) loadStatic() else adapter.notifyDataSetChanged()
        }
    }

    companion object {
        private const val EXTRA_CRITERIA = "criteria"
        private const val EXTRA_FAV = "fav"
        const val EXTRA_SAVED = "saved"
        private const val EXTRA_NEWS = "news"

        fun newsIntent(ctx: Context, id: Long) =
            Intent(ctx, ResultsActivity::class.java).putExtra(EXTRA_NEWS, id)

        fun searchIntent(ctx: Context, c: SearchCriteria) =
            Intent(ctx, ResultsActivity::class.java).putExtra(EXTRA_CRITERIA, c.toJson().toString())

        fun favoritesIntent(ctx: Context) =
            Intent(ctx, ResultsActivity::class.java).putExtra(EXTRA_FAV, true)

        fun savedIntent(ctx: Context, id: Long) =
            Intent(ctx, ResultsActivity::class.java).putExtra(EXTRA_SAVED, id)
    }
}

package pt.imoradar

import android.content.Context
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit

data class SourceStatus(
    val source: Source,
    val count: Int = 0,
    val done: Boolean = false,
    val blocked: Boolean = false,
    val error: String? = null,
    val lastPage: Int = 0,
    val noMore: Boolean = false
) {
    val label: String
        get() = when {
            source.linkOnly -> "${source.name} ↗"
            !done -> "${source.name} · $count…"
            count > 0 -> "${source.name} ✓ $count"
            blocked -> "${source.name} ⚠ verificação"
            error != null -> "${source.name} ✕ erro"
            else -> "${source.name} · 0"
        }
}

/**
 * Corre uma pesquisa em todos os sites escolhidos (com várias páginas e em paralelo),
 * filtra, grava na base de dados e vai entregando os resultados.
 */
class SearchRunner(context: Context) {
    private val ctx = context.applicationContext
    private val prefs = Prefs(ctx)
    private val repo = Repo(ctx)
    private val scraper = Scraper(ctx)

    suspend fun run(
        c: SearchCriteria,
        fromPage: Int = 1,
        pages: Int = prefs.pages,
        statuses: Map<String, SourceStatus> = emptyMap(),
        onStatus: suspend (SourceStatus) -> Unit = {},
        onResults: suspend (List<Listing>) -> Unit = {},
        onProgress: suspend (done: Int, total: Int) -> Unit = { _, _ -> }
    ) {
        val sources = Sources.ALL.filter { it.id in c.fontes && !it.linkOnly }
        val sem = Semaphore(prefs.parallel)
        val lock = Mutex()
        val seen = HashSet<String>()
        val plan = sources.associateWith { s ->
            val prev = statuses[s.id]
            if (prev?.noMore == true) emptyList()
            else (fromPage until fromPage + pages).flatMap { p -> s.targets(c, p, prefs).map { p to it } }
        }
        val total = plan.values.sumOf { it.size }
        var done = 0
        coroutineScope {
            plan.forEach { (src, targets) ->
                launch {
                    var st = statuses[src.id]?.copy(done = false) ?: SourceStatus(src)
                    onStatus(st)
                    val perPage = targets.count { it.first == fromPage }.coerceAtLeast(1)
                    for ((page, t) in targets) {
                        if (st.noMore) break
                        val r = sem.withPermit { scraper.scrape(t.url, src.jsConfig(t)) }
                        val found = r.items.mapNotNull { Scraper.toListing(it, src, c.distrito) }
                            .filter { Filters.accept(it, c, src) }
                        val fresh = lock.withLock { found.filter { seen.add(it.url) } }
                        val saved = repo.record(fresh)
                        st = st.copy(
                            count = st.count + saved.size,
                            blocked = st.blocked || r.blocked,
                            error = r.error ?: st.error,
                            lastPage = maxOf(st.lastPage, page),
                            noMore = perPage == 1 && (r.items.isEmpty() || (r.totalPages != null && page >= r.totalPages))
                        )
                        lock.withLock { done++ }
                        if (saved.isNotEmpty()) onResults(saved)
                        onStatus(st)
                        onProgress(done, total)
                    }
                    onStatus(st.copy(done = true))
                }
            }
        }
    }
}

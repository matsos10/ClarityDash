package pt.imoradar

import org.json.JSONObject
import pt.imoradar.Text.enc
import pt.imoradar.Text.slug

/** Seletores CSS opcionais; se falharem, o extrator usa heurísticas genéricas. */
data class Selectors(
    val card: String? = null,
    val link: String? = null,
    val title: String? = null,
    val price: String? = null,
    val location: String? = null,
    /** Outros domínios aceites nas ligações (ex.: o OLX mostra anúncios do Imovirtual). */
    val allow: String? = null,
    /** Só aceita itens encontrados pelos cartões (sem heurísticas genéricas). */
    val strict: Boolean = false
)

/** Uma página a carregar: URL + parâmetros extra para o extrator. */
data class Target(val url: String, val extra: Map<String, Any?> = emptyMap())

enum class Mode { DOM, IMOVIRTUAL, LEILOSOC, ELEILOES }

class Source(
    val id: String,
    val name: String,
    val auction: Boolean,
    val home: String,
    /** true quando o site não filtra a localização no URL e é preciso filtrar no telemóvel */
    val filterLocation: Boolean,
    val selectors: Selectors = Selectors(),
    val mode: Mode = Mode.DOM,
    /** Só abre o site (exige login ou formulário); não é pesquisado automaticamente. */
    val linkOnly: Boolean = false,
    val defaultOn: Boolean = true,
    val maxPages: Int = 5,
    /** Modelo de URL predefinido (ver [Sources.fill]); serve de base às personalizações. */
    val defaultTemplate: String = "",
    private val build: (SearchCriteria, Int) -> List<Target>
) {
    fun targets(c: SearchCriteria, page: Int, prefs: Prefs?): List<Target> {
        if (page > maxPages) return emptyList()
        val tpl = prefs?.template(id).orEmpty()
        if (tpl.isNotBlank()) return listOf(Target(Sources.fill(tpl, c, page)))
        return build(c, page)
    }

    fun firstUrl(c: SearchCriteria, prefs: Prefs?): String =
        if (linkOnly) home else targets(c, 1, prefs).firstOrNull()?.url ?: home

    fun jsConfig(t: Target): String = JSONObject().apply {
        put("mode", mode.name.lowercase())
        selectors.card?.let { put("card", it) }
        selectors.link?.let { put("link", it) }
        selectors.title?.let { put("title", it) }
        selectors.price?.let { put("price", it) }
        selectors.location?.let { put("location", it) }
        selectors.allow?.let { put("allow", it) }
        if (selectors.strict) put("strict", true)
        t.extra.forEach { (k, v) -> if (v != null) put(k, v) }
    }.toString()
}

object Sources {

    private fun query(vararg p: Pair<String, Any?>): String =
        p.filter { it.second != null && it.second.toString().isNotBlank() }
            .joinToString("&") { "${enc(it.first)}=${enc(it.second.toString())}" }

    private fun withQuery(base: String, q: String) = if (q.isEmpty()) base else "$base?$q"

    private fun tipoPalavra(t: Tipo) = when (t) {
        Tipo.QUALQUER -> ""
        Tipo.APARTAMENTO -> "apartamento"
        Tipo.MORADIA -> "moradia"
        Tipo.TERRENO -> "terreno"
    }

    private fun comprar(c: SearchCriteria) = if (c.operacao == Operacao.COMPRAR) "comprar" else "arrendar"

    /**
     * Preenche um modelo de URL personalizado. Marcadores:
     * {op} comprar/arrendar · {tipo} apartamento/moradia/terreno · {local} {distrito} {concelho} (slug)
     * {local_texto} (texto codificado) · {pmin} {pmax} {amin} {quartos} · {pagina}
     */
    fun fill(t: String, c: SearchCriteria, page: Int): String = t
        .replace("{op}", comprar(c))
        .replace("{tipo}", tipoPalavra(c.tipo))
        .replace("{local}", slug(c.local))
        .replace("{distrito}", slug(c.distrito))
        .replace("{concelho}", slug(c.concelho))
        .replace("{local_texto}", enc(c.local))
        .replace("{pmin}", c.precoMin?.toString() ?: "")
        .replace("{pmax}", c.precoMax?.toString() ?: "")
        .replace("{amin}", c.areaMin?.toString() ?: "")
        .replace("{quartos}", c.quartosMin?.toString() ?: "")
        .replace("{pagina}", page.toString())

    // ---------------- Portais imobiliários ----------------

    private val idealista = Source(
        "idealista", "Idealista", false, "https://www.idealista.pt", false,
        Selectors(card = "article.item", link = "a.item-link", title = "a.item-link", price = ".item-price"),
        defaultTemplate = "https://www.idealista.pt/{op}-casas/{local}/com-preco-max_{pmax}/pagina-{pagina}"
    ) { c, page ->
        val cat = if (c.tipo == Tipo.TERRENO) "terrenos" else "casas"
        val loc = if (c.concelho.isNotBlank()) slug(c.concelho) else slug(c.distrito) + "-distrito"
        val f = mutableListOf<String>()
        c.precoMax?.let { f += "preco-max_$it" }
        c.precoMin?.let { f += "preco-min_$it" }
        c.areaMin?.let { f += "tamanho-min_$it" }
        if (c.tipo != Tipo.TERRENO) c.quartosMin?.let { n ->
            f += listOf(0 to "t0", 1 to "t1", 2 to "t2", 3 to "t3", 4 to "t4-t5").filter { it.first >= n }.map { it.second }
        }
        val filters = if (f.isEmpty()) "" else "com-" + f.joinToString(",") + "/"
        val pg = if (page > 1) "pagina-$page" else ""
        listOf(Target("https://www.idealista.pt/${comprar(c)}-$cat/$loc/$filters$pg"))
    }

    private val imovirtual = Source(
        "imovirtual", "Imovirtual", false, "https://www.imovirtual.com", false,
        Selectors(
            card = "[data-cy=\"listing-item\"]",
            link = "a[data-cy=\"listing-item-link\"]",
            title = "[data-cy=\"listing-item-title\"]"
        ),
        mode = Mode.IMOVIRTUAL,
        defaultTemplate = "https://www.imovirtual.com/pt/resultados/{op}/apartamento/{distrito}/{concelho}?priceMax={pmax}&page={pagina}"
    ) { c, page ->
        val tipos = when (c.tipo) {
            Tipo.QUALQUER -> listOf("apartamento", "moradia")
            Tipo.APARTAMENTO -> listOf("apartamento")
            Tipo.MORADIA -> listOf("moradia")
            Tipo.TERRENO -> listOf("terreno")
        }
        val loc = slug(c.distrito) + if (c.concelho.isNotBlank()) "/" + slug(c.concelho) else ""
        val rooms = c.quartosMin?.takeIf { it >= 1 && c.tipo != Tipo.TERRENO }?.let { n ->
            // No Imovirtual "roomsNumber" conta divisões: um T2 tem THREE
            listOf("TWO", "THREE", "FOUR", "FIVE", "SIX_OR_MORE").drop(n - 1).joinToString(",", "[", "]")
        }
        val q = query(
            "limit" to 72, "priceMin" to c.precoMin, "priceMax" to c.precoMax,
            "areaMin" to c.areaMin, "roomsNumber" to rooms, "by" to "LATEST", "direction" to "DESC",
            "page" to page.takeIf { it > 1 }
        )
        tipos.map { Target(withQuery("https://www.imovirtual.com/pt/resultados/${comprar(c)}/$it/$loc", q)) }
    }

    private val supercasa = Source(
        "supercasa", "SUPERCASA", false, "https://supercasa.pt", false,
        Selectors(card = ".property", link = ".property-list-title a", price = ".property-price"),
        defaultTemplate = "https://supercasa.pt/{op}-casas/{local}/com-preco-max-{pmax}/pagina-{pagina}"
    ) { c, page ->
        val cat = if (c.tipo == Tipo.TERRENO) "terrenos" else "casas"
        val loc = if (c.concelho.isNotBlank()) slug(c.concelho) else slug(c.distrito) + "-distrito"
        val f = mutableListOf<String>()
        when (c.tipo) {
            Tipo.APARTAMENTO -> f += "apartamentos"
            Tipo.MORADIA -> f += "moradias"
            else -> {}
        }
        if (c.tipo != Tipo.TERRENO) c.quartosMin?.let { n -> f += (maxOf(n, 0)..5).map { "t$it" } }
        c.precoMin?.let { f += "preco-min-$it" }
        c.precoMax?.let { f += "preco-max-$it" }
        val filters = if (f.isEmpty()) "" else "/com-" + f.joinToString(",")
        val pg = if (page > 1) "/pagina-$page" else ""
        listOf(Target("https://supercasa.pt/${comprar(c)}-$cat/$loc$filters$pg?ordem=atualizado-desc"))
    }

    private val casasapo = Source(
        "casasapo", "Casa Sapo", false, "https://casa.sapo.pt", false,
        Selectors(
            card = ".property", link = "a.property-info", title = ".property-type",
            price = ".property-price-value", location = ".property-location"
        ),
        defaultTemplate = "https://casa.sapo.pt/comprar-apartamentos/{local}/?gp={pmax}&pn={pagina}"
    ) { c, page ->
        val op = if (c.operacao == Operacao.COMPRAR) "comprar" else "alugar"
        val cats = when (c.tipo) {
            Tipo.QUALQUER -> listOf("apartamentos", "moradias")
            Tipo.APARTAMENTO -> listOf("apartamentos")
            Tipo.MORADIA -> listOf("moradias")
            Tipo.TERRENO -> listOf("terrenos")
        }
        val q = query("lp" to c.precoMin, "gp" to c.precoMax, "pn" to page.takeIf { it > 1 })
        cats.map { Target(withQuery("https://casa.sapo.pt/$op-$it/${slug(c.local)}/", q)) }
    }

    private val era = Source(
        "era", "ERA", false, "https://www.era.pt", true,
        Selectors(
            card = "div.card", link = "a.card__gallery", title = ".property_details--type",
            price = ".price-value", location = ".property_details--location"
        ),
        defaultTemplate = "https://www.era.pt/{op}?paMax={pmax}&page={pagina}"
    ) { c, page ->
        val tp = when (c.tipo) {
            Tipo.APARTAMENTO -> "1"
            Tipo.MORADIA -> "2"
            else -> null
        }
        val q = query(
            "ob" to if (c.operacao == Operacao.COMPRAR) 1 else 2, "tp" to tp, "ord" to 3,
            "paMin" to c.precoMin, "paMax" to c.precoMax, "dt" to Data.CODIGO_DISTRITO[c.distrito], "page" to page
        )
        listOf(Target(withQuery("https://www.era.pt/${comprar(c)}", q)))
    }

    private val remax = Source(
        "remax", "RE/MAX", false, "https://www.remax.pt", true,
        defaultTemplate = "https://www.remax.pt/{op}?searchQueryState=%7B%22regionName%22%3A%22{local}%22%2C%22page%22%3A{pagina}%7D"
    ) { c, page ->
        val state = JSONObject().apply {
            put("regionName", slug(c.local))
            put("businessType", if (c.operacao == Operacao.COMPRAR) 1 else 2)
            put("page", page)
            put("sort", JSONObject().put("fieldToSort", "PublishDate").put("order", 1))
            put("mapIsOpen", false)
        }
        listOf(Target("https://www.remax.pt/${comprar(c)}?searchQueryState=${enc(state.toString())}"))
    }

    private val olx = Source(
        "olx", "OLX", false, "https://www.olx.pt/imoveis/", true,
        Selectors(
            card = "[data-cy=\"l-card\"]", title = "h4, h6", price = "[data-testid=\"ad-price\"]",
            location = "[data-testid=\"location-date\"]", allow = "imovirtual.com"
        ),
        defaultTemplate = "https://www.olx.pt/imoveis/q-{tipo}-{local}/?page={pagina}"
    ) { c, page ->
        val words = listOf(
            tipoPalavra(c.tipo),
            c.local,
            if (c.operacao == Operacao.ARRENDAR) "arrendar" else ""
        ).filter { it.isNotBlank() }.joinToString(" ")
        val q = query(
            "search[filter_float_price:from]" to c.precoMin,
            "search[filter_float_price:to]" to c.precoMax,
            "search[order]" to "created_at:desc",
            "page" to page.takeIf { it > 1 }
        )
        listOf(Target(withQuery("https://www.olx.pt/imoveis/q-${slug(words)}/", q)))
    }

    private val custojusto = Source(
        "custojusto", "CustoJusto", false, "https://www.custojusto.pt", true,
        defaultTemplate = "https://www.custojusto.pt/portugal/q/{tipo}%20{local_texto}?o={pagina}"
    ) { c, page ->
        val words = listOf(
            tipoPalavra(c.tipo).ifBlank { "imóvel" }, c.local,
            if (c.operacao == Operacao.ARRENDAR) "arrendar" else "venda"
        ).joinToString(" ")
        val q = query("o" to page.takeIf { it > 1 })
        listOf(Target(withQuery("https://www.custojusto.pt/portugal/q/${enc(words).replace("+", "%20")}", q)))
    }

    private val caixa = Source(
        "caixa", "Caixa Imobiliário", false, "https://www.caixaimobiliario.pt", true,
        maxPages = 1,
        defaultTemplate = "https://www.caixaimobiliario.pt/pt/{op}?q={local_texto}"
    ) { c, _ ->
        listOf(Target("https://www.caixaimobiliario.pt/pt/${comprar(c)}?q=${enc(c.local)}"))
    }

    private val zome = Source(
        "zome", "Zome", false, "https://www.zome.pt", true,
        Selectors(card = ".ListingPreviewItem", link = "a[href*=\"ZMPT\"], a[href*=\"EMPT\"]", strict = true),
        defaultTemplate = "https://www.zome.pt/pt/pesquisar/{op}-casa/l1-{distrito}/p-{pagina}"
    ) { c, page ->
        // Ex.: /pt/pesquisar/comprar-casa/moradia/l1-leiria/l2-batalha/total-min-50000/total-max-200000/p-1
        val tipo = when (c.tipo) {
            Tipo.APARTAMENTO -> "/apartamento"
            Tipo.MORADIA -> "/moradia"
            Tipo.TERRENO -> "/terreno"
            Tipo.QUALQUER -> ""
        }
        val loc = "/l1-" + slug(c.distrito) + if (c.concelho.isNotBlank()) "/l2-" + slug(c.concelho) else ""
        val pmin = c.precoMin?.let { "/total-min-$it" } ?: ""
        val pmax = c.precoMax?.let { "/total-max-$it" } ?: ""
        listOf(Target("https://www.zome.pt/pt/pesquisar/${comprar(c)}-casa$tipo$loc$pmin$pmax/p-$page"))
    }

    private val kw = Source(
        "kw", "KW Portugal", false, "https://www.kwportugal.pt", true,
        Selectors(
            card = "div.shadow-card", link = "a[href*=\"/Imovel/\"]",
            title = "span.line-clamp-1", location = "span.line-clamp-1", strict = true
        ),
        maxPages = 1,
        defaultTemplate = "https://www.kwportugal.pt/pt/imoveis?business=1&orderBy=date%2Cdesc"
    ) { c, _ ->
        // A lista carrega mais resultados com um botão ("Carregar mais"), sem parâmetro de página
        val q = query(
            "business" to if (c.operacao == Operacao.COMPRAR) 1 else 2, "orderBy" to "date,desc", "viewType" to "grid",
            "district" to Data.CODIGO_DISTRITO[c.distrito],
            // O site só respeita o preço máximo quando também há mínimo
            "priceMin" to (c.precoMin ?: c.precoMax?.let { 1 }), "priceMax" to c.precoMax
        )
        listOf(Target(withQuery("https://www.kwportugal.pt/pt/imoveis", q)))
    }

    private val iad = Source(
        "iad", "iad Portugal", false, "https://www.iadportugal.pt", true,
        defaultTemplate = "https://www.iadportugal.pt/anuncios/{distrito}/venda?priceMax={pmax}&page={pagina}"
    ) { c, page ->
        // Ex.: /anuncios/leiria/venda/casa-moradia?priceMin=20000&priceMax=60000&page=2
        val op = if (c.operacao == Operacao.COMPRAR) "venda" else "arrendamento"
        val tipo = when (c.tipo) {
            Tipo.APARTAMENTO -> "/apartamento"
            Tipo.MORADIA -> "/casa-moradia"
            Tipo.TERRENO -> "/terreno"
            Tipo.QUALQUER -> ""
        }
        val q = query("priceMin" to c.precoMin, "priceMax" to c.precoMax, "page" to page.takeIf { it > 1 })
        listOf(Target(withQuery("https://www.iadportugal.pt/anuncios/${slug(c.distrito)}/$op$tipo", q)))
    }

    private val coldwell = Source(
        "coldwell", "Coldwell Banker", false, "https://www.coldwellbanker.pt", true,
        Selectors(
            card = "#propertiesList .block", link = "a[href*=\"detalhe-propriedade\"]",
            title = ".title", price = ".price", strict = true
        ),
        defaultTemplate = "https://www.coldwellbanker.pt/pt/propriedades?BusinessTypeId=2&FreeTextSearch={local_texto}&MaxPrice={pmax}&Current={pagina}"
    ) { c, page ->
        val tipo = when (c.tipo) {
            Tipo.APARTAMENTO -> 1
            Tipo.MORADIA -> 2
            Tipo.TERRENO -> 3
            Tipo.QUALQUER -> null
        }
        val q = query(
            "BusinessTypeId" to if (c.operacao == Operacao.COMPRAR) 2 else 3, "FreeTextSearch" to c.local,
            "PropertyTypeId" to tipo, "MinPrice" to c.precoMin, "MaxPrice" to c.precoMax, "Current" to page
        )
        listOf(Target(withQuery("https://www.coldwellbanker.pt/pt/propriedades", q)))
    }

    private val montepio = Source(
        "montepio", "Imóveis Montepio", false, "https://www.imoveismontepio.pt", true,
        Selectors(
            card = "div.property:has(a[id^=\"MC_PropertyInList\"])", link = "a[id^=\"MC_PropertyInList\"]", strict = true
        ),
        defaultTemplate = "https://www.imoveismontepio.pt/Comprar/{local}/?pn={pagina}"
    ) { c, page ->
        // Ex.: /Comprar/Terrenos/Leiria/?pn=2 (só venda; preço filtrado na app)
        val tipo = when (c.tipo) {
            Tipo.APARTAMENTO -> "Apartamentos/"
            Tipo.MORADIA -> "Moradias/"
            Tipo.TERRENO -> "Terrenos/"
            Tipo.QUALQUER -> ""
        }
        if (c.operacao != Operacao.COMPRAR) emptyList()
        else listOf(Target(withQuery("https://www.imoveismontepio.pt/Comprar/$tipo${slug(c.local)}/", query("pn" to page.takeIf { it > 1 }))))
    }

    // ---------------- Leilões ----------------

    private val eleiloes = Source(
        "eleiloes", "e-Leilões", true, "https://www.e-leiloes.pt", true,
        mode = Mode.ELEILOES
    ) { c, page ->
        val rows = 24
        val distrito = c.distrito.takeIf { it in Data.CODIGO_DISTRITO }
        listOf(Target("https://www.e-leiloes.pt/", mapOf("distrito" to distrito, "first" to (page - 1) * rows, "rows" to rows)))
    }

    private val leilosoc = Source(
        "leilosoc", "Leilosoc", true, "https://leilosoc.com/pt-PT/category/5-imoveis/", true,
        mode = Mode.LEILOSOC,
        defaultTemplate = "https://leilosoc.com/pt-PT/category/5-imoveis/?page={pagina}"
    ) { _, page ->
        // Lista nacional pequena: lê sempre 2 páginas por cada página pedida
        listOf(2 * page - 1, 2 * page).map { Target("https://leilosoc.com/pt-PT/category/5-imoveis/?page=$it") }
    }

    private val euroestates = Source(
        "euroestates", "Euro Estates", true, "https://www.euroestates.pt/realestate/auctions", true,
        maxPages = 1
    ) { _, _ -> listOf(Target("https://www.euroestates.pt/realestate/auctions")) }

    private val bidizi = Source(
        "bidizi", "Bidizi", true, "https://bidizi.pt/leiloes", true,
        maxPages = 1,
        defaultTemplate = "https://bidizi.pt/leiloes/distrito/{distrito}?maxPrice={pmax}"
    ) { c, _ ->
        // Formato: https://bidizi.pt/leiloes/distrito/leiria?propertyType=MORADIA&maxPrice=50000
        val tipo = when (c.tipo) {
            Tipo.MORADIA -> "MORADIA"
            Tipo.APARTAMENTO -> "APARTAMENTO"
            Tipo.TERRENO -> "TERRENO"
            Tipo.QUALQUER -> null
        }
        val q = query("propertyType" to tipo, "minPrice" to c.precoMin, "maxPrice" to c.precoMax)
        listOf(Target(withQuery("https://bidizi.pt/leiloes/distrito/${slug(c.distrito)}", q)))
    }

    private val lcpremium = Source(
        "lcpremium", "LC Premium", true, "https://www.lcpremium.pt/pt/electronic-auctions", true,
        maxPages = 1, defaultOn = false
    ) { _, _ -> listOf(Target("https://www.lcpremium.pt/pt/electronic-auctions")) }

    private val financas = Source(
        "financas", "Portal das Finanças", true, "https://vendas.portaldasfinancas.gov.pt/vendasat", false,
        linkOnly = true
    ) { _, _ -> emptyList() }

    private val citius = Source(
        "citius", "Citius (vendas judiciais)", true, "https://www.citius.mj.pt/portal/consultas/ConsultasVenda.aspx", false,
        linkOnly = true
    ) { _, _ -> emptyList() }

    private val millennium = Source(
        "millennium", "Millennium Imóveis", false,
        "https://ind.millenniumbcp.pt/pt/Particulares/viver/Imoveis/Pages/imoveis.aspx", false,
        linkOnly = true
    ) { _, _ -> emptyList() }

    val ALL: List<Source> = listOf(
        idealista, imovirtual, supercasa, casasapo, era, remax, zome, kw, iad, coldwell, olx, custojusto, caixa, montepio, millennium,
        eleiloes, leilosoc, bidizi, euroestates, lcpremium, financas, citius
    )

    fun byId(id: String): Source? = ALL.firstOrNull { it.id == id }
}

package pt.imoradar

import org.json.JSONObject
import pt.imoradar.Text.enc
import pt.imoradar.Text.slug

/** Seletores CSS opcionais; se falharem, o extrator usa heurísticas genéricas. */
data class Selectors(
    val card: String? = null,
    val link: String? = null,
    val title: String? = null,
    val price: String? = null
) {
    fun toJs(): String = JSONObject().apply {
        card?.let { put("card", it) }
        link?.let { put("link", it) }
        title?.let { put("title", it) }
        price?.let { put("price", it) }
    }.toString()
}

class Source(
    val id: String,
    val name: String,
    val auction: Boolean,
    val home: String,
    /** true quando o site não filtra a localização no URL e é preciso filtrar no telemóvel */
    val filterLocation: Boolean,
    val selectors: Selectors = Selectors(),
    val build: (SearchCriteria) -> List<String>
)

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

    // ---------------- Portais imobiliários ----------------

    private val idealista = Source(
        "idealista", "Idealista", false, "https://www.idealista.pt", false,
        Selectors(card = "article.item", link = "a.item-link", title = "a.item-link", price = ".item-price")
    ) { c ->
        val op = if (c.operacao == Operacao.COMPRAR) "comprar" else "arrendar"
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
        listOf("https://www.idealista.pt/$op-$cat/$loc/$filters")
    }

    private val imovirtual = Source(
        "imovirtual", "Imovirtual", false, "https://www.imovirtual.com", false,
        Selectors(
            card = "[data-cy=\"listing-item\"]",
            link = "a[data-cy=\"listing-item-link\"]",
            title = "[data-cy=\"listing-item-title\"]"
        )
    ) { c ->
        val op = if (c.operacao == Operacao.COMPRAR) "comprar" else "arrendar"
        val tipos = when (c.tipo) {
            Tipo.QUALQUER -> listOf("apartamento", "moradia")
            Tipo.APARTAMENTO -> listOf("apartamento")
            Tipo.MORADIA -> listOf("moradia")
            Tipo.TERRENO -> listOf("terreno")
        }
        val loc = slug(c.distrito) + if (c.concelho.isNotBlank()) "/" + slug(c.concelho) else ""
        val rooms = c.quartosMin?.takeIf { it >= 1 && c.tipo != Tipo.TERRENO }?.let { n ->
            listOf("ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX_OR_MORE").drop(n - 1).joinToString(",", "[", "]")
        }
        val q = query(
            "limit" to 72, "priceMin" to c.precoMin, "priceMax" to c.precoMax,
            "areaMin" to c.areaMin, "roomsNumber" to rooms, "by" to "LATEST", "direction" to "DESC"
        )
        tipos.map { withQuery("https://www.imovirtual.com/pt/resultados/$op/$it/$loc", q) }
    }

    private val supercasa = Source(
        "supercasa", "SUPERCASA", false, "https://supercasa.pt", false,
        Selectors(card = ".property", link = ".property-list-title a", price = ".property-price")
    ) { c ->
        val op = if (c.operacao == Operacao.COMPRAR) "comprar" else "arrendar"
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
        listOf("https://supercasa.pt/$op-$cat/$loc$filters?ordem=atualizado-desc")
    }

    private val casasapo = Source(
        "casasapo", "Casa Sapo", false, "https://casa.sapo.pt", false,
        Selectors(card = ".property", link = "a.property-info", title = ".property-type", price = ".property-price-value")
    ) { c ->
        val op = if (c.operacao == Operacao.COMPRAR) "comprar" else "alugar"
        val cats = when (c.tipo) {
            Tipo.QUALQUER -> listOf("apartamentos", "moradias")
            Tipo.APARTAMENTO -> listOf("apartamentos")
            Tipo.MORADIA -> listOf("moradias")
            Tipo.TERRENO -> listOf("terrenos")
        }
        val loc = slug(c.local)
        val q = query("lp" to c.precoMin, "gp" to c.precoMax)
        cats.map { withQuery("https://casa.sapo.pt/$op-$it/$loc/", q) }
    }

    private val olx = Source(
        "olx", "OLX", false, "https://www.olx.pt/imoveis/", true,
        Selectors(card = "[data-cy=\"l-card\"]", title = "h4, h6", price = "[data-testid=\"ad-price\"]")
    ) { c ->
        val words = listOf(
            tipoPalavra(c.tipo),
            c.local,
            if (c.operacao == Operacao.ARRENDAR) "arrendar" else ""
        ).filter { it.isNotBlank() }.joinToString(" ")
        val q = query(
            "search[filter_float_price:from]" to c.precoMin,
            "search[filter_float_price:to]" to c.precoMax,
            "search[order]" to "created_at:desc"
        )
        listOf(withQuery("https://www.olx.pt/imoveis/q-${slug(words)}/", q))
    }

    private val custojusto = Source(
        "custojusto", "CustoJusto", false, "https://www.custojusto.pt", true
    ) { c ->
        val words = listOf(tipoPalavra(c.tipo).ifBlank { "imóvel" }, c.local,
            if (c.operacao == Operacao.ARRENDAR) "arrendar" else "venda")
            .joinToString(" ")
        listOf("https://www.custojusto.pt/portugal/q/${enc(words).replace("+", "%20")}")
    }

    // ---------------- Leilões ----------------

    private val eleiloes = Source(
        "eleiloes", "e-Leilões (Solicitadores)", true, "https://www.e-leiloes.pt", true
    ) { c ->
        val urls = mutableListOf("https://www.e-leiloes.pt/eventos?palavrasChave=${enc(c.local)}")
        if (c.concelho.isNotBlank()) urls += "https://www.e-leiloes.pt/eventos?palavrasChave=${enc(c.distrito)}"
        urls
    }

    private val financas = Source(
        "financas", "Portal das Finanças (vendas)", true,
        "https://vendas.portaldasfinancas.gov.pt/bens/consultaVendasCurso.action", true
    ) { _ -> listOf("https://vendas.portaldasfinancas.gov.pt/bens/consultaVendasCurso.action") }

    private val leilosoc = Source(
        "leilosoc", "Leilosoc", true, "https://leilosoc.com/pt-PT/category/5-imoveis/", true
    ) { _ -> (1..3).map { "https://leilosoc.com/pt-PT/category/5-imoveis/?page=$it" } }

    private val lcpremium = Source(
        "lcpremium", "LC Premium", true, "https://www.lcpremium.pt/pt/electronic-auctions", true
    ) { _ -> listOf("https://www.lcpremium.pt/pt/electronic-auctions") }

    val ALL: List<Source> = listOf(
        idealista, imovirtual, supercasa, casasapo, olx, custojusto,
        eleiloes, financas, leilosoc, lcpremium
    )

    fun byId(id: String): Source? = ALL.firstOrNull { it.id == id }
}

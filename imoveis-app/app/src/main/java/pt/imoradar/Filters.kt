package pt.imoradar

import pt.imoradar.Text.norm

object Filters {

    private val INCLUDE = mapOf(
        Tipo.APARTAMENTO to Regex("apartamento|fracao|\\bt\\d\\b|duplex|estudio|andar"),
        Tipo.MORADIA to Regex("moradia|vivenda|\\bcasa\\b|habitac|predio urbano|\\bt\\d\\b"),
        Tipo.TERRENO to Regex("terreno|rustico|\\blote\\b|quinta|herdade|predio misto"),
        Tipo.QUALQUER to Regex("apartamento|fracao|moradia|vivenda|\\bcasa\\b|habitac|predio|terreno|rustico|\\blote\\b|quinta|herdade|imovel|\\bt\\d\\b|loja|armazem|escritorio|garagem|urbano")
    )

    private val EXCLUDE_TITLE = mapOf(
        Tipo.APARTAMENTO to Regex("moradia|vivenda|terreno|quinta|herdade|armazem|\\bloja\\b|\\bquarto\\b"),
        Tipo.MORADIA to Regex("apartamento|terreno para|armazem|\\bloja\\b|\\bquarto\\b"),
        Tipo.TERRENO to Regex("apartamento|\\bloja\\b|\\bquarto\\b"),
    )

    // Bens que aparecem nos sites de leilões e não são imóveis
    private val NOT_PROPERTY = Regex("viatura|automovel|automoveis|veiculo|motociclo|camiao|trator|reboque|mobiliario|equipamento|maquina|joias|direito de credito|quota social|recheio")

    // Anúncios de arrendamento que aparecem em pesquisas de compra (e vice-versa)
    private val RENT = Regex("arrenda|aluga|/mes|\\bmes\\b|mensal|\\bquarto\\b")

    fun accept(l: Listing, c: SearchCriteria, src: Source): Boolean {
        val title = norm(l.title)
        val all = norm(l.title + " " + l.snippet + " " + (l.location ?: ""))

        if (l.title.isBlank() && l.price == null) return false
        if (!src.auction && l.price == null && l.area == null) return false

        val p = l.price
        if (p != null) {
            if (c.precoMin != null && p < c.precoMin) return false
            if (c.precoMax != null && p > c.precoMax) return false
            // Numa pesquisa de compra, preços abaixo de 5.000 € com sinais de renda são arrendamentos
            if (!src.auction && c.operacao == Operacao.COMPRAR && p < 5000 && RENT.containsMatchIn(all + " " + norm(l.priceText))) return false
        }
        if (l.area != null && c.areaMin != null && l.area < c.areaMin) return false
        if (l.rooms != null && c.quartosMin != null && c.tipo != Tipo.TERRENO && l.rooms < c.quartosMin) return false

        if (src.filterLocation && !matchesLocation(all + " " + urlWords(l.url), c)) return false

        if (src.auction) {
            if (!INCLUDE.getValue(c.tipo).containsMatchIn(all)) return false
            if (NOT_PROPERTY.containsMatchIn(title)) return false
        } else {
            EXCLUDE_TITLE[c.tipo]?.let { if (it.containsMatchIn(title)) return false }
        }

        val words = norm(c.palavras).split(Regex("[\\s,;]+")).filter { it.length >= 3 }
        if (words.any { !all.contains(it) }) return false

        return true
    }

    /** Palavras do caminho do URL (muitos sites incluem o concelho no endereço do anúncio). */
    private fun urlWords(url: String): String =
        norm(url.substringAfter("://").substringAfter('/').substringBefore('?')).replace(Regex("[^a-z0-9]+"), " ")

    fun matchesLocation(text: String, c: SearchCriteria): Boolean {
        val t = " " + norm(text).replace(Regex("[^a-z0-9]+"), " ") + " "
        fun has(name: String) = t.contains(" " + norm(name).replace(Regex("[^a-z0-9]+"), " ").trim() + " ")
        if (c.concelho.isNotBlank()) return has(c.concelho)
        val names = (Data.DISTRITOS[c.distrito] ?: emptyList()) + c.distrito
        return names.any { has(it) }
    }
}

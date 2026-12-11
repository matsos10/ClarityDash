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
        Tipo.APARTAMENTO to Regex("moradia|vivenda|terreno|quinta|herdade|armazem|\\bloja\\b"),
        Tipo.MORADIA to Regex("apartamento|terreno para|armazem|\\bloja\\b"),
        Tipo.TERRENO to Regex("apartamento|\\bloja\\b"),
    )

    // Bens que aparecem nos sites de leilões e não são imóveis
    private val NOT_PROPERTY = Regex("viatura|automovel|automoveis|veiculo|motociclo|camiao|trator|reboque|mobiliario|equipamento|maquina|joias|direito de credito|quota social|recheio")

    fun accept(l: Listing, c: SearchCriteria, src: Source): Boolean {
        val title = norm(l.title)
        val all = norm(l.title + " " + l.snippet)

        if (l.title.isBlank() && l.price == null) return false
        if (!src.auction && l.price == null && l.area == null) return false

        val p = l.price
        if (p != null) {
            if (c.precoMin != null && p < c.precoMin) return false
            if (c.precoMax != null && p > c.precoMax) return false
        }
        if (l.area != null && c.areaMin != null && l.area < c.areaMin) return false
        if (l.rooms != null && c.quartosMin != null && c.tipo != Tipo.TERRENO && l.rooms < c.quartosMin) return false

        if (src.filterLocation && !matchesLocation(all, c)) return false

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

    private fun matchesLocation(text: String, c: SearchCriteria): Boolean {
        if (c.concelho.isNotBlank()) return text.contains(norm(c.concelho))
        val names = (Data.DISTRITOS[c.distrito] ?: emptyList()) + c.distrito
        return names.any { text.contains(norm(it)) }
    }
}

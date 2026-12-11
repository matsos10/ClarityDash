package pt.imoradar

import org.junit.Assert.assertEquals
import org.junit.Test

class DedupTest {
    private fun l(src: String, url: String, price: Double, area: Double, rooms: Int? = 2) =
        Listing(url = url, sourceId = src, title = "T2", price = price, area = area, rooms = rooms)

    @Test fun agrupaMesmoImovelEmSitesDiferentes() {
        val list = listOf(
            l("imovirtual", "a", 250000.0, 80.0),
            l("casasapo", "b", 251000.0, 81.0),
            l("olx", "c", 250000.0, 80.0, rooms = 3),   // tipologia diferente
            l("imovirtual", "d", 250000.0, 80.0),        // mesmo site: não é duplicado
            l("era", "e", 320000.0, 80.0)
        )
        val g = Dedup.group(list)
        assertEquals(listOf("a", "c", "d", "e"), g.map { it.listing.url })
        assertEquals(listOf("b"), g[0].alsoIn.map { it.url })
    }
}

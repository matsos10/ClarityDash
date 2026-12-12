package pt.imoradar

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SourcesTest {
    private val c = SearchCriteria(distrito = "Lisboa", concelho = "Sintra", precoMax = 300000, tipo = Tipo.APARTAMENTO)
    private fun url(id: String, page: Int = 1) = Sources.byId(id)!!.targets(c, page, null).first().url

    @Test fun urlsVerificadosNosSites() {
        assertEquals("https://www.imovirtual.com/pt/resultados/comprar/apartamento/lisboa/sintra?limit=72&priceMax=300000&by=LATEST&direction=DESC", url("imovirtual"))
        assertTrue(url("imovirtual", 2).endsWith("&page=2"))
        assertEquals("https://casa.sapo.pt/comprar-apartamentos/sintra/?gp=300000", url("casasapo"))
        assertEquals("https://casa.sapo.pt/comprar-apartamentos/sintra/?gp=300000&pn=2", url("casasapo", 2))
        assertEquals("https://www.era.pt/comprar?ob=1&tp=1&ord=3&paMax=300000&dt=11&page=1", url("era"))
        assertTrue(url("olx").startsWith("https://www.olx.pt/imoveis/q-apartamento-sintra/?"))
        assertEquals("https://www.idealista.pt/comprar-casas/sintra/com-preco-max_300000/", url("idealista"))
        assertEquals("https://www.idealista.pt/comprar-casas/sintra/com-preco-max_300000/pagina-2", url("idealista", 2))
        assertEquals("https://leilosoc.com/pt-PT/category/5-imoveis/?page=3", Sources.byId("leilosoc")!!.targets(c, 2, null).first().url)
    }

    @Test fun bidizi() {
        val m = SearchCriteria(distrito = "Leiria", tipo = Tipo.MORADIA, precoMax = 50000)
        assertEquals(
            "https://bidizi.pt/leiloes/distrito/leiria?propertyType=MORADIA&maxPrice=50000",
            Sources.byId("bidizi")!!.targets(m, 1, null).first().url
        )
        assertEquals(
            "https://bidizi.pt/leiloes/distrito/santarem",
            Sources.byId("bidizi")!!.targets(SearchCriteria(distrito = "Santarém"), 1, null).first().url
        )
    }

    @Test fun modeloPersonalizado() {
        assertEquals(
            "https://exemplo.pt/comprar/apartamento/sintra?max=300000&p=2",
            Sources.fill("https://exemplo.pt/{op}/{tipo}/{local}?max={pmax}&p={pagina}", c, 2)
        )
    }
}

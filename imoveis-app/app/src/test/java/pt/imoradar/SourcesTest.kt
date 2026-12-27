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

    @Test fun novosSites() {
        val m = SearchCriteria(distrito = "Leiria", tipo = Tipo.MORADIA, precoMax = 200000)
        fun u(id: String, cr: SearchCriteria = m, page: Int = 1) = Sources.byId(id)!!.targets(cr, page, null).first().url
        assertEquals("https://www.zome.pt/pt/pesquisar/comprar-casa/moradia/l1-leiria/total-max-200000/p-1", u("zome"))
        assertEquals(
            "https://www.zome.pt/pt/pesquisar/comprar-casa/l1-leiria/l2-batalha/p-2",
            u("zome", SearchCriteria(distrito = "Leiria", concelho = "Batalha"), 2)
        )
        assertEquals(
            "https://www.kwportugal.pt/pt/imoveis?business=1&orderBy=date%2Cdesc&viewType=grid&district=10&priceMin=1&priceMax=200000",
            u("kw")
        )
        assertEquals("https://www.iadportugal.pt/anuncios/leiria/venda/casa-moradia?priceMax=200000", u("iad"))
        assertEquals("https://www.iadportugal.pt/anuncios/leiria/venda/casa-moradia?priceMax=200000&page=2", u("iad", m, 2))
        assertEquals(
            "https://www.coldwellbanker.pt/pt/propriedades?BusinessTypeId=2&FreeTextSearch=Leiria&PropertyTypeId=2&MaxPrice=200000&Current=1",
            u("coldwell")
        )
        assertEquals("https://www.imoveismontepio.pt/Comprar/Moradias/leiria/", u("montepio"))
        assertEquals("https://www.imoveismontepio.pt/Comprar/porto-de-mos/?pn=2", u("montepio", SearchCriteria(distrito = "Leiria", concelho = "Porto de Mós"), 2))
    }

    @Test fun modeloPersonalizado() {
        assertEquals(
            "https://exemplo.pt/comprar/apartamento/sintra?max=300000&p=2",
            Sources.fill("https://exemplo.pt/{op}/{tipo}/{local}?max={pmax}&p={pagina}", c, 2)
        )
    }
}

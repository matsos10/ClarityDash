package pt.imoradar

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FiltersTest {
    private val c = SearchCriteria(distrito = "Lisboa", concelho = "Sintra", precoMax = 300000, tipo = Tipo.APARTAMENTO)
    private val portal = Sources.byId("casasapo")!!
    private val olx = Sources.byId("olx")!!
    private val leilao = Sources.byId("leilosoc")!!

    private fun l(title: String, price: Double?, snippet: String = "", src: Source = portal, url: String = "https://x.pt/a/1") =
        Listing(url = url, sourceId = src.id, title = title, price = price, snippet = snippet, auction = src.auction)

    @Test fun preco() {
        assertTrue(Filters.accept(l("Apartamento T2", 250000.0), c, portal))
        assertFalse(Filters.accept(l("Apartamento T2", 350000.0), c, portal))
    }

    @Test fun tipo() {
        assertFalse(Filters.accept(l("Moradia T3 com quintal", 250000.0), c, portal))
        assertFalse(Filters.accept(l("Quarto em Queluz", 400.0, "Sintra"), c, olx))
    }

    @Test fun arrendamentoEmPesquisaDeCompra() {
        assertFalse(Filters.accept(l("Apartamento T1 aluga-se", 900.0, "Sintra"), c, olx))
    }

    @Test fun localizacaoNoTextoOuNoUrl() {
        assertTrue(Filters.accept(l("Apartamento T2", 200000.0, "Rio de Mouro, Sintra"), c, olx))
        assertFalse(Filters.accept(l("Apartamento T2", 200000.0, "Lisboa - Santa Clara"), c, olx))
        assertTrue(Filters.accept(l("Apartamento", 200000.0, "Rio de Mouro, Lisboa", url = "https://www.olx.pt/imovel/apartamento-t2-sintra-rio-de-mouro-1"), c, olx))
        // Distrito sem concelho: aceita qualquer concelho do distrito
        val d = c.copy(concelho = "")
        assertTrue(Filters.accept(l("Apartamento T2", 200000.0, "Cascais"), d, olx))
        assertFalse(Filters.accept(l("Apartamento T2", 200000.0, "Porto"), d, olx))
    }

    @Test fun leiloesSoImoveis() {
        val q = c.copy(tipo = Tipo.QUALQUER)
        assertTrue(Filters.accept(l("Fração autónoma T2 · Sintra", 90000.0, src = leilao), q, leilao))
        assertFalse(Filters.accept(l("Viatura ligeira Renault · Sintra", 3000.0, src = leilao), q, leilao))
    }
}

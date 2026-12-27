package pt.imoradar

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class TextTest {
    @Test fun precos() {
        assertEquals(285000.0, Text.parsePrice("285.000 €")!!, 0.0)
        assertEquals(270000.0, Text.parsePrice("270 000 €")!!, 0.0)
        assertEquals(1250000.0, Text.parsePrice("€ 1.250.000")!!, 0.0)
        assertEquals(299000.0, Text.parsePrice("€ 299,000")!!, 0.0)
        assertEquals(250.0, Text.parsePrice("250,50 €")!!, 0.0)
        assertEquals(11441.0, Text.parsePrice("11.441,15 €")!!, 0.0)
        // Não junta a tipologia ao preço
        assertEquals(250000.0, Text.parsePrice("Quartos 3 250.000 €")!!, 0.0)
        // Preço atual vem primeiro (Casa Sapo mostra preço novo e antigo)
        assertEquals(250000.0, Text.parsePrice("250.000 € 258.000 € -3,1%")!!, 0.0)
        assertNull(Text.parsePrice("Preço sob consulta"))
    }

    @Test fun areaETipologia() {
        assertEquals(64.0, Text.parseArea("Recuperado · 64m²")!!, 0.0)
        assertEquals(1200.0, Text.parseArea("Terreno com 1.200 m2")!!, 0.0)
        assertEquals(2, Text.parseRooms("Apartamento T2 em Sintra"))
        assertNull(Text.parseRooms("Moradia térrea"))
    }

    @Test fun leiloes() {
        val t = "Valor base: 104.900,00 €\nValor mínimo: 89.165,00 €\nLance atual 92.000 €\nTermina em 18/12/2026 16:30"
        assertEquals(104900.0, Text.parseBase(t)!!, 0.0)
        assertEquals(89165.0, Text.parseMin(t)!!, 0.0)
        assertEquals(92000.0, Text.parseBid(t)!!, 0.0)
        val end = Text.parseEndDate(t)
        assertNotNull(end)
        assertEquals("18/12/2026 16:30", Fmt.date(end!!).let { it })
        // Contagem decrescente
        val now = 1_000_000_000_000L
        assertEquals(now + ((6 * 24 + 22) * 60 + 33) * 60_000L, Text.parseEndDate("Termina em\n6d 22h 33m 42s", now))
    }

    @Test fun iso() {
        assertNotNull(Text.parseIso("2026-12-18T16:29:59.103Z"))
        assertNotNull(Text.parseIso("2024-01-23T14:30:00"))
        assertNull(Text.parseIso("null"))
    }

    @Test fun localizacao() {
        val loc = Text.guessLocation("T4 · 144m²\nSintra - S.Maria e S.Miguel\n740 000 €", "Lisboa")
        assertEquals("Sintra - S.Maria e S.Miguel", loc)
        assertNull(Text.guessLocation("Apartamento novo\n250.000 €", "Lisboa"))
        assertEquals("vila-nova-de-gaia", Text.slug("Vila Nova de Gaia"))
        assertEquals("sao-joao-da-madeira", Text.slug("São João da Madeira"))
    }
}

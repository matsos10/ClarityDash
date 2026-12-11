package pt.imoradar

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CsvExportTest {
    @Test fun gera() {
        val csv = CsvExport.build(listOf(
            Listing(url = "https://x.pt/a?b=1", sourceId = "casasapo", title = "T2; com \"vista\"", price = 250000.0, area = 80.0, rooms = 2, location = "Belas, Sintra")
        ))
        val lines = csv.trimEnd().split("\r\n")
        assertTrue(lines[0].startsWith("﻿Título;Preço (€)"))
        assertEquals("\"T2; com \"\"vista\"\"\";250000;;80;T2;3125;\"Belas, Sintra\";Casa Sapo;Não;;;;;;;;https://x.pt/a?b=1", lines[1])
    }
}

package pt.imoradar

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Exporta anúncios para CSV (separador ";" e BOM UTF-8, para abrir diretamente no Excel em português). */
object CsvExport {
    private val HEADER = listOf(
        "Título", "Preço (€)", "Preço anterior (€)", "Área (m²)", "Tipologia", "€/m²", "Localização",
        "Site", "Leilão", "Valor base (€)", "Valor mínimo (€)", "Lance atual (€)", "Fim do leilão",
        "Visto pela 1.ª vez", "Visto pela última vez", "Descrição", "Link"
    )
    private val date = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.ROOT)

    private fun num(v: Double?): String =
        v?.let { if (it % 1.0 == 0.0) it.toLong().toString() else "%.2f".format(Locale("pt", "PT"), it) } ?: ""

    private fun ts(v: Long?): String = v?.takeIf { it > 0 }?.let { date.format(Date(it)) } ?: ""

    private fun cell(s: String): String {
        val v = s.replace("\r", " ").replace("\n", " ").trim()
        return if (v.any { it == ';' || it == '"' || it == ',' }) "\"" + v.replace("\"", "\"\"") + "\"" else v
    }

    fun build(items: List<Listing>): String = buildString {
        append('﻿')
        append(HEADER.joinToString(";") { cell(it) }).append("\r\n")
        items.forEach { l ->
            append(
                listOf(
                    l.title, num(l.price), num(l.previousPrice), num(l.area), l.rooms?.let { "T$it" } ?: "",
                    num(l.pricePerM2?.let { Math.round(it).toDouble() }), l.location ?: "",
                    Sources.byId(l.sourceId)?.name ?: l.sourceId, if (l.auction) "Sim" else "Não",
                    num(l.baseValue), num(l.minValue), num(l.currentBid), ts(l.endDate),
                    ts(l.firstSeen), ts(l.lastSeen), l.snippet, l.url
                ).joinToString(";") { cell(it) }
            ).append("\r\n")
        }
    }
}

package pt.imoradar

import java.net.URLEncoder
import java.text.Normalizer
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

object Text {
    private val DIACRITICS = Regex("\\p{Mn}+")
    private val NON_ALNUM = Regex("[^a-z0-9]+")

    /** Minúsculas e sem acentos, para comparações. */
    fun norm(s: String): String =
        Normalizer.normalize(s, Normalizer.Form.NFD).replace(DIACRITICS, "").lowercase(Locale.ROOT)

    /** "Vila Nova de Gaia" -> "vila-nova-de-gaia" */
    fun slug(s: String): String = norm(s).replace(NON_ALNUM, "-").trim('-')

    fun enc(s: String): String = URLEncoder.encode(s, "UTF-8")

    // Separador de milhares consistente (backreference) para não juntar "T3 250.000 €"
    private const val NUM = """\d{1,3}(?:[ .  ]\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?"""
    private val PRICE = Regex(
        """(\d{1,3}(?:([ .,  ])\d{3})(?:\2\d{3})*|\d{3,})(?:,\d{1,2})?\s*(?:€|EUR)|€\s*(\d{1,3}(?:([ .,  ])\d{3})(?:\4\d{3})*|\d{3,})""",
        RegexOption.IGNORE_CASE
    )
    private val CENTS = Regex(",\\d{1,2}(?!\\d)")
    private val AREA = Regex("""(\d{1,3}(?:([ . ])\d{3})+|\d+)(?:,\d+)?\s*m(?:²|2)(?![a-zA-Z])""")
    private val ROOMS = Regex("""\bT(\d{1,2})\b""")

    fun parsePrice(s: String?): Double? {
        if (s.isNullOrBlank()) return null
        val m = PRICE.find(s) ?: return null
        val digits = m.value.replace(CENTS, "").filter { it.isDigit() }
        return digits.toDoubleOrNull()?.takeIf { it > 0 }
    }

    fun parseArea(s: String?): Double? {
        if (s.isNullOrBlank()) return null
        val m = AREA.find(s) ?: return null
        return m.groupValues[1].filter { it.isDigit() }.toDoubleOrNull()?.takeIf { it > 0 }
    }

    fun parseRooms(s: String?): Int? {
        if (s.isNullOrBlank()) return null
        return ROOMS.find(s)?.groupValues?.get(1)?.toIntOrNull()
    }

    // ---- Leilões ----

    private fun labelled(label: String) = Regex(
        """(?:$label)[^0-9€\n]{0,25}(€\s*)?($NUM)\s*(?:€|EUR)?""", RegexOption.IGNORE_CASE
    )

    private val BASE = labelled("valor base|base de licita[cç][aã]o|pre[cç]o base")
    private val MIN = labelled("valor m[ií]nimo|valor de abertura|abertura|m[ií]nimo")
    private val BID = labelled("lance atual|lance actual|licita[cç][aã]o atual|licita[cç][aã]o actual|maior lance|lance mais alto|proposta atual")

    private fun numberOf(m: MatchResult?): Double? {
        val g = m?.groupValues?.get(2) ?: return null
        val noCents = g.replace(Regex(",\\d{1,2}$"), "")
        return noCents.filter { it.isDigit() }.toDoubleOrNull()?.takeIf { it > 0 }
    }

    fun parseBase(s: String) = numberOf(BASE.find(s))
    fun parseMin(s: String) = numberOf(MIN.find(s))
    fun parseBid(s: String) = numberOf(BID.find(s))

    private val DATE = Regex("""(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[^\d]{1,6}(\d{1,2})[:h](\d{2}))?""")
    private val REMAINING = Regex("""(?:(\d+)\s*d)?\s*(\d+)\s*h\s*(\d+)\s*m""")
    private val TZ = TimeZone.getTimeZone("Europe/Lisbon")

    /** Data de fim de um leilão a partir do texto ("Termina em 18/12/2026 16:30" ou "6d 22h 33m"). */
    fun parseEndDate(s: String, now: Long = System.currentTimeMillis()): Long? {
        val n = norm(s)
        val idx = listOf("termina", "data de fim", "fim do leilao", "data limite", "encerra", "fim:", "ate ").map { n.indexOf(it) }.filter { it >= 0 }.minOrNull()
        val scope = if (idx != null) s.substring(idx) else s
        DATE.find(scope)?.let { m ->
            val (d, mo, y) = m.destructured
            val c = Calendar.getInstance(TZ)
            c.clear()
            c.set(y.toInt(), mo.toInt() - 1, d.toInt(), m.groupValues[4].toIntOrNull() ?: 23, m.groupValues[5].toIntOrNull() ?: 59)
            return c.timeInMillis
        }
        if (idx != null) REMAINING.find(scope)?.let { m ->
            val days = m.groupValues[1].toLongOrNull() ?: 0
            val h = m.groupValues[2].toLong()
            val min = m.groupValues[3].toLong()
            return now + ((days * 24 + h) * 60 + min) * 60_000
        }
        return null
    }

    fun parseIso(s: String?): Long? {
        if (s.isNullOrBlank() || s == "null") return null
        for (p in listOf("yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm")) {
            try {
                val f = SimpleDateFormat(p, Locale.ROOT)
                f.timeZone = if (s.endsWith("Z")) TimeZone.getTimeZone("UTC") else TZ
                return f.parse(s.take(19))?.time
            } catch (_: Exception) {
            }
        }
        return null
    }

    /** Linha do texto que parece ser a localização (contém um concelho conhecido). */
    fun guessLocation(text: String, distrito: String?): String? {
        val lines = text.lines().map { it.trim() }.filter { it.length in 3..120 }
        val names = (distrito?.let { Data.DISTRITOS[it] } ?: Data.DISTRITOS.values.flatten()).map { norm(it) }
        return lines.firstOrNull { line ->
            val nl = norm(line)
            PRICE.find(line) == null && names.any { Regex("\\b" + Regex.escape(it) + "\\b").containsMatchIn(nl) }
        }
    }
}

object Fmt {
    private val money = NumberFormat.getCurrencyInstance(Locale("pt", "PT")).apply { maximumFractionDigits = 0 }
    private val num = NumberFormat.getIntegerInstance(Locale("pt", "PT"))
    private val date = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale("pt", "PT"))
    private val shortDate = SimpleDateFormat("dd/MM/yyyy", Locale("pt", "PT"))

    fun money(v: Double): String = money.format(v)
    fun num(v: Double): String = num.format(v)
    fun date(ts: Long): String = date.format(Date(ts))
    fun day(ts: Long): String = shortDate.format(Date(ts))

    fun remaining(ts: Long, now: Long = System.currentTimeMillis()): String {
        val ms = ts - now
        if (ms <= 0) return "terminado"
        val h = ms / 3_600_000
        return if (h >= 48) "${h / 24} dias" else if (h >= 1) "${h} h" else "${ms / 60_000} min"
    }
}

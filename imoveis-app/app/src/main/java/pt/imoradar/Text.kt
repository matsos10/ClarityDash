package pt.imoradar

import java.net.URLEncoder
import java.text.Normalizer
import java.text.NumberFormat
import java.util.Locale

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
    private val PRICE = Regex(
        """(\d{1,3}(?:([ .  ])\d{3})(?:\2\d{3})*|\d{3,})(?:,\d{1,2})?\s*(?:€|EUR)|€\s*(\d{1,3}(?:([ .  ])\d{3})(?:\4\d{3})*|\d{3,})""",
        RegexOption.IGNORE_CASE
    )
    private val CENTS = Regex(",\\d{1,2}")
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
}

object Fmt {
    private val money = NumberFormat.getCurrencyInstance(Locale("pt", "PT")).apply {
        maximumFractionDigits = 0
    }
    private val num = NumberFormat.getIntegerInstance(Locale("pt", "PT"))

    fun money(v: Double): String = money.format(v)
    fun num(v: Double): String = num.format(v)
}

package pt.imoradar

import org.json.JSONArray
import org.json.JSONObject

enum class Operacao(val label: String) { COMPRAR("Comprar"), ARRENDAR("Arrendar") }

enum class Tipo(val label: String) {
    QUALQUER("Qualquer imóvel"),
    APARTAMENTO("Apartamento"),
    MORADIA("Moradia"),
    TERRENO("Terreno");

    companion object {
        fun fromLabel(s: String) = entries.firstOrNull { it.label == s } ?: QUALQUER
    }
}

data class SearchCriteria(
    val operacao: Operacao = Operacao.COMPRAR,
    val tipo: Tipo = Tipo.QUALQUER,
    val distrito: String = "Lisboa",
    val concelho: String = "",
    val precoMin: Long? = null,
    val precoMax: Long? = null,
    val areaMin: Int? = null,
    val quartosMin: Int? = null,
    val palavras: String = "",
    val fontes: Set<String> = Sources.ALL.map { it.id }.toSet()
) {
    val local: String get() = concelho.ifBlank { distrito }

    fun resumo(): String = buildString {
        append(tipo.label).append(" · ").append(operacao.label).append(" · ").append(local)
        if (precoMin != null || precoMax != null) {
            append(" · ")
            append(precoMin?.let { Fmt.money(it.toDouble()) } ?: "0")
            append("–")
            append(precoMax?.let { Fmt.money(it.toDouble()) } ?: "∞")
        }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("operacao", operacao.name)
        put("tipo", tipo.name)
        put("distrito", distrito)
        put("concelho", concelho)
        precoMin?.let { put("precoMin", it) }
        precoMax?.let { put("precoMax", it) }
        areaMin?.let { put("areaMin", it) }
        quartosMin?.let { put("quartosMin", it) }
        put("palavras", palavras)
        put("fontes", JSONArray(fontes.toList()))
    }

    companion object {
        fun fromJson(s: String?): SearchCriteria? = try {
            val o = JSONObject(s ?: return null)
            val f = o.optJSONArray("fontes")
            SearchCriteria(
                operacao = Operacao.valueOf(o.optString("operacao", "COMPRAR")),
                tipo = Tipo.valueOf(o.optString("tipo", "QUALQUER")),
                distrito = o.optString("distrito", "Lisboa"),
                concelho = o.optString("concelho", ""),
                precoMin = if (o.has("precoMin")) o.getLong("precoMin") else null,
                precoMax = if (o.has("precoMax")) o.getLong("precoMax") else null,
                areaMin = if (o.has("areaMin")) o.getInt("areaMin") else null,
                quartosMin = if (o.has("quartosMin")) o.getInt("quartosMin") else null,
                palavras = o.optString("palavras", ""),
                fontes = if (f == null) Sources.ALL.map { it.id }.toSet()
                else (0 until f.length()).map { f.getString(it) }.toSet()
            )
        } catch (e: Exception) {
            null
        }
    }
}

data class Listing(
    val url: String,
    val sourceId: String,
    val title: String,
    val priceText: String,
    val price: Double?,
    val area: Double?,
    val rooms: Int?,
    val image: String?,
    val snippet: String,
    val auction: Boolean
) {
    val pricePerM2: Double? get() = if (price != null && area != null && area > 0) price / area else null

    fun toJson(): JSONObject = JSONObject().apply {
        put("url", url); put("sourceId", sourceId); put("title", title); put("priceText", priceText)
        price?.let { put("price", it) }
        area?.let { put("area", it) }
        rooms?.let { put("rooms", it) }
        image?.let { put("image", it) }
        put("snippet", snippet); put("auction", auction)
    }

    companion object {
        fun fromJson(o: JSONObject) = Listing(
            url = o.getString("url"),
            sourceId = o.optString("sourceId"),
            title = o.optString("title"),
            priceText = o.optString("priceText"),
            price = if (o.has("price")) o.getDouble("price") else null,
            area = if (o.has("area")) o.getDouble("area") else null,
            rooms = if (o.has("rooms")) o.getInt("rooms") else null,
            image = if (o.has("image")) o.getString("image") else null,
            snippet = o.optString("snippet"),
            auction = o.optBoolean("auction")
        )
    }
}

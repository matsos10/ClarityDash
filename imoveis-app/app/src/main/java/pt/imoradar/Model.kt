package pt.imoradar

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey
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
    val fontes: Set<String> = Sources.ALL.filter { it.defaultOn }.map { it.id }.toSet()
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
                fontes = if (f == null) Sources.ALL.filter { it.defaultOn }.map { it.id }.toSet()
                else (0 until f.length()).map { f.getString(it) }.toSet()
            )
        } catch (e: Exception) {
            null
        }
    }
}

/** Anúncio (também a tabela principal da base de dados). */
@Entity(tableName = "listings", indices = [Index("favorite")])
data class Listing(
    @PrimaryKey val url: String,
    val sourceId: String,
    val title: String,
    val priceText: String = "",
    val price: Double? = null,
    val area: Double? = null,
    val rooms: Int? = null,
    val image: String? = null,
    val snippet: String = "",
    val auction: Boolean = false,
    val location: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    // Leilões
    val endDate: Long? = null,
    val baseValue: Double? = null,
    val minValue: Double? = null,
    val currentBid: Double? = null,
    // Histórico
    val firstSeen: Long = 0,
    val lastSeen: Long = 0,
    val previousPrice: Double? = null,
    val favorite: Boolean = false
) {
    val pricePerM2: Double? get() = if (price != null && area != null && area > 0) price / area else null

    /** Descida face ao preço anterior (valor positivo), ou null. */
    val priceDrop: Double? get() = if (price != null && previousPrice != null && previousPrice > price) previousPrice - price else null
    val priceRise: Double? get() = if (price != null && previousPrice != null && price > previousPrice) price - previousPrice else null
}

@Entity(tableName = "price_history", indices = [Index("url")])
data class PricePoint(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val url: String,
    val price: Double,
    val ts: Long
)

@Entity(tableName = "saved_searches")
data class SavedSearch(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val criteriaJson: String,
    val alert: Boolean = true,
    val lastRun: Long = 0,
    val lastNew: Int = 0,
    /** Anúncios encontrados depois deste instante contam como "novos" (até marcar como vistos). */
    @ColumnInfo(defaultValue = "0") val seenUntil: Long = 0
) {
    val criteria: SearchCriteria? get() = SearchCriteria.fromJson(criteriaJson)
}

/** Anúncios já vistos por cada pesquisa guardada (para alertas de novidades). */
@Entity(tableName = "search_hits", primaryKeys = ["searchId", "url"])
data class SearchHit(val searchId: Long, val url: String, val ts: Long)

@Entity(tableName = "geocache")
data class GeoCache(@PrimaryKey val query: String, val lat: Double?, val lng: Double?)

/** Item apresentado na lista (anúncio + duplicados noutros sites). */
data class ResultItem(val listing: Listing, val alsoIn: List<Listing> = emptyList())

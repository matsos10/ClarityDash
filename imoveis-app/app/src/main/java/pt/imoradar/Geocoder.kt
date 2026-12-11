package pt.imoradar

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

/**
 * Localiza anúncios sem coordenadas a partir do texto da morada (OpenStreetMap Nominatim),
 * com cache local e no máximo 1 pedido por segundo, como pede a política de utilização.
 */
class Geocoder(ctx: Context) {
    private val dao = AppDb.get(ctx).geo()
    private var lastCall = 0L

    suspend fun locate(query: String): Pair<Double, Double>? {
        val key = Text.norm(query).trim()
        if (key.length < 3) return null
        dao.get(key)?.let { g -> return if (g.lat != null && g.lng != null) g.lat to g.lng else null }
        val wait = 1100 - (System.currentTimeMillis() - lastCall)
        if (wait > 0) delay(wait)
        lastCall = System.currentTimeMillis()
        val res = withContext(Dispatchers.IO) {
            try {
                val u = URL(
                    "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pt&q=" +
                        Text.enc(query)
                )
                val c = u.openConnection() as HttpURLConnection
                c.setRequestProperty("User-Agent", "ImoRadar/${BuildConfig.VERSION_NAME} (Android app)")
                c.setRequestProperty("Accept-Language", "pt-PT")
                c.connectTimeout = 10_000
                c.readTimeout = 10_000
                val body = c.inputStream.bufferedReader().use { it.readText() }
                val a = JSONArray(body)
                if (a.length() == 0) null
                else a.getJSONObject(0).let { it.getString("lat").toDouble() to it.getString("lon").toDouble() }
            } catch (e: Exception) {
                return@withContext Unit
            }
        }
        if (res is Unit) return null // erro de rede: não guardar em cache
        @Suppress("UNCHECKED_CAST")
        val p = res as Pair<Double, Double>?
        dao.put(GeoCache(key, p?.first, p?.second))
        return p
    }
}

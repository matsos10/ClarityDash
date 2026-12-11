package pt.imoradar

import android.content.Context
import org.json.JSONArray

class Store(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("imoradar", Context.MODE_PRIVATE)

    var lastCriteria: SearchCriteria?
        get() = SearchCriteria.fromJson(prefs.getString("last", null))
        set(v) { prefs.edit().putString("last", v?.toJson()?.toString()).apply() }

    fun favorites(): List<Listing> = try {
        val a = JSONArray(prefs.getString("favs", "[]"))
        (0 until a.length()).map { Listing.fromJson(a.getJSONObject(it)) }
    } catch (e: Exception) {
        emptyList()
    }

    fun isFavorite(url: String) = favorites().any { it.url == url }

    /** Alterna o favorito; devolve true se ficou marcado. */
    fun toggleFavorite(l: Listing): Boolean {
        val list = favorites().toMutableList()
        val idx = list.indexOfFirst { it.url == l.url }
        val added = if (idx >= 0) { list.removeAt(idx); false } else { list.add(0, l); true }
        prefs.edit().putString("favs", JSONArray(list.map { it.toJson() }).toString()).apply()
        return added
    }
}

package pt.imoradar

import android.content.Context

/** Definições do utilizador (SharedPreferences). */
class Prefs(context: Context) {
    private val p = context.applicationContext.getSharedPreferences("imoradar", Context.MODE_PRIVATE)

    var lastCriteria: SearchCriteria?
        get() = SearchCriteria.fromJson(p.getString("last", null))
        set(v) { p.edit().putString("last", v?.toJson()?.toString()).apply() }

    /** Páginas lidas por site em cada pesquisa (1–5). */
    var pages: Int
        get() = p.getInt("pages", 2)
        set(v) { p.edit().putInt("pages", v.coerceIn(1, 5)).apply() }

    /** Páginas carregadas em simultâneo. */
    var parallel: Int
        get() = p.getInt("parallel", 4)
        set(v) { p.edit().putInt("parallel", v.coerceIn(1, 6)).apply() }

    /** Intervalo dos alertas, em horas. */
    var alertHours: Int
        get() = p.getInt("alertHours", 6)
        set(v) { p.edit().putInt("alertHours", v).apply() }

    var hideDuplicates: Boolean
        get() = p.getBoolean("hideDup", true)
        set(v) { p.edit().putBoolean("hideDup", v).apply() }

    /** Modelo de URL personalizado para um site (vazio = predefinido). */
    fun template(id: String): String = p.getString("tpl_$id", "") ?: ""
    fun setTemplate(id: String, v: String) { p.edit().putString("tpl_$id", v.trim()).apply() }
}

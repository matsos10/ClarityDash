package pt.imoradar

import kotlin.math.abs

/** Junta o mesmo imóvel anunciado em vários sites (preço, área e tipologia praticamente iguais). */
object Dedup {

    fun same(a: Listing, b: Listing): Boolean {
        if (a.sourceId == b.sourceId || a.auction != b.auction) return false
        val pa = a.price ?: return false
        val pb = b.price ?: return false
        val aa = a.area ?: return false
        val ab = b.area ?: return false
        if (abs(pa - pb) > maxOf(pa, pb) * 0.015) return false
        if (abs(aa - ab) > maxOf(aa, ab) * 0.03 + 1) return false
        if (a.rooms != null && b.rooms != null && a.rooms != b.rooms) return false
        return true
    }

    /** Agrupa preservando a ordem; o primeiro anúncio de cada grupo fica como principal. */
    fun group(list: List<Listing>): List<ResultItem> {
        val used = BooleanArray(list.size)
        val out = ArrayList<ResultItem>()
        for (i in list.indices) {
            if (used[i]) continue
            val dups = ArrayList<Listing>()
            for (j in i + 1 until list.size) {
                if (!used[j] && same(list[i], list[j]) && dups.none { it.sourceId == list[j].sourceId }) {
                    used[j] = true
                    dups += list[j]
                }
            }
            out += ResultItem(list[i], dups)
        }
        return out
    }
}

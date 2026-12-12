package pt.imoradar

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Transaction
import androidx.room.Upsert

@Dao
interface ListingDao {
    @Query("SELECT * FROM listings WHERE url = :url") suspend fun get(url: String): Listing?
    @Query("SELECT * FROM listings WHERE url IN (:urls)") suspend fun getAll(urls: List<String>): List<Listing>
    @Upsert suspend fun upsert(l: Listing)
    @Query("SELECT * FROM listings WHERE favorite = 1 ORDER BY lastSeen DESC") suspend fun favorites(): List<Listing>
    @Query("SELECT url FROM listings WHERE favorite = 1") suspend fun favoriteUrls(): List<String>
    @Query("UPDATE listings SET favorite = :fav WHERE url = :url") suspend fun setFavorite(url: String, fav: Boolean)
    @Insert suspend fun addPrice(p: PricePoint)
    @Query("SELECT * FROM price_history WHERE url = :url ORDER BY ts") suspend fun history(url: String): List<PricePoint>
    @Query("DELETE FROM listings WHERE favorite = 0 AND lastSeen < :before") suspend fun purge(before: Long)
    @Query("UPDATE listings SET lat = :lat, lng = :lng WHERE url = :url") suspend fun setCoords(url: String, lat: Double, lng: Double)
}

@Dao
interface SearchDao {
    @Query("SELECT * FROM saved_searches ORDER BY id DESC") suspend fun all(): List<SavedSearch>
    @Query("SELECT * FROM saved_searches WHERE alert = 1") suspend fun withAlerts(): List<SavedSearch>
    @Query("SELECT * FROM saved_searches WHERE id = :id") suspend fun get(id: Long): SavedSearch?
    @Insert suspend fun insert(s: SavedSearch): Long
    @Upsert suspend fun update(s: SavedSearch)
    @Query("DELETE FROM saved_searches WHERE id = :id") suspend fun delete(id: Long)
    @Query("DELETE FROM search_hits WHERE searchId = :id") suspend fun deleteHits(id: Long)
    @Query("SELECT url FROM search_hits WHERE searchId = :id") suspend fun hits(id: Long): List<String>
    @Insert(onConflict = OnConflictStrategy.IGNORE) suspend fun addHits(h: List<SearchHit>)

    /** Anúncios novos de uma pesquisa guardada (mais recentes primeiro). */
    @Query("SELECT l.* FROM listings l JOIN search_hits h ON h.url = l.url WHERE h.searchId = :id AND h.ts > :since ORDER BY h.ts DESC")
    suspend fun newListings(id: Long, since: Long): List<Listing>

    @Query("SELECT COUNT(*) FROM listings l JOIN search_hits h ON h.url = l.url WHERE h.searchId = :id AND h.ts > :since")
    suspend fun newCount(id: Long, since: Long): Int

    @Query("UPDATE saved_searches SET seenUntil = :ts WHERE id = :id")
    suspend fun markSeen(id: Long, ts: Long)
}

@Dao
interface GeoDao {
    @Query("SELECT * FROM geocache WHERE `query` = :q") suspend fun get(q: String): GeoCache?
    @Upsert suspend fun put(g: GeoCache)
}

@Database(
    entities = [Listing::class, PricePoint::class, SavedSearch::class, SearchHit::class, GeoCache::class],
    version = 2,
    exportSchema = false
)
abstract class AppDb : RoomDatabase() {
    abstract fun listings(): ListingDao
    abstract fun searches(): SearchDao
    abstract fun geo(): GeoDao

    companion object {
        @Volatile private var inst: AppDb? = null

        /** v2: coluna seenUntil. Os resultados iniciais de cada pesquisa (1.º registo) não contam como novos. */
        val MIGRATION_1_2 = object : androidx.room.migration.Migration(1, 2) {
            override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE saved_searches ADD COLUMN seenUntil INTEGER NOT NULL DEFAULT 0")
                db.execSQL(
                    "UPDATE saved_searches SET seenUntil = COALESCE((SELECT MIN(ts) FROM search_hits h WHERE h.searchId = saved_searches.id), 0)"
                )
            }
        }
        fun get(ctx: Context): AppDb = inst ?: synchronized(this) {
            inst ?: Room.databaseBuilder(ctx.applicationContext, AppDb::class.java, "imoradar.db")
                .addMigrations(MIGRATION_1_2)
                .fallbackToDestructiveMigration()
                .build().also { inst = it }
        }
    }
}

/** Grava os anúncios encontrados, mantendo o histórico de preços e os favoritos. */
class Repo(ctx: Context) {
    val db = AppDb.get(ctx)
    private val dao = db.listings()

    suspend fun record(found: List<Listing>, now: Long = System.currentTimeMillis()): List<Listing> {
        if (found.isEmpty()) return found
        val existing = dao.getAll(found.map { it.url }).associateBy { it.url }
        return found.map { n ->
            val old = existing[n.url]
            val merged = if (old == null) {
                n.copy(firstSeen = now, lastSeen = now)
            } else {
                val changed = n.price != null && old.price != null && n.price != old.price
                n.copy(
                    firstSeen = old.firstSeen,
                    lastSeen = now,
                    previousPrice = if (changed) old.price else old.previousPrice,
                    favorite = old.favorite,
                    lat = n.lat ?: old.lat,
                    lng = n.lng ?: old.lng
                )
            }
            if (n.price != null && (old == null || old.price != n.price)) {
                if (old?.price != null && old.price != n.price && dao.history(n.url).isEmpty())
                    dao.addPrice(PricePoint(url = n.url, price = old.price, ts = old.firstSeen))
                dao.addPrice(PricePoint(url = n.url, price = n.price, ts = now))
            }
            dao.upsert(merged)
            merged
        }
    }

    suspend fun toggleFavorite(l: Listing): Boolean {
        val cur = dao.get(l.url)
        val fav = !(cur?.favorite ?: false)
        if (cur == null) dao.upsert(l.copy(favorite = fav, firstSeen = System.currentTimeMillis(), lastSeen = System.currentTimeMillis()))
        else dao.setFavorite(l.url, fav)
        return fav
    }

    suspend fun favorites() = dao.favorites()
    suspend fun favoriteUrls() = dao.favoriteUrls().toHashSet()
    suspend fun history(url: String) = dao.history(url)

    /** Remove anúncios não favoritos que não são vistos há 90 dias. */
    suspend fun purgeOld() = dao.purge(System.currentTimeMillis() - 90L * 24 * 3600 * 1000)
}

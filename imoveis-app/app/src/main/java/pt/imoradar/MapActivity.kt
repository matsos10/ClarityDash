package pt.imoradar

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.View
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.overlay.Marker
import pt.imoradar.databinding.ActivityMapBinding

/** Mapa (OpenStreetMap) com os resultados. Posições aproximadas aparecem semitransparentes. */
class MapActivity : AppCompatActivity() {

    private lateinit var b: ActivityMapBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityMapBinding.inflate(layoutInflater)
        setContentView(b.root)
        setSupportActionBar(b.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        b.toolbar.setNavigationOnClickListener { finish() }
        supportActionBar?.title = "Mapa"

        b.map.setTileSource(TileSourceFactory.MAPNIK)
        b.map.setMultiTouchControls(true)
        b.map.controller.setZoom(7.0)
        b.map.controller.setCenter(GeoPoint(39.6, -8.0))

        val items = Holder.forMap
        val repo = AppDb.get(this).listings()
        val geo = Geocoder(this)
        lifecycleScope.launch {
            val points = ArrayList<GeoPoint>()
            val missing = items.filter { it.lat == null || it.lng == null }
            items.filter { it.lat != null && it.lng != null }.forEach { l ->
                points += addMarker(l, GeoPoint(l.lat!!, l.lng!!), exact = true)
            }
            fit(points)
            // Localização aproximada pela morada/freguesia (limite de 40 consultas por abertura)
            val toFind = missing.filter { !it.location.isNullOrBlank() }.take(40)
            b.info.visibility = if (toFind.isEmpty()) View.GONE else View.VISIBLE
            toFind.forEachIndexed { i, l ->
                b.info.text = "A localizar ${i + 1}/${toFind.size} pela morada…"
                val p = geo.locate(l.location!! + ", Portugal") ?: return@forEachIndexed
                repo.setCoords(l.url, p.first, p.second)
                points += addMarker(l, GeoPoint(p.first, p.second), exact = false)
                if (i % 5 == 4) fit(points)
            }
            fit(points)
            val sem = items.size - points.size
            b.info.visibility = View.VISIBLE
            b.info.text = "${points.size} no mapa" + if (sem > 0) " · $sem sem localização" else ""
        }
    }

    private fun addMarker(l: Listing, p: GeoPoint, exact: Boolean): GeoPoint {
        val m = Marker(b.map)
        m.position = p
        m.setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
        m.title = (l.price?.let { Fmt.money(it) } ?: l.priceText) + " — " + l.title
        m.snippet = listOfNotNull(
            Sources.byId(l.sourceId)?.name, l.location, if (exact) null else "posição aproximada"
        ).joinToString(" · ")
        m.icon = ContextCompat.getDrawable(this, if (l.auction) R.drawable.ic_pin_auction else R.drawable.ic_pin)
        if (!exact) m.alpha = 0.55f
        m.setOnMarkerClickListener { mk, _ ->
            if (mk.isInfoWindowShown) startActivity(WebActivity.intent(this, l.url, l.title)) else mk.showInfoWindow()
            true
        }
        b.map.overlays.add(m)
        b.map.invalidate()
        return p
    }

    private fun fit(points: List<GeoPoint>) {
        if (points.isEmpty()) return
        if (points.size == 1) {
            b.map.controller.setZoom(14.0); b.map.controller.setCenter(points[0]); return
        }
        b.map.post {
            runCatching { b.map.zoomToBoundingBox(BoundingBox.fromGeoPoints(points).increaseByScale(1.2f), false) }
        }
    }

    override fun onResume() { super.onResume(); b.map.onResume() }
    override fun onPause() { b.map.onPause(); super.onPause() }

    companion object {
        fun intent(ctx: Context, items: List<Listing>): Intent {
            Holder.forMap = items
            return Intent(ctx, MapActivity::class.java)
        }
    }
}

/** Passagem de listas grandes entre ecrãs (evita o limite de tamanho dos Intents). */
object Holder {
    var forMap: List<Listing> = emptyList()
}

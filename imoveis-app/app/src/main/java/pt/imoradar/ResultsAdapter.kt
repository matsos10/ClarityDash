package pt.imoradar

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import coil.load
import pt.imoradar.databinding.ItemResultBinding

class ResultsAdapter(
    private val isFav: (String) -> Boolean,
    private val onClick: (Listing) -> Unit,
    private val onFav: (Listing) -> Unit,
    private val onLong: (Listing) -> Unit,
    private val onAlso: (ResultItem) -> Unit
) : ListAdapter<ResultItem, ResultsAdapter.VH>(DIFF) {

    class VH(val b: ItemResultBinding) : RecyclerView.ViewHolder(b.root)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
        VH(ItemResultBinding.inflate(LayoutInflater.from(parent.context), parent, false))

    override fun onBindViewHolder(h: VH, pos: Int) {
        val item = getItem(pos)
        val l = item.listing
        val b = h.b
        b.title.text = l.title.ifBlank { "(sem título)" }
        b.price.text = l.price?.let { Fmt.money(it) } ?: l.priceText.lineSequence().firstOrNull()?.ifBlank { null } ?: "Preço n/d"

        // Variação de preço
        val drop = l.priceDrop
        val rise = l.priceRise
        b.change.visibility = if (drop != null || rise != null) View.VISIBLE else View.GONE
        if (drop != null) {
            val pct = drop / l.previousPrice!! * 100
            b.change.text = "↓ ${Fmt.money(drop)} (−${"%.1f".format(pct)}%)"
            b.change.setTextColor(b.root.context.getColor(R.color.drop))
        } else if (rise != null) {
            b.change.text = "↑ ${Fmt.money(rise)}"
            b.change.setTextColor(b.root.context.getColor(R.color.auction))
        }

        val meta = listOfNotNull(
            l.rooms?.let { "T$it" },
            l.area?.let { "${Fmt.num(it)} m²" },
            l.pricePerM2?.let { "${Fmt.money(it)}/m²" }
        )
        b.meta.text = meta.joinToString(" · ")
        b.meta.visibility = if (meta.isEmpty()) View.GONE else View.VISIBLE

        // Dados de leilão
        val auctionInfo = if (!l.auction) emptyList() else listOfNotNull(
            l.baseValue?.let { "Base ${Fmt.money(it)}" },
            l.minValue?.let { "Mín. ${Fmt.money(it)}" },
            l.currentBid?.let { "Lance ${Fmt.money(it)}" },
            l.endDate?.let { "Termina ${Fmt.date(it)} (${Fmt.remaining(it)})" }
        )
        b.auction.text = auctionInfo.joinToString(" · ")
        b.auction.visibility = if (auctionInfo.isEmpty()) View.GONE else View.VISIBLE

        b.location.text = l.location ?: ""
        b.location.visibility = if (l.location.isNullOrBlank()) View.GONE else View.VISIBLE
        b.snippet.text = l.snippet
        b.source.text = (Sources.byId(l.sourceId)?.name ?: l.sourceId) + if (l.auction) " · LEILÃO" else ""
        b.source.setBackgroundResource(if (l.auction) R.drawable.badge_auction else R.drawable.badge)

        b.also.visibility = if (item.alsoIn.isEmpty()) View.GONE else View.VISIBLE
        b.also.text = "Também em: " + item.alsoIn.joinToString(", ") { Sources.byId(it.sourceId)?.name ?: it.sourceId }
        b.also.setOnClickListener { onAlso(item) }

        if (l.image != null) {
            b.image.load(l.image) {
                crossfade(true)
                placeholder(R.drawable.ic_house)
                error(R.drawable.ic_house)
            }
        } else b.image.setImageResource(R.drawable.ic_house)
        b.fav.setImageResource(if (isFav(l.url)) R.drawable.ic_star else R.drawable.ic_star_border)
        b.fav.setOnClickListener { onFav(l) }
        b.root.setOnClickListener { onClick(l) }
        b.root.setOnLongClickListener { onLong(l); true }
    }

    companion object {
        val DIFF = object : DiffUtil.ItemCallback<ResultItem>() {
            override fun areItemsTheSame(a: ResultItem, b: ResultItem) = a.listing.url == b.listing.url
            override fun areContentsTheSame(a: ResultItem, b: ResultItem) = a == b
        }
    }
}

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
    private val isFav: (Listing) -> Boolean,
    private val onClick: (Listing) -> Unit,
    private val onFav: (Listing) -> Unit,
    private val onLong: (Listing) -> Unit
) : ListAdapter<Listing, ResultsAdapter.VH>(DIFF) {

    class VH(val b: ItemResultBinding) : RecyclerView.ViewHolder(b.root)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
        VH(ItemResultBinding.inflate(LayoutInflater.from(parent.context), parent, false))

    override fun onBindViewHolder(h: VH, pos: Int) {
        val l = getItem(pos)
        val b = h.b
        b.title.text = l.title.ifBlank { "(sem título)" }
        b.price.text = l.price?.let { Fmt.money(it) } ?: l.priceText.ifBlank { "Preço n/d" }
        val meta = listOfNotNull(
            l.rooms?.let { "T$it" },
            l.area?.let { "${Fmt.num(it)} m²" },
            l.pricePerM2?.let { "${Fmt.money(it)}/m²" }
        )
        b.meta.text = meta.joinToString(" · ")
        b.meta.visibility = if (meta.isEmpty()) View.GONE else View.VISIBLE
        b.snippet.text = l.snippet
        b.source.text = (Sources.byId(l.sourceId)?.name ?: l.sourceId) + if (l.auction) " · LEILÃO" else ""
        b.source.setBackgroundResource(if (l.auction) R.drawable.badge_auction else R.drawable.badge)
        if (l.image != null) {
            b.image.load(l.image) {
                crossfade(true)
                placeholder(R.drawable.ic_house)
                error(R.drawable.ic_house)
            }
        } else b.image.setImageResource(R.drawable.ic_house)
        b.fav.setImageResource(if (isFav(l)) R.drawable.ic_star else R.drawable.ic_star_border)
        b.fav.setOnClickListener { onFav(l); notifyItemChanged(h.bindingAdapterPosition) }
        b.root.setOnClickListener { onClick(l) }
        b.root.setOnLongClickListener { onLong(l); true }
    }

    companion object {
        val DIFF = object : DiffUtil.ItemCallback<Listing>() {
            override fun areItemsTheSame(a: Listing, b: Listing) = a.url == b.url
            override fun areContentsTheSame(a: Listing, b: Listing) = a == b
        }
    }
}

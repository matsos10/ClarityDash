package pt.imoradar

import android.Manifest
import android.os.Build
import android.os.Bundle
import android.view.LayoutInflater
import android.view.ViewGroup
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.launch
import pt.imoradar.databinding.ActivitySavedBinding
import pt.imoradar.databinding.ItemSavedBinding

class SavedSearchesActivity : AppCompatActivity() {

    private lateinit var b: ActivitySavedBinding
    private val db by lazy { AppDb.get(this) }
    private var items: List<SavedSearch> = emptyList()
    private var newCounts: Map<Long, Int> = emptyMap()
    private var exportFor: SavedSearch? = null

    private val exportCsv = registerForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        val s = exportFor ?: return@registerForActivityResult
        if (uri != null) lifecycleScope.launch {
            val list = db.searches().newListings(s.id, s.seenUntil)
            try {
                contentResolver.openOutputStream(uri)?.use { it.write(CsvExport.build(list).toByteArray(Charsets.UTF_8)) }
                Toast.makeText(this@SavedSearchesActivity, "${list.size} anúncio(s) novo(s) exportado(s)", Toast.LENGTH_LONG).show()
                MaterialAlertDialogBuilder(this@SavedSearchesActivity)
                    .setMessage("Marcar estes anúncios como vistos?")
                    .setPositiveButton("Sim") { _, _ ->
                        lifecycleScope.launch { db.searches().markSeen(s.id, System.currentTimeMillis()); load() }
                    }
                    .setNegativeButton("Não", null)
                    .show()
            } catch (e: Exception) {
                Toast.makeText(this@SavedSearchesActivity, "Erro ao gravar: ${e.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    private val askNotif = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivitySavedBinding.inflate(layoutInflater)
        setContentView(b.root)
        setSupportActionBar(b.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        b.toolbar.setNavigationOnClickListener { finish() }
        b.list.layoutManager = LinearLayoutManager(this)
        b.list.adapter = adapter
    }

    override fun onResume() {
        super.onResume()
        load()
    }

    private fun load(): kotlinx.coroutines.Job = lifecycleScope.launch {
        items = db.searches().all()
        newCounts = items.associate { it.id to db.searches().newCount(it.id, it.seenUntil) }
        adapter.notifyDataSetChanged()
        b.empty.visibility = if (items.isEmpty()) android.view.View.VISIBLE else android.view.View.GONE
        if (items.any { it.alert }) AlertWorker.schedule(this@SavedSearchesActivity) else AlertWorker.cancel(this@SavedSearchesActivity)
    }

    private val adapter = object : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        override fun getItemCount() = items.size
        override fun onCreateViewHolder(p: ViewGroup, t: Int) =
            object : RecyclerView.ViewHolder(ItemSavedBinding.inflate(LayoutInflater.from(p.context), p, false).root) {}

        override fun onBindViewHolder(h: RecyclerView.ViewHolder, pos: Int) {
            val s = items[pos]
            val v = ItemSavedBinding.bind(h.itemView)
            v.name.text = s.name
            v.desc.text = s.criteria?.resumo() ?: ""
            v.last.text = if (s.lastRun == 0L) "Ainda não verificada em segundo plano"
            else "Última verificação: ${Fmt.date(s.lastRun)} · ${s.lastNew} novo(s)"
            val n = newCounts[s.id] ?: 0
            v.news.text = if (n > 0) "Ver novos ($n)" else "Sem novos"
            v.news.isEnabled = n > 0
            v.csv.isEnabled = n > 0
            v.news.setOnClickListener { startActivity(ResultsActivity.newsIntent(this@SavedSearchesActivity, s.id)) }
            v.csv.setOnClickListener {
                exportFor = s
                val day = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(java.util.Date())
                exportCsv.launch("imoradar-novos-${Text.slug(s.name)}-$day.csv")
            }
            v.alert.setOnCheckedChangeListener(null)
            v.alert.isChecked = s.alert
            v.alert.setOnCheckedChangeListener { _, on ->
                if (on && Build.VERSION.SDK_INT >= 33 && !AlertWorker.canNotify(this@SavedSearchesActivity))
                    askNotif.launch(Manifest.permission.POST_NOTIFICATIONS)
                lifecycleScope.launch { db.searches().update(s.copy(alert = on)); load() }
            }
            v.root.setOnClickListener {
                startActivity(ResultsActivity.savedIntent(this@SavedSearchesActivity, s.id))
            }
            v.delete.setOnClickListener {
                MaterialAlertDialogBuilder(this@SavedSearchesActivity)
                    .setTitle("Apagar \"${s.name}\"?")
                    .setPositiveButton("Apagar") { _, _ ->
                        lifecycleScope.launch { db.searches().delete(s.id); db.searches().deleteHits(s.id); load() }
                    }
                    .setNegativeButton("Cancelar", null)
                    .show()
            }
        }
    }
}

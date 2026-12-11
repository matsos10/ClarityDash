package pt.imoradar

import android.Manifest
import android.os.Build
import android.os.Bundle
import android.view.LayoutInflater
import android.view.ViewGroup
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

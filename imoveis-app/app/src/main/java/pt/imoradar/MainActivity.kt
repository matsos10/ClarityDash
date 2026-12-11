package pt.imoradar

import android.content.Intent
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import com.google.android.material.chip.Chip
import com.google.android.material.chip.ChipGroup
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import pt.imoradar.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    private lateinit var b: ActivityMainBinding
    private lateinit var store: Prefs

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityMainBinding.inflate(layoutInflater)
        setContentView(b.root)
        setSupportActionBar(b.toolbar)
        store = Prefs(this)
        lifecycleScope.launch { if (AppDb.get(this@MainActivity).searches().withAlerts().isNotEmpty()) AlertWorker.schedule(this@MainActivity) }

        b.tipo.setSimpleItems(Tipo.entries.map { it.label }.toTypedArray())
        b.distrito.setSimpleItems(Data.DISTRITOS.keys.toTypedArray())
        b.quartos.setSimpleItems(Data.QUARTOS.toTypedArray())
        b.distrito.setOnItemClickListener { _, _, _, _ -> fillConcelhos(reset = true) }

        Sources.ALL.forEach { s ->
            val group = if (s.auction) b.chipsLeiloes else b.chipsImob
            group.addView(Chip(this).apply {
                id = android.view.View.generateViewId()
                tag = s.id
                text = if (s.linkOnly) "${s.name} ↗" else s.name
                isCheckable = true
                isChecked = s.defaultOn
            })
        }
        b.allImob.setOnClickListener { toggleAll(b.chipsImob) }
        b.allLeiloes.setOnClickListener { toggleAll(b.chipsLeiloes) }

        restore(store.lastCriteria ?: SearchCriteria())
        b.btnSearch.setOnClickListener { search() }
    }

    private fun toggleAll(g: ChipGroup) {
        val chips = (0 until g.childCount).map { g.getChildAt(it) as Chip }
        val target = chips.any { !it.isChecked }
        chips.forEach { it.isChecked = target }
    }

    private fun fillConcelhos(reset: Boolean) {
        val list = listOf(Data.TODOS) + (Data.DISTRITOS[b.distrito.text.toString()] ?: emptyList())
        b.concelho.setSimpleItems(list.toTypedArray())
        if (reset) b.concelho.setText(Data.TODOS, false)
    }

    private fun restore(c: SearchCriteria) {
        b.opGroup.check(if (c.operacao == Operacao.COMPRAR) R.id.opComprar else R.id.opArrendar)
        b.tipo.setText(c.tipo.label, false)
        b.distrito.setText(c.distrito, false)
        fillConcelhos(reset = false)
        b.concelho.setText(c.concelho.ifBlank { Data.TODOS }, false)
        b.precoMin.setText(c.precoMin?.toString() ?: "")
        b.precoMax.setText(c.precoMax?.toString() ?: "")
        b.areaMin.setText(c.areaMin?.toString() ?: "")
        b.quartos.setText(Data.QUARTOS[(c.quartosMin ?: -1) + 1], false)
        b.palavras.setText(c.palavras)
        listOf(b.chipsImob, b.chipsLeiloes).forEach { g ->
            for (i in 0 until g.childCount) (g.getChildAt(i) as Chip).let { it.isChecked = it.tag in c.fontes }
        }
    }

    private fun collect(): SearchCriteria? {
        val distrito = b.distrito.text.toString()
        if (distrito !in Data.DISTRITOS) {
            b.distritoLayout.error = "Escolha um distrito"
            return null
        }
        b.distritoLayout.error = null
        val concelho = b.concelho.text.toString().let { if (it == Data.TODOS) "" else it.trim() }
        val pMin = b.precoMin.text.toString().filter { it.isDigit() }.toLongOrNull()
        val pMax = b.precoMax.text.toString().filter { it.isDigit() }.toLongOrNull()
        if (pMin != null && pMax != null && pMin > pMax) {
            b.precoMaxLayout.error = "Máximo inferior ao mínimo"
            return null
        }
        b.precoMaxLayout.error = null
        val fontes = listOf(b.chipsImob, b.chipsLeiloes).flatMap { g ->
            (0 until g.childCount).map { g.getChildAt(it) as Chip }.filter { it.isChecked }.map { it.tag as String }
        }.toSet()
        if (fontes.isEmpty()) {
            Toast.makeText(this, "Selecione pelo menos um site", Toast.LENGTH_SHORT).show()
            return null
        }
        val qIdx = Data.QUARTOS.indexOf(b.quartos.text.toString())
        return SearchCriteria(
            operacao = if (b.opGroup.checkedButtonId == R.id.opArrendar) Operacao.ARRENDAR else Operacao.COMPRAR,
            tipo = Tipo.fromLabel(b.tipo.text.toString()),
            distrito = distrito,
            concelho = concelho,
            precoMin = pMin,
            precoMax = pMax,
            areaMin = b.areaMin.text.toString().filter { it.isDigit() }.toIntOrNull(),
            quartosMin = if (qIdx > 0) qIdx - 1 else null,
            palavras = b.palavras.text.toString().trim(),
            fontes = fontes
        )
    }

    private fun search() {
        val c = collect() ?: return
        store.lastCriteria = c
        startActivity(ResultsActivity.searchIntent(this, c))
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.main, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean = when (item.itemId) {
        R.id.menu_favorites -> { startActivity(ResultsActivity.favoritesIntent(this)); true }
        R.id.menu_saved -> { startActivity(Intent(this, SavedSearchesActivity::class.java)); true }
        R.id.menu_settings -> { startActivity(Intent(this, SettingsActivity::class.java)); true }
        R.id.menu_about -> {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.app_name)
                .setMessage(getString(R.string.about))
                .setPositiveButton("OK", null)
                .show()
            true
        }
        else -> super.onOptionsItemSelected(item)
    }
}

package pt.imoradar

import android.os.Bundle
import android.text.InputType
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import pt.imoradar.databinding.ActivitySettingsBinding

class SettingsActivity : AppCompatActivity() {

    private lateinit var b: ActivitySettingsBinding
    private lateinit var prefs: Prefs

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivitySettingsBinding.inflate(layoutInflater)
        setContentView(b.root)
        setSupportActionBar(b.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        b.toolbar.setNavigationOnClickListener { finish() }
        prefs = Prefs(this)

        b.pages.value = prefs.pages.toFloat()
        b.pagesLabel.text = "Páginas por site: ${prefs.pages}"
        b.pages.addOnChangeListener { _, v, _ -> prefs.pages = v.toInt(); b.pagesLabel.text = "Páginas por site: ${v.toInt()}" }

        b.parallel.value = prefs.parallel.toFloat()
        b.parallelLabel.text = "Páginas em simultâneo: ${prefs.parallel}"
        b.parallel.addOnChangeListener { _, v, _ -> prefs.parallel = v.toInt(); b.parallelLabel.text = "Páginas em simultâneo: ${v.toInt()}" }

        val hours = listOf(3, 6, 12, 24)
        val labels = hours.map { if (it == 24) "Uma vez por dia" else "De $it em $it horas" }
        b.alertHours.setSimpleItems(labels.toTypedArray())
        b.alertHours.setText(labels[hours.indexOf(prefs.alertHours).coerceAtLeast(0)], false)
        b.alertHours.setOnItemClickListener { _, _, pos, _ ->
            prefs.alertHours = hours[pos]
            AlertWorker.schedule(this)
        }

        renderSources()
    }

    private fun renderSources() {
        b.sources.removeAllViews()
        Sources.ALL.filter { !it.linkOnly && it.mode != Mode.ELEILOES }.forEach { s ->
            val row = layoutInflater.inflate(android.R.layout.simple_list_item_2, b.sources, false)
            row.findViewById<TextView>(android.R.id.text1).text = s.name
            val tpl = prefs.template(s.id)
            row.findViewById<TextView>(android.R.id.text2).text =
                if (tpl.isBlank()) "URL predefinido (toque para personalizar)" else "Personalizado: $tpl"
            row.setOnClickListener { editTemplate(s) }
            b.sources.addView(row)
        }
    }

    private fun editTemplate(s: Source) {
        val input = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            setText(prefs.template(s.id).ifBlank { s.defaultTemplate })
            textSize = 13f
        }
        val help = TextView(this).apply {
            text = "Marcadores: {op} {tipo} {local} {distrito} {concelho} {local_texto} {pmin} {pmax} {amin} {quartos} {pagina}\n" +
                "Deixe vazio e grave para voltar ao URL predefinido da app."
            textSize = 12f
        }
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 16, 48, 0)
            addView(help)
            addView(input)
        }
        MaterialAlertDialogBuilder(this)
            .setTitle("URL de pesquisa — ${s.name}")
            .setView(box)
            .setPositiveButton("Gravar") { _, _ ->
                val v = input.text.toString().trim()
                prefs.setTemplate(s.id, if (v == s.defaultTemplate) "" else v)
                renderSources()
            }
            .setNeutralButton("Predefinido") { _, _ -> prefs.setTemplate(s.id, ""); renderSources() }
            .setNegativeButton("Cancelar", null)
            .show()
    }
}

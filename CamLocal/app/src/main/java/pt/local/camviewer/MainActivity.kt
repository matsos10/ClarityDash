package pt.local.camviewer

import android.content.Intent
import android.os.Bundle
import android.view.LayoutInflater
import android.widget.ArrayAdapter
import android.widget.AutoCompleteTextView
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {
    private lateinit var store: SecureStore
    private lateinit var status: TextView
    private lateinit var adapter: ArrayAdapter<Camera>
    private var cams = mutableListOf<Camera>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        store = SecureStore(this)
        status = findViewById(R.id.txtStatus)
        cams = store.load().toMutableList()

        adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, cams)
        val list = findViewById<ListView>(R.id.list)
        list.adapter = adapter
        list.setOnItemClickListener { _, _, pos, _ ->
            startActivity(Intent(this, PlayerActivity::class.java).putExtra(PlayerActivity.EXTRA_ID, cams[pos].id))
        }
        list.setOnItemLongClickListener { _, _, pos, _ ->
            AlertDialog.Builder(this)
                .setTitle(cams[pos].name)
                .setItems(arrayOf("Editar", "Apagar")) { _, which ->
                    if (which == 0) editDialog(cams[pos]) else { cams.removeAt(pos); persist() }
                }.show()
            true
        }
        findViewById<Button>(R.id.btnAdd).setOnClickListener { editDialog(null) }
        findViewById<Button>(R.id.btnScan).setOnClickListener { scan() }
        findViewById<Button>(R.id.btnDiag).setOnClickListener { diagnose() }
        btnAp = findViewById(R.id.btnAp)
        btnAp.setOnClickListener { if (CameraWifi.network != null) disconnectAp() else apDialog() }
        updateApButton()
    }

    private lateinit var btnAp: Button

    private fun diagnose() {
        status.text = "Diagnóstico em curso (~1 min)…"
        lifecycleScope.launch {
            val report = Diagnostics.run(this@MainActivity) { m -> runOnUiThread { status.text = m } }
            status.text = "Diagnóstico concluído."
            val tv = TextView(this@MainActivity).apply {
                text = report; setTextIsSelectable(true); setPadding(40, 30, 40, 10); textSize = 13f
            }
            AlertDialog.Builder(this@MainActivity)
                .setTitle("Diagnóstico")
                .setView(android.widget.ScrollView(this@MainActivity).apply { addView(tv) })
                .setPositiveButton("Copiar") { _, _ ->
                    val cb = getSystemService(android.content.ClipboardManager::class.java)
                    cb.setPrimaryClip(android.content.ClipData.newPlainText("diag", report))
                }
                .setNegativeButton("Fechar", null)
                .show()
        }
    }

    private fun updateApButton() {
        btnAp.text = if (CameraWifi.network != null) "Desligar da rede da câmara" else "Ligar à rede Wi-Fi da câmara"
    }

    private fun disconnectAp() {
        CameraWifi.disconnect(this)
        updateApButton()
        status.text = "Desligado da rede da câmara."
    }

    private fun apDialog() {
        if (!CameraWifi.supported) {
            Toast.makeText(this, "Requer Android 10 ou superior.", Toast.LENGTH_LONG).show()
            return
        }
        val (savedSsid, savedPass) = store.loadAp()
        val v = LayoutInflater.from(this).inflate(R.layout.dialog_ap, null)
        val ssid = v.findViewById<EditText>(R.id.edSsid).apply { setText(savedSsid) }
        val pass = v.findViewById<EditText>(R.id.edApPass).apply { setText(savedPass) }
        AlertDialog.Builder(this)
            .setTitle("Rede Wi-Fi da câmara")
            .setView(v)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Ligar") { _, _ ->
                val s = ssid.text.toString().trim()
                val p = pass.text.toString()
                store.saveAp(s, p)
                status.text = "A ligar à rede da câmara… (aceita o pedido do Android)"
                CameraWifi.connect(this, s, p) { ok, msg ->
                    runOnUiThread {
                        status.text = msg
                        updateApButton()
                        if (ok) scan()
                    }
                }
            }.show()
    }

    private fun persist() {
        store.save(cams)
        adapter.notifyDataSetChanged()
    }

    private fun scan() {
        val ip = LanScanner.localIpv4(this)
        if (ip == null) {
            Toast.makeText(this, "Liga o telemóvel ao Wi-Fi onde está a câmara.", Toast.LENGTH_LONG).show()
            return
        }
        status.text = "A procurar câmaras RTSP em $ip/24…"
        lifecycleScope.launch {
            val found = LanScanner.scan(ip) { p -> runOnUiThread { status.text = "A procurar… $p%" } }
            if (found.isEmpty()) {
                status.text = "Nenhum servidor RTSP encontrado. A câmara pode não ter RTSP ativo (ver README)."
                return@launch
            }
            status.text = "${found.size} encontrada(s)."
            val labels = found.map { "${it.host}:${it.port}  ${it.banner}" }.toTypedArray()
            AlertDialog.Builder(this@MainActivity)
                .setTitle("Câmaras encontradas")
                .setItems(labels) { _, i ->
                    editDialog(null, prefillHost = found[i].host, prefillPort = found[i].port)
                }.show()
        }
    }

    private fun editDialog(existing: Camera?, prefillHost: String? = null, prefillPort: Int? = null) {
        val v = LayoutInflater.from(this).inflate(R.layout.dialog_camera, null)
        val name = v.findViewById<EditText>(R.id.edName)
        val host = v.findViewById<EditText>(R.id.edHost)
        val port = v.findViewById<EditText>(R.id.edPort)
        val user = v.findViewById<EditText>(R.id.edUser)
        val pass = v.findViewById<EditText>(R.id.edPass)
        val path = v.findViewById<AutoCompleteTextView>(R.id.edPath)
        val tcp = v.findViewById<CheckBox>(R.id.chkTcp)
        path.setAdapter(ArrayAdapter(this, android.R.layout.simple_dropdown_item_1line, Camera.COMMON_PATHS))
        path.setOnFocusChangeListener { _, f -> if (f) path.showDropDown() }

        existing?.let {
            name.setText(it.name); host.setText(it.host); port.setText(it.port.toString())
            user.setText(it.user); pass.setText(it.pass); path.setText(it.path); tcp.isChecked = it.tcp
        }
        prefillHost?.let { host.setText(it); user.setText("admin") }
        prefillPort?.let { port.setText(it.toString()) }

        AlertDialog.Builder(this)
            .setTitle(if (existing == null) "Nova câmara" else "Editar câmara")
            .setView(v)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Guardar") { _, _ ->
                val h = host.text.toString().trim()
                if (!LanGuard.isPrivateLan(h)) {
                    Toast.makeText(this, "Só são aceites IPs da rede local (192.168.x.x, 10.x.x.x, 172.16-31.x.x).", Toast.LENGTH_LONG).show()
                    return@setPositiveButton
                }
                val cam = Camera(
                    id = existing?.id ?: java.util.UUID.randomUUID().toString(),
                    name = name.text.toString().ifBlank { h },
                    host = h,
                    port = port.text.toString().toIntOrNull() ?: 554,
                    user = user.text.toString(),
                    pass = pass.text.toString(),
                    path = path.text.toString().ifBlank { "/" },
                    tcp = tcp.isChecked,
                )
                val idx = cams.indexOfFirst { it.id == cam.id }
                if (idx >= 0) cams[idx] = cam else cams.add(cam)
                persist()
            }.show()
    }
}

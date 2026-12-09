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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : AppCompatActivity() {
    private lateinit var store: SecureStore
    private lateinit var status: TextView
    private lateinit var adapter: ArrayAdapter<Camera>
    private var cams = mutableListOf<Camera>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        store = SecureStore(this)
        title = "CamLocal v" + packageManager.getPackageInfo(packageName, 0).versionName
        status = findViewById(R.id.txtStatus)
        cams = store.load().toMutableList()

        adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, cams)
        val list = findViewById<ListView>(R.id.list)
        list.adapter = adapter
        list.setOnItemClickListener { _, _, pos, _ ->
            val cls = if (cams[pos].isYsx) YsxPlayerActivity::class.java else PlayerActivity::class.java
            startActivity(Intent(this, cls).putExtra(PlayerActivity.EXTRA_ID, cams[pos].id))
        }
        list.setOnItemLongClickListener { _, _, pos, _ ->
            val c = cams[pos]
            val opts = if (c.isYsx) arrayOf("Editar", "Apagar", "Ligar a câmara ao Wi-Fi de casa") else arrayOf("Editar", "Apagar")
            AlertDialog.Builder(this)
                .setTitle(c.name)
                .setItems(opts) { _, which ->
                    when (which) {
                        0 -> editDialog(c)
                        1 -> { cams.removeAt(pos); persist() }
                        2 -> homeWifiDialog(c)
                    }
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
        if (CameraWifi.network == null && CameraWifi.useExisting(this)) updateApButton()
        val (ip, gw) = NetInfo.current(this)
        if (ip == null) {
            Toast.makeText(this, "Liga o telemóvel ao Wi-Fi onde está a câmara.", Toast.LENGTH_LONG).show()
            return
        }
        status.text = "A procurar câmaras YsxLite…"
        lifecycleScope.launch {
            val ysx = withContext(Dispatchers.IO) { PpppDiscovery.discover(PpppDiscovery.targets(ip, gw), 5000) }
            status.text = "A procurar câmaras RTSP em $ip/24…"
            var scanning = true
            val rtsp = LanScanner.scan(ip) { p -> runOnUiThread { if (scanning) status.text = "A procurar RTSP… $p%" } }
            scanning = false
            if (ysx.isEmpty() && rtsp.isEmpty()) {
                status.text = "Procura terminada: nenhuma câmara encontrada em $ip/24."
                return@launch
            }
            status.text = "${ysx.size + rtsp.size} encontrada(s)."
            val labels = ysx.map { "YsxLite ${it.device.id}  (${it.addr.address.hostAddress})" } +
                rtsp.map { "RTSP ${it.host}:${it.port}  ${it.banner}" }
            AlertDialog.Builder(this@MainActivity)
                .setTitle("Câmaras encontradas")
                .setItems(labels.toTypedArray()) { _, i ->
                    if (i < ysx.size) {
                        val f = ysx[i]
                        val known = cams.indexOfFirst { it.isYsx && it.devId == f.device.id }
                        val cam = Camera(
                            id = if (known >= 0) cams[known].id else java.util.UUID.randomUUID().toString(),
                            name = if (known >= 0) cams[known].name else "Câmara A9",
                            host = f.addr.address.hostAddress ?: "", port = Pppp.PORT,
                            user = if (known >= 0) cams[known].user else "admin",
                            pass = if (known >= 0) cams[known].pass else "admin",
                            path = "", kind = Camera.KIND_YSX, devId = f.device.id,
                        )
                        if (known >= 0) cams[known] = cam else cams.add(cam)
                        persist()
                        status.text = "Câmara ${f.device.id} guardada. Toque para ver."
                    } else {
                        val r = rtsp[i - ysx.size]
                        editDialog(null, prefillHost = r.host, prefillPort = r.port)
                    }
                }.show()
        }
    }

    /** Põe a câmara a entrar no Wi-Fi de casa, para o telemóvel ficar sempre com internet. */
    private fun homeWifiDialog(cam: Camera) {
        val v = LayoutInflater.from(this).inflate(R.layout.dialog_ap, null)
        (v as android.view.ViewGroup).getChildAt(0).let { (it as TextView).text =
            "Nome e palavra-passe do Wi-Fi de casa (2,4 GHz). Tens de estar ligado à rede da câmara." }
        val ssid = v.findViewById<EditText>(R.id.edSsid).apply { hint = "Nome do Wi-Fi de casa" }
        val pass = v.findViewById<EditText>(R.id.edApPass).apply { hint = "Palavra-passe do Wi-Fi de casa" }
        AlertDialog.Builder(this)
            .setTitle("Ligar câmara ao Wi-Fi de casa")
            .setView(v)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Configurar") { _, _ ->
                configureHomeWifi(cam, ssid.text.toString().trim(), pass.text.toString())
            }.show()
    }

    private fun configureHomeWifi(cam: Camera, ssid: String, password: String) {
        if (ssid.isEmpty()) return
        val (ip, gw) = NetInfo.current(this)
        val ui = { m: String -> runOnUiThread { status.text = m } }
        ui("A procurar a câmara…")
        Thread {
            val f = PpppDiscovery.discover(PpppDiscovery.targets(ip, gw, cam.host), 6000, stopAtFirst = cam.devId)
                .firstOrNull { it.device.id == cam.devId }
            if (f == null) { ui("Câmara não encontrada. Liga-te primeiro à rede da câmara."); return@Thread }
            var done = false
            lateinit var client: PpppClient
            val finish = { channel: Int ->
                if (!done) {
                    done = true
                    client.setWifi(ssid, password, channel)
                    ui("Wi-Fi enviado à câmara (canal $channel). Ela vai reiniciar e entrar em \"$ssid\". " +
                        "Liga o telemóvel ao Wi-Fi de casa e carrega em \"Procurar na rede\".")
                    Thread.sleep(3000)
                    client.stop()
                }
            }
            client = PpppClient(f, cam.user.ifEmpty { "admin" }, cam.pass.ifEmpty { "admin" }, object : PpppClient.Listener {
                override fun onStatus(msg: String) = ui(msg)
                override fun onLogin(client: PpppClient) { ui("A procurar redes Wi-Fi na câmara…"); client.requestWifiList() }
                override fun onWifiList(items: List<Pppp.WifiItem>) {
                    val m = items.firstOrNull { it.ssid == ssid }
                    if (m != null) Thread { finish(m.channel) }.start()
                    else ui("A câmara ainda não vê \"$ssid\" (${items.size} redes)… a aguardar.")
                }
                override fun onClosed(reason: String) { if (!done) ui(reason) }
            })
            client.start()
            // Se a lista de redes não chegar, envia na mesma (canal automático).
            Thread.sleep(15000)
            finish(0)
        }.start()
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

        if (existing?.isYsx == true) {
            port.visibility = android.view.View.GONE
            path.visibility = android.view.View.GONE
            tcp.visibility = android.view.View.GONE
            host.isEnabled = false
        }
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
                    kind = existing?.kind ?: Camera.KIND_RTSP,
                    devId = existing?.devId ?: "",
                )
                val idx = cams.indexOfFirst { it.id == cam.id }
                if (idx >= 0) cams[idx] = cam else cams.add(cam)
                persist()
            }.show()
    }
}

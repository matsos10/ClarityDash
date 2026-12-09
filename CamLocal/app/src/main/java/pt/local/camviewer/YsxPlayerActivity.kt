package pt.local.camviewer

import android.graphics.BitmapFactory
import android.os.Bundle
import android.view.WindowManager
import android.widget.ImageView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

/** Mostra o vídeo MJPEG de uma câmara YsxLite (protocolo P2P local, sem cloud). */
class YsxPlayerActivity : AppCompatActivity() {
    private lateinit var image: ImageView
    private lateinit var info: TextView
    private lateinit var cam: Camera
    @Volatile private var client: PpppClient? = null
    @Volatile private var active = false
    private var frames = 0
    private var fpsAt = 0L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_ysx_player)
        image = findViewById(R.id.image)
        info = findViewById(R.id.txtInfo)
        val id = intent.getStringExtra(PlayerActivity.EXTRA_ID)
        cam = SecureStore(this).load().firstOrNull { it.id == id } ?: run { finish(); return }
    }

    override fun onStart() {
        super.onStart()
        if (!::cam.isInitialized) return
        active = true
        connect()
    }

    override fun onStop() {
        super.onStop()
        active = false
        client?.stop()
        client = null
    }

    private fun status(s: String) = runOnUiThread { info.text = "${cam.name} — $s" }

    private fun connect() {
        status("a procurar a câmara…")
        val (ip, gw) = NetInfo.current(this)
        Thread {
            val found = PpppDiscovery.discover(
                PpppDiscovery.targets(ip, gw, cam.host), 6000, stopAtFirst = cam.devId,
            ).firstOrNull { cam.devId.isEmpty() || it.device.id == cam.devId }
            if (!active) return@Thread
            if (found == null) {
                status("não encontrada. Confirma que estás ligado à rede da câmara (ou à mesma rede Wi-Fi).")
                return@Thread
            }
            val c = PpppClient(found, cam.user.ifEmpty { "admin" }, cam.pass.ifEmpty { "admin" }, object : PpppClient.Listener {
                override fun onStatus(msg: String) = status(msg)
                override fun onLogin(client: PpppClient) { status("a iniciar vídeo…"); client.startVideo(2) }
                override fun onFrame(jpeg: ByteArray) {
                    val bmp = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size) ?: return
                    frames++
                    val now = System.currentTimeMillis()
                    val showFps = now - fpsAt > 1000
                    val fps = if (showFps) frames * 1000 / (now - fpsAt).coerceAtLeast(1) else -1
                    if (showFps) { frames = 0; fpsAt = now }
                    runOnUiThread {
                        image.setImageBitmap(bmp)
                        if (fps >= 0) info.text = "${cam.name} — ${bmp.width}x${bmp.height} · $fps fps"
                    }
                }
                override fun onClosed(reason: String) {
                    status("$reason A religar…")
                    if (active) image.postDelayed({ if (active) connect() }, 2000)
                }
            })
            client = c
            c.start()
        }.start()
    }
}

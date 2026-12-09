package pt.local.camviewer

import android.os.Bundle
import android.view.WindowManager
import android.widget.TextView
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.rtsp.RtspMediaSource
import androidx.media3.ui.PlayerView

@OptIn(UnstableApi::class)
class PlayerActivity : AppCompatActivity() {
    private var player: ExoPlayer? = null
    private lateinit var info: TextView
    private lateinit var cam: Camera

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Impede capturas de ecrã/gravação do vídeo e mantém o ecrã ligado.
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_player)
        info = findViewById(R.id.txtInfo)

        val id = intent.getStringExtra(EXTRA_ID)
        val found = SecureStore(this).load().firstOrNull { it.id == id }
        if (found == null || !LanGuard.isPrivateLan(found.host)) { finish(); return }
        cam = found
        info.text = "${cam.name} — a ligar…"
    }

    override fun onStart() {
        super.onStart()
        if (!::cam.isInitialized) return
        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(500, 2000, 250, 500) // baixa latência
            .build()
        val p = ExoPlayer.Builder(this).setLoadControl(loadControl).build()
        val source = RtspMediaSource.Factory()
            .setForceUseRtpTcp(cam.tcp)
            .setTimeoutMs(8000)
            .createMediaSource(MediaItem.fromUri(cam.rtspUri()))
        p.setMediaSource(source)
        p.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_READY) info.text = cam.name
                if (state == Player.STATE_BUFFERING) info.text = "${cam.name} — a carregar…"
            }
            override fun onPlayerError(error: PlaybackException) {
                info.text = "${cam.name} — erro: ${error.errorCodeName}\n" +
                    "Verifica utilizador/palavra-passe ou experimenta outro caminho (ex.: /12, /live/ch00_0)."
            }
        })
        p.playWhenReady = true
        p.prepare()
        findViewById<PlayerView>(R.id.playerView).player = p
        player = p
    }

    override fun onStop() {
        super.onStop()
        player?.release()
        player = null
    }

    companion object { const val EXTRA_ID = "cam_id" }
}

package pt.local.camviewer

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.Socket

/** Procura servidores RTSP na sub-rede Wi-Fi local (/24). Não contacta nada fora da LAN. */
object LanScanner {
    data class Found(val host: String, val port: Int, val banner: String)

    private val PORTS = listOf(554, 8554, 10554)

    fun localIpv4(context: Context): String? {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        CameraWifi.network?.let { camNet ->
            return cm.getLinkProperties(camNet)?.linkAddresses
                ?.map { it.address }
                ?.firstOrNull { it is Inet4Address && LanGuard.isPrivateLan(it.hostAddress ?: "") }
                ?.hostAddress
        }
        val net = cm.activeNetwork ?: return null
        val caps = cm.getNetworkCapabilities(net) ?: return null
        if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) &&
            !caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) return null
        return cm.getLinkProperties(net)?.linkAddresses
            ?.map { it.address }
            ?.firstOrNull { it is Inet4Address && LanGuard.isPrivateLan(it.hostAddress ?: "") }
            ?.hostAddress
    }

    suspend fun scan(selfIp: String, onProgress: (Int) -> Unit): List<Found> = coroutineScope {
        val b = LanGuard.parseIpv4(selfIp) ?: return@coroutineScope emptyList()
        val prefix = "${b[0]}.${b[1]}.${b[2]}."
        val sem = Semaphore(64)
        var done = 0
        val jobs = (1..254).flatMap { last -> PORTS.map { port -> prefix + last to port } }.map { (host, port) ->
            async(Dispatchers.IO) {
                sem.withPermit {
                    val r = probe(host, port)
                    synchronized(this@LanScanner) { done++; onProgress(done * 100 / (254 * PORTS.size)) }
                    r
                }
            }
        }
        jobs.awaitAll().filterNotNull()
    }

    /** Liga-se à porta e envia RTSP OPTIONS; só conta se responder como servidor RTSP. */
    suspend fun probe(host: String, port: Int): Found? = withContext(Dispatchers.IO) {
        if (!LanGuard.isPrivateLan(host)) return@withContext null
        try {
            Socket().use { s ->
                s.connect(InetSocketAddress(host, port), 400)
                s.soTimeout = 800
                s.getOutputStream().write("OPTIONS rtsp://$host:$port/ RTSP/1.0\r\nCSeq: 1\r\n\r\n".toByteArray())
                val buf = ByteArray(512)
                val n = s.getInputStream().read(buf)
                if (n <= 0) return@withContext null
                val resp = String(buf, 0, n, Charsets.ISO_8859_1)
                if (!resp.startsWith("RTSP/")) return@withContext null
                val server = resp.lineSequence().firstOrNull { it.startsWith("Server:", true) }
                    ?.substringAfter(':')?.trim().orEmpty()
                Found(host, port, server)
            }
        } catch (e: Exception) {
            null
        }
    }
}

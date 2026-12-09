package pt.local.camviewer

import android.content.Context
import android.net.ConnectivityManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException

/** Descobre que portas/protocolos a câmara expõe na rede local. Nada sai da LAN. */
object Diagnostics {
    private val TCP_PORTS = listOf(23, 80, 81, 443, 554, 1935, 5000, 6668, 7070, 8000, 8080, 8081, 8554, 8899, 9527, 10554, 34567)
    // Portas UDP de descoberta usadas por câmaras P2P genéricas (PPPP/CS2 e afins).
    private val UDP_PROBES = listOf(
        32108 to byteArrayOf(0xF1.toByte(), 0x30, 0x00, 0x00),
        32100 to byteArrayOf(0xF1.toByte(), 0x30, 0x00, 0x00),
        8600 to byteArrayOf(0xF1.toByte(), 0x30, 0x00, 0x00),
        6123 to "{\"code\":0}".toByteArray(),
    )

    suspend fun run(context: Context, onProgress: (String) -> Unit): String = coroutineScope {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        val net = CameraWifi.network ?: cm.activeNetwork
        val lp = net?.let { cm.getLinkProperties(it) }
        val ip = lp?.linkAddresses?.map { it.address }
            ?.firstOrNull { it is Inet4Address && LanGuard.isPrivateLan(it.hostAddress ?: "") }?.hostAddress
        val gw = lp?.routes?.mapNotNull { it.gateway }?.firstOrNull { it is Inet4Address && !it.isAnyLocalAddress }?.hostAddress
        val sb = StringBuilder()
        sb.appendLine("Telemóvel: ${ip ?: "?"}")
        sb.appendLine("Gateway: ${gw ?: "?"}")
        sb.appendLine("Rede da câmara ativa: ${CameraWifi.network != null}")
        if (ip == null) return@coroutineScope sb.append("Sem IP local.").toString()

        // UDP primeiro (rápido)
        onProgress("A testar UDP…")
        val b = LanGuard.parseIpv4(ip)!!
        val bcast = "${b[0]}.${b[1]}.${b[2]}.255"
        val targets = listOfNotNull(gw, bcast, "255.255.255.255").distinct()
        sb.appendLine("\nYsxLite (UDP 32108):")
        val log = StringBuilder()
        val ysx = withContext(Dispatchers.IO) { PpppDiscovery.discover(PpppDiscovery.targets(ip, gw), 6000) { log.appendLine("  $it") } }
        if (ysx.isEmpty()) sb.appendLine("  sem resposta")
        sb.append(log)
        sb.appendLine("\nOutros UDP:")
        sb.append(udpProbe(targets))

        // TCP em todos os hosts da /24
        onProgress("A testar TCP…")
        val prefix = "${b[0]}.${b[1]}.${b[2]}."
        val sem = Semaphore(96)
        val open = (1..254).map { prefix + it }.filter { it != ip }
            .flatMap { h -> TCP_PORTS.map { h to it } }
            .map { (h, p) -> async(Dispatchers.IO) { sem.withPermit { if (tcpOpen(h, p)) "$h:$p" else null } } }
            .awaitAll().filterNotNull()
        sb.appendLine("\nTCP abertas:")
        if (open.isEmpty()) sb.appendLine("  nenhuma")
        open.forEach { sb.appendLine("  $it") }
        sb.toString()
    }

    private fun tcpOpen(h: String, p: Int): Boolean = try {
        Socket().use { it.connect(InetSocketAddress(h, p), 350); true }
    } catch (e: Exception) { false }

    private suspend fun udpProbe(targets: List<String>): String = withContext(Dispatchers.IO) {
        val sb = StringBuilder()
        try {
            DatagramSocket().use { s ->
                s.broadcast = true
                s.soTimeout = 400
                for (t in targets) for ((port, payload) in UDP_PROBES) {
                    if (t != "255.255.255.255" && !LanGuard.isPrivateLan(t)) continue
                    runCatching { s.send(DatagramPacket(payload, payload.size, InetAddress.getByName(t), port)) }
                }
                val buf = ByteArray(1500)
                val end = System.currentTimeMillis() + 2500
                val seen = HashSet<String>()
                while (System.currentTimeMillis() < end) {
                    val pkt = DatagramPacket(buf, buf.size)
                    try { s.receive(pkt) } catch (e: SocketTimeoutException) { continue }
                    val from = "${pkt.address.hostAddress}:${pkt.port}"
                    val hex = buf.copyOf(pkt.length).take(48).joinToString(" ") { "%02x".format(it) }
                    if (seen.add(from + hex)) sb.appendLine("  resposta de $from (${pkt.length} B): $hex")
                }
            }
        } catch (e: Exception) {
            sb.appendLine("  erro: ${e.javaClass.simpleName}")
        }
        if (sb.isEmpty()) "  sem respostas\n" else sb.toString()
    }
}

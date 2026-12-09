package pt.local.camviewer

import java.io.ByteArrayOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.SocketTimeoutException
import java.util.concurrent.ConcurrentHashMap

/** Descoberta das câmaras YsxLite na rede local (UDP 32108). */
object PpppDiscovery {
    data class Found(val device: Pppp.Device, val addr: InetSocketAddress)

    fun targets(selfIp: String?, gateway: String?, extra: String? = null): List<String> {
        val out = mutableListOf<String>()
        extra?.takeIf { LanGuard.isPrivateLan(it) }?.let { out += it }
        gateway?.takeIf { LanGuard.isPrivateLan(it) }?.let { out += it }
        val b = selfIp?.let { LanGuard.parseIpv4(it) }
        b?.let { out += "${it[0]}.${it[1]}.${it[2]}.255" }
        out += "255.255.255.255"
        // Alguns routers filtram broadcast: pergunta também a cada endereço da /24, um a um.
        b?.let { for (i in 1..254) out += "${it[0]}.${it[1]}.${it[2]}.$i" }
        return out.distinct()
    }

    /** Envia LanSearch várias vezes e devolve as câmaras que respondem. */
    fun discover(targets: List<String>, timeoutMs: Long = 5000, stopAtFirst: String? = null, log: (String) -> Unit = {}): List<Found> {
        val found = LinkedHashMap<String, Found>()
        DatagramSocket().use { s ->
            s.broadcast = true
            s.soTimeout = 250
            // Algumas versões de firmware só respondem a LanSearchExt ou na porta 32100.
            val pkts = listOf(Pppp.lanSearch(), Pppp.lanSearchExt())
            val ports = listOf(Pppp.PORT, 32100)
            val buf = ByteArray(1500)
            val end = System.currentTimeMillis() + timeoutMs
            var nextSend = 0L
            while (System.currentTimeMillis() < end) {
                if (System.currentTimeMillis() >= nextSend) {
                    for (t in targets) {
                        try {
                            val a = InetAddress.getByName(t)
                            for (pkt in pkts) for (port in ports) s.send(DatagramPacket(pkt, pkt.size, a, port))
                        } catch (e: Exception) {
                            if (!t.last().isDigit() || t.endsWith(".255") || t == targets.first())
                                log("envio para $t falhou: ${e.javaClass.simpleName} ${e.message}")
                        }
                    }
                    nextSend = System.currentTimeMillis() + 700
                }
                val p = DatagramPacket(buf, buf.size)
                try { s.receive(p) } catch (e: SocketTimeoutException) { continue }
                val ip = p.address.hostAddress ?: continue
                if (!LanGuard.isPrivateLan(ip)) continue
                val dev = Pppp.parsePunch(buf, p.length) ?: continue
                if (dev.id !in found) {
                    found[dev.id] = Found(dev, InetSocketAddress(p.address, p.port))
                    log("câmara ${dev.id} em $ip:${p.port}")
                }
                if (stopAtFirst != null && (stopAtFirst.isEmpty() || stopAtFirst == dev.id)) break
            }
        }
        return found.values.toList()
    }
}

/** Sessão com uma câmara: login, vídeo MJPEG e configuração de Wi-Fi. */
class PpppClient(
    private val target: PpppDiscovery.Found,
    private val user: String,
    private val pass: String,
    private val listener: Listener,
) {
    interface Listener {
        fun onStatus(msg: String) {}
        fun onLogin(client: PpppClient) {}
        fun onFrame(jpeg: ByteArray) {}
        fun onWifiList(items: List<Pppp.WifiItem>) {}
        fun onClosed(reason: String) {}
    }

    private val sock = DatagramSocket()
    @Volatile private var running = true
    @Volatile private var lastRx = System.currentTimeMillis()
    private var seq = 0
    @Volatile private var ready = false
    private var rdySent = 0L
    private var rdyTries = 0
    private val startedAt = System.currentTimeMillis()
    private var ticket = ByteArray(4)
    private val unacked = ConcurrentHashMap<Int, Pair<Long, ByteArray>>()

    // montagem de frames
    private val frame = ByteArrayOutputStream()
    private var frameBad = false
    private var rcvSeq = -1

    fun start() {
        require(LanGuard.isPrivateLan(target.addr.address.hostAddress ?: "")) { "Fora da LAN" }
        sock.soTimeout = 300
        Thread(::readLoop, "pppp-rx").start()
        Thread(::timerLoop, "pppp-timer").start()
        sendRdy()
        listener.onStatus("A ligar a ${target.device.id} (${target.addr.address.hostAddress})…")
    }

    fun stop() {
        if (!running) return
        runCatching { send(Pppp.close()) }
        running = false
        sock.close()
    }

    private fun sendRdy() {
        rdyTries++
        rdySent = System.currentTimeMillis()
        send(Pppp.p2pRdy(target.device))
    }

    @Synchronized private fun nextSeq() = seq++.and(0xffff)

    @Synchronized fun startVideo(resolution: Int = 2) {
        sendControl(Pppp.videoResolution(resolution, nextSeq(), ticket))
        sendControl(Pppp.startVideo(nextSeq(), ticket))
    }

    @Synchronized fun requestWifiList() = sendControl(Pppp.listWifi(nextSeq(), ticket))

    @Synchronized fun setWifi(ssid: String, password: String, channel: Int) =
        sendControl(Pppp.wifiSettings(ssid, password, channel, nextSeq(), ticket))

    private fun sendControl(p: ByteArray) {
        unacked[Pppp.u16(p, 6)] = System.currentTimeMillis() to p
        send(p)
    }

    private fun send(p: ByteArray) {
        if (!running) return
        try { sock.send(DatagramPacket(p, p.size, target.addr)) } catch (_: Exception) {}
    }

    private fun timerLoop() {
        while (running) {
            try { Thread.sleep(300) } catch (_: InterruptedException) { break }
            val now = System.currentTimeMillis()
            if (!ready) {
                if (now - rdySent > 1000) {
                    sendRdy()
                    listener.onStatus("A ligar a ${target.device.id} (${target.addr.address.hostAddress}), tentativa $rdyTries…")
                }
                if (now - startedAt > 12_000) {
                    listener.onClosed("A câmara não aceitou a ligação (outra app/ligação ativa?).")
                    stop(); break
                }
                continue
            }
            if (now - lastRx > 600) send(Pppp.alive())
            if (now - lastRx > 10_000) {
                listener.onClosed("Sem resposta da câmara.")
                stop(); break
            }
            // reenvio de comandos de controlo sem ACK
            synchronized(this) {
                for ((id, v) in unacked.entries.toList()) {
                    if (now - v.first > 500) {
                        unacked.remove(id)
                        val p = v.second
                        val ns = nextSeq()
                        p[6] = (ns shr 8).toByte(); p[7] = ns.toByte()
                        unacked[ns] = now to p
                        send(p)
                    }
                }
            }
        }
    }

    private fun readLoop() {
        val buf = ByteArray(2048)
        while (running) {
            val p = DatagramPacket(buf, buf.size)
            try { sock.receive(p) } catch (e: SocketTimeoutException) { continue } catch (e: Exception) { break }
            if (p.address != target.addr.address || p.length < 4) continue
            val len = p.length
            val cmd = Pppp.u16(buf, 0)
            if (cmd != Pppp.ALIVE && cmd != Pppp.ALIVE_ACK) lastRx = System.currentTimeMillis()
            when (cmd) {
                Pppp.ALIVE -> { lastRx = System.currentTimeMillis(); send(Pppp.aliveAck()) }
                Pppp.ALIVE_ACK -> lastRx = System.currentTimeMillis()
                Pppp.P2P_RDY -> if (!ready) synchronized(this) {
                    ready = true
                    lastRx = System.currentTimeMillis()
                    listener.onStatus("A autenticar…")
                    sendControl(Pppp.usrChk(user, pass, nextSeq(), ticket))
                }
                Pppp.DRW_ACK -> {
                    val n = Pppp.u16(buf, 6)
                    for (i in 0 until n) if (8 + i * 2 + 2 <= len) unacked.remove(Pppp.u16(buf, 8 + i * 2))
                }
                Pppp.DRW -> {
                    if (len < 8) continue
                    val channel = buf[5].toInt() and 0xff
                    send(Pppp.drwAck(channel, Pppp.u16(buf, 6)))
                    if (channel == 1) onData(buf, len) else if (channel == 0) onControl(buf, len)
                }
                Pppp.CLOSE -> { listener.onClosed("A câmara fechou a ligação."); stop() }
            }
        }
    }

    private fun onControl(b: ByteArray, len: Int) {
        val (cmd, _) = Pppp.decodeControl(b, len) ?: return
        when (cmd) {
            Pppp.CC_CONNECT_USER_ACK -> {
                synchronized(this) { ticket = b.copyOfRange(0x18, 0x1c) }
                listener.onStatus("Autenticado.")
                listener.onLogin(this)
            }
            Pppp.CC_LIST_WIFI_ACK -> listener.onWifiList(Pppp.parseWifiList(b, len))
        }
    }

    private fun emitFrame() {
        if (frame.size() > 0 && !frameBad) listener.onFrame(frame.toByteArray())
        frame.reset()
    }

    private fun onData(b: ByteArray, len: Int) {
        val pktLen = Pppp.u16(b, 2)
        if (pktLen < 12 || pktLen + 4 > len) return
        val pktId = Pppp.u16(b, 6)
        val framed = b[8] == 0x55.toByte() && b[9] == 0xaa.toByte() && b[10] == 0x15.toByte() && b[11] == 0xa8.toByte()
        if (framed) {
            if ((b[12].toInt() and 0xff) != 0x03) return // só JPEG (0x03); áudio ignorado
            val n = pktLen - 4 - 32
            if (n > 0) newFrame(b, 40, n, pktId)
            return
        }
        val isJpegStart = b[8] == 0xff.toByte() && b[9] == 0xd8.toByte() && b[10] == 0xff.toByte() && b[11] == 0xdb.toByte()
        if (isJpegStart) { newFrame(b, 8, pktLen - 4, pktId); return }
        if (rcvSeq < 0) return
        val diff = (pktId - rcvSeq) and 0xffff
        if (diff == 0 || diff > 0x8000) return // repetido
        if (diff > 1) frameBad = true
        rcvSeq = pktId
        if (!frameBad) {
            frame.write(b, 8, pktLen - 4)
            val sz = frame.size()
            if (sz > 2 && b[8 + pktLen - 4 - 2] == 0xff.toByte() && b[8 + pktLen - 4 - 1] == 0xd9.toByte()) emitFrame()
        }
    }

    private fun newFrame(b: ByteArray, off: Int, n: Int, pktId: Int) {
        emitFrame()
        frameBad = false
        frame.write(b, off, n)
        rcvSeq = pktId
    }
}

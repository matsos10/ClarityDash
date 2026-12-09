package pt.local.camviewer

/**
 * Codificação dos pacotes do protocolo "PPPP"/iLnkP2P usado pelas câmaras A9/X5 da app YsxLite.
 * Implementação própria, baseada na documentação do protocolo do projeto cam-reverse.
 * Tudo em UDP na rede local; não há servidores externos envolvidos.
 */
object Pppp {
    const val PORT = 32108

    const val CLOSE = 0xf1f0
    const val LAN_SEARCH = 0xf130
    const val ALIVE = 0xf1e0
    const val ALIVE_ACK = 0xf1e1
    const val P2P_RDY = 0xf142
    const val PUNCH_PKT = 0xf141
    const val DRW = 0xf1d0
    const val DRW_ACK = 0xf1d1

    const val CC_CONNECT_USER = 0x2010
    const val CC_CONNECT_USER_ACK = 0x2011
    const val CC_WIFI_SET = 0x0160
    const val CC_LIST_WIFI = 0x0360
    const val CC_LIST_WIFI_ACK = 0x0361
    const val CC_START_VIDEO = 0x1030
    const val CC_VIDEO_PARAM_SET = 0x1830

    private const val START_CMD = 0x110a

    data class Device(val prefix: String, val serial: Long, val suffix: String) {
        val id get() = "$prefix$serial$suffix"
    }

    data class WifiItem(val ssid: String, val channel: Int, val dbm: Int)

    // ---- helpers ----
    fun u16(b: ByteArray, off: Int) = ((b[off].toInt() and 0xff) shl 8) or (b[off + 1].toInt() and 0xff)
    fun u16le(b: ByteArray, off: Int) = (b[off].toInt() and 0xff) or ((b[off + 1].toInt() and 0xff) shl 8)
    fun u32le(b: ByteArray, off: Int) =
        (b[off].toLong() and 0xff) or ((b[off + 1].toLong() and 0xff) shl 8) or
            ((b[off + 2].toLong() and 0xff) shl 16) or ((b[off + 3].toLong() and 0xff) shl 24)

    private fun put16(b: ByteArray, off: Int, v: Int) { b[off] = (v shr 8).toByte(); b[off + 1] = v.toByte() }
    private fun put16le(b: ByteArray, off: Int, v: Int) { b[off] = v.toByte(); b[off + 1] = (v shr 8).toByte() }
    private fun putStr(b: ByteArray, off: Int, s: String) = s.toByteArray(Charsets.ISO_8859_1).copyInto(b, off)
    private fun cstr(b: ByteArray, off: Int, len: Int): String {
        val end = (off until minOf(off + len, b.size)).firstOrNull { b[it].toInt() == 0 } ?: minOf(off + len, b.size)
        return String(b, off, end - off, Charsets.ISO_8859_1)
    }

    private fun simple(cmd: Int) = ByteArray(4).also { put16(it, 0, cmd) }

    // ---- "cifra" dos payloads de controlo: XOR 1 + rotação ----
    fun xqEnc(buf: ByteArray, off: Int, len: Int, rotate: Int) {
        val n = ByteArray(len) { (buf[off + it].toInt() xor 1).toByte() }
        for (i in 0 until len - rotate) buf[off + i] = n[i + rotate]
        for (i in 0 until rotate) buf[off + len - rotate + i] = n[i]
    }

    fun xqDec(buf: ByteArray, off: Int, len: Int, rotate: Int) {
        val n = ByteArray(len) { (buf[off + it].toInt() xor 1).toByte() }
        for (i in rotate until len) buf[off + i] = n[i - rotate]
        for (i in 0 until rotate) buf[off + i] = n[len - rotate + i]
    }

    // ---- pacotes ----
    fun lanSearch() = simple(LAN_SEARCH)
    fun lanSearchExt() = simple(0xf132)
    fun alive() = simple(ALIVE)
    fun aliveAck() = simple(ALIVE_ACK)
    fun close() = simple(CLOSE)

    fun parsePunch(b: ByteArray, len: Int): Device? {
        if (len < 16 || u16(b, 0) != PUNCH_PKT) return null
        val l = u16(b, 2)
        val prefix = cstr(b, 4, 4)
        var serial = 0L
        for (i in 8 until 16) serial = (serial shl 8) or (b[i].toLong() and 0xff)
        val suffix = cstr(b, 16, minOf(l - 12, len - 16))
        return Device(prefix, serial, suffix)
    }

    fun p2pRdy(d: Device): ByteArray {
        val out = ByteArray(4 + 0x14)
        put16(out, 0, P2P_RDY); put16(out, 2, 0x14)
        putStr(out, 4, d.prefix)
        for (i in 0 until 8) out[8 + i] = (d.serial shr (56 - 8 * i)).toByte()
        putStr(out, 16, d.suffix.take(8))
        return out
    }

    private fun ccDest(cmd: Int) = when (cmd) {
        CC_CONNECT_USER -> 0xff00
        else -> 0x0000
    }

    /** Comando de controlo (canal 0) dentro de um pacote DRW. */
    fun control(cmd: Int, seq: Int, ticket: ByteArray, data: ByteArray?): ByteArray {
        val extra = if (data != null && data.size > 4) data.size else 0
        val pktLen = 0x10 + 4 + extra
        val out = ByteArray(pktLen)
        put16(out, 0, DRW)
        put16(out, 2, pktLen - 4)
        out[4] = 0xd1.toByte()
        out[5] = 0
        put16(out, 6, seq and 0xffff)
        put16(out, 8, START_CMD)
        put16(out, 10, cmd)
        put16le(out, 12, 4 + extra)
        put16(out, 14, ccDest(cmd))
        ticket.copyInto(out, 16, 0, 4)
        if (extra > 0) {
            data!!.copyInto(out, 20)
            xqEnc(out, 20, extra, 4)
        }
        return out
    }

    fun drwAck(channel: Int, pktId: Int): ByteArray {
        val out = ByteArray(32)
        put16(out, 0, DRW_ACK); put16(out, 2, 6)
        out[4] = 0xd2.toByte(); out[5] = channel.toByte()
        put16(out, 6, 1); put16(out, 8, pktId)
        return out
    }

    fun usrChk(user: String, pass: String, seq: Int, ticket: ByteArray): ByteArray {
        val p = ByteArray(0x20 + 0x80)
        putStr(p, 0, user.take(0x1f)); putStr(p, 0x20, pass.take(0x7f))
        return control(CC_CONNECT_USER, seq, ticket, p)
    }

    /** resol: 1=320x240, 2=640x480, 3/4 = superiores (conforme o modelo). */
    fun videoResolution(resol: Int, seq: Int, ticket: ByteArray) =
        control(CC_VIDEO_PARAM_SET, seq, ticket, byteArrayOf(1, 0, 0, 0, resol.toByte(), 0, 0, 0))

    fun startVideo(seq: Int, ticket: ByteArray) = control(CC_START_VIDEO, seq, ticket, null)
    fun listWifi(seq: Int, ticket: ByteArray) = control(CC_LIST_WIFI, seq, ticket, null)

    fun wifiSettings(ssid: String, pass: String, channel: Int, seq: Int, ticket: ByteArray): ByteArray {
        val p = ByteArray(0x108)
        p[0x0c] = channel.toByte()
        p[0x10] = 0      // auth (auto)
        p[0x14] = 1      // DHCP
        putStr(p, 0x18, ssid.take(0x1f))
        putStr(p, 0x38, pass.take(0x7f))
        putStr(p, 0xb8, "0.0.0.0")
        putStr(p, 0xc8, "0.255.255.255")
        putStr(p, 0xd8, "0.0.0.0")
        putStr(p, 0xe8, "0.0.0.0")
        putStr(p, 0xf8, "0.0.0.0")
        return control(CC_WIFI_SET, seq, ticket, p)
    }

    /** Decifra in-place a resposta de controlo; devolve (comando, tamanho do payload) ou null. */
    fun decodeControl(b: ByteArray, len: Int): Pair<Int, Int>? {
        if (len < 20 || u16(b, 8) != START_CMD) return null
        val cmd = u16(b, 10)
        var payload = u16le(b, 12)
        if (payload > len - 16) payload = len - 20 + 4
        if (payload > 4) xqDec(b, 20, payload - 4, 4)
        return cmd to payload
    }

    fun parseWifiList(b: ByteArray, len: Int): List<WifiItem> {
        var at = 0x14
        val count = u32le(b, 0x10).toInt()
        val out = mutableListOf<WifiItem>()
        repeat(count) {
            if (at + 0x5c > len) return out
            out += WifiItem(cstr(b, at, 0x40), u32le(b, at + 0x58).toInt(), u32le(b, at + 0x4c).toInt())
            at += 0x5c
        }
        return out
    }
}

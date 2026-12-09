package pt.local.camviewer

/**
 * Garante que a app só fala com endereços IPv4 privados (LAN).
 * Só aceita IPs literais: nomes de domínio são recusados para evitar pedidos DNS para fora.
 */
object LanGuard {
    fun parseIpv4(host: String): IntArray? {
        val parts = host.trim().split(".")
        if (parts.size != 4) return null
        val out = IntArray(4)
        for (i in 0..3) {
            val p = parts[i]
            if (p.isEmpty() || p.length > 3 || !p.all { it.isDigit() }) return null
            val v = p.toInt()
            if (v > 255) return null
            out[i] = v
        }
        return out
    }

    fun isPrivateLan(host: String): Boolean {
        val b = parseIpv4(host) ?: return false
        return when {
            b[0] == 10 -> true
            b[0] == 172 && b[1] in 16..31 -> true
            b[0] == 192 && b[1] == 168 -> true
            b[0] == 169 && b[1] == 254 -> true
            else -> false
        }
    }
}

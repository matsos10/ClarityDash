package pt.local.camviewer

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.WifiNetworkSpecifier
import android.os.Build
import android.os.PatternMatcher

/**
 * Liga à rede Wi-Fi própria da câmara (modo AP) como rede *local*, sem a tornar a rede
 * de internet do telemóvel. A internet continua pelos dados móveis; só esta app
 * (processo ligado à rede da câmara) fala com a câmara.
 */
object CameraWifi {
    @Volatile var network: Network? = null
        private set
    private var callback: ConnectivityManager.NetworkCallback? = null

    val supported get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q

    fun connect(
        context: Context,
        ssid: String,
        pass: String,
        onResult: (Boolean, String) -> Unit,
    ) {
        if (!supported) { onResult(false, "Requer Android 10 ou superior."); return }
        disconnect(context)
        val cm = context.getSystemService(ConnectivityManager::class.java)

        val spec = WifiNetworkSpecifier.Builder().apply {
            // Sem nome: o Android mostra a lista de redes para escolher a da câmara.
            // Prefixo em vez de nome exato: tolera espaços/caracteres invisíveis no nome da rede.
            setSsidPattern(PatternMatcher(ssid.trim(), PatternMatcher.PATTERN_PREFIX))
            if (pass.isNotEmpty()) setWpa2Passphrase(pass)
        }.build()

        val request = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .setNetworkSpecifier(spec)
            .build()

        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(n: Network) {
                network = n
                cm.bindProcessToNetwork(n) // todos os sockets desta app vão pela rede da câmara
                onResult(true, "Ligado à rede da câmara.")
            }
            override fun onUnavailable() {
                callback = null
                if (useExisting(context)) onResult(true, "Ligado à rede da câmara (já ligada no Android).")
                else onResult(false, "Não foi possível ligar. Alternativa: liga-te à rede da câmara nas definições " +
                    "de Wi-Fi do Android (aceita \"manter ligação sem internet\") e volta aqui.")
            }
            override fun onLost(n: Network) {
                if (network == n) { network = null; cm.bindProcessToNetwork(null) }
                onResult(false, "Ligação à rede da câmara perdida.")
            }
        }
        callback = cb
        cm.requestNetwork(request, cb)
    }

    /**
     * Se o telemóvel já está ligado (pelas definições do Android) a um Wi-Fi sem internet — a rede da câmara —
     * usa essa rede só nesta app; o resto do telemóvel continua a usar os dados móveis.
     */
    fun useExisting(context: Context): Boolean {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        @Suppress("DEPRECATION")
        val n = cm.allNetworks.firstOrNull { net ->
            val c = cm.getNetworkCapabilities(net) ?: return@firstOrNull false
            c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) &&
                !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        } ?: return false
        network = n
        cm.bindProcessToNetwork(n)
        return true
    }

    fun disconnect(context: Context) {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        callback?.let { runCatching { cm.unregisterNetworkCallback(it) } }
        callback = null
        network = null
        cm.bindProcessToNetwork(null)
    }
}

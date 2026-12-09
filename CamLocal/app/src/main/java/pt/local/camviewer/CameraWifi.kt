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
            if (ssid.isBlank()) setSsidPattern(PatternMatcher("", PatternMatcher.PATTERN_PREFIX))
            else setSsid(ssid)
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
                onResult(false, "Não foi possível ligar à rede da câmara.")
            }
            override fun onLost(n: Network) {
                if (network == n) { network = null; cm.bindProcessToNetwork(null) }
                onResult(false, "Ligação à rede da câmara perdida.")
            }
        }
        callback = cb
        cm.requestNetwork(request, cb)
    }

    fun disconnect(context: Context) {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        callback?.let { runCatching { cm.unregisterNetworkCallback(it) } }
        callback = null
        network = null
        cm.bindProcessToNetwork(null)
    }
}

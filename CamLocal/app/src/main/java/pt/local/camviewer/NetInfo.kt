package pt.local.camviewer

import android.content.Context
import android.net.ConnectivityManager
import java.net.Inet4Address

object NetInfo {
    /** (IP do telemóvel, gateway) na rede da câmara, se ligada, senão na rede ativa. */
    fun current(context: Context): Pair<String?, String?> {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        val net = CameraWifi.network ?: cm.activeNetwork ?: return null to null
        val lp = cm.getLinkProperties(net) ?: return null to null
        val ip = lp.linkAddresses.map { it.address }
            .firstOrNull { it is Inet4Address && LanGuard.isPrivateLan(it.hostAddress ?: "") }?.hostAddress
        val gw = lp.routes.mapNotNull { it.gateway }
            .firstOrNull { it is Inet4Address && !it.isAnyLocalAddress }?.hostAddress
        return ip to gw
    }
}

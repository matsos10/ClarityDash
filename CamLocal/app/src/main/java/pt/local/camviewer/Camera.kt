package pt.local.camviewer

import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class Camera(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val host: String,
    val port: Int = 554,
    val user: String = "",
    val pass: String = "",
    val path: String = "/11",
    val tcp: Boolean = true,
    /** "rtsp" ou "ysx" (protocolo P2P local da app YsxLite). */
    val kind: String = KIND_RTSP,
    val devId: String = "",
) {
    val isYsx get() = kind == KIND_YSX

    fun rtspUri(): Uri {
        require(LanGuard.isPrivateLan(host)) { "Endereço fora da rede local recusado" }
        val auth = if (user.isNotEmpty()) "${Uri.encode(user)}:${Uri.encode(pass)}@" else ""
        val p = if (path.startsWith("/")) path else "/$path"
        return Uri.parse("rtsp://$auth$host:$port$p")
    }

    fun toJson(): JSONObject = JSONObject()
        .put("id", id).put("name", name).put("host", host).put("port", port)
        .put("user", user).put("pass", pass).put("path", path).put("tcp", tcp)
        .put("kind", kind).put("devId", devId)

    override fun toString() = if (isYsx) "$name  (YsxLite $devId)" else "$name  ($host:$port$path)"

    companion object {
        const val KIND_RTSP = "rtsp"
        const val KIND_YSX = "ysx"

        /** Caminhos RTSP habituais em câmaras CamHi / YsxLite e clones. */
        val COMMON_PATHS = listOf(
            "/11", "/12",                         // CamHi (HiSilicon): principal / secundário
            "/live/ch00_0", "/live/ch00_1",
            "/onvif1", "/onvif2",
            "/live/main", "/live/sub",
            "/stream1", "/stream2",
            "/h264", "/ch0_0.h264", "/",
        )

        fun fromJson(o: JSONObject) = Camera(
            id = o.getString("id"), name = o.getString("name"), host = o.getString("host"),
            port = o.getInt("port"), user = o.optString("user"), pass = o.optString("pass"),
            path = o.optString("path", "/11"), tcp = o.optBoolean("tcp", true),
            kind = o.optString("kind", KIND_RTSP), devId = o.optString("devId"),
        )

        fun listToJson(list: List<Camera>) = JSONArray().apply { list.forEach { put(it.toJson()) } }.toString()
        fun listFromJson(s: String): List<Camera> {
            val a = JSONArray(s)
            return (0 until a.length()).map { fromJson(a.getJSONObject(it)) }
        }
    }
}

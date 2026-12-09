package pt.local.camviewer

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Guarda a lista de câmaras (incl. palavras-passe) cifrada com AES-GCM e chave no Android Keystore. */
class SecureStore(context: Context) {
    private val prefs = context.getSharedPreferences("cams", Context.MODE_PRIVATE)

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return gen.generateKey()
    }

    private fun getEnc(name: String): String? {
        val blob = prefs.getString(name, null) ?: return null
        return try {
            val raw = Base64.decode(blob, Base64.NO_WRAP)
            val iv = raw.copyOfRange(0, 12)
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv))
            String(c.doFinal(raw, 12, raw.size - 12), Charsets.UTF_8)
        } catch (e: Exception) {
            null
        }
    }

    private fun putEnc(name: String, value: String) {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, key())
        val enc = c.doFinal(value.toByteArray(Charsets.UTF_8))
        prefs.edit().putString(name, Base64.encodeToString(c.iv + enc, Base64.NO_WRAP)).apply()
    }

    fun load(): List<Camera> =
        getEnc("data")?.let { runCatching { Camera.listFromJson(it) }.getOrNull() } ?: emptyList()

    fun save(list: List<Camera>) = putEnc("data", Camera.listToJson(list))

    /** Nome e palavra-passe da rede Wi-Fi própria da câmara (modo hotspot/AP). */
    fun loadAp(): Pair<String, String> {
        val o = getEnc("ap")?.let { runCatching { org.json.JSONObject(it) }.getOrNull() }
        return (o?.optString("ssid") ?: "") to (o?.optString("pass") ?: "")
    }

    fun saveAp(ssid: String, pass: String) =
        putEnc("ap", org.json.JSONObject().put("ssid", ssid).put("pass", pass).toString())

    private companion object { const val ALIAS = "camlocal_store" }
}

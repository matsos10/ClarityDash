package pt.claritydash.claritypass;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Guarda dados do preenchimento automático cifrados com uma chave AES-256 do Android Keystore
 * (hardware quando disponível). A chave nunca sai do Keystore.
 */
public final class SecureStore {
    private static final String ALIAS = "claritypass_autofill_v1";

    private SecureStore() {}

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS, null)).getSecretKey();
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256);
        if (android.os.Build.VERSION.SDK_INT >= 28) b.setUnlockedDeviceRequired(true);
        kg.init(b.build());
        return kg.generateKey();
    }

    public static synchronized void write(Context ctx, String name, String text) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = c.getIV();
        byte[] ct = c.doFinal(text.getBytes(StandardCharsets.UTF_8));
        File f = new File(ctx.getNoBackupFilesDir(), name);
        try (FileOutputStream out = new FileOutputStream(f)) {
            out.write(iv.length);
            out.write(iv);
            out.write(ct);
        }
    }

    public static synchronized String read(Context ctx, String name) {
        File f = new File(ctx.getNoBackupFilesDir(), name);
        if (!f.exists()) return null;
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] all = new byte[(int) f.length()];
            int off = 0;
            while (off < all.length) {
                int r = in.read(all, off, all.length - off);
                if (r < 0) break;
                off += r;
            }
            int ivLen = all[0];
            byte[] iv = java.util.Arrays.copyOfRange(all, 1, 1 + ivLen);
            byte[] ct = java.util.Arrays.copyOfRange(all, 1 + ivLen, all.length);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
            return new String(c.doFinal(ct), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    public static synchronized void delete(Context ctx, String name) {
        //noinspection ResultOfMethodCallIgnored
        new File(ctx.getNoBackupFilesDir(), name).delete();
    }
}

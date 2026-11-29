package com.workset.mobile;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

// Per-install AES-256-GCM key lives in Android Keystore. Encrypted session
// files live in noBackupFilesDir, not SharedPreferences or Android backups.
// Auto-refresh works without biometric prompts. Missing keys cause a new
// sign-in; secrets are not downgraded to localStorage.
@CapacitorPlugin(name = "WorksetSecureSession")
public class WorksetSecureSessionPlugin extends Plugin {
    private static final String KEY_ALIAS = "workset_supabase_session_v1";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private String requestKey(PluginCall call) {
        String key = call.getString("key");
        if (key == null || key.length() == 0 || key.length() > 256)
            throw new IllegalArgumentException("Invalid session key.");
        return key;
    }

    private File pathFor(String key) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256")
            .digest(key.getBytes(StandardCharsets.UTF_8));
        StringBuilder name = new StringBuilder("workset-session-v1-");
        for (byte b : digest) name.append(String.format("%02x", b & 0xff));
        return new File(getContext().getNoBackupFilesDir(), name + ".bin");
    }

    private synchronized SecretKey keystoreKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(KEY_ALIAS))
            return (SecretKey) store.getKey(KEY_ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build());
        return generator.generateKey();
    }

    private byte[] encrypt(String key, String value) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, keystoreKey());
        cipher.updateAAD(key.getBytes(StandardCharsets.UTF_8));
        byte[] iv = cipher.getIV();
        if (iv.length != IV_BYTES) throw new IllegalStateException("Unsupported IV length");
        byte[] cipherText = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
        byte[] output = new byte[IV_BYTES + cipherText.length];
        System.arraycopy(iv, 0, output, 0, IV_BYTES);
        System.arraycopy(cipherText, 0, output, IV_BYTES, cipherText.length);
        return output;
    }

    private String decrypt(String key, byte[] data) throws Exception {
        if (data.length < IV_BYTES + TAG_BITS / 8)
            throw new IllegalArgumentException("Invalid encrypted session.");
        byte[] iv = Arrays.copyOfRange(data, 0, IV_BYTES);
        byte[] cipherText = Arrays.copyOfRange(data, IV_BYTES, data.length);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, keystoreKey(), new GCMParameterSpec(TAG_BITS, iv));
        cipher.updateAAD(key.getBytes(StandardCharsets.UTF_8));
        return new String(cipher.doFinal(cipherText), StandardCharsets.UTF_8);
    }

    private static byte[] readFile(AtomicFile file) throws Exception {
        try (FileInputStream input = file.openRead();
             ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int size;
            while ((size = input.read(buffer)) != -1) bytes.write(buffer, 0, size);
            return bytes.toByteArray();
        }
    }

    @PluginMethod
    public synchronized void getItem(PluginCall call) {
        try {
            String key = requestKey(call);
            File path = pathFor(key);
            JSObject result = new JSObject();
            if (path.exists() || new File(path.getPath() + ".bak").exists())
                result.put("value", decrypt(key, readFile(new AtomicFile(path))));
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Android secure session cannot be read. Sign in again if needed.");
        }
    }

    @PluginMethod
    public synchronized void setItem(PluginCall call) {
        try {
            String key = requestKey(call);
            String value = call.getString("value");
            if (value == null) throw new IllegalArgumentException("Invalid session value.");
            AtomicFile file = new AtomicFile(pathFor(key));
            byte[] data = encrypt(key, value);
            FileOutputStream out = null;
            try {
                out = file.startWrite();
                out.write(data);
                file.finishWrite(out);
            } catch (Exception error) {
                if (out != null) file.failWrite(out);
                throw error;
            }
            call.resolve();
        } catch (Exception error) {
            call.reject("Android secure session cannot be saved.");
        }
    }

    @PluginMethod
    public synchronized void removeItem(PluginCall call) {
        try {
            new AtomicFile(pathFor(requestKey(call))).delete();
            call.resolve();
        } catch (Exception error) {
            call.reject("Android secure session cannot be removed.");
        }
    }
}

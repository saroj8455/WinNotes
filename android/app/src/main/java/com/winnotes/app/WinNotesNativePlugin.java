package com.winnotes.app;

import android.app.UiModeManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Small native helpers for the web app (src/app/core/mobile/mobile-api.ts).
 * The backup secret key and passphrase are sealed with an AES key that never leaves the Android Keystore.
 */
@CapacitorPlugin(name = "WinNotesNative")
public class WinNotesNativePlugin extends Plugin {

    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String ALIAS = "winnotes.secrets";
    private static final String CIPHER = "AES/GCM/NoPadding";

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("secrets", Context.MODE_PRIVATE);
    }

    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance(KEYSTORE);
        store.load(null);
        SecretKey existing = (SecretKey) store.getKey(ALIAS, null);
        if (existing != null) return existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        generator.init(
            new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return generator.generateKey();
    }

    @PluginMethod
    public void setSecret(PluginCall call) {
        String name = call.getString("key", "");
        String value = call.getString("value", "");
        try {
            SharedPreferences.Editor editor = prefs().edit();
            if (value.isEmpty()) {
                editor.remove(name);
            } else {
                Cipher cipher = Cipher.getInstance(CIPHER);
                cipher.init(Cipher.ENCRYPT_MODE, key());
                String iv = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP);
                String data = Base64.encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
                editor.putString(name, iv + ":" + data);
            }
            if (!editor.commit()) throw new Exception("the phone's storage may be full");
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't store the secret securely on this phone: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getSecret(PluginCall call) {
        String value = "";
        String sealed = prefs().getString(call.getString("key", ""), "");
        if (!sealed.isEmpty()) {
            try {
                String[] parts = sealed.split(":");
                Cipher cipher = Cipher.getInstance(CIPHER);
                cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
                value = new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
            } catch (Exception e) {
                value = ""; // the system reset the key: treat as not set, the user types it again
            }
        }
        JSObject result = new JSObject();
        result.put("value", value);
        call.resolve(result);
    }

    @PluginMethod
    public void deviceName(PluginCall call) {
        JSObject result = new JSObject();
        result.put("name", Build.MODEL);
        call.resolve(result);
    }

    /** Follows the in-app theme: colours behind the page now, and the splash screen of the next launch. */
    @PluginMethod
    public void setDark(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        // Same values as @color/wn_surface (values / values-night)
        int surface = Color.parseColor(dark ? "#232220" : "#FAF9F5");
        getActivity().runOnUiThread(() -> {
            getActivity().getWindow().getDecorView().setBackgroundColor(surface);
            getBridge().getWebView().setBackgroundColor(surface);
        });
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            getContext()
                .getSystemService(UiModeManager.class)
                .setApplicationNightMode(dark ? UiModeManager.MODE_NIGHT_YES : UiModeManager.MODE_NIGHT_NO);
        }
        call.resolve();
    }
}

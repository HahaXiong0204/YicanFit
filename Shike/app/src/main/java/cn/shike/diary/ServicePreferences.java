package cn.shike.diary;

import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.EnumMap;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONException;
import org.json.JSONObject;

/** App-private AI and map settings. Never pass the stored secrets to WebView. */
final class ServicePreferences {

    enum Slot {
        CHAT("chat", "endpoint", "model", "token"),
        MEALS("meal", "mealAi"),
        MAP("map", "diningMapKey");

        final String name;
        final String[] legacy;

        Slot(String name, String... legacy) {
            this.name = "private-service.v1." + name;
            this.legacy = legacy;
        }
    }

    private static final String STORE = "AndroidKeyStore";
    private static final String ALIAS = "cn.shike.diary.services.v1";
    private final SharedPreferences prefs;
    private final EnumMap<Slot, String> cached = new EnumMap<>(Slot.class);

    ServicePreferences(SharedPreferences prefs) {
        this.prefs = prefs;
    }

    private static synchronized SecretKey getKey(boolean create)
        throws GeneralSecurityException, IOException {
        KeyStore ks = KeyStore.getInstance(STORE);
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
        if (!create) throw new GeneralSecurityException("Missing service key");
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        generator.init(
            new KeyGenParameterSpec.Builder(
                ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
            )
                .setKeySize(256)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build()
        );
        return generator.generateKey();
    }

    private static String protect(Slot slot, String data) throws GeneralSecurityException, IOException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getKey(true));
        cipher.updateAAD(slot.name.getBytes(StandardCharsets.UTF_8));
        byte[] encrypted = cipher.doFinal(data.getBytes(StandardCharsets.UTF_8));
        return (
            Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) +
            "." +
            Base64.encodeToString(encrypted, Base64.NO_WRAP)
        );
    }

    private static String unprotect(Slot slot, String data) throws GeneralSecurityException, IOException {
        int split = data.indexOf('.');
        if (split <= 0) throw new GeneralSecurityException("Incomplete local service settings");
        byte[] iv = Base64.decode(data.substring(0, split), Base64.NO_WRAP);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, getKey(false), new GCMParameterSpec(128, iv));
        cipher.updateAAD(slot.name.getBytes(StandardCharsets.UTF_8));
        return new String(
            cipher.doFinal(Base64.decode(data.substring(split + 1), Base64.NO_WRAP)),
            StandardCharsets.UTF_8
        );
    }

    private JSONObject readLegacy(Slot slot) throws JSONException {
        switch (slot) {
            case CHAT:
                return new JSONObject()
                    .put("endpoint", prefs.getString("endpoint", ""))
                    .put("model", prefs.getString("model", ""))
                    .put("key", prefs.getString("token", ""));
            case MEALS:
                return new JSONObject(prefs.getString("mealAi", "{}"));
            case MAP:
                return new JSONObject().put("key", prefs.getString("diningMapKey", ""));
            default:
                throw new IllegalArgumentException("Unknown service");
        }
    }

    synchronized boolean configured(Slot slot) {
        if (prefs.contains(slot.name)) return true;
        for (String name : slot.legacy) if (prefs.contains(name)) return true;
        return false;
    }

    synchronized JSONObject read(Slot slot) {
        try {
            if (cached.containsKey(slot)) return new JSONObject(cached.get(slot));
            if (!configured(slot)) return new JSONObject();
            if (!prefs.contains(slot.name)) {
                JSONObject legacy = readLegacy(slot);
                // Commit the protected copy and deletion of old fields together.
                if (!write(slot, legacy)) return new JSONObject();
                return legacy;
            }
            String raw = unprotect(slot, prefs.getString(slot.name, ""));
            JSONObject result = new JSONObject(raw);
            cached.put(slot, raw);
            return result;
        } catch (GeneralSecurityException | IOException | JSONException | RuntimeException unavailable) {
            // A missing key must never redirect data to a different configured provider.
            return new JSONObject();
        }
    }

    // An unreadable dedicated chat configuration must never redirect chat to another provider.
    private int serviceVersion;

    synchronized int serviceVersion() {
        return serviceVersion;
    }

    synchronized JSONObject buddyConfig() {
        return read(configured(Slot.CHAT) ? Slot.CHAT : Slot.MEALS);
    }

    synchronized boolean buddyEnabled() {
        return !prefs.getBoolean("buddyOnlineDisabled", false);
    }

    synchronized boolean setBuddyEnabled(boolean enabled) {
        return prefs.edit().putBoolean("buddyOnlineDisabled", !enabled).commit();
    }

    synchronized boolean write(Slot slot, JSONObject config) {
        try {
            SharedPreferences.Editor edit = prefs.edit();
            String raw = config == null ? null : config.toString();
            if (raw == null) edit.remove(slot.name);
            else edit.putString(slot.name, protect(slot, raw));
            for (String old : slot.legacy) edit.remove(old);
            if (slot == Slot.CHAT) {
                // Disconnect means offline, even when a plan service remains configured.
                if (raw == null) edit.putBoolean("buddyOnlineDisabled", true);
                else if (!configured(Slot.CHAT)) edit.remove("buddyOnlineDisabled");
            }
            if (slot == Slot.MEALS) {
                if (raw == null) edit.putBoolean("personalAiDisabled", true);
                else edit.remove("personalAiDisabled");
            }
            cached.remove(slot);
            if (!edit.commit()) return false;
            if (slot != Slot.MAP) serviceVersion++;
            if (raw != null) cached.put(slot, raw);
            return true;
        } catch (GeneralSecurityException | IOException | RuntimeException unavailable) {
            return false;
        }
    }

    synchronized String saveAi(Slot slot, String url, String model, String key) {
        if (slot == Slot.MAP || model == null || key == null || url == null) return "请检查接口设置。";
        model = model.trim();
        key = key.trim();
        if (
            model.isEmpty() ||
            model.length() > 160 ||
            key.length() > 2048 ||
            url.length() > 1024 ||
            model.matches("(?s).*\\p{Cntrl}.*") ||
            key.matches("(?s).*\\p{Cntrl}.*")
        ) return "请核对模型名称和 API 密钥。";
        try {
            String endpoint = MealAI.endpoint(url).toASCIIString();
            if (key.isEmpty() && configured(slot)) {
                JSONObject previous = read(slot);
                if (previous.length() == 0) return "无法读取原配置，请重新填写密钥或移除配置。";
                if (!previous.optString("key").isEmpty()) {
                    if (
                        !endpoint.equals(MealAI.endpoint(previous.optString("endpoint")).toASCIIString())
                    ) return "更换接口时请重新填写密钥。如新服务无需密钥，请先移除旧配置。";
                    key = previous.optString("key");
                }
            }
            JSONObject updated = new JSONObject()
                .put("endpoint", endpoint)
                .put("model", model)
                .put("key", key);
            return write(slot, updated) ? "" : "无法安全保存，请检查手机存储与解锁状态。";
        } catch (IllegalArgumentException | JSONException e) {
            return "请使用有效的 HTTPS 接口地址。";
        }
    }
}

package cn.shike.diary;

import static cn.shike.diary.ServicePreferences.Slot.*;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.util.Log;
import java.util.UUID;
import org.json.JSONObject;

/** Standalone test package with a separate UID. It has no Internet permission. */
public final class CheckServices extends Activity {

    private int count;

    private void check(boolean ok) {
        if (!ok) throw new AssertionError();
        count++;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        SharedPreferences prefs = getSharedPreferences("qa", MODE_PRIVATE);
        String run = getIntent().getStringExtra("run");
        if (run == null || !run.matches("[0-9a-f]{8}")) {
            finish();
            return;
        }
        try {
            String secret = UUID.randomUUID().toString();
            String endpoint = "https://service.example.test/v1";
            String other = "https://other.example.test";
            JSONObject old = new JSONObject()
                .put("endpoint", endpoint)
                .put("model", "old")
                .put("key", secret);
            prefs
                .edit()
                .clear()
                .putString("token", secret)
                .putString("model", "test")
                .putString("endpoint", endpoint)
                .putString("mealAi", old.toString())
                .putString("diningMapKey", secret)
                .commit();
            ServicePreferences service = new ServicePreferences(prefs);
            check(secret.equals(service.read(CHAT).optString("key")));
            check(secret.equals(service.read(MEALS).optString("key")));
            check(secret.equals(service.read(MAP).optString("key")));
            check(!prefs.getAll().toString().contains(secret));
            check(!prefs.contains("token") && !prefs.contains("diningMapKey") && !prefs.contains("mealAi"));
            service = new ServicePreferences(prefs);
            check(secret.equals(service.read(MAP).optString("key")));
            check(!service.saveAi(CHAT, other, "test", "").isEmpty());
            check(!service.saveAi(MEALS, other, "test", "").isEmpty());
            check(service.saveAi(CHAT, endpoint + "/", "new", "").isEmpty());
            check(secret.equals(new ServicePreferences(prefs).read(CHAT).optString("key")));
            check(
                service.write(MEALS, null) &&
                    !service.configured(MEALS) &&
                    prefs.getBoolean("personalAiDisabled", false)
            );
            check(service.saveAi(MEALS, other, "model", "").isEmpty());
            check(!prefs.contains("personalAiDisabled") && service.read(MEALS).optString("key").isEmpty());
            check(service.write(MAP, null) && !service.configured(MAP));
            check("new".equals(service.buddyConfig().optString("model")) && service.buddyEnabled());
            check(service.write(CHAT, null) && !service.configured(CHAT));
            check(!service.buddyEnabled() && "model".equals(service.buddyConfig().optString("model")));
            check(service.setBuddyEnabled(true) && service.buddyEnabled());
            check(service.buddyConfig().optString("key").isEmpty());
            check(service.setBuddyEnabled(false) && !new ServicePreferences(prefs).buddyEnabled());
            check(service.write(MEALS, null) && service.buddyConfig().length() == 0);
            check(new ServicePreferences(prefs).read(CHAT).length() == 0);
            Log.i("DiaryQA", run + " PASS " + count);
        } catch (Throwable e) {
            Log.e("DiaryQA", run + " FAILED at check " + (count + 1) + " " + e.getClass().getSimpleName());
        } finally {
            prefs.edit().clear().commit();
            finish();
        }
    }
}

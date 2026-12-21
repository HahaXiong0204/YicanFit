package cn.shike.diary;

import android.Manifest;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Criteria;
import android.location.Location;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLStreamHandler;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.util.ArrayList;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** Runs only in the disposable, offline .flowqa variant installed by flow-check.ps1. */
public final class DiaryFlow extends Instrumentation {

    private static final String PACKAGE = "cn.shike.diary.flowqa";
    private static final String BREAKFAST = "早上吃了肠粉，肉的";
    private final ArrayList<String> created = new ArrayList<>();
    private final StringBuilder passed = new StringBuilder();
    private LocationManager manager;
    private WebView web;
    private volatile int requests;
    private volatile JSONObject input;
    private String current = "startup";

    @Override
    public void onCreate(Bundle args) {
        super.onCreate(args);
        start();
    }

    private void require(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private void done(String label) {
        passed.append("PASS ").append(label).append('\n');
    }

    private final class Fixture extends HttpsURLConnection {

        private final ByteArrayOutputStream data = new ByteArrayOutputStream();

        Fixture(URL url) {
            super(url);
        }

        public void disconnect() {}

        public void connect() {}

        public boolean usingProxy() {
            return false;
        }

        public String getCipherSuite() {
            return "";
        }

        public Certificate[] getLocalCertificates() {
            return null;
        }

        public Certificate[] getServerCertificates() {
            return null;
        }

        public int getResponseCode() {
            return 200;
        }

        public OutputStream getOutputStream() {
            return data;
        }

        public InputStream getInputStream() throws IOException {
            try {
                JSONObject body = new JSONObject(data.toString("UTF-8"));
                JSONObject message = body.getJSONArray("messages").getJSONObject(1);
                input = new JSONObject(message.getString("content"));
                requests++;
                boolean log = "log".equals(input.getString("mode"));
                JSONArray dishes = new JSONArray();
                if (log) dishes.put(new JSONObject().put("name", "肉肠粉"));
                JSONObject answer = new JSONObject()
                    .put("dishes", dishes)
                    .put("reply", log ? "测试早餐已分析，你吃了多少？" : "测试追问已分析。");
                JSONObject choice = new JSONObject().put(
                    "message",
                    new JSONObject().put("content", answer.toString())
                );
                String payload = new JSONObject().put("choices", new JSONArray().put(choice)).toString();
                return new ByteArrayInputStream(payload.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) {
                throw new IOException("unexpected model payload", e);
            }
        }
    }

    private void prepare(Context ctx) throws Exception {
        require(PACKAGE.equals(ctx.getPackageName()), "not the test package");
        require(
            ctx.checkSelfPermission(Manifest.permission.INTERNET) != PackageManager.PERMISSION_GRANTED,
            "test variant must be offline"
        );
        URL.setURLStreamHandlerFactory(protocol ->
            "https".equals(protocol)
                ? new URLStreamHandler() {
                    @Override
                    protected URLConnection openConnection(URL url) throws IOException {
                        if (!"fixture.invalid".equals(url.getHost())) throw new IOException("offline test");
                        return new Fixture(url);
                    }
                }
                : null
        );
        SharedPreferences prefs = ctx.getSharedPreferences("journal", 0);
        require(prefs.getAll().isEmpty(), "unexpected prior QA journal");
        require(
            prefs.edit().putString("state", "{\"useGoal\":\"fitness\",\"weatherDisabled\":true}").commit(),
            "journal fixture"
        );
        ServicePreferences settings = new ServicePreferences(prefs);
        require(
            settings
                .saveAi(ServicePreferences.Slot.MEALS, "https://fixture.invalid/v1", "fixture", "")
                .isEmpty(),
            "service fixture"
        );
        manager = ctx.getSystemService(LocationManager.class);
        require(
            manager != null && manager.isLocationEnabled() && PreciseLocation.allowed(ctx),
            "test device location disabled"
        );
        mockProviders();
    }

    @SuppressWarnings("deprecation")
    private void mockProviders() {
        for (String name : new String[] { "gps", "fused", "network" }) {
            manager.addTestProvider(
                name,
                false,
                false,
                false,
                false,
                false,
                false,
                false,
                Criteria.POWER_LOW,
                Criteria.ACCURACY_FINE
            );
            created.add(name);
            manager.setTestProviderEnabled(name, true);
        }
    }

    private void fix(float metres) {
        Location location = new Location("network");
        location.setLatitude(22.55);
        location.setLongitude(114.05);
        location.setAccuracy(metres);
        location.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
        location.setTime(System.currentTimeMillis());
        manager.setTestProviderLocation("network", location);
    }

    private WebView findWeb(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView match = findWeb(group.getChildAt(i));
                if (match != null) return match;
            }
        }
        return null;
    }

    private String evaluate(String expression) throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        runOnMainSync(() -> web.evaluateJavascript(expression, result::complete));
        return result.get(8, TimeUnit.SECONDS);
    }

    private void act(String statement) throws Exception {
        String result = evaluate(
            "(()=>{try{" + statement + ";return true}catch(e){return e.name+': '+e.message}})()"
        );
        require("true".equals(result), "fixture JS failed " + result);
    }

    private void until(String label, String test, int seconds) throws Exception {
        current = label;
        long end = SystemClock.elapsedRealtime() + 1000L * seconds;
        do {
            if ("true".equals(evaluate("(()=>{try{return !!(" + test + ")}catch{return false}})()"))) return;
            SystemClock.sleep(120);
        } while (SystemClock.elapsedRealtime() < end);
        throw new AssertionError("timeout");
    }

    private void say(String text) throws Exception {
        act(
            "$('say').value=" +
                JSONObject.quote(text) +
                ";buddyTyping();document.querySelector('.buddy-send').click()"
        );
    }

    private void chat(Context ctx) throws Exception {
        Activity a = startActivitySync(
            new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        );
        runOnMainSync(() -> web = findWeb(a.getWindow().getDecorView()));
        require(web != null, "WebView missing");
        until(
            "WebView",
            "document.readyState==='complete'&&typeof window.nativeEvent==='function'&&typeof releaseWorkoutFocus==='function'&&!!onlineBuddy()",
            25
        );
        act("visit('chat')");
        until("service badge", "document.querySelector('.buddy-service.on')", 3);
        say(BREAKFAST);
        until(
            "online breakfast",
            "!busyAI&&state.messages.at(-1)?.online&&document.querySelector('.buddy-review')",
            8
        );
        require(
            requests == 1 &&
                BREAKFAST.equals(input.getString("question")) &&
                "早餐".equals(input.getString("slot")),
            "meal AI fallback"
        );
        until("one dish", "!meals().length&&mealBatch.rows.length===1&&mealBatch.rows[0].name==='肉肠粉'", 3);
        done("configured plan AI -> WebView -> Android -> one editable breakfast");
        say("这份热量怎么算的？");
        until("follow-up", "!busyAI&&state.messages.at(-1).text==='测试追问已分析。'", 6);
        require(
            requests == 2 &&
                input.getJSONArray("draft").length() == 1 &&
                input.getJSONObject("recorded").getJSONArray("items").length() == 0,
            "draft leaked into journal"
        );
        say("只吃了半份");
        until(
            "portion",
            "mealBatch.rows[0].g===100&&document.querySelectorAll('.buddy-review').length===1",
            3
        );
        act(
            "[...document.querySelectorAll('.buddy-review button')].find(b=>b.innerText.includes('确认记入')).click()"
        );
        until("journal", "meals().length===1&&energy(today())===125&&!mealBatch", 4);
        JSONObject journal = new JSONObject(ctx.getSharedPreferences("journal", 0).getString("state", ""));
        require(
            journal.getJSONArray("meals").length() == 1 && requests == 2,
            "local commit or request count"
        );
        done("ask about calories -> change portion -> persist exactly one meal");
        say("分析最近七天的饮食");
        until("review", "!busyAI&&state.messages.at(-1).online", 6);
        require(
            requests == 3 &&
                input.getJSONObject("period").getJSONArray("days").getJSONObject(6).getInt("kcal") == 125,
            "wrong period"
        );
        act("toggleBuddyOnline(false)");
        say("分析今天的饮食");
        require(
            requests == 3 &&
                "true".equals(evaluate("!busyAI&&!onlineBuddy()")) &&
                !new ServicePreferences(ctx.getSharedPreferences("journal", 0)).buddyEnabled(),
            "opt-out"
        );
        done("seven-day analysis and persistent opt-out");
    }

    private void location(long mockedAt) throws Exception {
        // Let passive provider cache entries from before the test become stale.
        long remaining = mockedAt + 12500 - SystemClock.elapsedRealtime();
        if (remaining > 0) SystemClock.sleep(remaining);
        current = "open location";
        act("visit('today');weatherPlaceSheet();askPlace()");
        until("pending", "locationContext==='place'", 4);
        SystemClock.sleep(450);
        fix(115);
        until("weak signal", "!nearbyOrigin&&$('cityHits').innerText.includes('信号较弱')", 6);
        until(
            "location timeout",
            "!locationContext&&!nearbyOrigin&&$('cityHits').innerText.includes('室内')",
            9
        );
        done("reject 115 m, show weak signal and stop waiting");
        act("askPlace()");
        SystemClock.sleep(480);
        fix(19);
        until("network location", "!locationContext&&nearbyOrigin?.accuracy===19&&state.followWeather", 6);
        require(
            "true".equals(evaluate("!('lat' in state.weatherPlace)&&!('lon' in state.weatherPlace)")),
            "stored raw coordinates"
        );
        done("accept 19 m network fix without GPS, no saved weather coordinates");
    }

    @Override
    public void onStart() {
        boolean ok = false;
        try {
            Context ctx = getTargetContext();
            prepare(ctx);
            long mockedAt = SystemClock.elapsedRealtime();
            chat(ctx);
            location(mockedAt);
            ok = true;
        } catch (Throwable error) {
            passed.append("Failed at ").append(current).append(" - ").append(error).append('\n');
        } finally {
            for (String name : created) {
                try {
                    manager.removeTestProvider(name);
                } catch (RuntimeException e) {
                    ok = false;
                    passed.append("provider cleanup failed\n");
                }
            }
            Bundle out = new Bundle();
            out.putString("stream", "\n" + passed + (ok ? "PASS DiaryFlow\n" : "FAILED DiaryFlow\n"));
            finish(ok ? Activity.RESULT_OK : Activity.RESULT_CANCELED, out);
        }
    }
}

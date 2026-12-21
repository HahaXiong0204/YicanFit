package cn.shike.diary;

import android.app.*;
import android.content.*;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.text.InputType;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import androidx.exifinterface.media.ExifInterface;
import cn.shike.diary.ServicePreferences.Slot;
import java.io.*;
import java.net.URL;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

public class MainActivity extends Activity {

    private static final String ORIGIN = "https://journal.local/";
    private final ExecutorService jobs = Executors.newSingleThreadExecutor();
    private final FoodVision vision = new FoodVision();
    private WebView web;
    private WorkoutFocus workoutFocus;
    private SharedPreferences prefs;
    private Uri capture;
    private android.speech.tts.TextToSpeech tts;
    private String pendingSpeech = "";
    private boolean speechReady, ready, speechFailed;
    private final ExecutorService localJobs = Executors.newSingleThreadExecutor();
    private final java.util.concurrent.atomic.AtomicBoolean importing =
        new java.util.concurrent.atomic.AtomicBoolean();
    private volatile boolean cancelImport = false,
        generating = false;

    private void prepareModel(Uri source) {
        if (!importing.compareAndSet(false, true)) return;
        cancelImport = false;
        localJobs.execute(() -> {
            try {
                ModelStore.importModel(this, source, n -> emit("modelProgress", n), () -> cancelImport);
                emit("modelDone", "离线模型已就绪。");
            } catch (Exception e) {
                String s = e.getMessage();
                emit(
                    "modelError",
                    s != null && s.matches(".*[\u4e00-\u9fff].*")
                        ? s
                        : "下载或读取失败，可改为从手机导入模型。"
                );
            } finally {
                importing.set(false);
            }
        });
    }

    private static String clean(String s, int max) {
        return s.substring(0, Math.min(s.length(), max)).replace("<|", "〈|");
    }

    private final CommonDishes common = new CommonDishes();
    private String stepDate;
    private String vitalDate, vitalKey;
    private final ExecutorService forecastJobs = Executors.newFixedThreadPool(2);
    private final TrainingWeather weather = new TrainingWeather(this, forecastJobs, this::emit);
    private final MealRegions segmenter = new MealRegions();
    private final ExecutorService mealAiJobs = Executors.newSingleThreadExecutor();
    private final java.util.concurrent.atomic.AtomicBoolean mealAiBusy =
        new java.util.concurrent.atomic.AtomicBoolean();
    private ServicePreferences services;

    private JSONObject mealAiConfig() {
        return services.read(Slot.MEALS);
    }

    private void requestVital(String day, String key) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            emit("error", "读取设备数据需要 Android 14 及以上的健康连接，可手动填写。");
            return;
        }
        String permission;
        switch (key) {
            case "sleep":
                permission = "READ_SLEEP";
                break;
            case "rhr":
                permission = "READ_RESTING_HEART_RATE";
                break;
            case "hrv":
                permission = "READ_HEART_RATE_VARIABILITY";
                break;
            case "vo":
                permission = "READ_VO2_MAX";
                break;
            default:
                return;
        }
        permission = "android.permission.health." + permission;
        if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
            vitalDate = day;
            vitalKey = key;
            requestPermissions(new String[] { permission }, 48);
            return;
        }
        try {
            new VitalReader(
                this,
                day,
                n -> emit("vital", day + "|" + key + "|" + n),
                msg -> emit("error", msg)
            ).read(key);
        } catch (Exception e) {
            emit("error", "健康连接暂不可用，可以手动填写。");
        }
    }

    private void recognizeWithMealAi(String path, int id) {
        JSONObject result = new JSONObject();
        try {
            result.put("path", path).put("id", id);
        } catch (JSONException impossible) {
            return;
        }
        JSONObject config = mealAiConfig();
        String endpoint = config.optString("endpoint");
        if (!path.matches("photos/[a-f0-9-]{36}\\.jpg") || endpoint.isEmpty()) {
            emitMealAiError(result, "请先配置视觉模型，并选择一张餐照。");
            return;
        }
        File photo = new File(getFilesDir(), path);
        if (!photo.isFile()) {
            emitMealAiError(result, "这张照片已不可用，请重新选择。");
            return;
        }
        if (!mealAiBusy.compareAndSet(false, true)) {
            emitMealAiError(result, "上一次识别仍在进行，请稍后再试。");
            return;
        }
        mealAiJobs.execute(() -> {
            try {
                JSONArray dishes = MealAI.recognize(
                    MealAI.endpoint(endpoint),
                    config.optString("model"),
                    config.optString("key"),
                    photo
                );
                emit("mealAiResult", result.put("dishes", dishes));
            } catch (MealAI.ServiceError e) {
                String message;
                if (e.status == 401 || e.status == 403) message = "服务拒绝访问，请检查 API 密钥和模型权限。";
                else if (e.status == 429) message = "服务限流或额度不足，请检查账户或稍后再试。";
                else if (e.status == 404 || e.status == 400 || e.status == 422) message =
                    "请检查接口地址、模型名称及其图片输入支持。";
                else message = "视觉服务暂不可用，请稍后再试。";
                emitMealAiError(result, message);
            } catch (java.net.SocketTimeoutException e) {
                emitMealAiError(result, "识别超时，可以稍后再试。");
            } catch (JSONException e) {
                emitMealAiError(result, "服务返回的识别结果无法读取，可以重试或更换模型。");
            } catch (Exception e) {
                emitMealAiError(result, "无法连接视觉服务，请检查网络和 HTTPS 地址。");
            } finally {
                mealAiBusy.set(false);
            }
        });
    }

    private void emitMealAiError(JSONObject result, String message) {
        try {
            emit("mealAiResult", result.put("error", message));
        } catch (JSONException ignored) {}
    }

    private JSONObject planAiConfig() {
        JSONObject cfg = mealAiConfig();
        // A dedicated meal/plan service takes priority. Disconnecting it is an opt-out.
        if (services.configured(Slot.MEALS) || prefs.getBoolean("personalAiDisabled", false)) return cfg;
        JSONObject chat = services.read(Slot.CHAT);
        String url = chat.optString("endpoint"),
            name = chat.optString("model");
        if (url.isEmpty() || name.isEmpty()) return cfg;
        try {
            return new JSONObject()
                .put("endpoint", MealAI.endpoint(url).toASCIIString())
                .put("model", name)
                .put("key", chat.optString("key"))
                .put("fromChat", true);
        } catch (IllegalArgumentException | JSONException ex) {
            return cfg;
        }
    }

    private void reviewPlan(String plan, int id) {
        JSONObject config = planAiConfig();
        JSONObject result = new JSONObject();
        try {
            result.put("id", id);
        } catch (JSONException impossible) {
            return;
        }
        if (config.optString("endpoint").isEmpty() || plan.length() > 24000 || plan.trim().isEmpty()) {
            emitPlanError(result, "请先配置 AI 服务，并检查计划资料。");
            return;
        }
        if (!mealAiBusy.compareAndSet(false, true)) {
            emitPlanError(result, "AI 正在处理另一项请求，请稍后重试。");
            return;
        }
        mealAiJobs.execute(() -> {
            String message = null;
            try {
                JSONObject week = MealAI.generatePlanBlock(
                    MealAI.endpoint(config.getString("endpoint")),
                    config.getString("model"),
                    config.optString("key"),
                    plan
                );
                result.put("week", week);
            } catch (MealAI.ServiceError e) {
                message = e.status == 401 || e.status == 403
                    ? "请检查 API 密钥和模型权限。"
                    : e.status == 429
                        ? "服务限流或额度不足。"
                        : "AI 服务暂不可用，请检查模型与接口。";
            } catch (JSONException e) {
                message = "服务未返回完整计划，可以重试。";
            } catch (Exception e) {
                message = "暂未生成计划，请检查网络或稍后重试。";
            } finally {
                mealAiBusy.set(false);
            }
            // Let the WebView submit a subsequent two-week block immediately.
            if (message != null) emitPlanError(result, message);
            else emit("planAiResult", result);
        });
    }

    private void emitPlanError(JSONObject result, String message) {
        try {
            emit("planAiResult", result.put("error", message));
        } catch (JSONException ignored) {}
    }

    private boolean startWaterAfterGrant;

    private void waterService(boolean on) {
        if (!on) {
            startWaterAfterGrant = false;
            stopService(new Intent(this, Hydration.class));
            return;
        }
        if (Hydration.next(this) == 0) {
            emit("error", "先启用并保存饮水时段。");
            return;
        }
        if (
            Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED
        ) {
            startWaterAfterGrant = true;
            requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 45);
            return;
        }
        if (!Hydration.allowed(this)) {
            emit("error", "请在系统通知设置中开启日记提醒。");
            return;
        }
        try {
            startForegroundService(new Intent(this, Hydration.class));
        } catch (RuntimeException ex) {
            emit("error", "系统暂未允许常驻提醒，请在应用前台重试。");
        }
    }

    private void openOptions(Intent intent) {
        try {
            startActivity(intent);
        } catch (Exception ex) {
            try {
                startActivity(
                    new Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName())
                    )
                );
            } catch (Exception ignored) {
                emit("error", "请到系统设置查看此应用的权限。");
            }
        }
    }

    private void requestSteps(String day) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            emit("error", "系统步数同步需要 Android 14 或更高版本及健康连接。");
            return;
        }
        stepDate = day;
        if (
            checkSelfPermission("android.permission.health.READ_STEPS") != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(new String[] { "android.permission.health.READ_STEPS" }, 43);
            return;
        }
        try {
            StepReader.read(this, day, s -> emit("steps", s), s -> emit("error", s));
        } catch (Exception e) {
            emit("error", "健康连接暂不可用。");
        }
    }

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("journal", 0);
        services = new ServicePreferences(prefs);
        jobs.execute(() -> {
            for (Slot slot : Slot.values()) services.read(slot);
        });
        capture = Uri.parse("content://cn.shike.diary.camera/meal.jpg");
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(Color.rgb(246, 247, 248));
            getWindow().setNavigationBarColor(Color.WHITE);
            getWindow()
                .getDecorView()
                .setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                );
        }
        final MapTiles streetTiles = new MapTiles(getCacheDir());
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(251, 253, 249));
        workoutFocus = new WorkoutFocus(this, web);
        WebSettings s = web.getSettings();
        // Local app shell only. Block arbitrary navigation, frames and file/content URLs.
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setGeolocationEnabled(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(
            Math.max(100, Math.min(130, Math.round(getResources().getConfiguration().fontScale * 100)))
        );
        s.setJavaScriptEnabled(true);
        WebView.setWebContentsDebuggingEnabled(
            (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0
        );
        web.setWebViewClient(
            new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                    return true;
                }

                @Override
                public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                    String path = req.getUrl().getPath();
                    if (
                        !"https".equals(req.getUrl().getScheme()) || !"GET".equals(req.getMethod())
                    ) return empty();
                    if (
                        !req.isForMainFrame() && DiningPlaces.allowedPhoto(req.getUrl().toString())
                    ) return null;
                    if (
                        !"journal.local".equals(req.getUrl().getAuthority()) ||
                        path == null ||
                        path.contains("..")
                    ) return empty();
                    if (req.isForMainFrame() && !"/index.html".equals(path)) return empty();
                    try {
                        if (path.matches("/photos/[a-f0-9-]+\\.jpg")) return new WebResourceResponse(
                            "image/jpeg",
                            null,
                            new FileInputStream(new File(getFilesDir(), path.substring(1)))
                        );
                        if (path.startsWith(MapTiles.PREFIX)) {
                            if (req.getUrl().getQuery() != null) return empty();
                            byte[] tile = streetTiles.get(path);
                            if (tile == null) return empty();
                            return new WebResourceResponse("image/png", null, new ByteArrayInputStream(tile));
                        }
                        if (!path.matches("/[a-zA-Z0-9_.-]+|/vendor/leaflet[.](css|js)")) return empty();
                        String type = path.endsWith(".js")
                            ? "application/javascript"
                            : path.endsWith(".css")
                                ? "text/css"
                                : path.endsWith(".png")
                                    ? "image/png"
                                    : path.endsWith(".webp")
                                        ? "image/webp"
                                        : path.endsWith(".html")
                                            ? "text/html"
                                            : "text/plain";
                        if (path.endsWith(".ttf")) type = "font/ttf";
                        if (type.equals("text/plain")) return empty();
                        return new WebResourceResponse(
                            type,
                            type.startsWith("text/") || type.contains("javascript") ? "UTF-8" : null,
                            getAssets().open(path.substring(1))
                        );
                    } catch (Exception e) {
                        return empty();
                    }
                }

                private WebResourceResponse empty() {
                    return new WebResourceResponse(
                        "text/plain",
                        "UTF-8",
                        404,
                        "Missing",
                        Collections.emptyMap(),
                        new ByteArrayInputStream(new byte[0])
                    );
                }

                @Override
                public void onPageFinished(WebView v, String url) {
                    ready = true;
                    openReminder(getIntent());
                }
            }
        );
        web.addJavascriptInterface(new Bridge(), "Phone");
        web.loadUrl(ORIGIN + "index.html");
    }

    private void emit(String event, Object value) {
        String js =
            "window.nativeEvent&&window.nativeEvent(" +
            JSONObject.quote(event) +
            "," +
            JSONObject.quote(String.valueOf(value)) +
            ")";
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed()) web.evaluateJavascript(js, null);
        });
    }

    private void startSystem(Intent i, int code) {
        try {
            startActivityForResult(i, code);
        } catch (ActivityNotFoundException e) {
            emit("error", "手机没有可用的对应服务，请选择其他输入方式。");
        }
    }

    private String pendingTrack;
    private String outgoingTrail;

    private void chooseTrailFile(Uri uri, boolean write) {
        String trail = outgoingTrail;
        outgoingTrail = null;
        if (
            uri == null ||
            !"content".equals(uri.getScheme()) ||
            "cn.shike.diary.camera".equals(uri.getAuthority())
        ) {
            emit("error", "请选择系统文件应用中的路线。");
            return;
        }
        jobs.execute(() -> {
            try {
                if (write) {
                    if (trail == null) throw new IOException("Cancelled");
                    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                        if (out == null) throw new IOException();
                        out.write(trail.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    }
                    emit("trailSaved", "");
                    return;
                }
                try (
                    InputStream in = getContentResolver().openInputStream(uri);
                    ByteArrayOutputStream out = new ByteArrayOutputStream()
                ) {
                    if (in == null) throw new IOException();
                    int n;
                    byte[] block = new byte[8192];
                    while ((n = in.read(block)) != -1) {
                        if (out.size() + n > 3000000) {
                            emit("error", "请选择 3 MB 以内的 GPX 文件。");
                            return;
                        }
                        out.write(block, 0, n);
                    }
                    emit("trail", out.toString("UTF-8"));
                }
            } catch (Exception ex) {
                emit("error", write ? "保存失败，请重新选择存储位置。" : "暂时无法读取这个文件。");
            }
        });
    }

    private void showScore(String png) {
        if (png == null || png.length() > 4500000 || !png.startsWith("iVBORw0KGgo")) {
            emit("error", "分享图无效。");
            return;
        }
        jobs.execute(() -> {
            try {
                File root = getCacheDir();
                File[] stale = root.listFiles((dir, name) -> name.matches("score-[a-z0-9-]{36}[.]png"));
                if (stale != null) for (File f : stale)
                    if (f.lastModified() < System.currentTimeMillis() - 86400000L) f.delete();
                String name = "score-" + UUID.randomUUID() + ".png";
                try (FileOutputStream out = new FileOutputStream(new File(root, name))) {
                    out.write(android.util.Base64.decode(png, android.util.Base64.NO_WRAP));
                }
                Uri u = Uri.parse("content://cn.shike.diary.camera/" + name);
                Intent share = new Intent(Intent.ACTION_SEND)
                    .setType("image/png")
                    .putExtra(Intent.EXTRA_STREAM, u);
                share.setClipData(ClipData.newRawUri("成绩卡", u));
                share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    try {
                        startActivity(Intent.createChooser(share, "分享成绩卡"));
                    } catch (RuntimeException ex) {
                        emit("error", "暂时不能分享图片，请尝试文字分享。");
                    }
                });
            } catch (Exception ex) {
                emit("error", "成绩卡生成失败。");
            }
        });
    }

    private void requestTrack(String options, boolean ask) {
        try {
            JSONObject input = new JSONObject(options);
            if (
                !input.optString("mode").matches("run|cycle|walk|hike|trail")
            ) throw new IllegalArgumentException();
            if (!input.optBoolean("resume") && TrackService.hasRecord(this)) {
                emit("trackReady", "");
                return;
            }
            if (!TrackService.allowed(this)) {
                if (ask) {
                    pendingTrack = options;
                    PreciseLocation.request(this, 47);
                } else emit("trackProblem", "需要精确位置才能画路线。可以改用室内计时，或在设置中授权。");
                return;
            }
            if (!TrackService.gpsOn(this)) {
                emit("trackProblem", "请打开手机定位，或改用室内计时。");
                return;
            }
            String action = input.optBoolean("resume") ? "resume" : "begin";
            if (TrackService.active != null) TrackService.active.command(action);
            else startForegroundService(
                new Intent(this, TrackService.class).setAction(action).putExtra("options", options)
            );
            emit("trackReady", "");
        } catch (RuntimeException | JSONException e) {
            emit("trackProblem", "暂时无法开始定位。请在前台重试。");
        }
    }

    public final class Bridge {

        @JavascriptInterface
        public void requestWorkoutFocus() {
            runOnUiThread(workoutFocus::ask);
        }

        @JavascriptInterface
        public void endWorkoutFocus() {
            runOnUiThread(workoutFocus::finish);
        }

        @JavascriptInterface
        public void showMapLicense() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(MapTiles.CREDIT)));
                } catch (ActivityNotFoundException e) {
                    emit("error", "地图数据许可见 www.openstreetmap.org/copyright");
                }
            });
        }

        @JavascriptInterface
        public String exerciseClip(String key) {
            if (key == null || !key.matches("[a-z0-9]{2,14}")) return "";
            try (
                InputStream in = getAssets().open("films/" + key + ".mp4");
                ByteArrayOutputStream out = new ByteArrayOutputStream()
            ) {
                byte[] bytes = new byte[16384];
                int n;
                while ((n = in.read(bytes)) != -1) {
                    if (out.size() + n > 2 * 1024 * 1024) return "";
                    out.write(bytes, 0, n);
                }
                return android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP);
            } catch (IOException e) {
                return "";
            }
        }

        @JavascriptInterface
        public void shareScore(String png) {
            showScore(png);
        }

        @JavascriptInterface
        public void importTrail() {
            runOnUiThread(() ->
                startSystem(
                    new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*"),
                    51
                )
            );
        }

        @JavascriptInterface
        public void exportTrail(String text) {
            if (
                text == null ||
                text.length() > 900000 ||
                !text.startsWith("<?xml") ||
                !text.endsWith("</gpx>")
            ) {
                emit("error", "路线暂时不能导出。");
                return;
            }
            runOnUiThread(() -> {
                outgoingTrail = text;
                startSystem(
                    new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/gpx+xml")
                        .putExtra(Intent.EXTRA_TITLE, "一餐日记-路线.gpx"),
                    52
                );
            });
        }

        @JavascriptInterface
        public void startTrack(String options) {
            runOnUiThread(() -> requestTrack(options, true));
        }

        @JavascriptInterface
        public String track(boolean path) {
            return TrackService.read(MainActivity.this, path);
        }

        @JavascriptInterface
        public void changeTrack(String action) {
            runOnUiThread(() -> {
                TrackService t = TrackService.active;
                if (t != null && action.matches("pause|finish|voice|resume")) {
                    if (
                        "resume".equals(action) &&
                        (!TrackService.allowed(MainActivity.this) || !TrackService.gpsOn(MainActivity.this))
                    ) {
                        emit("trackProblem", "请在系统设置打开精确定位。");
                        return;
                    }
                    t.command(action);
                }
            });
        }

        @JavascriptInterface
        public void clearTrack(String id) {
            TrackService.clear(MainActivity.this, id);
        }

        @JavascriptInterface
        public void trackOptions(boolean app) {
            runOnUiThread(() ->
                openOptions(
                    app
                        ? new Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName())
                        )
                        : new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
                )
            );
        }

        @JavascriptInterface
        public void keepAwake(boolean value) {
            runOnUiThread(() -> {
                if (value) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void stopSpeaking() {
            runOnUiThread(() -> {
                if (tts != null) tts.stop();
                pendingSpeech = "";
            });
        }

        @JavascriptInterface
        public String planAiInfo() {
            JSONObject config = planAiConfig();
            config.remove("key");
            return config.toString();
        }

        @JavascriptInterface
        public String mealAiInfo() {
            JSONObject config = mealAiConfig();
            try {
                return new JSONObject()
                    .put("endpoint", config.optString("endpoint"))
                    .put("model", config.optString("model"))
                    .put("unavailable", config.length() == 0 && services.configured(Slot.MEALS))
                    .put("savedKey", !config.optString("key").isEmpty())
                    .toString();
            } catch (JSONException e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public String saveMealAi(String url, String model, String key) {
            return services.saveAi(Slot.MEALS, url, model, key);
        }

        @JavascriptInterface
        public boolean clearMealAi() {
            return services.write(Slot.MEALS, null);
        }

        @JavascriptInterface
        public void recognizeMealAi(String path, int id) {
            recognizeWithMealAi(path, id);
        }

        @JavascriptInterface
        public void requestPlanReview(String plan, int id) {
            reviewPlan(plan, id);
        }

        @JavascriptInterface
        public boolean hasAmapKey() {
            return !services.read(Slot.MAP).optString("key").isEmpty();
        }

        @JavascriptInterface
        public boolean setAmapKey(String key) {
            if (key == null || (!key.isEmpty() && !key.matches("[a-zA-Z0-9]{20,80}"))) return false;
            try {
                return services.write(Slot.MAP, key.isEmpty() ? null : new JSONObject().put("key", key));
            } catch (JSONException invalid) {
                return false;
            }
        }

        @JavascriptInterface
        public void diningMap(int type) {
            runOnUiThread(() -> {
                try {
                    startActivity(
                        new Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse(
                                type == 0
                                    ? "https://www.openstreetmap.org/copyright"
                                    : "geo:0,0?q=" + Uri.encode("附近餐厅")
                            )
                        )
                    );
                } catch (Exception ex) {
                    emit("error", "请在地图应用中搜索附近餐厅。");
                }
            });
        }

        @JavascriptInterface
        public boolean hasWeatherPermission() {
            return PreciseLocation.allowed(MainActivity.this);
        }

        @JavascriptInterface
        public void routeToDining(String raw) {
            runOnUiThread(() -> {
                try {
                    if (!isFinishing() && !isDestroyed()) DiningNavigation.open(
                        MainActivity.this,
                        new JSONObject(raw)
                    );
                } catch (JSONException | IllegalArgumentException ex) {
                    emit("error", "位置不完整，请重新选择目的地。");
                }
            });
        }

        @JavascriptInterface
        public void nearDining(double lat, double lon, int id) {
            String key = services.read(Slot.MAP).optString("key");
            forecastJobs.execute(() -> {
                try {
                    if (!PreciseLocation.allowed(MainActivity.this)) {
                        emit(
                            "nearbyList",
                            new JSONObject().put("id", id).put("error", "查找附近门店需要精确位置权限。")
                        );
                        return;
                    }
                    emit("nearbyList", DiningPlaces.nearby(lat, lon, key).put("id", id));
                } catch (Exception ex) {
                    try {
                        emit(
                            "nearbyList",
                            new JSONObject()
                                .put("id", id)
                                .put(
                                    "error",
                                    key.isEmpty()
                                        ? "地图暂不可用，请手动添加或切换地图来源。"
                                        : "高德查询失败，请检查服务 Key 或切换地图来源。"
                                )
                        );
                    } catch (JSONException ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void diningAdvice(String data, int id) {
            JSONObject config = mealAiConfig();
            if (
                data == null ||
                data.length() > 6500 ||
                config.optString("endpoint").isEmpty() ||
                !mealAiBusy.compareAndSet(false, true)
            ) {
                try {
                    emit(
                        "nearbyAdvice",
                        new JSONObject()
                            .put("id", id)
                            .put("error", "请检查 AI 配置，或等上一项请求结束后重试。")
                    );
                } catch (JSONException ignored) {}
                return;
            }
            mealAiJobs.execute(() -> {
                try {
                    JSONObject result = MealAI.dining(
                        MealAI.endpoint(config.getString("endpoint")),
                        config.getString("model"),
                        config.optString("key"),
                        data
                    );
                    emit("nearbyAdvice", new JSONObject().put("id", id).put("advice", result));
                } catch (Exception ex) {
                    try {
                        emit(
                            "nearbyAdvice",
                            new JSONObject().put("id", id).put("error", "未取得有效搭配。可重试或手动选择。")
                        );
                    } catch (JSONException ignored) {}
                } finally {
                    mealAiBusy.set(false);
                }
            });
        }

        @JavascriptInterface
        public void citySearch(String name, int id) {
            weather.cities(name, id);
        }

        @JavascriptInterface
        public void weatherAt(double lat, double lon, int id) {
            weather.forecast(lat, lon, id);
        }

        @JavascriptInterface
        public void weatherLocation(int request, boolean ask) {
            runOnUiThread(() -> weather.locate(request, ask));
        }

        @JavascriptInterface
        public void cancelWeatherLocation() {
            runOnUiThread(weather::stop);
        }

        @JavascriptInterface
        public void hydration(String config, String schedules) {
            prefs.edit().putString("hydration", config).putString("schedules", schedules).apply();
            runOnUiThread(() -> {
                Reminders.channel(MainActivity.this);
                Reminders.schedule(MainActivity.this);
                if (Hydration.next(MainActivity.this) == 0) waterService(false);
                else if (
                    Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission("android.permission.POST_NOTIFICATIONS") !=
                    PackageManager.PERMISSION_GRANTED
                ) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 42);
            });
        }

        // Progress updates may cancel or reinstate today's remaining alarms, without prompting again.
        @JavascriptInterface
        public void syncWater(String config) {
            prefs.edit().putString("hydration", config).apply();
            runOnUiThread(() -> Hydration.schedule(MainActivity.this));
        }

        @JavascriptInterface
        public String waterInfo() {
            try {
                return new JSONObject()
                    .put("running", Hydration.running)
                    .put("notification", Hydration.allowed(MainActivity.this))
                    .put(
                        "battery",
                        getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())
                    )
                    .put("next", Hydration.next(MainActivity.this))
                    .toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void waterSession(boolean on) {
            runOnUiThread(() -> waterService(on));
        }

        @JavascriptInterface
        public void systemOptions(String which) {
            runOnUiThread(() ->
                openOptions(
                    which.equals("battery")
                        ? new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                        : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(
                            Settings.EXTRA_APP_PACKAGE,
                            getPackageName()
                        )
                )
            );
        }

        @JavascriptInterface
        public String load() {
            return prefs.getString("state", "");
        }

        @JavascriptInterface
        public boolean save(String state, String day, String summary, boolean hit, boolean pause) {
            SharedPreferences.Editor previous = prefs
                .edit()
                .putString("state", prefs.getString("state", ""))
                .putString("today", prefs.getString("today", ""))
                .putString("summary", prefs.getString("summary", ""))
                .putBoolean("atTarget", prefs.getBoolean("atTarget", false))
                .putBoolean("pause", prefs.getBoolean("pause", false));
            boolean ok = prefs
                .edit()
                .putString("state", state)
                .putString("today", day)
                .putString("summary", summary)
                .putBoolean("atTarget", hit)
                .putBoolean("pause", pause)
                .commit();
            if (!ok) {
                previous.apply();
                return false;
            }
            try {
                JournalWidget.refresh(MainActivity.this);
            } catch (RuntimeException e) {
                android.util.Log.w("JournalWidget", "Widget refresh failed", e);
            }
            return true;
        }

        @JavascriptInterface
        public void photo(boolean camera) {
            runOnUiThread(() -> {
                if (camera) {
                    Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(
                        MediaStore.EXTRA_OUTPUT,
                        capture
                    );
                    i.setClipData(ClipData.newRawUri("meal", capture));
                    i.addFlags(
                        Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION
                    );
                    startSystem(i, 20);
                } else startSystem(
                    new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/*"),
                    21
                );
            });
        }

        @JavascriptInterface
        public void voice() {
            runOnUiThread(() ->
                startSystem(
                    new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(
                            RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                        )
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN")
                        .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true),
                    22
                )
            );
        }

        @JavascriptInterface
        public boolean notificationAllowed() {
            return getSystemService(NotificationManager.class).areNotificationsEnabled();
        }

        @JavascriptInterface
        public void reminder(String time, String body) {
            prefs.edit().putString("reminder", time).putString("remindText", body).apply();
            runOnUiThread(() -> {
                Reminders.channel(MainActivity.this);
                if (
                    !time.isEmpty() &&
                    Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission("android.permission.POST_NOTIFICATIONS") !=
                    PackageManager.PERMISSION_GRANTED
                ) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 42);
                Reminders.schedule(MainActivity.this);
            });
        }

        @JavascriptInterface
        public String pauseStatus() {
            String list = Settings.Secure.getString(
                getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            return String.valueOf(list != null && list.contains(getPackageName() + "/"));
        }

        @JavascriptInterface
        public void pauseSettings() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        }

        @JavascriptInterface
        public void share(String message) {
            runOnUiThread(() ->
                startActivity(
                    Intent.createChooser(
                        new Intent(Intent.ACTION_SEND)
                            .setType("text/plain")
                            .putExtra(Intent.EXTRA_TEXT, message),
                        "分享日记摘要"
                    )
                )
            );
        }

        @JavascriptInterface
        public void steps(String day) {
            runOnUiThread(() -> requestSteps(day));
        }

        @JavascriptInterface
        public void readVital(String day, String key) {
            if (day != null && key != null) runOnUiThread(() -> requestVital(day, key));
        }

        @JavascriptInterface
        public String localStatus() {
            return !ModelStore.supported()
                ? "unsupported"
                : ModelStore.file(MainActivity.this).length() == ModelStore.SIZE
                    ? "ready"
                    : "missing";
        }

        @JavascriptInterface
        public void importModel() {
            runOnUiThread(() ->
                startSystem(
                    new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*"),
                    33
                )
            );
        }

        @JavascriptInterface
        public void downloadModel() {
            prepareModel(null);
        }

        @JavascriptInterface
        public void cancelImport() {
            cancelImport = true;
        }

        @JavascriptInterface
        public void stopLocal() {
            if (generating) try {
                LocalChat.cancel();
            } catch (LinkageError ignored) {}
        }

        @JavascriptInterface
        public void askLocal(String q, String context, String history) {
            if (generating) return;
            generating = true;
            localJobs.execute(() -> {
                try {
                    String prompt =
                        "<|im_start|>system\n你是一餐日记的友好中文饮食搭子。用两三句话简短回答，仅根据记录，不诊断疾病，不鼓励节食，不声称已修改日记。<|im_end|>\n<|im_start|>user\n今天的记录：" +
                        clean(context, 170) +
                        "\n对话摘要：" +
                        clean(history, 160) +
                        "\n问题：" +
                        clean(q, 300) +
                        "<|im_end|>\n<|im_start|>assistant\n";
                    emit("localAnswer", LocalChat.ask(ModelStore.file(MainActivity.this), prompt));
                } catch (Exception | LinkageError e) {
                    emit("localAnswer", "当前设备暂时无法加载离线模型。");
                } finally {
                    generating = false;
                }
            });
        }

        @JavascriptInterface
        public void cancelLoggedMeals(int mask) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            for (int slot = 0; slot < 3; slot++) if ((mask & (1 << slot)) != 0) manager.cancel(
                Reminders.MEAL_BASE + slot
            );
        }

        @JavascriptInterface
        public void schedules(String config) {
            prefs.edit().putString("schedules", config).apply();
            runOnUiThread(() -> {
                Reminders.channel(MainActivity.this);
                Reminders.schedule(MainActivity.this);
                if (
                    !"{}".equals(config) &&
                    Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission("android.permission.POST_NOTIFICATIONS") !=
                    PackageManager.PERMISSION_GRANTED
                ) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 42);
            });
        }

        @JavascriptInterface
        public void speak(String text) {
            runOnUiThread(() -> {
                if (speechFailed || text == null || text.isEmpty() || isFinishing() || isDestroyed()) return;
                pendingSpeech = text;
                if (tts == null) {
                    tts = new android.speech.tts.TextToSpeech(MainActivity.this, status ->
                        runOnUiThread(() -> {
                            if (tts == null || isDestroyed()) return;
                            if (
                                status == android.speech.tts.TextToSpeech.SUCCESS &&
                                tts.setLanguage(Locale.SIMPLIFIED_CHINESE) >= 0
                            ) {
                                speechReady = true;
                                if (!pendingSpeech.isEmpty()) tts.speak(pendingSpeech, 0, null, "reply");
                            } else {
                                speechFailed = true;
                                emit("error", "本机暂无中文语音，跟练时可以看动作提示。");
                            }
                        })
                    );
                } else if (speechReady) tts.speak(text, 0, null, "reply");
            });
        }

        @JavascriptInterface
        public String aiName() {
            return services.read(Slot.CHAT).optString("model");
        }

        @JavascriptInterface
        public void configureAI() {
            runOnUiThread(() -> aiDialog());
        }

        @JavascriptInterface
        public void askAI(String query, String context) {
            jobs.execute(() -> complete(query, context));
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] result) {
        super.onRequestPermissionsResult(code, p, result);
        if (code == 48) {
            String key = vitalKey,
                day = vitalDate;
            vitalKey = null;
            vitalDate = null;
            if (
                result.length > 0 &&
                result[0] == PackageManager.PERMISSION_GRANTED &&
                key != null &&
                day != null
            ) requestVital(day, key);
            else emit("error", "未授权读取，可以手动填写。");
            return;
        }
        if (code == 47) {
            String options = pendingTrack;
            pendingTrack = null;
            if (options != null) requestTrack(options, false);
            return;
        }
        if (code == 44) {
            weather.permissionResult();
            return;
        }
        if (code == 45) {
            if (
                startWaterAfterGrant && result.length > 0 && result[0] == PackageManager.PERMISSION_GRANTED
            ) waterService(true);
            else emit("error", "未开启通知，可从系统设置中授权。");
            startWaterAfterGrant = false;
            return;
        }
        if (code == 43) {
            if (
                result.length > 0 && result[0] == PackageManager.PERMISSION_GRANTED && stepDate != null
            ) requestSteps(stepDate);
            else emit("error", "未获步数授权，可以继续手动记录活动。");
            return;
        }
        if (code == 42 && result.length > 0 && result[0] != 0) emit(
            "error",
            "通知权限未开启。可在系统应用设置中开启提醒。"
        );
    }

    @Override
    public void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == 51 || code == 52) {
            if (result == RESULT_OK && data != null) chooseTrailFile(data.getData(), code == 52);
            else outgoingTrail = null;
            return;
        }
        if (result != RESULT_OK) {
            if (code == 20 || code == 21) emit("photoCancel", "");
            return;
        }
        if (code == 22 && data != null) {
            ArrayList<String> lines = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (lines != null && !lines.isEmpty()) emit("voice", lines.get(0));
            return;
        }
        if (code == 33 && data != null && data.getData() != null) {
            prepareModel(data.getData());
            return;
        }
        if (code != 20 && code != 21) return;
        Uri uri = code == 20 ? capture : data == null ? null : data.getData();
        if (uri == null) {
            emit("error", "没有读到图片，请重试。");
            return;
        }
        emit("photoBusy", "");
        jobs.execute(() -> photoResult(uri));
    }

    private void photoResult(Uri uri) {
        try {
            BitmapFactory.Options opt = new BitmapFactory.Options();
            opt.inJustDecodeBounds = true;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                BitmapFactory.decodeStream(in, null, opt);
            }
            if (opt.outWidth <= 0 || opt.outHeight <= 0) throw new IOException();
            opt.inJustDecodeBounds = false;
            opt.inSampleSize = 1;
            while (Math.max(opt.outWidth, opt.outHeight) / opt.inSampleSize > 1400) opt.inSampleSize *= 2;
            Bitmap bmp;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                bmp = BitmapFactory.decodeStream(in, null, opt);
            }
            if (bmp == null) throw new IOException();
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                ExifInterface ex = new ExifInterface(in);
                Matrix matrix = new Matrix();
                int o = ex.getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
                if (o == 3 || o == 4) matrix.postRotate(180);
                if (o == 5 || o == 6) matrix.postRotate(90);
                if (o == 7 || o == 8) matrix.postRotate(-90);
                if (o == 2 || o == 4 || o == 5 || o == 7) matrix.postScale(-1, 1);
                if (!matrix.isIdentity()) bmp = Bitmap.createBitmap(
                    bmp,
                    0,
                    0,
                    bmp.getWidth(),
                    bmp.getHeight(),
                    matrix,
                    true
                );
            } catch (IOException ignored) {}
            File dir = new File(getFilesDir(), "photos");
            dir.mkdirs();
            File file = new File(dir, UUID.randomUUID() + ".jpg");
            try (OutputStream out = new FileOutputStream(file)) {
                bmp.compress(Bitmap.CompressFormat.JPEG, 80, out);
            }
            // Let the user check the original and enter items while local inference is running.
            emit("photoReady", "photos/" + file.getName());
            List<MealRegions.Region> regions;
            try {
                regions = segmenter.locate(this, bmp);
            } catch (Exception | LinkageError e) {
                android.util.Log.w("MealRegions", "Segmentation unavailable", e);
                regions = Collections.singletonList(new MealRegions.Region(new RectF(0, 0, 1, 1), 0, 0, 0));
            }
            JSONArray found = new JSONArray();
            for (MealRegions.Region region : regions) {
                Bitmap part = MealRegions.crop(bmp, region.box);
                LinkedHashSet<String> names = new LinkedHashSet<>();
                JSONArray leaders = new JSONArray();
                try {
                    List<DishPrediction> predictions = common.predict(this, part);
                    for (DishPrediction prediction : predictions) names.add(prediction.name);
                    DishPrediction.appendLeaders(leaders, predictions);
                } catch (Exception | LinkageError ignored) {}
                try {
                    List<DishPrediction> predictions = vision.predict(this, part);
                    for (DishPrediction prediction : predictions) {
                        if (names.size() >= 5) break;
                        names.add(prediction.name);
                    }
                    DishPrediction.appendLeaders(leaders, predictions);
                } catch (Exception | LinkageError ignored) {}
                RectF b = region.box;
                found.put(
                    new JSONObject()
                        .put("box", new JSONArray().put(b.left).put(b.top).put(b.right).put(b.bottom))
                        .put("group", region.group)
                        .put(
                            "leaders",
                            region.count >= 170 && region.primaryCount >= region.count * 0.72
                                ? leaders
                                : new JSONArray()
                        )
                        .put("labels", new JSONArray(names))
                );
                if (part != bmp) part.recycle();
            }
            emit("photo", new JSONObject().put("path", "photos/" + file.getName()).put("regions", found));
        } catch (Exception e) {
            emit("error", "图片读取失败，请换一张照片。");
        }
    }

    private void aiDialog() {
        LinearLayout fields = new LinearLayout(this);
        fields.setOrientation(LinearLayout.VERTICAL);
        int m = (int) (20 * getResources().getDisplayMetrics().density);
        fields.setPadding(m, 0, m, 0);
        TextView note = new TextView(this);
        note.setText(R.string.ai_chat_notice);
        fields.addView(note);
        EditText url = new EditText(this),
            model = new EditText(this),
            key = new EditText(this);
        JSONObject old = services.read(Slot.CHAT);
        url.setHint("完整 HTTPS 接口地址");
        model.setHint("模型名称");
        key.setHint(old.optString("key").isEmpty() ? R.string.ai_key_hint : R.string.ai_saved_key);
        key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        key.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        key.setSaveEnabled(false);
        for (EditText e : new EditText[] { url, model, key }) {
            e.setSingleLine(true);
            fields.addView(e);
        }
        url.setText(old.optString("endpoint"));
        model.setText(old.optString("model"));
        ScrollView scroll = new ScrollView(this);
        scroll.addView(fields);
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("问答服务")
            .setView(scroll)
            .setNegativeButton("取消", null)
            .setNeutralButton("断开", (d, w) -> {
                if (!services.write(Slot.CHAT, null)) {
                    emit("error", "断开失败，请重试。");
                    return;
                }
                emit("settings", "");
            })
            .setPositiveButton("保存", null)
            .create();
        dialog.setOnShowListener(ignored ->
            dialog
                .getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    String error = services.saveAi(
                        Slot.CHAT,
                        url.getText().toString(),
                        model.getText().toString(),
                        key.getText().toString()
                    );
                    if (!error.isEmpty()) {
                        key.setError(error);
                        key.requestFocus();
                        return;
                    }
                    dialog.dismiss();
                    emit("settings", "");
                })
        );
        dialog.show();
    }

    private void complete(String query, String context) {
        HttpsURLConnection c = null;
        try {
            JSONObject chat = services.read(Slot.CHAT);
            c = (HttpsURLConnection) MealAI.endpoint(chat.optString("endpoint")).toURL().openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(12000);
            c.setReadTimeout(45000);
            c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type", "application/json");
            String token = chat.optString("key");
            if (!token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
            c.setDoOutput(true);
            JSONArray messages = new JSONArray()
                .put(
                    new JSONObject()
                        .put("role", "system")
                        .put(
                            "content",
                            "你是一餐日记的中文饮食记录伙伴，简短回应。仅依据用户记录，不诊断或建议极端饮食。你不能修改任何记录。"
                        )
                )
                .put(new JSONObject().put("role", "user").put("content", context + "\n" + query));
            byte[] body = new JSONObject()
                .put("model", chat.optString("model"))
                .put("messages", messages)
                .put("max_tokens", 500)
                .toString()
                .getBytes("UTF-8");
            try (OutputStream o = c.getOutputStream()) {
                o.write(body);
            }
            if (c.getResponseCode() / 100 != 2) throw new IOException("HTTP " + c.getResponseCode());
            StringBuilder result = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                for (String line; (line = r.readLine()) != null && result.length() < 100000; ) result.append(
                    line
                );
            }
            emit(
                "answer",
                new JSONObject(result.toString())
                    .getJSONArray("choices")
                    .getJSONObject(0)
                    .getJSONObject("message")
                    .getString("content")
            );
        } catch (Exception e) {
            emit("answer", "模型连接失败，请检查服务地址、模型名称和服务商余额。");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.goBack ? window.goBack() : false", v -> {
            if (!"true".equals(v)) super.onBackPressed();
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (ready) openReminder(intent);
    }

    private void openReminder(Intent intent) {
        if (intent == null) return;
        String tab = intent.getStringExtra("journal_tab");
        if (tab != null && tab.matches("today|sports|habits|water|track|diet|buddy[012]")) {
            intent.removeExtra("journal_tab");
            emit("reminderTab", tab);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (ready) emit("resume", "");
    }

    @Override
    public void onUserInteraction() {
        super.onUserInteraction();
        if (workoutFocus != null) workoutFocus.userInteraction();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (workoutFocus != null) workoutFocus.windowChanged(focused);
    }

    @Override
    protected void onStop() {
        workoutFocus.background();
        weather.background();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        workoutFocus.release();
        weather.stop();
        forecastJobs.shutdownNow();
        mealAiJobs.shutdownNow();
        if (tts != null) tts.shutdown();
        cancelImport = true;
        if (generating) try {
            LocalChat.cancel();
        } catch (LinkageError ignored) {}
        localJobs.shutdown();
        jobs.execute(() -> {
            vision.close();
            common.close();
            segmenter.close();
        });
        jobs.shutdown();
        super.onDestroy();
    }
}

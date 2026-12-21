package cn.shike.diary;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.*;
import android.os.*;
import android.speech.tts.TextToSpeech;
import java.util.*;
import org.json.*;

/** Owner of a single outdoor session. No tracking before START or after PAUSE/FINISH. */
public final class TrackService extends Service implements LocationListener {

    static final String CHANNEL = "active_outdoor";
    private static final int NOTE = 371;
    static volatile TrackService active;
    private static volatile String latest = "",
        route = "[]";
    private static volatile long since = 0;
    private static final Object LOCK = new Object();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private LocationManager manager;
    private TextToSpeech voice;
    private Location last;
    private JSONArray path = new JSONArray(),
        laps = new JSONArray();
    private long started, carried, base, previousElapsed, lastFix, segmentStart;
    private int lastLap, goalMinutes, goalMetres, storyIndex;
    private double distance;
    private boolean paused, finished, quiet, ttsReady, goalDone, story;
    private String mode,
        identity,
        title,
        signal = "正在搜索信号",
        sessionDay;
    private String guidance = "";
    private int fixes;
    private boolean intervals, planned;
    private int intervalMark = -1;
    private JSONArray legs;
    private int planSeconds;

    private void setLegs(JSONArray steps) {
        if (steps == null || steps.length() < 3 || steps.length() > 40 || !"run".equals(mode)) return;
        int total = 0;
        for (int i = 0; i < steps.length(); i++) {
            int t = steps.optInt(i);
            if (t < 15 || t > 3600) return;
            total += t;
        }
        legs = steps;
        planSeconds = total;
        intervals = false;
        story = false;
    }

    private void guideLegs(long seconds) {
        int idx = 0,
            t = 0;
        while (idx < legs.length() && seconds >= (t += legs.optInt(idx))) idx++;
        if (idx == intervalMark || idx == legs.length()) return;
        intervalMark = idx;
        int remaining = (int) (t - seconds);
        String label = idx == 0
            ? "开始步行热身"
            : idx == legs.length() - 1
                ? "放慢速度，步行放松"
                : idx % 2 == 1
                    ? "轻松慢跑"
                    : "改为步行";
        guidance =
            label +
            "，" +
            (remaining >= 60 ? (remaining / 60) + "分钟" : "") +
            (remaining % 60 > 0 ? (remaining % 60) + "秒" : "");
        say(guidance);
    }

    private static SharedPreferences db(Context c) {
        return c.getSharedPreferences("motion_track", MODE_PRIVATE);
    }

    static boolean hasRecord(Context c) {
        return active != null || db(c).contains("snapshot");
    }

    static String read(Context c, boolean includePath) {
        synchronized (LOCK) {
            try {
                if (active != null && latest.isEmpty()) return "{}";
                boolean live = active != null;
                JSONObject o = new JSONObject(live ? latest : db(c).getString("snapshot", "{}"));
                if (!o.has("id")) return "{}";
                if (live && since != 0) o.put(
                    "seconds",
                    o.getLong("baseSeconds") + (SystemClock.elapsedRealtime() - since) / 1000
                );
                if (!live && !o.optBoolean("finished")) {
                    o.put("paused", true).put("interrupted", true).put("signal", "记录已暂停");
                }
                if (includePath) o.put("path", new JSONArray(live ? route : db(c).getString("path", "[]")));
                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }
    }

    static void clear(Context c, String id) {
        synchronized (LOCK) {
            try {
                if (
                    active != null ||
                    !new JSONObject(db(c).getString("snapshot", "{}")).optString("id").equals(id)
                ) return;
                db(c).edit().clear().apply();
                latest = "";
                route = "[]";
                since = 0;
            } catch (Exception ignored) {}
        }
    }

    static boolean allowed(Context c) {
        return PreciseLocation.allowed(c);
    }

    static boolean gpsOn(Context c) {
        try {
            return c.getSystemService(LocationManager.class).isProviderEnabled(LocationManager.GPS_PROVIDER);
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        manager = getSystemService(LocationManager.class);
        NotificationChannel ch = new NotificationChannel(
            CHANNEL,
            "户外运动记录",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setSound(null, null);
        getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }

    private static String label(String k) {
        switch (k) {
            case "cycle":
                return "骑行";
            case "walk":
                return "健走";
            case "hike":
                return "徒步";
            case "trail":
                return "越野跑";
            default:
                return "户外跑步";
        }
    }

    private void begin(Intent i) throws Exception {
        if (db(this).contains("snapshot")) {
            JSONObject o = new JSONObject(db(this).getString("snapshot", "{}"));
            if (o.optBoolean("finished") || !"resume".equals(i.getAction())) {
                stopSelf();
                return;
            }
            mode = o.getString("mode");
            identity = o.getString("id");
            sessionDay = o.getString("day");
            started = o.getLong("started");
            carried = o.getLong("seconds") * 1000;
            quiet = o.optBoolean("quiet");
            goalMinutes = o.optInt("goalMinutes");
            goalMetres = o.optInt("goalMetres");
            distance = o.getDouble("metres");
            lastLap = (int) (distance / 1000);
            goalDone = o.optBoolean("goalDone");
            story = o.optBoolean("story");
            storyIndex = o.optInt("storyIndex");
            intervals = o.optBoolean("intervals");
            planned = o.optBoolean("planned");
            setLegs(o.optJSONArray("legs"));
            laps = o.getJSONArray("laps");
            path = new JSONArray(db(this).getString("path", "[]"));
            fixes = o.optInt("fixes");
        } else {
            if (!"begin".equals(i.getAction())) {
                stopSelf();
                return;
            }
            JSONObject options = new JSONObject(i.getStringExtra("options"));
            mode = options.getString("mode");
            identity = UUID.randomUUID().toString();
            started = System.currentTimeMillis();
            sessionDay = new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(started));
            quiet = options.optBoolean("quiet");
            goalMinutes = options.optInt("goalMinutes");
            goalMetres = options.optInt("goalMetres");
            story = options.optBoolean("story");
            intervals = options.optBoolean("intervals");
            planned = options.optBoolean("planned");
            setLegs(options.optJSONArray("legs"));
        }
        title = label(mode);
        base = SystemClock.elapsedRealtime();
        if (Build.VERSION.SDK_INT >= 29) startForeground(
            NOTE,
            note(),
            ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
        );
        else startForeground(NOTE, note());
        active = this;
        if (!quiet) initVoice();
        publish(true);
        listen();
        handler.post(heartbeat);
    }

    @Override
    public int onStartCommand(Intent i, int flags, int request) {
        String action = i == null ? "" : i.getAction();
        try {
            if (active == null) {
                if (!("begin".equals(action) || "resume".equals(action)) || !allowed(this) || !gpsOn(this)) {
                    stopSelf();
                    return START_NOT_STICKY;
                }
                begin(i);
            } else command(action);
        } catch (Exception ex) {
            if (active == this) {
                pause();
                publish(true);
                active = null;
            }
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    void command(String a) {
        if (finished || active != this) return;
        switch (a) {
            case "pause":
                pause();
                break;
            case "resume":
                if (!paused || !allowed(this) || !gpsOn(this)) return;
                paused = false;
                base = SystemClock.elapsedRealtime();
                signal = "正在搜索信号";
                lastFix = 0;
                listen();
                if (!paused) say("继续记录");
                break;
            case "voice":
                quiet = !quiet;
                if (quiet) {
                    if (voice != null) voice.stop();
                } else if (voice == null) initVoice();
                else say("已开启语音");
                break;
            case "finish":
                pause();
                finished = true;
                publish(true);
                active = null;
                handler.removeCallbacks(heartbeat);
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
                return;
            default:
                return;
        }
        publish(true);
        updateNote();
    }

    private void listen() {
        if (
            checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
        ) {
            suspendTracking("定位授权已关闭");
            return;
        }
        segmentStart = SystemClock.elapsedRealtimeNanos();
        try {
            manager.requestLocationUpdates(
                LocationManager.GPS_PROVIDER,
                1000,
                0,
                this,
                Looper.getMainLooper()
            );
        } catch (RuntimeException e) {
            suspendTracking("定位不可用");
        }
    }

    private void suspendTracking(String reason) {
        pause();
        signal = reason;
        publish(true);
        updateNote();
    }

    private void pause() {
        if (paused) return;
        carried = elapsed();
        base = 0;
        paused = true;
        last = null;
        lastFix = 0;
        signal = "已暂停";
        try {
            manager.removeUpdates(this);
        } catch (RuntimeException ignored) {}
    }

    private long elapsed() {
        return carried + (paused ? 0 : Math.max(0, SystemClock.elapsedRealtime() - base));
    }

    private void initVoice() {
        if (voice != null || quiet) return;
        try {
            voice = new TextToSpeech(this, status -> {
                if (
                    voice != null &&
                    status == TextToSpeech.SUCCESS &&
                    voice.setLanguage(Locale.SIMPLIFIED_CHINESE) >= 0
                ) {
                    ttsReady = true;
                    if (!paused) say(
                        legs != null && !guidance.isEmpty() ? guidance : title + "开始，请注意路况。"
                    );
                } else {
                    ttsReady = false;
                    guidance = "手机暂无中文语音，使用屏幕提示。";
                }
            });
        } catch (RuntimeException ex) {
            guidance = "语音暂不可用，使用屏幕提示。";
        }
    }

    private void say(String s) {
        if (!quiet && ttsReady && voice != null) voice.speak(s, TextToSpeech.QUEUE_ADD, null, "track");
    }

    private void publish(boolean persist) {
        try {
            long seconds = elapsed() / 1000;
            String s = new JSONObject()
                .put("id", identity)
                .put("mode", mode)
                .put("day", sessionDay)
                .put("started", started)
                .put("seconds", seconds)
                .put("baseSeconds", carried / 1000)
                .put("paused", paused)
                .put("finished", finished)
                .put("quiet", quiet)
                .put("metres", distance)
                .put("goalMinutes", goalMinutes)
                .put("goalMetres", goalMetres)
                .put("goalDone", goalDone)
                .put("story", story)
                .put("storyIndex", storyIndex)
                .put("guidance", guidance)
                .put("intervals", intervals)
                .put("planned", planned)
                .put("legs", legs)
                .put("fixes", fixes)
                .put("signal", signal)
                .put(
                    "weak",
                    !paused &&
                        lastFix > 0 &&
                        SystemClock.elapsedRealtime() - lastFix > LocationQuality.SIGNAL_GAP_MS
                )
                .put("laps", laps)
                .toString();
            synchronized (LOCK) {
                latest = s;
                since = base;
                if (persist) {
                    route = path.toString();
                    db(this).edit().putString("snapshot", s).putString("path", route).apply();
                }
            }
        } catch (JSONException ignored) {}
    }

    @Override
    public void onLocationChanged(Location l) {
        if (
            paused || finished || !PreciseLocation.usable(l) || l.getElapsedRealtimeNanos() < segmentStart
        ) return;
        // Permission changes can race a queued callback. Do not accept even a plausible fix then.
        if (!allowed(this)) {
            suspendTracking("定位授权已关闭");
            return;
        }
        long fix = l.getElapsedRealtimeNanos(),
            fixMs = fix / 1_000_000L;
        double delta = 0;
        long seconds = elapsed() / 1000;
        double distanceToLast = last == null ? 0 : last.distanceTo(l);
        LocationQuality.Movement movement = last == null
            ? LocationQuality.Movement.RESTART
            : LocationQuality.movement(
                mode,
                fixMs - lastFix,
                (fix - last.getElapsedRealtimeNanos()) / 1e9,
                distanceToLast,
                last.getAccuracy(),
                l.getAccuracy()
            );
        if (movement == LocationQuality.Movement.DISCARD) return;
        lastFix = fixMs;
        signal = "GPS · 精度约 " + Math.max(1, Math.round(l.getAccuracy())) + " 米";
        if (movement == LocationQuality.Movement.STILL) return;
        boolean cut = movement == LocationQuality.Movement.RESTART;
        if (!cut) delta = distanceToLast;
        try {
            double old = distance;
            distance += delta;
            if ((int) (distance / 1000) > lastLap) {
                lastLap++;
                long at = Math.round(
                    previousElapsed +
                        (seconds - previousElapsed) * ((lastLap * 1000 - old) / Math.max(.01, delta))
                );
                long pace = at - (laps.length() == 0 ? 0 : laps.optLong(laps.length() - 1));
                laps.put(at);
                say("已完成" + lastLap + "公里，上一公里用时" + (pace / 60) + "分" + (pace % 60) + "秒。");
            }
            if (path.length() >= 2000) {
                JSONArray shorter = new JSONArray();
                for (int n = 0; n < path.length(); n++) {
                    JSONArray point = path.getJSONArray(n);
                    if (
                        n % 2 == 0 ||
                        point.optInt(2) > 0 ||
                        n == path.length() - 1 ||
                        path.getJSONArray(n + 1).optInt(2) > 0
                    ) shorter.put(point);
                }
                path = shorter;
            }
            path.put(
                new JSONArray()
                    .put(Math.round(l.getLatitude() * 1e6))
                    .put(Math.round(l.getLongitude() * 1e6))
                    .put(cut ? 1 : 0)
                    .put(seconds)
            );
            last = new Location(l);
            fixes++;
            previousElapsed = seconds;
            publish(true);
        } catch (JSONException ignored) {}
    }

    private final Runnable heartbeat = new Runnable() {
        private int ticks = 0;

        public void run() {
            if (active != TrackService.this || finished) return;
            if (!paused && !allowed(TrackService.this)) suspendTracking("定位授权已关闭");
            if (!paused) {
                if (
                    lastFix > 0 &&
                    SystemClock.elapsedRealtime() - lastFix > LocationQuality.SIGNAL_GAP_MS &&
                    !signal.startsWith("信号较弱")
                ) {
                    signal = "信号较弱 · 等待精确定位";
                    publish(false);
                }
                long seconds = elapsed() / 1000;
                if (legs != null) guideLegs(seconds);
                if (
                    !goalDone &&
                    ((goalMinutes > 0 && seconds >= (legs != null ? planSeconds : goalMinutes * 60L)) ||
                        (goalMetres > 0 && distance >= goalMetres))
                ) {
                    goalDone = true;
                    say("已完成今天的运动目标，请逐渐放慢，注意路况。");
                }
                if (intervals && !goalDone) {
                    int phase = seconds < 180 ? 0 : ((int) (seconds - 180) % 180 < 60 ? 1 : 2);
                    if (phase != intervalMark) {
                        intervalMark = phase;
                        guidance = phase == 0
                            ? "走三分钟热身"
                            : phase == 1
                                ? "轻松慢跑一分钟"
                                : "改为步行两分钟";
                        if (seconds > 1 || phase > 0) say(guidance);
                    }
                }
                if (story) {
                    String[] lines = {
                        "海边灯塔亮了，沿着熟悉的路线出发。先慢慢热身。",
                        "潮水退去，沙滩上留下第一串脚印。保持能说话的节奏。",
                        "穿过松林，远处传来海鸟的叫声。放松肩膀，留意脚下。",
                        "风帆正迎着日光返航。感受自己的呼吸，根据体力放慢。",
                        "灯塔又一次亮起。旅程的最后一段，慢下来，享受海风。",
                    };
                    double rate = goalMetres > 0
                        ? distance / goalMetres
                        : (double) seconds / (60 * Math.max(1, goalMinutes > 0 ? goalMinutes : 20));
                    if (
                        storyIndex < lines.length &&
                        rate >= new double[] { .004, .20, .43, .68, .88 }[storyIndex]
                    ) {
                        guidance = lines[storyIndex++];
                        say(guidance);
                    }
                }
                ticks++;
                if (ticks % 5 == 0) {
                    updateNote();
                    publish(ticks % 15 == 0);
                }
            }
            handler.postDelayed(this, 1000);
        }
    };

    private PendingIntent action(String a) {
        return PendingIntent.getService(
            this,
            201,
            new Intent(this, TrackService.class).setAction(a),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
    }

    private Notification note() {
        long seconds = elapsed() / 1000;
        PendingIntent open = PendingIntent.getActivity(
            this,
            370,
            new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .putExtra("journal_tab", "track"),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        return new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.notification_motion)
            .setContentTitle(title + (paused ? " · 暂停中" : " · 记录中"))
            .setContentText(
                String.format(
                    Locale.CHINA,
                    "%.2f 公里   %02d:%02d:%02d  ·  %s",
                    distance / 1000,
                    seconds / 3600,
                    (seconds / 60) % 60,
                    seconds % 60,
                    signal
                )
            )
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(Notification.CATEGORY_SERVICE)
            .addAction(
                new Notification.Action.Builder(
                    null,
                    paused ? "继续" : "暂停",
                    action(paused ? "resume" : "pause")
                ).build()
            )
            .addAction(new Notification.Action.Builder(null, "结束并核对", action("finish")).build())
            .build();
    }

    private void updateNote() {
        try {
            getSystemService(NotificationManager.class).notify(NOTE, note());
        } catch (RuntimeException ignored) {}
    }

    @Override
    public void onProviderDisabled(String p) {
        if (!paused && !finished) suspendTracking("定位已关闭");
    }

    @Override
    public void onProviderEnabled(String p) {
        if (!paused && !finished) {
            signal = "正在搜索信号";
            publish(false);
        }
    }

    @Override
    public void onStatusChanged(String p, int s, Bundle b) {}

    @Override
    public void onDestroy() {
        handler.removeCallbacks(heartbeat);
        if (active == this) {
            pause();
            publish(true);
            active = null;
        }
        try {
            manager.removeUpdates(this);
        } catch (Exception ignored) {}
        if (voice != null) {
            voice.shutdown();
            voice = null;
        }
        super.onDestroy();
    }
}

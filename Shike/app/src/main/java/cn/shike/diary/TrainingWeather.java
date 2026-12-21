package cn.shike.diary;

import android.app.Activity;
import android.content.pm.PackageManager;
import android.location.*;
import android.os.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.function.BiConsumer;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class TrainingWeather {

    private final Activity activity;
    private final ExecutorService executor;
    private final BiConsumer<String, Object> send;
    private LocationListener listener;
    private final Handler main = new Handler(Looper.getMainLooper());

    TrainingWeather(Activity activity, ExecutorService executor, BiConsumer<String, Object> send) {
        this.activity = activity;
        this.executor = executor;
        this.send = send;
    }

    static JSONObject read(String address) throws Exception {
        HttpsURLConnection conn = (HttpsURLConnection) new URL(address).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(12000);
        conn.setReadTimeout(18000);
        conn.setRequestProperty("User-Agent", "ShikeDiary/2.3.0 (cn.shike.diary)");
        try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"))) {
            StringBuilder b = new StringBuilder();
            for (String line; (line = r.readLine()) != null; ) {
                b.append(line);
                if (b.length() > 200000) throw new IOException();
            }
            return new JSONObject(b.toString());
        } finally {
            conn.disconnect();
        }
    }

    void cities(String name, int request) {
        executor.execute(() -> {
            try {
                JSONArray hits = read(
                    "https://geocoding-api.open-meteo.com/v1/search?count=8&language=zh&name=" +
                        URLEncoder.encode(name, "UTF-8")
                ).optJSONArray("results");
                JSONArray result = new JSONArray();
                if (hits != null) for (int i = 0; i < hits.length(); i++) {
                    JSONObject h = hits.getJSONObject(i);
                    result.put(
                        new JSONObject()
                            .put("name", h.getString("name"))
                            .put("area", h.optString("admin1") + " " + h.optString("country"))
                            .put("lat", h.getDouble("latitude"))
                            .put("lon", h.getDouble("longitude"))
                    );
                }
                send.accept("cities", new JSONObject().put("id", request).put("hits", result));
            } catch (Exception e) {
                error("cities", request);
            }
        });
    }

    void forecast(double latitude, double longitude, int request) {
        if (!LocationQuality.coordinates(latitude, longitude)) {
            error("forecast", request);
            return;
        }
        String lat = LocationQuality.apiCoordinate(latitude);
        String lon = LocationQuality.apiCoordinate(longitude);
        executor.execute(() -> {
            try {
                JSONObject data = read(
                    "https://api.open-meteo.com/v1/forecast?latitude=" +
                        lat +
                        "&longitude=" +
                        lon +
                        "&current=weather_code,apparent_temperature,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max&forecast_days=16&timezone=auto"
                );
                send.accept(
                    "forecast",
                    new JSONObject()
                        .put("id", request)
                        .put("current", data.getJSONObject("current"))
                        .put("daily", data.getJSONObject("daily"))
                        .put("zone", data.getString("timezone"))
                );
            } catch (Exception e) {
                error("forecast", request);
            }
        });
    }

    private void error(String kind, int id) {
        try {
            send.accept("weatherError", new JSONObject().put("kind", kind).put("id", id));
        } catch (JSONException ignored) {}
    }

    private int activeRequest;
    private boolean waitingPermission;

    void locate(int id, boolean ask) {
        stop();
        if (id <= 0) return;
        activeRequest = id;
        if (
            activity.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            if (!ask) {
                unavailable("请在应用权限中开启精确位置。");
                return;
            }
            waitingPermission = true;
            PreciseLocation.request(activity, 44);
            return;
        }
        LocationManager manager = activity.getSystemService(LocationManager.class);
        try {
            List<String> providers = new ArrayList<>();
            if (manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) providers.add(
                LocationManager.GPS_PROVIDER
            );
            if (
                Build.VERSION.SDK_INT >= 31 && manager.isProviderEnabled(LocationManager.FUSED_PROVIDER)
            ) providers.add(LocationManager.FUSED_PROVIDER);
            if (providers.isEmpty()) {
                unavailable("请先打开手机定位。");
                return;
            }

            // A recent, good satellite fix can already be available during an outdoor session.
            Location best = null;
            for (String provider : providers) {
                Location fix = manager.getLastKnownLocation(provider);
                if (
                    PreciseLocation.usable(fix) && (best == null || fix.getAccuracy() < best.getAccuracy())
                ) best = fix;
            }
            if (
                best != null &&
                best.getAccuracy() <= 15 &&
                SystemClock.elapsedRealtimeNanos() - best.getElapsedRealtimeNanos() < 5_000_000_000L
            ) {
                found(best, id);
                return;
            }
            listener = new LocationListener() {
                public void onLocationChanged(Location fix) {
                    if (activeRequest != id || listener != this) return;
                    if (!PreciseLocation.allowed(activity)) {
                        unavailable("精确位置权限已关闭。");
                    } else if (PreciseLocation.usable(fix)) {
                        stopUpdates();
                        found(fix, id);
                    }
                }

                public void onStatusChanged(String p, int status, Bundle extras) {}

                public void onProviderEnabled(String p) {}

                public void onProviderDisabled(String p) {}
            };
            for (String provider : providers)
                manager.requestLocationUpdates(provider, 1000, 0, listener, Looper.getMainLooper());
            main.postDelayed(
                () -> {
                    if (activeRequest == id && listener != null) unavailable(
                        "暂未取得精确位置，请靠近窗边或到室外重试。"
                    );
                },
                25000
            );
        } catch (RuntimeException e) {
            unavailable("暂时无法定位，请检查手机定位和精确位置权限。");
        }
    }

    void permissionResult() {
        if (waitingPermission && activeRequest > 0) locate(activeRequest, false);
    }

    private void unavailable(String reason) {
        int id = activeRequest;
        stop();
        if (id > 0) try {
            send.accept("placeError", new JSONObject().put("id", id).put("reason", reason));
        } catch (JSONException ignored) {}
    }

    @SuppressWarnings("deprecation")
    private void found(Location fix, int id) {
        double lat = fix.getLatitude(),
            lon = fix.getLongitude();
        // Only the city and district become the label. Never include a street or apartment in AI context.
        java.util.function.Consumer<String> finish = name -> {
            if (activeRequest != id) return;
            if (!PreciseLocation.allowed(activity)) {
                unavailable("精确位置权限已关闭。");
                return;
            }
            stop();
            try {
                send.accept(
                    "place",
                    new JSONObject()
                        .put("id", id)
                        .put("name", name)
                        .put("lat", lat)
                        .put("lon", lon)
                        .put("accuracy", fix.getAccuracy())
                        .put(
                            "ageMs",
                            Math.max(
                                0,
                                (SystemClock.elapsedRealtimeNanos() - fix.getElapsedRealtimeNanos()) /
                                    1000000L
                            )
                        )
                );
            } catch (JSONException ignored) {}
        };
        main.postDelayed(() -> finish.accept("当前位置"), 2500);
        executor.execute(() -> {
            String label = "当前位置";
            try {
                if (Geocoder.isPresent()) {
                    List<Address> addresses = new Geocoder(
                        activity,
                        Locale.SIMPLIFIED_CHINESE
                    ).getFromLocation(lat, lon, 1);
                    if (addresses != null && !addresses.isEmpty()) {
                        Address a = addresses.get(0);
                        String city = a.getLocality() != null ? a.getLocality() : a.getAdminArea();
                        String district = a.getSubLocality() != null
                            ? a.getSubLocality()
                            : a.getSubAdminArea();
                        if (city != null && !city.isEmpty()) label =
                            city + (district != null && !city.equals(district) ? " · " + district : "");
                    }
                }
            } catch (Exception ignored) {}
            String name = label;
            main.post(() -> finish.accept(name));
        });
    }

    private void stopUpdates() {
        main.removeCallbacksAndMessages(null);
        if (listener != null) {
            try {
                activity.getSystemService(LocationManager.class).removeUpdates(listener);
            } catch (RuntimeException ignored) {}
            listener = null;
        }
    }

    void background() {
        if (!waitingPermission && activeRequest != 0) unavailable("定位已暂停，回到应用后可重新定位。");
    }

    void stop() {
        activeRequest = 0;
        waitingPermission = false;
        stopUpdates();
    }
}

package cn.shike.diary;

import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BiConsumer;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

/** Only a structured suggestion goes back to the editor. The service has no journal write path. */
final class BuddyAnalysis {

    private final ServicePreferences services;
    private final BiConsumer<String, Object> send;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ExecutorService cleanup;
    private int active;
    private HttpsURLConnection connection;

    BuddyAnalysis(ServicePreferences services, BiConsumer<String, Object> send, ExecutorService cleanup) {
        this.services = services;
        this.send = send;
        this.cleanup = cleanup;
    }

    String info() {
        JSONObject config = services.buddyConfig();
        try {
            return new JSONObject()
                .put("model", config.optString("model"))
                .put("dedicated", services.configured(ServicePreferences.Slot.CHAT))
                .put("revision", services.serviceVersion())
                .put("enabled", services.buddyEnabled())
                .toString();
        } catch (JSONException ex) {
            return "{}";
        }
    }

    synchronized boolean start(int id, String request) {
        if (
            active != 0 ||
            id <= 0 ||
            request == null ||
            request.length() > 10000 ||
            worker.isShutdown() ||
            !services.buddyEnabled()
        ) return false;
        JSONObject config = services.buddyConfig();
        if (config.optString("endpoint").isEmpty() || config.optString("model").isEmpty()) return false;
        active = id;
        worker.execute(() -> run(id, config, request));
        return true;
    }

    private synchronized boolean attach(int id, HttpsURLConnection opened) {
        if (active != id || !services.buddyEnabled()) return false;
        connection = opened;
        return true;
    }

    private void run(int id, JSONObject config, String request) {
        JSONObject answer = null;
        String error = null;
        try {
            answer = MealAI.buddy(
                MealAI.endpoint(config.getString("endpoint")),
                config.getString("model"),
                config.optString("key"),
                request,
                opened -> attach(id, opened)
            );
        } catch (MealAI.ServiceError e) {
            error = e.status == 401 || e.status == 403
                ? "auth"
                : e.status == 429
                    ? "busy"
                    : e.status == 402
                        ? "balance"
                        : e.status == 404
                            ? "model"
                            : "service";
        } catch (IOException e) {
            error = "network";
        } catch (JSONException | RuntimeException e) {
            error = "format";
        }
        synchronized (this) {
            if (active != id) return;
            active = 0;
            connection = null;
        }
        try {
            if (answer == null) answer = new JSONObject().put("error", error);
            send.accept("buddyAnswer", answer.put("id", id));
        } catch (JSONException ignored) {}
    }

    synchronized void cancel(int id) {
        if (id != active || active == 0) return;
        active = 0;
        HttpsURLConnection previous = connection;
        connection = null;
        if (previous != null && !cleanup.isShutdown()) cleanup.execute(previous::disconnect);
    }

    synchronized void close() {
        cancel(active);
        worker.shutdownNow();
    }
}

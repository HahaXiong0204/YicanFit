package cn.shike.diary;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.cert.Certificate;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** In-memory endpoint for this standalone test process only. No network and no account. */
public final class PlanContract {

    private static int status = 200;
    private static String reply;
    private static ByteArrayOutputStream body;

    private static void require(boolean ok, String msg) {
        if (!ok) throw new AssertionError(msg);
    }

    private static class Stub extends HttpsURLConnection {

        Stub(URL url) {
            super(url);
            require(url.getHost().equals("api.deepseek.com"), "unexpected host");
            body = new ByteArrayOutputStream();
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
            return status;
        }

        public OutputStream getOutputStream() {
            return body;
        }

        public InputStream getInputStream() {
            return new ByteArrayInputStream(reply.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static JSONObject send(String data) throws Exception {
        return MealAI.generatePlanBlock(
            MealAI.endpoint("https://api.deepseek.com/chat/completions"),
            "deepseek-flash",
            "",
            data
        );
    }

    private static String envelope(String content) throws Exception {
        return new JSONObject()
            .put(
                "choices",
                new JSONArray().put(new JSONObject().put("message", new JSONObject().put("content", content)))
            )
            .toString();
    }

    public static void main(String[] args) throws Exception {
        URL.setURLStreamHandlerFactory(protocol ->
            protocol.equals("https")
                ? new URLStreamHandler() {
                    protected URLConnection openConnection(URL u) {
                        return new Stub(u);
                    }
                }
                : null
        );
        for (String path : args) {
            String data = new String(Files.readAllBytes(Paths.get(path)), StandardCharsets.UTF_8);
            JSONObject input = new JSONObject(data);
            JSONArray rows = input.getJSONArray("week"),
                menu = input.getJSONArray("menu"),
                days = new JSONArray();
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.getJSONObject(i);
                JSONArray meals = new JSONArray();
                for (int k = 0; k < 4; k++) {
                    JSONArray choices = menu.getJSONObject(k).getJSONArray("choices");
                    meals.put(choices.getJSONArray((i + k) % choices.length()).getInt(0));
                }
                days.put(
                    new JSONObject()
                        .put("date", row.getString("date"))
                        .put("workout", row.getJSONArray("workouts").getString(0))
                        .put("minutes", row.getJSONArray("durations").getInt(0))
                        .put("meals", meals)
                );
            }
            reply = envelope(new JSONObject().put("days", days).toString());
            JSONObject result = send(data);
            require(result.getJSONArray("days").length() == rows.length(), "day count");
            JSONObject wire = new JSONObject(body.toString("UTF-8"));
            require(wire.getString("model").equals("deepseek-flash"), "model");
            require(wire.getJSONObject("thinking").getString("type").equals("disabled"), "non-thinking");
            require(wire.getJSONObject("response_format").getString("type").equals("json_object"), "format");
            require(wire.getJSONArray("messages").getJSONObject(1).getString("content").equals(data), "body");
            require(
                wire
                    .getJSONArray("messages")
                    .getJSONObject(0)
                    .getString("content")
                    .contains("恰好 " + rows.length() + " 项"),
                "length"
            );
            require(wire.getInt("max_tokens") == (rows.length() == 7 ? 1600 : 2800), "tokens");
            System.out.println(
                "PASS Android JSON request + response for " +
                    rows.length() +
                    " days, " +
                    body.size() +
                    " UTF-8 bytes"
            );
            reply = envelope("not a plan");
            try {
                send(data);
                throw new AssertionError("malformed result");
            } catch (JSONException expected) {}
            for (int code : new int[] { 401, 429 }) {
                status = code;
                try {
                    send(data);
                    throw new AssertionError("service error");
                } catch (MealAI.ServiceError expected) {
                    require(expected.status == code, "status");
                }
            }
            status = 200;
        }
        try {
            send("{\"week\":[]}");
            throw new AssertionError("empty input");
        } catch (JSONException expected) {}
        System.out.println("PASS empty inputs, invalid JSON, status 401 + 429, no network");
        status = 200;
        JSONObject request = new JSONObject()
            .put("mode", "log")
            .put("question", "早上吃了肠粉，肉的")
            .put("slot", "早餐")
            .put("lat", 22.1)
            .put("key", "must not be sent");
        reply = envelope(
            "{\"reply\":\"你大概吃了多少？\",\"dishes\":[{\"name\":\"肉肠粉\",\"grams\":null}]}"
        );
        JSONObject answer = MealAI.buddy(
            MealAI.endpoint("https://api.deepseek.com"),
            "deepseek-flash",
            "",
            request.toString(),
            connection -> true
        );
        JSONObject payload = new JSONObject(body.toString("UTF-8"));
        JSONObject sent = new JSONObject(
            payload.getJSONArray("messages").getJSONObject(1).getString("content")
        );
        require(
            !sent.has("lat") && !sent.has("key") && "早上吃了肠粉，肉的".equals(sent.getString("question")),
            "buddy data"
        );
        require(
            "json_object".equals(payload.getJSONObject("response_format").getString("type")),
            "structured analysis"
        );
        require(
            "肉肠粉".equals(answer.getJSONArray("dishes").getJSONObject(0).getString("name")),
            "meal result"
        );
        try {
            MealAI.buddy(
                MealAI.endpoint("https://api.deepseek.com"),
                "deepseek-flash",
                "",
                request.toString(),
                connection -> false
            );
            throw new AssertionError("must cancel");
        } catch (IOException expected) {
            require(body.size() == 0, "cancelled before sending");
        }
        System.out.println("PASS Android buddy request, lean context, structured breakfast and cancellation");
    }
}

package cn.shike.diary;

import java.io.*;
import java.net.*;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.time.Clock;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Only serves requested, visible street tiles. WebView never navigates to a map provider or sends
 * diary records. The network URL is constructed from checked integer tile indices only.
 */
final class MapTiles {

    static final String PREFIX = "/streets/";
    static final String CREDIT = "https://www.openstreetmap.org/copyright";
    private static final String SOURCE = "https://tile.openstreetmap.org/";
    private static final Pattern TILE = Pattern.compile(
        "/streets/([0-9]{1,2})/([0-9]{1,6})/([0-9]{1,6})\\.png"
    );
    private static final Pattern AGE = Pattern.compile("(?:^|,)\\s*max-age\\s*=\\s*\"?(\\d{1,10})");
    private static final long WEEK = 7L * 24 * 3600 * 1000;
    private static final int MAX_FILE = 512 * 1024;
    private static final int MAX_COUNT = 1000;
    private static final long LIMIT = 32L * 1024 * 1024;
    private static final int FORMAT = 1;
    private static final Object[] LANES = new Object[16];
    private static final Object DISK = new Object();
    private static int writes;

    static {
        Arrays.setAll(LANES, ignored -> new Object());
    }

    interface Connection {
        HttpURLConnection open(URL url) throws IOException;
    }

    private final File dir;
    private final Connection connection;
    private final Clock clock;
    private volatile long retryAfter;

    MapTiles(File root) {
        this(root, url -> (HttpURLConnection) url.openConnection(), Clock.systemUTC());
    }

    MapTiles(File root, Connection connection, Clock clock) {
        this.dir = new File(root, "street-view-v1");
        this.connection = connection;
        this.clock = clock;
    }

    static String tileKey(String path) {
        if (path == null) return null;
        Matcher match = TILE.matcher(path);
        if (!match.matches()) return null;
        int z = Integer.parseInt(match.group(1));
        int x = Integer.parseInt(match.group(2));
        int y = Integer.parseInt(match.group(3));
        if (z < 2 || z > 19 || x >= 1 << z || y >= 1 << z) return null;
        return z + "/" + x + "/" + y + ".png";
    }

    // WebView invokes its resource interceptor on background threads.
    byte[] get(String path) {
        String key = tileKey(path);
        if (key == null) return null;
        File file = new File(dir, key.replace('/', '_'));
        synchronized (LANES[key.hashCode() & (LANES.length - 1)]) {
            Entry saved = read(file);
            long now = clock.millis();
            if (saved != null && saved.expires > now) return saved.image;
            if (now < retryAfter) return null;
            HttpURLConnection http = null;
            try {
                http = connection.open(new URL(SOURCE + key));
                http.setInstanceFollowRedirects(false);
                http.setConnectTimeout(4200);
                http.setReadTimeout(6500);
                http.setRequestProperty(
                    "User-Agent",
                    "ShikeDiary/2.3.0 (cn.shike.diary; Android fitness journal)"
                );
                http.setRequestProperty("Accept", "image/png");
                if (saved != null) {
                    if (!saved.etag.isEmpty()) http.setRequestProperty("If-None-Match", saved.etag);
                    if (saved.modified > 0) http.setIfModifiedSince(saved.modified);
                }
                int code = http.getResponseCode();
                if (code == 429 || code == 403 || code == 503) {
                    int backoff = http.getHeaderFieldInt("Retry-After", code == 403 ? 3600 : 60);
                    long until = http.getHeaderFieldDate("Retry-After", 0);
                    retryAfter = Math.max(now + Math.max(60, backoff) * 1000L, until);
                    return null;
                }
                byte[] image;
                if (code == 304 && saved != null) {
                    image = saved.image;
                } else if (
                    code == 200 &&
                    http.getContentLength() <= MAX_FILE &&
                    "image/png".equalsIgnoreCase(
                        Objects.toString(http.getContentType(), "").split(";", 2)[0].trim()
                    )
                ) {
                    try (InputStream input = http.getInputStream()) {
                        image = readPng(input);
                    }
                } else return null;
                if (image == null) return null;
                String policy = Objects.toString(http.getHeaderField("Cache-Control"), "").toLowerCase(
                    Locale.ROOT
                );
                if (policy.contains("no-store")) {
                    discard(file);
                } else {
                    Entry updated = new Entry();
                    updated.image = image;
                    updated.expires = expiry(http, policy, now);
                    updated.etag = Objects.toString(
                        http.getHeaderField("ETag"),
                        code == 304 ? saved.etag : ""
                    );
                    updated.modified = http.getHeaderFieldDate(
                        "Last-Modified",
                        code == 304 ? saved.modified : 0
                    );
                    write(file, updated);
                }
                return image;
            } catch (IOException | RuntimeException ignored) {
                // An expired response must be validated. A failed lookup never interrupts GPS recording.
                return null;
            } finally {
                if (http != null) http.disconnect();
            }
        }
    }

    private static long expiry(HttpURLConnection http, String policy, long now) {
        if (policy.contains("no-cache")) return now;
        Matcher m = AGE.matcher(policy);
        if (m.find()) {
            long age = Math.max(0, http.getHeaderFieldInt("Age", 0));
            return now + Math.max(0, Long.parseLong(m.group(1)) - age) * 1000;
        }
        return http.getHeaderFieldDate("Expires", now + WEEK);
    }

    private static byte[] readPng(InputStream in) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream(24576);
        byte[] block = new byte[8192];
        int n;
        while ((n = in.read(block)) != -1) {
            if (bytes.size() + n > MAX_FILE) return null;
            bytes.write(block, 0, n);
        }
        byte[] image = bytes.toByteArray();
        if (image.length < 45) return null;
        DataInputStream png = new DataInputStream(new ByteArrayInputStream(image));
        if (
            png.readLong() != 0x89504e470d0a1a0aL ||
            png.readInt() != 13 ||
            png.readInt() != 0x49484452 ||
            png.readInt() != 256 ||
            png.readInt() != 256
        ) return null;
        return image;
    }

    private static final class Entry {

        long expires;
        String etag;
        long modified;
        byte[] image;
    }

    private static Entry read(File file) {
        if (!file.isFile()) return null;
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(file)))) {
            if (in.readInt() != FORMAT) return null;
            Entry e = new Entry();
            e.expires = in.readLong();
            e.modified = in.readLong();
            e.etag = in.readUTF();
            int size = in.readInt();
            if (size < 45 || size > MAX_FILE) return null;
            e.image = readPng(in);
            return e.image != null && e.image.length == size ? e : null;
        } catch (IOException ignored) {
            return null;
        }
    }

    private void write(File file, Entry e) {
        synchronized (DISK) {
            if (!dir.isDirectory() && !dir.mkdirs()) return;
            File temp = new File(dir, "writing");
            try {
                try (
                    DataOutputStream out = new DataOutputStream(
                        new BufferedOutputStream(new FileOutputStream(temp))
                    )
                ) {
                    out.writeInt(FORMAT);
                    out.writeLong(e.expires);
                    out.writeLong(e.modified);
                    out.writeUTF(e.etag);
                    out.writeInt(e.image.length);
                    out.write(e.image);
                }
                Files.move(temp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING);
                if ((writes++ % 16) == 0) trim();
            } catch (IOException ignored) {
                discard(temp);
            }
        }
    }

    private static void discard(File file) {
        try {
            Files.deleteIfExists(file.toPath());
        } catch (IOException ignored) {
            // The system may also reclaim files in the cache directory.
        }
    }

    private void trim() {
        File[] items = dir.listFiles();
        if (items == null) return;
        long total = 0;
        for (File item : items) total += item.length();
        if (items.length <= MAX_COUNT && total <= LIMIT) return;
        Arrays.sort(items, Comparator.comparingLong(File::lastModified));
        for (int i = 0; i < items.length && (items.length - i > MAX_COUNT || total > LIMIT); i++) {
            total -= items[i].length();
            discard(items[i]);
        }
    }
}

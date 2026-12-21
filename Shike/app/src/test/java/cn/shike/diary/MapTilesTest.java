package cn.shike.diary;

import static org.junit.Assert.*;

import java.io.*;
import java.net.*;
import java.nio.*;
import java.nio.file.Files;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.*;
import org.junit.rules.TemporaryFolder;

/** No network, real coordinates or actual user data. */
public class MapTilesTest {

    @Rule
    public TemporaryFolder temp = new TemporaryFolder();

    private static final String TILE = "/streets/15/12014/9205.png";
    private static final String OTHER = "/streets/15/12014/9206.png";
    private static final byte[] IMAGE = ByteBuffer.allocate(65)
        .putLong(0x89504e470d0a1a0aL)
        .putInt(13)
        .putInt(0x49484452)
        .putInt(256)
        .putInt(256)
        .array();
    private final List<Result> calls = Collections.synchronizedList(new ArrayList<>());
    private final TestClock clock = new TestClock();
    private MapTiles cache;
    private int status = 200;
    private byte[] body = IMAGE;
    private String type = "image/png";
    private final Map<String, String> headers = new HashMap<>();

    private static final class TestClock extends Clock {

        long time = 1_700_000_000_000L;

        public Instant instant() {
            return Instant.ofEpochMilli(time);
        }

        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        public Clock withZone(ZoneId zone) {
            return Clock.fixed(instant(), zone);
        }
    }

    private final class Result extends HttpURLConnection {

        boolean closed;

        Result(URL url) {
            super(url);
        }

        @Override
        public boolean usingProxy() {
            return false;
        }

        @Override
        public void disconnect() {
            closed = true;
        }

        @Override
        public void connect() {}

        @Override
        public int getResponseCode() {
            return status;
        }

        @Override
        public String getContentType() {
            return type;
        }

        @Override
        public String getHeaderField(String k) {
            return headers.get(k);
        }

        @Override
        public InputStream getInputStream() {
            return new ByteArrayInputStream(body);
        }
    }

    @Before
    public void prepare() {
        cache = new MapTiles(
            temp.getRoot(),
            url -> {
                Result http = new Result(url);
                calls.add(http);
                return http;
            },
            clock
        );
    }

    @Test
    public void rejectsArbitraryOrOutOfRangePathsBeforeNetwork() {
        for (String s : new String[] {
            null,
            "",
            "/streets/123/1/1.png",
            "/streets/2/4/3.png",
            "/streets/19/2/524288.png",
            "/streets/0/1/1.png",
            "/streets/-2/1/1.png",
            "/streets/15/1/../0.png",
            TILE + "?lat=3",
            TILE + "/",
            "https://invalid.example/streets/15/1/1.png",
        }) {
            assertNull(cache.get(s));
        }
        assertTrue(calls.isEmpty());
        assertEquals("19/524287/524287.png", MapTiles.tileKey("/streets/19/524287/524287.png"));
    }

    @Test
    public void fixedOriginHonestUserAgentNoQueryOrRedirects() {
        assertArrayEquals(IMAGE, cache.get(TILE));
        Result http = calls.get(0);
        assertEquals("https://tile.openstreetmap.org/15/12014/9205.png", http.getURL().toString());
        assertFalse(http.getInstanceFollowRedirects());
        assertTrue(http.getRequestProperty("User-Agent").contains("cn.shike.diary"));
        assertNull(http.getRequestProperty("Authorization"));
        assertTrue(http.closed);
        status = 302;
        assertNull(cache.get(OTHER));
    }

    @Test
    public void respectsCacheAgeAndRevalidatesWithEntityTag() {
        headers.put("Cache-Control", "public, max-age=600");
        headers.put("Age", "100");
        headers.put("ETag", "\"v1\"");
        assertArrayEquals(IMAGE, cache.get(TILE));
        clock.time += 499000;
        assertArrayEquals(IMAGE, cache.get(TILE));
        assertEquals(1, calls.size());
        clock.time += 1000;
        status = 304;
        headers.remove("ETag");
        assertArrayEquals(IMAGE, cache.get(TILE));
        assertEquals("\"v1\"", calls.get(1).getRequestProperty("If-None-Match"));
        clock.time += 500001;
        assertArrayEquals(IMAGE, cache.get(TILE));
        assertEquals("\"v1\"", calls.get(2).getRequestProperty("If-None-Match"));
        assertNull(cache.get(OTHER));
    }

    @Test
    public void rejectsWrongMimeCorruptionAndOversizedResponse() throws Exception {
        type = null;
        assertNull(cache.get(TILE));
        type = "text/html";
        assertNull(cache.get(TILE));
        type = "image/png; charset=binary";
        body = new byte[512];
        assertNull(cache.get(TILE));
        body = Arrays.copyOf(IMAGE, 524289);
        assertNull(cache.get(TILE));
        body = IMAGE;
        assertArrayEquals(IMAGE, cache.get(TILE));
        Files.write(new File(temp.getRoot(), "street-view-v1/15_12014_9205.png").toPath(), new byte[] { 0 });
        assertArrayEquals(IMAGE, cache.get(TILE));
        assertEquals(6, calls.size());
    }

    @Test
    public void noStoreNeverPersistsAndNoCacheAlwaysRevalidates() {
        headers.put("Cache-Control", "no-store");
        assertArrayEquals(IMAGE, cache.get(TILE));
        assertFalse(new File(temp.getRoot(), "street-view-v1/15_12014_9205.png").exists());
        headers.put("Cache-Control", "no-cache");
        assertArrayEquals(IMAGE, cache.get(TILE));
        assertArrayEquals(IMAGE, cache.get(TILE));
        assertEquals(3, calls.size());
    }

    @Test
    public void throttlesAllNewRequestsAfterRateLimit() {
        status = 429;
        headers.put("Retry-After", "120");
        assertNull(cache.get(TILE));
        status = 200;
        clock.time += 119999;
        assertNull(cache.get(OTHER));
        assertEquals(1, calls.size());
        clock.time += 2;
        assertArrayEquals(IMAGE, cache.get(OTHER));
    }

    @Test
    public void cacheSurvivesReopeningWithoutANetwork() {
        assertArrayEquals(IMAGE, cache.get(TILE));
        MapTiles offline = new MapTiles(
            temp.getRoot(),
            url -> {
                throw new IOException("Offline");
            },
            clock
        );
        clock.time += 6 * 86400000L;
        assertArrayEquals(IMAGE, offline.get(TILE));
        assertNull(offline.get(OTHER));
        clock.time += 2 * 86400000L;
        assertNull(offline.get(TILE));
    }

    @Test
    public void coalescesConcurrentReadsForSameTile() throws Exception {
        ExecutorService threads = Executors.newFixedThreadPool(4);
        try {
            List<Future<byte[]>> results = new ArrayList<>();
            for (int i = 0; i < 8; i++) results.add(threads.submit(() -> cache.get(TILE)));
            for (Future<byte[]> out : results) assertArrayEquals(IMAGE, out.get(4, TimeUnit.SECONDS));
            assertEquals(1, calls.size());
        } finally {
            threads.shutdownNow();
        }
    }
}

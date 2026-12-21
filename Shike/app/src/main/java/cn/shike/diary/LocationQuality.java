package cn.shike.diary;

import java.util.Locale;

/** Shared checks for the live route, training weather and nearby places. */
final class LocationQuality {

    static final int MAX_ERROR_METRES = 30;
    static final int MAX_AGE_MS = 12000;

    static final int SIGNAL_GAP_MS = 15000;

    private LocationQuality() {}

    enum Movement {
        DISCARD,
        STILL,
        ADVANCE,
        RESTART,
    }

    // sinceSignal measures time since a trustworthy fix, including stationary fixes.
    // sincePoint measures time since the last stored vertex, which can be much earlier.
    static Movement movement(
        String mode,
        long sinceSignal,
        double sincePoint,
        double distance,
        float previousAccuracy,
        float accuracy
    ) {
        if (
            sinceSignal <= 0 || !(sincePoint > 0) || !Double.isFinite(distance) || distance < 0
        ) return Movement.DISCARD;
        if (sinceSignal > SIGNAL_GAP_MS) return Movement.RESTART;
        double threshold = Math.max(3, Math.min(14, (previousAccuracy + accuracy) * 0.33));
        if (distance < threshold) return Movement.STILL;
        double bound = "cycle".equals(mode) ? 29 : ("walk".equals(mode) || "hike".equals(mode) ? 5.5 : 12);
        // Standing for a long time must not make the next GPS jump look plausible.
        double maxDistance = Math.min(bound * sincePoint, (bound * sinceSignal) / 1000.0 + threshold);
        if (distance > maxDistance) return Movement.DISCARD;
        return Movement.ADVANCE;
    }

    static boolean coordinates(double lat, double lon) {
        return Double.isFinite(lat) && Double.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    }

    static boolean usable(double lat, double lon, float accuracy, long ageMs) {
        return (
            coordinates(lat, lon) &&
            accuracy > 0 &&
            accuracy <= MAX_ERROR_METRES &&
            ageMs >= 0 &&
            ageMs <= MAX_AGE_MS
        );
    }

    // An address lookup must never age a valid fix past the fresh-position limit.
    static long labelBudgetMs(long ageMs) {
        if (ageMs < 0 || ageMs > MAX_AGE_MS) return 0;
        return Math.min(1800L, Math.max(0L, MAX_AGE_MS - ageMs - 400L));
    }

    // AMap's coordinate conversion endpoint accepts six decimal places.
    static String apiCoordinate(double value) {
        return String.format(Locale.US, "%.6f", value);
    }
}

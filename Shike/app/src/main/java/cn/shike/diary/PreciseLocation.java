package cn.shike.diary;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.os.SystemClock;

final class PreciseLocation {

    private PreciseLocation() {}

    static boolean allowed(Context context) {
        return (
            context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        );
    }

    static void request(Activity activity, int code) {
        // Android 12+ requires both names in the dialog. Only the FINE grant is accepted.
        activity.requestPermissions(
            new String[] {
                Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.ACCESS_FINE_LOCATION,
            },
            code
        );
    }

    static long ageMs(Location fix) {
        long time = fix.getElapsedRealtimeNanos();
        long elapsed = SystemClock.elapsedRealtimeNanos() - time;
        return time <= 0 || elapsed < 0 ? -1L : elapsed / 1000000L;
    }

    static boolean usable(Location fix) {
        return (
            fix != null &&
            fix.hasAccuracy() &&
            LocationQuality.usable(fix.getLatitude(), fix.getLongitude(), fix.getAccuracy(), ageMs(fix))
        );
    }
}

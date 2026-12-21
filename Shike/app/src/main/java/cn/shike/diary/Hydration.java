package cn.shike.diary;

import android.app.*;
import android.content.*;
import android.os.IBinder;
import java.time.*;
import java.time.format.DateTimeFormatter;
import org.json.JSONArray;
import org.json.JSONObject;

public class Hydration extends Service {

    private static final String STATUS = "water-status";
    static final int ALARM = 31,
        CARD = 310;
    static volatile boolean running;

    private static WaterSchedule read(Context c) {
        try {
            JSONObject p = new JSONObject(c.getSharedPreferences("journal", 0).getString("hydration", "{}"));
            if (!p.optBoolean("on")) return null;
            JSONArray selected = p.optJSONArray("days");
            int mask = selected == null ? WaterSchedule.DAILY : 0;
            if (selected != null) for (int i = 0; i < selected.length(); i++) {
                int day = selected.optInt(i);
                if (day >= 1 && day <= 7) mask |= 1 << (day - 1);
            }
            boolean quiet = p.optBoolean("quiet");
            int goal = p.optInt("target");
            boolean reached =
                p.optBoolean("stopAtGoal", true) && goal > 0 && p.optDouble("loggedMl", 0) >= goal;
            return new WaterSchedule(
                p.getString("start"),
                p.getString("end"),
                p.getInt("interval"),
                mask,
                quiet ? p.getString("quietStart") : null,
                quiet ? p.getString("quietEnd") : null,
                p.optString("mutedOn"),
                reached ? p.optString("loggedDate") : ""
            );
        } catch (Exception badSettings) {
            return null;
        }
    }

    static long next(Context c) {
        WaterSchedule window = read(c);
        return window == null ? 0 : window.next(ZonedDateTime.now());
    }

    static void schedule(Context c) {
        AlarmManager a = c.getSystemService(AlarmManager.class);
        WaterSchedule window = read(c);
        ZonedDateTime now = ZonedDateTime.now();
        long t = window == null ? 0 : window.next(now);
        NotificationManager notices = c.getSystemService(NotificationManager.class);
        if (t == 0 || !window.eligible(now.toLocalDate())) {
            notices.cancel(ALARM);
            notices.cancel(21);
        }
        Intent i = new Intent(c, Reminders.class)
            .setAction(Reminders.ACTION)
            .putExtra("id", ALARM)
            .putExtra("planned", t)
            .putExtra("body", "休息一下，按需喝几口水。点此记录饮水量。");
        PendingIntent op = PendingIntent.getBroadcast(
            c,
            ALARM,
            i,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
        a.cancel(op);
        if (t > 0) a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, op);
        if (running && t > 0 && allowed(c)) notices.notify(CARD, card(c));
    }

    static boolean isDue(Context c, long planned) {
        WaterSchedule window = read(c);
        return window != null && window.isDue(ZonedDateTime.now(), planned);
    }

    static boolean allowed(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = m.getNotificationChannel(Reminders.CHANNEL);
        return m.areNotificationsEnabled() && (ch == null || ch.getImportance() > 0);
    }

    private static Notification card(Context c) {
        long t = next(c);
        String time = t > 0
            ? Instant.ofEpochMilli(t)
                .atZone(ZoneId.systemDefault())
                .format(DateTimeFormatter.ofPattern("MM-dd HH:mm"))
            : "未安排";
        Intent target = new Intent(c, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("journal_tab", "water");
        PendingIntent open = PendingIntent.getActivity(
            c,
            301,
            target,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
        PendingIntent stop = PendingIntent.getService(
            c,
            302,
            new Intent(c, Hydration.class).setAction("stop"),
            PendingIntent.FLAG_IMMUTABLE
        );
        return new Notification.Builder(c, STATUS)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("饮水提醒进行中")
            .setContentText("下次提醒 " + time + " · 记录饮水")
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "停止常驻", stop)
            .build();
    }

    public int onStartCommand(Intent i, int flags, int id) {
        if ((i != null && "stop".equals(i.getAction())) || !allowed(this) || next(this) == 0) {
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(STATUS, "饮水常驻状态", NotificationManager.IMPORTANCE_LOW)
        );
        startForeground(CARD, card(this));
        running = true;
        return START_STICKY;
    }

    public void onDestroy() {
        running = false;
        stopForeground(true);
        super.onDestroy();
    }

    public IBinder onBind(Intent i) {
        return null;
    }
}

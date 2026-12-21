package cn.shike.diary;

import android.app.*;
import android.content.*;
import java.time.LocalDate;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

public class Reminders extends BroadcastReceiver {

    static final String CHANNEL = "daily-journal",
        ACTION = "cn.shike.diary.REMIND";

    static final int MEAL_BASE = 40;
    private static final String[] MEALS = { "早餐", "午餐", "晚餐" };

    static boolean mealDue(String data, String day, int slot, long ageMs) {
        if (slot < 0 || slot >= MEALS.length || ageMs < -60000 || ageMs > 90 * 60000L) return false;
        try {
            JSONObject journal = new JSONObject(data);
            JSONObject schedule = journal.optJSONObject("schedules");
            if (schedule == null || !schedule.optBoolean("buddy")) return false;
            JSONArray records = journal.optJSONArray("meals");
            for (int i = 0; records != null && i < records.length(); i++) {
                JSONObject item = records.optJSONObject(i);
                if (
                    item != null && day.equals(item.optString("day")) && item.optInt("slot", -1) == slot
                ) return false;
            }
            return true;
        } catch (Exception unavailable) {
            return false;
        }
    }

    static void channel(Context c) {
        c
            .getSystemService(NotificationManager.class)
            .createNotificationChannel(
                new NotificationChannel(CHANNEL, "日记提醒", NotificationManager.IMPORTANCE_DEFAULT)
            );
    }

    static void schedule(Context c) {
        schedule(c, -1);
    }

    private static void schedule(Context c, int only) {
        SharedPreferences p = c.getSharedPreferences("journal", 0);
        if (only == -1 || only == 10) scheduleOne(
            c,
            10,
            p.getString("reminder", ""),
            p.getString("remindText", "来记下今天的一餐吧。")
        );
        org.json.JSONObject settings;
        try {
            settings = new org.json.JSONObject(p.getString("schedules", "{}"));
        } catch (Exception e) {
            settings = new org.json.JSONObject();
        }
        boolean waterWindow = Hydration.next(c) > 0;
        if (only == -1 || only == Hydration.ALARM) Hydration.schedule(c);
        String[] keys = { "meal", "water", "move", "quit" },
            messages = {
                "记一下这餐吃了什么吧。",
                "到了你约好的喝水时间。",
                "到了你给自己留的活动时间。",
                "花一分钟看看今天的戒烟记录。",
            };
        for (int j = 0; j < keys.length; j++) if (only == -1 || only == 20 + j) scheduleOne(
            c,
            20 + j,
            ((j == 1 && waterWindow) || (j == 0 && settings.optBoolean("buddy")))
                ? ""
                : settings.optString(keys[j], ""),
            messages[j]
        );
        JSONArray times = settings.optJSONArray("mealTimes");
        for (int j = 0; j < MEALS.length; j++) {
            int request = MEAL_BASE + j;
            if (only != -1 && only != request) continue;
            String time = settings.optBoolean("buddy") && times != null ? times.optString(j, "") : "";
            scheduleOne(c, request, time, MEALS[j] + "时间到了，拍张餐照让我来记吧。");
            if (time.isEmpty()) c.getSystemService(NotificationManager.class).cancel(request);
        }
    }

    private static void scheduleOne(Context c, int id, String t, String body) {
        AlarmManager a = c.getSystemService(AlarmManager.class);
        boolean valid = t.matches("([01][0-9]|2[0-3]):[0-5][0-9]");
        Calendar when = Calendar.getInstance();
        if (valid) {
            when.set(Calendar.HOUR_OF_DAY, Integer.parseInt(t.substring(0, 2)));
            when.set(Calendar.MINUTE, Integer.parseInt(t.substring(3)));
            when.set(Calendar.SECOND, 0);
            when.set(Calendar.MILLISECOND, 0);
            if (when.getTimeInMillis() <= System.currentTimeMillis()) when.add(Calendar.DATE, 1);
        }
        Intent alarm = new Intent(c, Reminders.class)
            .setAction(ACTION)
            .putExtra("id", id)
            .putExtra("body", body)
            .putExtra("planned", when.getTimeInMillis());
        PendingIntent op = PendingIntent.getBroadcast(
            c,
            id,
            alarm,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
        a.cancel(op);
        if (valid) a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when.getTimeInMillis(), op);
    }

    public void onReceive(Context c, Intent i) {
        int id = i.getIntExtra("id", -1);
        boolean companion = id >= MEAL_BASE && id < MEAL_BASE + MEALS.length;
        if (
            companion &&
            !mealDue(
                c.getSharedPreferences("journal", 0).getString("state", "{}"),
                LocalDate.now().toString(),
                id - MEAL_BASE,
                System.currentTimeMillis() - i.getLongExtra("planned", 0)
            )
        ) {
            schedule(c, id);
            return;
        }
        if (
            ACTION.equals(i.getAction()) &&
            Hydration.allowed(c) &&
            (id != Hydration.ALARM || Hydration.isDue(c, i.getLongExtra("planned", 0)))
        ) {
            channel(c);
            String destination = companion
                ? "buddy" + (id - MEAL_BASE)
                : id == 22
                    ? "sports"
                    : id == 21 || id == Hydration.ALARM
                        ? "water"
                        : id == 23
                            ? "habits"
                            : id == 20
                                ? "diet"
                                : "today";
            Intent target = new Intent(c, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("journal_tab", destination);
            PendingIntent tap = PendingIntent.getActivity(
                c,
                id,
                target,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            );
            String body = i.getStringExtra("body");
            c
                .getSystemService(NotificationManager.class)
                .notify(
                    id,
                    new Notification.Builder(c, CHANNEL)
                        .setSmallIcon(android.R.drawable.ic_popup_reminder)
                        .setContentTitle(id == 21 || id == Hydration.ALARM ? "喝水提醒" : "一餐日记")
                        .setContentText(body)
                        .setContentIntent(tap)
                        .setAutoCancel(true)
                        .build()
                );
        }
        schedule(c, id);
    }
}

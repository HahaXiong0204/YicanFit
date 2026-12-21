package cn.shike.diary;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;

/** Reminder windows in the device's local calendar. Bit zero is Monday. */
final class WaterSchedule {

    static final int DAILY = 0x7f;
    private final int first, last, step, days, quietFrom, quietTo;
    private final String mutedDay, completedDay;

    WaterSchedule(
        String start,
        String end,
        int interval,
        int weekMask,
        String quietStart,
        String quietEnd,
        String mutedDay,
        String completedDay
    ) {
        first = minute(start);
        last = minute(end);
        days = weekMask & DAILY;
        step = interval;
        quietFrom = quietStart == null ? -1 : minute(quietStart);
        quietTo = quietEnd == null ? -1 : minute(quietEnd);
        if (
            last < first ||
            step < 15 ||
            step > 720 ||
            days == 0 ||
            (quietFrom < 0) != (quietTo < 0) ||
            (quietFrom >= 0 && quietFrom >= quietTo)
        ) {
            throw new IllegalArgumentException("Invalid drinking reminder window");
        }
        this.mutedDay = mutedDay;
        this.completedDay = completedDay;
    }

    private static int minute(String s) {
        if (s == null || !s.matches("[0-9]{2}:[0-9]{2}")) throw new IllegalArgumentException("Invalid time");
        return LocalTime.parse(s).toSecondOfDay() / 60;
    }

    boolean eligible(LocalDate date) {
        return (
            (days & (1 << (date.getDayOfWeek().getValue() - 1))) != 0 &&
            !date.toString().equals(mutedDay) &&
            !date.toString().equals(completedDay)
        );
    }

    private boolean quiet(int m) {
        return m >= quietFrom && m < quietTo;
    }

    long next(ZonedDateTime now) {
        // Include the same weekday next week, even for a single weekly reminder.
        for (int i = 0; i <= 7; i++) {
            LocalDate date = now.toLocalDate().plusDays(i);
            if (!eligible(date)) continue;
            for (int m = first; m <= last; m += step) {
                if (quiet(m)) continue;
                LocalTime time = LocalTime.of(m / 60, m % 60);
                ZonedDateTime at = date.atTime(time).atZone(now.getZone());
                // A spring-forward gap must not shift a notification into a quiet period.
                if (
                    at.toLocalTime().equals(time) && at.toLocalDate().equals(date) && at.isAfter(now)
                ) return at.toInstant().toEpochMilli();
            }
        }
        return 0;
    }

    boolean isDue(ZonedDateTime now, long planned) {
        long current = now.toInstant().toEpochMilli();
        if (planned <= 0 || planned > current || current - planned >= step * 60000L) return false;
        ZonedDateTime scheduled = Instant.ofEpochMilli(planned).atZone(now.getZone());
        LocalDate date = now.toLocalDate();
        if (!date.equals(scheduled.toLocalDate()) || !eligible(date)) return false;
        int due = scheduled.toLocalTime().toSecondOfDay() / 60;
        int time = now.toLocalTime().toSecondOfDay() / 60;
        if (due < first || due > last || (due - first) % step != 0 || quiet(due) || quiet(time)) return false;
        // Legacy single-time reminders can be delivered a little late by AlarmManager.
        return time >= first && (first == last || time <= last);
    }
}

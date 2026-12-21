package cn.shike.diary;

import static org.junit.Assert.*;

import java.time.*;
import org.junit.Test;

public final class WaterScheduleTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final String SUNDAY = "2026-12-20";
    private static final String MONDAY = "2026-12-21";
    private static final int WEEKDAYS = 0x1f;
    private static final int WEEKEND = 0x60;

    private static ZonedDateTime when(String day, String time) {
        return LocalDateTime.parse(day + "T" + time).atZone(ZONE);
    }

    private static long ms(String day, String time) {
        return when(day, time).toInstant().toEpochMilli();
    }

    private static WaterSchedule daily(int days, String muted, String completed) {
        return new WaterSchedule("08:00", "20:00", 120, days, "12:00", "14:00", muted, completed);
    }

    @Test
    public void dailyIncludesWeekendAndSkipsQuietHours() {
        WaterSchedule w = daily(WaterSchedule.DAILY, "", "");
        assertEquals(ms(SUNDAY, "08:00"), w.next(when(SUNDAY, "07:59:59")));
        assertEquals(ms(SUNDAY, "10:00"), w.next(when(SUNDAY, "08:00")));
        assertEquals(ms(SUNDAY, "14:00"), w.next(when(SUNDAY, "10:00")));
        assertEquals(ms(SUNDAY, "14:00"), w.next(when(SUNDAY, "12:01")));
        assertEquals(ms(MONDAY, "08:00"), w.next(when(SUNDAY, "20:00")));
    }

    @Test
    public void repeatsOnSelectedWeekdays() {
        assertEquals(ms(MONDAY, "08:00"), daily(WEEKDAYS, "", "").next(when(SUNDAY, "11:20")));
        assertEquals(ms("2026-12-26", "08:00"), daily(WEEKEND, "", "").next(when(MONDAY, "00:05")));
        assertEquals(ms("2026-12-27", "08:00"), daily(64, "", "").next(when(SUNDAY, "20:01")));
    }

    @Test
    public void onceDailyLegacyWindowStillRuns() {
        WaterSchedule w = new WaterSchedule("10:20", "10:20", 90, 127, null, null, "", "");
        assertEquals(ms(MONDAY, "10:20"), w.next(when(SUNDAY, "10:20")));
        assertTrue(w.isDue(when(SUNDAY, "10:25"), ms(SUNDAY, "10:20")));
        assertFalse(w.isDue(when(SUNDAY, "12:25"), ms(SUNDAY, "10:20")));
    }

    @Test
    public void muteAndGoalLastOneLocalDateOnly() {
        for (WaterSchedule w : new WaterSchedule[] { daily(127, SUNDAY, ""), daily(127, "", SUNDAY) }) {
            assertEquals(ms(MONDAY, "08:00"), w.next(when(SUNDAY, "07:59")));
            assertFalse(w.isDue(when(SUNDAY, "10:01"), ms(SUNDAY, "10:00")));
            assertTrue(w.isDue(when(MONDAY, "10:01"), ms(MONDAY, "10:00")));
        }
    }

    @Test
    public void undoCanReinstateRemainingSlots() {
        ZonedDateTime now = when(SUNDAY, "15:10");
        assertEquals(ms(MONDAY, "08:00"), daily(127, "", SUNDAY).next(now));
        assertEquals(ms(SUNDAY, "16:00"), daily(127, "", "").next(now));
    }

    @Test
    public void rejectsEarlyStaleOrOutsideWindowDelivery() {
        WaterSchedule w = daily(WEEKDAYS, "", "");
        assertTrue(w.isDue(when(MONDAY, "08:00:36"), ms(MONDAY, "08:00")));
        assertFalse(w.isDue(when(MONDAY, "07:59:59"), ms(MONDAY, "08:00")));
        assertFalse(w.isDue(when(SUNDAY, "08:01"), ms(SUNDAY, "08:00")));
        assertFalse(w.isDue(when(MONDAY, "11:00"), ms(MONDAY, "11:00")));
        assertFalse(w.isDue(when(MONDAY, "10:00"), ms(MONDAY, "08:00")));
        assertFalse(w.isDue(when(MONDAY, "20:09"), ms(MONDAY, "20:00")));
        assertFalse(w.isDue(when(MONDAY, "08:02"), 0));
    }

    @Test
    public void delayedNotificationCannotFallInsideLunchBreak() {
        WaterSchedule w = new WaterSchedule("08:00", "21:00", 90, 127, "12:45", "14:00", "", "");
        assertFalse(w.isDue(when(MONDAY, "12:45"), ms(MONDAY, "12:30")));
        assertTrue(w.isDue(when(MONDAY, "12:44"), ms(MONDAY, "12:30")));
        assertTrue(w.isDue(when(MONDAY, "14:00"), ms(MONDAY, "14:00")));
        WaterSchedule allQuiet = new WaterSchedule("09:00", "17:00", 60, 127, "09:00", "18:00", "", "");
        assertEquals(0, allQuiet.next(when(MONDAY, "08:00")));
    }

    @Test
    public void crossesYearAndHandlesDstGaps() {
        assertEquals(ms("2027-01-01", "08:00"), daily(127, "", "").next(when("2026-12-31", "23:50")));
        ZoneId east = ZoneId.of("America/New_York");
        WaterSchedule w = new WaterSchedule("02:30", "02:30", 90, 127, null, null, "", "");
        ZonedDateTime start = LocalDateTime.parse("2026-03-08T00:30").atZone(east);
        assertEquals(start.plusDays(1).withHour(2).toInstant().toEpochMilli(), w.next(start));
        WaterSchedule repeated = new WaterSchedule("01:30", "01:30", 90, 127, null, null, "", "");
        ZonedDateTime overlap = LocalDateTime.parse("2026-11-01T01:30").atZone(east);
        assertEquals(overlap.plusDays(1).toInstant().toEpochMilli(), repeated.next(overlap));
    }

    @Test(expected = IllegalArgumentException.class)
    public void rejectsZeroStep() {
        new WaterSchedule("07:30", "20:00", 0, 127, null, null, "", "");
    }

    @Test(expected = IllegalArgumentException.class)
    public void rejectsEmptyDays() {
        daily(0, "", "");
    }

    @Test(expected = IllegalArgumentException.class)
    public void rejectsReversedQuietWindow() {
        new WaterSchedule("07:30", "20:00", 30, 127, "14:00", "12:00", "", "");
    }
}

package cn.shike.diary;

import static org.junit.Assert.*;

import java.util.Collections;
import org.json.JSONArray;
import org.junit.Test;

public final class CompanionTest {

    private static final String DAY = "2026-12-20";
    private static final String ACTIVE =
        "{\"schedules\":{\"buddy\":true},\"meals\":[{\"day\":\"2026-12-20\",\"slot\":0},{\"day\":\"2026-12-19\",\"slot\":1}]}";

    @Test
    public void skipsAlreadyRecordedSlotForLocalDate() {
        assertFalse(Reminders.mealDue(ACTIVE, DAY, 0, 0));
        assertTrue(Reminders.mealDue(ACTIVE, DAY, 1, 0));
        assertTrue(Reminders.mealDue(ACTIVE, DAY, 2, 30000));
    }

    @Test
    public void staleAlarmsAndDisabledSchedulesDoNotRemind() {
        assertFalse(Reminders.mealDue(ACTIVE, DAY, 1, 2 * 60 * 60000));
        assertFalse(Reminders.mealDue(ACTIVE, DAY, 2, -2 * 60000));
        assertFalse(Reminders.mealDue(ACTIVE, DAY, 3, 0));
        assertFalse(Reminders.mealDue("{}", DAY, 2, 0));
        assertFalse(Reminders.mealDue("{broken", DAY, 0, 0));
        assertFalse(Reminders.mealDue(ACTIVE.replace("true", "false"), DAY, 2, 0));
    }

    @Test
    public void rejectsInvalidAndWeakClassifierScores() {
        JSONArray names = new JSONArray();
        DishPrediction.appendLeaders(names, Collections.emptyList());
        for (double s : new double[] { 0, 0.01, 0.84, Double.NaN, Double.POSITIVE_INFINITY, 1.1 }) {
            DishPrediction.appendLeaders(names, Collections.singletonList(new DishPrediction("weak", s)));
        }
        assertEquals(0, names.length());
        DishPrediction.appendLeaders(names, Collections.singletonList(new DishPrediction("apple", 0.94)));
        assertEquals("apple", names.optString(0));
    }
}

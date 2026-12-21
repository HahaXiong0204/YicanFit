package cn.shike.diary;

import static cn.shike.diary.LocationQuality.Movement.*;
import static org.junit.Assert.*;

import org.junit.Test;

public class LocationQualityTest {

    @Test
    public void rejectsUntrustedAccuracy() {
        for (float a : new float[] { 0, -1, Float.NaN, Float.POSITIVE_INFINITY, 30.01f, 1200 }) {
            assertFalse(LocationQuality.usable(22.552459, 114.049862, a, 5));
        }
        assertTrue(LocationQuality.usable(22.552459, 114.049862, 30, 12000));
        assertTrue(LocationQuality.usable(22.552459, 114.049862, 4, 0));
    }

    @Test
    public void rejectsOutdatedOrImpossibleTimes() {
        assertFalse(LocationQuality.usable(22.55, 114.04, 3, -1));
        assertFalse(LocationQuality.usable(22.55, 114.04, 3, 12001));
        assertFalse(LocationQuality.usable(22.55, 114.04, 3, Long.MAX_VALUE));
    }

    @Test
    public void indoorFixMustStillBePreciseAndFreshAfterGeocoding() {
        assertEquals(1800, LocationQuality.labelBudgetMs(2500));
        assertEquals(600, LocationQuality.labelBudgetMs(11000));
        assertEquals(0, LocationQuality.labelBudgetMs(11990));
        assertEquals(0, LocationQuality.labelBudgetMs(-1));
        assertEquals(0, LocationQuality.labelBudgetMs(Long.MAX_VALUE));
        assertTrue(LocationQuality.usable(22, 114, 28, 11000));
        assertFalse(LocationQuality.usable(22, 114, 32, 1000));
    }

    @Test
    public void rejectsInvalidPoints() {
        assertFalse(LocationQuality.usable(Double.NaN, 0, 4, 5));
        assertFalse(LocationQuality.usable(0, Double.POSITIVE_INFINITY, 4, 5));
        assertFalse(LocationQuality.usable(-90.1, 120, 4, 5));
        assertFalse(LocationQuality.usable(41, 180.00001, 4, 5));
        assertTrue(LocationQuality.coordinates(0, 0));
        assertTrue(LocationQuality.coordinates(90, -180));
    }

    @Test
    public void distinguishesStationaryAndReliableMovement() {
        assertEquals(STILL, LocationQuality.movement("walk", 2000, 2, 1.3, 3, 5));
        assertEquals(STILL, LocationQuality.movement("walk", 2000, 2, 10, 30, 30));
        assertEquals(ADVANCE, LocationQuality.movement("walk", 2000, 2, 4.5, 4, 5));
        assertEquals(ADVANCE, LocationQuality.movement("cycle", 2000, 2, 40, 4, 5));
        assertEquals(DISCARD, LocationQuality.movement("walk", 2000, 2, 40, 4, 5));
        assertEquals(DISCARD, LocationQuality.movement("walk", 1000, 300, 140, 4, 5));
        assertEquals(DISCARD, LocationQuality.movement("walk", -1, 2, 1, 5, 4));
        assertEquals(DISCARD, LocationQuality.movement("walk", 1000, 0, 2, 4, 5));
    }

    @Test
    public void signalGapsSplitTheRouteWithoutCountingInventedDistance() {
        assertEquals(RESTART, LocationQuality.movement("walk", 15001, 16, 100, 4, 5));
        assertEquals(RESTART, LocationQuality.movement("cycle", 20000, 20, 50, 4, 5));
        assertEquals(ADVANCE, LocationQuality.movement("walk", 15000, 15, 20, 4, 5));
    }

    @Test
    public void preservesPrecisionAtApiBoundary() {
        assertEquals("22.552459", LocationQuality.apiCoordinate(22.552459));
        assertEquals("114.049862", LocationQuality.apiCoordinate(114.0498623));
        assertEquals("-0.000007", LocationQuality.apiCoordinate(-.000007));
        assertNotEquals(LocationQuality.apiCoordinate(22.552469), LocationQuality.apiCoordinate(22.552459));
    }
}

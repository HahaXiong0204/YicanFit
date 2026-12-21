package cn.shike.diary;

import android.app.Activity;
import android.health.connect.*;
import android.health.connect.datatypes.*;
import android.os.OutcomeReceiver;
import java.time.*;
import java.util.function.Consumer;
import java.util.function.ToDoubleFunction;

// Read just the requested metric, in local time. Nothing is saved until the user reviews it.
@androidx.annotation.RequiresApi(android.os.Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
final class VitalReader {

    private final HealthConnectManager manager;
    private final Activity host;
    private final Consumer<Double> success;
    private final Consumer<String> problem;
    private final LocalDate date;
    private final ZoneId zone = ZoneId.systemDefault();

    VitalReader(Activity host, String day, Consumer<Double> success, Consumer<String> problem) {
        this.host = host;
        manager = host.getSystemService(HealthConnectManager.class);
        this.success = success;
        this.problem = problem;
        this.date = LocalDate.parse(day);
    }

    private TimeInstantRangeFilter range(boolean night) {
        ZonedDateTime from = night ? date.minusDays(1).atTime(12, 0).atZone(zone) : date.atStartOfDay(zone);
        Instant until = from.plusDays(1).toInstant();
        if (until.isAfter(Instant.now())) until = Instant.now();
        return new TimeInstantRangeFilter.Builder().setStartTime(from.toInstant()).setEndTime(until).build();
    }

    private void missing() {
        problem.accept("这天没有对应数据，可以手动填写。");
    }

    private void error() {
        problem.accept("读取失败，请检查健康连接的授权及设备数据。");
    }

    void read(String key) {
        if (manager == null) {
            problem.accept("手机没有可用的健康连接服务。");
            return;
        }
        switch (key) {
            case "sleep":
                aggregate(SleepSessionRecord.SLEEP_DURATION_TOTAL, true);
                break;
            case "rhr":
                aggregate(RestingHeartRateRecord.BPM_AVG, false);
                break;
            case "vo":
                latest(Vo2MaxRecord.class, Vo2MaxRecord::getVo2MillilitersPerMinuteKilogram);
                break;
            case "hrv":
                latest(
                    HeartRateVariabilityRmssdRecord.class,
                    HeartRateVariabilityRmssdRecord::getHeartRateVariabilityMillis
                );
                break;
            default:
                error();
        }
    }

    private void aggregate(AggregationType<Long> type, boolean night) {
        AggregateRecordsRequest<Long> q = new AggregateRecordsRequest.Builder<Long>(range(night))
            .addAggregationType(type)
            .build();
        manager.aggregate(
            q,
            host.getMainExecutor(),
            new OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException>() {
                public void onResult(AggregateRecordsResponse<Long> data) {
                    Long n = data.get(type);
                    if (n == null) missing();
                    else success.accept(n / (night ? 3600000.0 : 1.0));
                }

                public void onError(HealthConnectException e) {
                    error();
                }
            }
        );
    }

    private <T extends android.health.connect.datatypes.Record> void latest(
        Class<T> clazz,
        ToDoubleFunction<T> get
    ) {
        ReadRecordsRequest<T> q = new ReadRecordsRequestUsingFilters.Builder<T>(clazz)
            .setTimeRangeFilter(range(false))
            .setAscending(false)
            .setPageSize(1)
            .build();
        manager.readRecords(
            q,
            host.getMainExecutor(),
            new OutcomeReceiver<ReadRecordsResponse<T>, HealthConnectException>() {
                public void onResult(ReadRecordsResponse<T> data) {
                    if (data.getRecords().isEmpty()) missing();
                    else success.accept(get.applyAsDouble(data.getRecords().get(0)));
                }

                public void onError(HealthConnectException e) {
                    error();
                }
            }
        );
    }
}

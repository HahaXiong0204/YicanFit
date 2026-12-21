package cn.shike.diary;

import android.app.Activity;
import android.health.connect.*;
import android.health.connect.datatypes.StepsRecord;
import android.os.OutcomeReceiver;
import java.time.*;
import java.util.function.Consumer;

@androidx.annotation.RequiresApi(android.os.Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
final class StepReader {

    static void read(Activity a, String date, Consumer<String> result, Consumer<String> error) {
        LocalDate d = LocalDate.parse(date);
        ZoneId zone = ZoneId.systemDefault();
        TimeInstantRangeFilter range = new TimeInstantRangeFilter.Builder()
            .setStartTime(d.atStartOfDay(zone).toInstant())
            .setEndTime(d.plusDays(1).atStartOfDay(zone).toInstant())
            .build();
        HealthConnectManager h = a.getSystemService(HealthConnectManager.class);
        if (h == null) {
            error.accept("手机上没有可用的健康连接服务。");
            return;
        }
        h.aggregate(
            new AggregateRecordsRequest.Builder<Long>(range)
                .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL)
                .build(),
            a.getMainExecutor(),
            new OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException>() {
                public void onResult(AggregateRecordsResponse<Long> data) {
                    Long n = data.get(StepsRecord.STEPS_COUNT_TOTAL);
                    if (n == null) error.accept(
                        "健康连接还没有这一天的步数。请先让手机或手表的运动应用写入步数。"
                    );
                    else result.accept(date + "|" + n);
                }

                public void onError(HealthConnectException ex) {
                    error.accept("步数暂时无法读取，请检查健康连接授权及数据来源。");
                }
            }
        );
    }
}

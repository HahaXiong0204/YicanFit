package cn.shike.diary;

import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import java.time.LocalDate;

public class JournalWidget extends AppWidgetProvider {

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, JournalWidget.class));
        new JournalWidget().onUpdate(c, m, ids);
    }

    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        SharedPreferences p = c.getSharedPreferences("journal", 0);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setTextViewText(
            R.id.widget_line,
            LocalDate.now().toString().equals(p.getString("today", ""))
                ? p.getString("summary", "点此记一餐")
                : "点此记下今天第一餐"
        );
        v.setOnClickPendingIntent(
            R.id.widget_root,
            PendingIntent.getActivity(
                c,
                0,
                new Intent(c, MainActivity.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            )
        );
        for (int id : ids) m.updateAppWidget(id, v);
    }
}

package cn.shike.diary;

import android.accessibilityservice.AccessibilityService;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import java.time.LocalDate;

public class OrderPause extends AccessibilityService {

    private AlertDialog dialog;

    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event.getPackageName() == null) return;
        String pkg = event.getPackageName().toString();
        if (
            !pkg.equals("com.sankuai.meituan") &&
            !pkg.equals("com.sankuai.meituan.takeout") &&
            !pkg.equals("me.ele")
        ) return;
        SharedPreferences p = getSharedPreferences("journal", 0);
        if (
            !p.getBoolean("pause", false) ||
            !p.getBoolean("atTarget", false) ||
            !LocalDate.now().toString().equals(p.getString("today", "")) ||
            p.getLong("snoozeUntil", 0) > System.currentTimeMillis() ||
            (dialog != null && dialog.isShowing())
        ) return;
        dialog = new AlertDialog.Builder(this, android.R.style.Theme_Material_Light_Dialog_Alert)
            .setTitle("点单前，停一下")
            .setMessage("你设置的今日饮食提醒已触发。根据现在的饥饿感和安排，决定是否继续。")
            .setCancelable(false)
            .setPositiveButton("继续使用 15 分钟", (d, w) ->
                p.edit().putLong("snoozeUntil", System.currentTimeMillis() + 900000).apply()
            )
            .setNegativeButton("返回桌面", (d, w) -> performGlobalAction(GLOBAL_ACTION_HOME))
            .create();
        dialog.getWindow().setType(WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY);
        dialog.show();
    }

    public void onInterrupt() {
        if (dialog != null) dialog.dismiss();
    }

    public void onDestroy() {
        onInterrupt();
        super.onDestroy();
    }
}

package cn.shike.diary;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;

final class ScreenInsets {

    private ScreenInsets() {}

    static void set(Activity activity, View child) {
        if (Build.VERSION.SDK_INT < 35) {
            activity.setContentView(child);
            return;
        }
        FrameLayout frame = new FrameLayout(activity);
        frame.setBackgroundColor(Color.rgb(245, 246, 248));
        frame.addView(child, new FrameLayout.LayoutParams(-1, -1));
        activity.setContentView(frame);
        WindowInsetsController controller = activity.getWindow().getInsetsController();
        if (controller != null) {
            int light =
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            controller.setSystemBarsAppearance(light, light);
        }
        frame.setOnApplyWindowInsetsListener((view, wi) -> {
            Insets pad = wi.getInsets(
                WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()
            );
            view.setPadding(pad.left, pad.top, pad.right, pad.bottom);
            return WindowInsets.CONSUMED;
        });
        frame.requestApplyInsets();
    }
}

package cn.shike.diary;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.admin.DevicePolicyManager;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.util.Locale;

/**
 * An optional five-minute session of Android screen pinning. Only a user tap in an active
 * workout can initiate it. No device administration, overlays or interception of system gestures.
 * The timer and exit control are native so they also work if the WebView stops responding.
 */
final class WorkoutFocus {

    private static final long MAX_SESSION_MS = 5 * 60 * 1000L;
    private final Activity owner;
    private final ActivityManager activity;
    private final DevicePolicyManager policy;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final LinearLayout ribbon;
    private final TextView status;
    private AlertDialog question;
    private boolean requested;
    private boolean pinned;
    private boolean cancelling;
    private long deadline;
    private boolean touchedAgain;

    WorkoutFocus(Activity owner, View content) {
        this.owner = owner;
        activity = owner.getSystemService(ActivityManager.class);
        policy = owner.getSystemService(DevicePolicyManager.class);
        LinearLayout column = new LinearLayout(owner);
        column.setOrientation(LinearLayout.VERTICAL);
        ribbon = new LinearLayout(owner);
        ribbon.setVisibility(View.GONE);
        ribbon.setGravity(Gravity.CENTER_VERTICAL);
        ribbon.setBackgroundColor(Color.rgb(18, 45, 55));
        int px = Math.round(owner.getResources().getDisplayMetrics().density * 16);
        ribbon.setPadding(px, 0, px / 2, 0);
        status = new TextView(owner);
        status.setTextColor(Color.WHITE);
        status.setTextSize(15);
        status.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        Button end = new Button(owner, null, android.R.attr.borderlessButtonStyle);
        end.setText("退出专注");
        end.setTextColor(Color.rgb(103, 251, 197));
        end.setMinHeight(px * 3);
        end.setOnClickListener(v -> finish());
        ribbon.addView(status, new LinearLayout.LayoutParams(0, -2, 1));
        ribbon.addView(end);
        column.addView(ribbon, new LinearLayout.LayoutParams(-1, -2));
        column.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));
        ScreenInsets.set(owner, column);
    }

    private void note(String text) {
        Toast.makeText(owner, text, Toast.LENGTH_SHORT).show();
    }

    void ask() {
        if (
            requested ||
            question != null ||
            !owner.hasWindowFocus() ||
            owner.isFinishing() ||
            owner.isDestroyed()
        ) return;
        if (!eligible()) {
            note("当前无法固定屏幕，可以继续运动。");
            return;
        }
        question = new AlertDialog.Builder(owner)
            .setTitle("固定运动页面 5 分钟？")
            .setMessage(
                "开启后，先退出专注才能切换应用。可以随时点顶部「退出专注」，也可以用系统手势取消固定。暂停、结束或离开运动页时会自动退出。"
            )
            .setNegativeButton("取消", null)
            .setPositiveButton("开始专注", (dialog, which) -> begin())
            .create();
        question.setOnDismissListener(d -> question = null);
        question.show();
    }

    private boolean eligible() {
        try {
            // An allowlisted app would enter managed kiosk mode. Never start in that case.
            return (
                activity != null &&
                policy != null &&
                activity.getLockTaskModeState() == ActivityManager.LOCK_TASK_MODE_NONE &&
                !policy.isLockTaskPermitted(owner.getPackageName()) &&
                !owner.isInMultiWindowMode() &&
                !owner.isInPictureInPictureMode()
            );
        } catch (RuntimeException e) {
            return false;
        }
    }

    private void begin() {
        if (!eligible() || owner.isFinishing() || owner.isDestroyed()) return;
        try {
            requested = true;
            touchedAgain = false;
            // A system confirmation may stay on screen indefinitely, even without taking window focus.
            // Start the five-minute limit only once Android actually reports a pinned task.
            deadline = 0;
            owner.startLockTask();
            main.postDelayed(this::tick, 300);
        } catch (RuntimeException e) {
            reset();
            note("系统未开启屏幕固定，可以继续运动。");
        }
    }

    void windowChanged(boolean focused) {
        if (requested && focused) main.postDelayed(this::tick, 100);
    }

    void userInteraction() {
        // The system confirmation consumes touches. A new touch in this Activity with no
        // pinned task means the user returned from the prompt without accepting it.
        if (requested && !pinned && owner.hasWindowFocus()) {
            touchedAgain = true;
            tick();
        }
    }

    void background() {
        finish();
        if (!pinned) main.removeCallbacksAndMessages(null);
    }

    private void tick() {
        main.removeCallbacksAndMessages(null);
        if (!requested) return;
        long now = SystemClock.elapsedRealtime();
        try {
            int mode = activity.getLockTaskModeState();
            if (mode == ActivityManager.LOCK_TASK_MODE_NONE) {
                if (pinned || touchedAgain) {
                    reset();
                    return;
                }
            } else if (
                mode != ActivityManager.LOCK_TASK_MODE_PINNED || cancelling || (pinned && now >= deadline)
            ) {
                stopOurSession();
                return;
            } else {
                if (!pinned) {
                    pinned = true;
                    deadline = now + MAX_SESSION_MS;
                    ribbon.setVisibility(View.VISIBLE);
                }
                long sec = Math.max(0, (deadline - now + 999) / 1000);
                String label = String.format(Locale.ROOT, "运动专注   %02d:%02d", sec / 60, sec % 60);
                if (!label.contentEquals(status.getText())) status.setText(label);
            }
        } catch (RuntimeException e) {
            stopOurSession();
            return;
        }
        main.postDelayed(this::tick, 500);
    }

    private void stopOurSession() {
        if (!requested) return;
        try {
            owner.stopLockTask();
            reset();
        } catch (RuntimeException ignored) {
            // Keep an exit button visible if a device rejects the first stop request.
            cancelling = true;
            ribbon.setVisibility(View.VISIBLE);
            status.setText("可用系统手势取消固定");
            main.removeCallbacksAndMessages(null);
            if (!owner.isDestroyed()) main.postDelayed(this::tick, 1500);
        }
    }

    void finish() {
        if (question != null) question.dismiss();
        if (!requested) return;
        cancelling = true;
        tick();
    }

    void release() {
        finish();
        reset();
    }

    private void reset() {
        requested = false;
        pinned = false;
        cancelling = false;
        touchedAgain = false;
        main.removeCallbacksAndMessages(null);
        ribbon.setVisibility(View.GONE);
    }
}

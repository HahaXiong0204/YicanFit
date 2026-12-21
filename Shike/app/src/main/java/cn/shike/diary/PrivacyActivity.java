package cn.shike.diary;

import android.app.Activity;
import android.os.Bundle;
import android.widget.ScrollView;
import android.widget.TextView;

public class PrivacyActivity extends Activity {

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        final int space = Math.round(20 * getResources().getDisplayMetrics().density);
        ScrollView scroll = new ScrollView(this);
        TextView label = new TextView(this);
        label.setPadding(space, space, space, space);
        label.setTextSize(17);
        label.setText(R.string.health_policy);
        scroll.addView(label);
        ScreenInsets.set(this, scroll);
    }
}

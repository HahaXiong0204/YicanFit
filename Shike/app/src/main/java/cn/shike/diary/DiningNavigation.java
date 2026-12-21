package cn.shike.diary;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;
import org.json.JSONObject;

final class DiningNavigation {

    private static final String AMAP_PACKAGE = "com.autonavi.minimap";

    static void open(Activity activity, JSONObject store) {
        String name = store.optString("name", "").trim();
        if (name.isEmpty() || name.length() > 100) throw new IllegalArgumentException();
        double lat = store.optDouble("lat", Double.NaN);
        double lon = store.optDouble("lon", Double.NaN);
        boolean located = Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat != 0 || lon != 0);
        boolean gaode = "gaode".equals(store.optString("system"));
        String source = activity.getApplicationInfo().loadLabel(activity.getPackageManager()).toString();
        Uri.Builder link;
        if (located) {
            // AMap obtains its own departure fix. The destination keeps its original coordinate system.
            link = Uri.parse("amapuri://route/plan/")
                .buildUpon()
                .appendQueryParameter("sourceApplication", source)
                .appendQueryParameter("dlat", Double.toString(lat))
                .appendQueryParameter("dlon", Double.toString(lon))
                .appendQueryParameter("dname", name)
                .appendQueryParameter("dev", gaode ? "0" : "1")
                .appendQueryParameter("t", "2");
            String id = store.optString("id", "");
            if (gaode && id.matches("[A-Za-z0-9]{1,52}")) link.appendQueryParameter("did", id);
        } else {
            link = Uri.parse("androidamap://poi")
                .buildUpon()
                .appendQueryParameter("sourceApplication", source)
                .appendQueryParameter("keywords", name)
                .appendQueryParameter("dev", "0");
        }
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, link.build()).setPackage(AMAP_PACKAGE));
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            AlertDialog.Builder dialog = new AlertDialog.Builder(activity)
                .setTitle("暂时无法打开高德地图")
                .setMessage("请确认已安装并启用高德地图。\n" + name)
                .setNegativeButton("取消", null)
                .setNeutralButton("复制地点名称", (d, which) ->
                    activity
                        .getSystemService(ClipboardManager.class)
                        .setPrimaryClip(ClipData.newPlainText("地点名称", name))
                );
            if (located) dialog.setPositiveButton("高德网页版", (d, which) -> {
                Uri web = Uri.parse(
                    "https://uri.amap.com/navigation?to=" +
                        lon +
                        "," +
                        lat +
                        "," +
                        Uri.encode(name) +
                        "&mode=walk&src=oneMealDiary&coordinate=" +
                        (gaode ? "gaode" : "wgs84")
                );
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW, web));
                } catch (ActivityNotFoundException | SecurityException noBrowser) {
                    Toast.makeText(activity, "无法打开网页，请在地图中搜索目的地", Toast.LENGTH_SHORT).show();
                }
            });
            dialog.show();
        }
    }
}

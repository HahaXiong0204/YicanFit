package cn.shike.diary;

import android.location.Location;
import java.util.*;
import org.json.*;

final class DiningPlaces {

    private static String shortText(String s) {
        if (s == null || s.equals("null") || s.equals("[]")) return "";
        return s.trim().substring(0, Math.min(s.trim().length(), 52));
    }

    static JSONObject nearby(double latitude, double longitude, String key) throws Exception {
        if (!LocationQuality.coordinates(latitude, longitude)) throw new IllegalArgumentException();
        String lat = LocationQuality.apiCoordinate(latitude);
        String lon = LocationQuality.apiCoordinate(longitude);
        boolean amap = !key.isEmpty();
        List<JSONObject> shops = new ArrayList<>();
        String city = "";
        if (amap) {
            String root = "https://restapi.amap.com/";
            JSONObject conv = TrainingWeather.read(
                root +
                    "v3/assistant/coordinate/convert?locations=" +
                    lon +
                    "," +
                    lat +
                    "&coordsys=gps&key=" +
                    key
            );
            String point = conv.getString("locations");
            if (!point.matches("[-0-9.]+,[-0-9.]+")) throw new IllegalArgumentException();
            JSONObject query = TrainingWeather.read(
                root +
                    "v5/place/around?location=" +
                    point +
                    "&types=050000&radius=3000&sortrule=distance&show_fields=business,photos&page_size=25&key=" +
                    key
            );
            if (!query.optString("status").equals("1")) throw new IllegalArgumentException();
            JSONArray list = query.getJSONArray("pois");
            for (int i = 0; i < list.length(); i++) {
                JSONObject poi = list.getJSONObject(i),
                    business = poi.optJSONObject("business");
                String name = shortText(poi.optString("name"));
                if (name.isEmpty()) continue;
                String[] type = poi.optString("type", "餐厅").split(";");
                JSONObject shop = new JSONObject()
                    .put("name", name)
                    .put("kind", shortText(type[type.length - 1]))
                    .put("meters", poi.optInt("distance", 3000));
                shop
                    .put("id", shortText(poi.optString("id")))
                    .put("address", shortText(poi.optString("address")))
                    .put("system", "gaode");
                String[] coords = poi.optString("location").split(",");
                if (coords.length == 2) try {
                    shop.put("lon", Double.parseDouble(coords[0])).put("lat", Double.parseDouble(coords[1]));
                } catch (NumberFormatException ignored) {}
                double rating = business == null ? 0 : business.optDouble("rating", 0);
                if (rating > 0 && rating <= 5) shop.put("rating", rating);
                JSONArray pics = poi.optJSONArray("photos");
                if (pics != null && pics.optJSONObject(0) != null) {
                    String link = pics.getJSONObject(0).optString("url").replaceFirst("^http://", "https://");
                    if (allowedPhoto(link)) shop.put("photo", link);
                }
                double cost = business == null ? 0 : business.optDouble("cost", 0);
                if (cost > 0 && cost < 100000) shop.put("avg", Math.round(cost * 100) / 100.0);
                shops.add(shop);
            }
        } else {
            String url =
                "https://photon.komoot.io/reverse?lon=" +
                lon +
                "&lat=" +
                lat +
                "&radius=3&limit=35" +
                "&osm_tag=amenity:restaurant&osm_tag=amenity:fast_food&osm_tag=amenity:cafe";
            JSONArray list = TrainingWeather.read(url).getJSONArray("features");
            for (int i = 0; i < list.length(); i++) {
                JSONObject p = list.getJSONObject(i),
                    t = p.getJSONObject("properties");
                if (city.isEmpty()) city = shortText(t.optString("city", t.optString("state")));
                JSONArray center = p.getJSONObject("geometry").getJSONArray("coordinates");
                String name = shortText(t.optString("name"));
                if (name.isEmpty() || !"amenity".equals(t.optString("osm_key"))) continue;
                float[] distance = new float[1];
                Location.distanceBetween(
                    latitude,
                    longitude,
                    center.getDouble(1),
                    center.getDouble(0),
                    distance
                );
                if (distance[0] > 3050) continue;
                String kind;
                switch (t.optString("osm_value")) {
                    case "fast_food":
                        kind = "快餐";
                        break;
                    case "cafe":
                        kind = "咖啡简餐";
                        break;
                    case "food_court":
                        kind = "美食广场";
                        break;
                    case "restaurant":
                        kind = "餐厅";
                        break;
                    default:
                        continue;
                }
                String street = shortText(t.optString("street")),
                    area = shortText(t.optString("district"));
                shops.add(
                    new JSONObject()
                        .put("name", name)
                        .put("kind", kind)
                        .put("delivery", shortText(t.optString("delivery")))
                        .put("meters", Math.round(distance[0]))
                        .put("id", t.optString("osm_type") + t.optString("osm_id"))
                        .put("system", "wgs84")
                        .put("lon", center.getDouble(0))
                        .put("lat", center.getDouble(1))
                        .put("address", area + street + shortText(t.optString("housenumber")))
                );
            }
        }
        shops.sort(Comparator.comparingInt(v -> v.optInt("meters")));
        JSONArray places = new JSONArray();
        for (JSONObject s : shops) {
            places.put(s);
            if (places.length() >= 25) break;
        }
        return new JSONObject().put("source", amap ? "高德" : "OSM").put("places", places).put("city", city);
    }

    static boolean allowedPhoto(String link) {
        try {
            java.net.URI u = java.net.URI.create(link);
            return (
                link.length() < 1500 &&
                "https".equals(u.getScheme()) &&
                u.getPort() == -1 &&
                u.getUserInfo() == null &&
                Arrays.asList(
                    "store.is.autonavi.com",
                    "aos-comment.amap.com",
                    "aos-cdn-image.amap.com"
                ).contains(u.getHost())
            );
        } catch (Exception ignored) {
            return false;
        }
    }
}

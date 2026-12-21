package cn.shike.diary;

import static org.junit.Assert.*;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

public final class MealAITest {

    private static String response(String content) throws JSONException {
        JSONObject message = new JSONObject().put("content", content);
        JSONArray choices = new JSONArray().put(new JSONObject().put("message", message));
        return new JSONObject().put("choices", choices).toString();
    }

    @Test
    public void buddyParsesMealWithoutInventingServingOrAcceptingActions() throws Exception {
        String content =
            "{\"reply\":\"吃了几份？\",\"action\":\"save\",\"dishes\":[{\"name\":\"肉肠粉\",\"grams\":-1,\"kcal100\":3000,\"portion\":\"半份\"}]}";
        JSONObject answer = MealAI.parseBuddy(content, true);
        assertFalse(answer.has("action"));
        JSONObject food = answer.getJSONArray("dishes").getJSONObject(0);
        assertTrue(food.isNull("grams"));
        assertTrue(food.isNull("kcal100"));
        assertEquals("半份", food.getString("portion"));
        assertEquals("肉肠粉", food.getString("name"));
    }

    @Test
    public void adviceCannotCreateDishesOrCommands() throws Exception {
        String content = "{\"reply\":\"晚餐建议\",\"action\":\"apply\",\"dishes\":[{\"name\":\"米饭\"}]}";
        JSONObject answer = MealAI.parseBuddy(content, false);
        assertFalse(answer.has("action"));
        assertEquals(0, answer.getJSONArray("dishes").length());
    }

    @Test
    public void rejectsEmptyOrMalformedBuddyReply() throws Exception {
        for (String raw : new String[] {
            "",
            "{}",
            "{\"reply\":\"  \"}",
            "{\"reply\":\"x\",\"dishes\":[{}]}",
            "{\"reply\":12,\"dishes\":[]}",
        }) {
            try {
                MealAI.parseBuddy(raw, true);
                fail("invalid buddy response");
            } catch (JSONException expected) {}
        }
    }

    @Test
    public void addsChatPathWithoutDuplicatingVersion() {
        for (String base : new String[] {
            "https://example.test",
            "https://example.test/",
            "https://example.test/v1/",
            "https://example.test/v1/chat/completions",
        }) {
            assertEquals("https://example.test/v1/chat/completions", MealAI.endpoint(base).toString());
        }
    }

    @Test
    public void onlyAcceptsHttpsServiceAddresses() {
        for (String candidate : new String[] {
            "http://example.test",
            "https://foo@example.test",
            "https://example.test?x=test",
            "https://example.test#info",
            "file:///a",
            "",
        }) {
            assertThrows(IllegalArgumentException.class, () -> MealAI.endpoint(candidate));
        }
    }

    @Test
    public void parsesMultipleDishesAndAmounts() throws Exception {
        String rows =
            "{\"dishes\":[{\"name\":\"白米饭\",\"grams\":150,\"kcal100\":115},{\"name\":\"鸡蛋\",\"grams\":50}]}";
        JSONArray dishes = MealAI.parse(response(rows));
        assertEquals(2, dishes.length());
        assertEquals("鸡蛋", dishes.getJSONObject(1).getString("name"));
        assertEquals(150, dishes.getJSONObject(0).getInt("grams"));
        assertTrue(dishes.getJSONObject(1).isNull("kcal100"));
    }

    @Test
    public void readsFencedJson() throws Exception {
        String fence = String.valueOf((char) 96).repeat(3);
        assertEquals(0, MealAI.parse(response(fence + "json\n{\"dishes\":[]}\n" + fence)).length());
    }

    @Test
    public void invalidAmountsAreNotInterpretedAsZero() throws Exception {
        JSONArray dishes = MealAI.parse(
            response(
                "{\"dishes\":[{\"name\":\"青菜\",\"grams\":-1,\"kcal100\":999},{\"name\":\"坚果\",\"grams\":\"少许\"}]}"
            )
        );
        assertTrue(dishes.getJSONObject(0).isNull("grams"));
        assertTrue(dishes.getJSONObject(0).isNull("kcal100"));
        assertTrue(dishes.getJSONObject(1).isNull("grams"));
    }

    @Test
    public void enforcesDishLimitAndStripsFormatCharacters() throws Exception {
        JSONArray rows = new JSONArray();
        for (int i = 0; i < 30; i++) rows.put(new JSONObject().put("name", " 玉\u200b米 "));
        JSONArray result = MealAI.parse(response(new JSONObject().put("dishes", rows).toString()));
        assertEquals(12, result.length());
        assertEquals("玉米", result.getJSONObject(0).getString("name"));
    }

    @Test
    public void missingMenuIsNotASuccessfulScan() {
        assertThrows(JSONException.class, () -> MealAI.parse(response("{\"note\":\"无法识别\"}")));
        assertThrows(JSONException.class, () -> MealAI.parse(response("no dishes")));
    }

    @Test
    public void skipsItemsWithoutARealName() throws Exception {
        JSONArray dishes = MealAI.parse(
            response("{\"dishes\":[false,null,{\"name\":\"  \"},{\"name\":22},{\"name\":\"豆浆\"}]}")
        );
        assertEquals(1, dishes.length());
    }
}

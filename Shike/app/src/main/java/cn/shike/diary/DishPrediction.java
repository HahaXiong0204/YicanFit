package cn.shike.diary;

import java.util.List;
import org.json.JSONArray;

/** Scores are gates for review, not probabilities of a correct portion or complete meal. */
final class DishPrediction {

    final String name;
    final double score;

    DishPrediction(String name, double score) {
        this.name = name;
        this.score = score;
    }

    static void appendLeaders(JSONArray labels, List<DishPrediction> predictions) {
        if (!predictions.isEmpty()) {
            DishPrediction top = predictions.get(0);
            if (top.score >= 0.85 && top.score <= 1) labels.put(top.name);
        }
    }
}

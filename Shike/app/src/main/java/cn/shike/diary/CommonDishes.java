package cn.shike.diary;

import ai.onnxruntime.*;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.*;
import java.io.*;
import java.nio.*;
import java.nio.channels.FileChannel;
import java.util.*;

/** Ranks common dishes with the quantized Food-101 Swin classifier. */
final class CommonDishes implements AutoCloseable {

    private final List<String> labels = new ArrayList<>();
    private OrtSession session;
    private MappedByteBuffer model;

    List<DishPrediction> predict(Context c, Bitmap image) throws Exception {
        OrtEnvironment env = OrtEnvironment.getEnvironment();
        if (session == null) {
            try (
                AssetFileDescriptor fd = c.getAssets().openFd("common.onnx");
                FileInputStream file = new FileInputStream(fd.getFileDescriptor());
                OrtSession.SessionOptions opts = new OrtSession.SessionOptions()
            ) {
                model = file
                    .getChannel()
                    .map(FileChannel.MapMode.READ_ONLY, fd.getStartOffset(), fd.getLength());
                opts.setIntraOpNumThreads(2);
                opts.setInterOpNumThreads(1);
                session = env.createSession(model, opts);
            }
            try (
                BufferedReader r = new BufferedReader(
                    new InputStreamReader(c.getAssets().open("food101.txt"), "UTF-8")
                )
            ) {
                for (String line; (line = r.readLine()) != null; ) labels.add(line);
            }
        }
        int size = 224,
            plane = size * size;
        int[] pixels = new int[plane];
        Bitmap.createScaledBitmap(image, size, size, true).getPixels(pixels, 0, size, 0, 0, size, size);
        float[] values = new float[3 * plane],
            mean = { 0.485f, 0.456f, 0.406f },
            std = { 0.229f, 0.224f, 0.225f };
        for (int channel = 0; channel < 3; channel++) for (int i = 0; i < plane; i++) {
            int u = (pixels[i] >> (16 - 8 * channel)) & 255;
            values[channel * plane + i] = (u / 255f - mean[channel]) / std[channel];
        }
        try (
            OnnxTensor tensor = OnnxTensor.createTensor(
                env,
                FloatBuffer.wrap(values),
                new long[] { 1, 3, size, size }
            );
            OrtSession.Result result = session.run(
                Collections.singletonMap(session.getInputNames().iterator().next(), tensor)
            )
        ) {
            float[] scores = ((float[][]) result.get(0).getValue())[0];
            List<Integer> ranks = new ArrayList<>();
            for (int i = 0; i < scores.length; i++) ranks.add(i);
            ranks.sort((a, b) -> Float.compare(scores[b], scores[a]));
            double total = 0;
            float peak = scores[ranks.get(0)];
            for (float v : scores) total += Math.exp(v - peak);
            List<DishPrediction> names = new ArrayList<>();
            for (int i : ranks) {
                if (names.size() == 2 || Math.exp(scores[i] - peak) / total < 0.16) break;
                names.add(new DishPrediction(labels.get(i), Math.exp(scores[i] - peak) / total));
            }
            return names;
        }
    }

    public void close() {
        try {
            if (session != null) session.close();
        } catch (OrtException ignored) {}
    }
}

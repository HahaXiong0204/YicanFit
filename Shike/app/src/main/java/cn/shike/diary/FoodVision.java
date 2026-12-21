package cn.shike.diary;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.*;
import java.io.*;
import java.nio.*;
import java.nio.channels.FileChannel;
import java.util.*;
import org.tensorflow.lite.*;

final class FoodVision implements Closeable {

    private Interpreter model;
    private final ArrayList<String> labels = new ArrayList<>();

    synchronized List<DishPrediction> predict(Context c, Bitmap picture) throws Exception {
        if (model == null) {
            try (
                AssetFileDescriptor asset = c.getAssets().openFd("food.tflite");
                FileInputStream in = new FileInputStream(asset.getFileDescriptor())
            ) {
                MappedByteBuffer buffer = in
                    .getChannel()
                    .map(FileChannel.MapMode.READ_ONLY, asset.getStartOffset(), asset.getLength());
                model = new Interpreter(buffer, new Interpreter.Options().setNumThreads(2));
            }
            try (
                BufferedReader r = new BufferedReader(
                    new InputStreamReader(c.getAssets().open("labels.txt"), "UTF-8")
                )
            ) {
                for (String line; (line = r.readLine()) != null; ) labels.add(line);
            }
        }
        Tensor input = model.getInputTensor(0),
            output = model.getOutputTensor(0);
        int h = input.shape()[1],
            w = input.shape()[2],
            side = Math.min(picture.getWidth(), picture.getHeight());
        Bitmap crop = Bitmap.createBitmap(
            picture,
            (picture.getWidth() - side) / 2,
            (picture.getHeight() - side) / 2,
            side,
            side
        );
        Bitmap scaled = Bitmap.createScaledBitmap(crop, w, h, true);
        int[] pixels = new int[w * h];
        scaled.getPixels(pixels, 0, w, 0, 0, w, h);
        ByteBuffer buf = ByteBuffer.allocateDirect(input.numBytes()).order(ByteOrder.nativeOrder());
        for (int pixel : pixels)
            for (int shift : new int[] { 16, 8, 0 }) {
                int u = (pixel >> shift) & 255;
                if (input.dataType() == DataType.FLOAT32) buf.putFloat(u / 255f);
                else buf.put((byte) u);
            }
        ByteBuffer out = ByteBuffer.allocateDirect(output.numBytes()).order(ByteOrder.nativeOrder());
        buf.rewind();
        model.run(buf, out);
        out.rewind();
        int n = output.numElements();
        ArrayList<Integer> order = new ArrayList<>();
        float[] scores = new float[n];
        for (int i = 0; i < n; i++) {
            scores[i] = output.dataType() == DataType.FLOAT32
                ? out.getFloat()
                : ((out.get() & 255) - output.quantizationParams().getZeroPoint()) *
                output.quantizationParams().getScale();
            if (i > 0 && i < labels.size() && !labels.get(i).startsWith("/")) order.add(i);
        }
        order.sort((a, b) -> Float.compare(scores[b], scores[a]));
        List<DishPrediction> found = new ArrayList<>();
        for (int i : order) {
            if (found.size() == 4 || scores[i] < 0.012f) break;
            found.add(new DishPrediction(labels.get(i), scores[i]));
        }
        return found;
    }

    public synchronized void close() {
        if (model != null) model.close();
        model = null;
    }
}

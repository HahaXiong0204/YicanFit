package cn.shike.diary;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.RectF;
import java.io.*;
import java.nio.*;
import java.nio.channels.FileChannel;
import java.util.*;
import org.tensorflow.lite.Interpreter;

/** Locate separate servings first, then use distinct food groups when servings touch. */
final class MealRegions implements AutoCloseable {

    private static final int SIDE = 513,
        GRID = 129,
        CLASSES = 26;
    private Interpreter segmenter;
    private ByteBuffer input, output;

    static final class Region {

        final RectF box;
        final int group, count, primaryCount;

        Region(RectF box, int group, int count, int primaryCount) {
            this.primaryCount = primaryCount;
            this.box = box;
            this.group = group;
            this.count = count;
        }
    }

    List<Region> locate(Context context, Bitmap photo) throws Exception {
        if (segmenter == null) {
            try (
                AssetFileDescriptor fd = context.getAssets().openFd("plates.tflite");
                FileInputStream stream = new FileInputStream(fd.getFileDescriptor())
            ) {
                MappedByteBuffer weights = stream
                    .getChannel()
                    .map(FileChannel.MapMode.READ_ONLY, fd.getStartOffset(), fd.getLength());
                segmenter = new Interpreter(weights, new Interpreter.Options().setNumThreads(2));
                input = ByteBuffer.allocateDirect(segmenter.getInputTensor(0).numBytes()).order(
                    ByteOrder.nativeOrder()
                );
                output = ByteBuffer.allocateDirect(segmenter.getOutputTensor(0).numBytes()).order(
                    ByteOrder.nativeOrder()
                );
            }
        }
        Bitmap image = Bitmap.createScaledBitmap(photo, SIDE, SIDE, true);
        int[] pixels = new int[SIDE * SIDE];
        image.getPixels(pixels, 0, SIDE, 0, 0, SIDE, SIDE);
        input.clear();
        output.clear();
        for (int rgb : pixels) {
            input.put((byte) (rgb >> 16));
            input.put((byte) (rgb >> 8));
            input.put((byte) rgb);
        }
        input.rewind();
        segmenter.run(input, output);
        output.rewind();
        FloatBuffer scores = output.order(ByteOrder.nativeOrder()).asFloatBuffer();
        int[] labels = new int[GRID * GRID];
        for (int y = 0; y < GRID; y++) for (int x = 0; x < GRID; x++) {
            int offset = (y * 4 * SIDE + x * 4) * CLASSES,
                best = 0;
            for (int c = 1; c < CLASSES; c++) if (scores.get(offset + c) > scores.get(offset + best)) best =
                c;
            if (best != 0 && best != 23 && best != 24 && scores.get(offset + best) > .33f) labels[y * GRID +
            x] = best;
        }
        List<Region> islands = components(labels, false);
        List<Region> groups = components(labels, true);
        // Separate bowls are counted as dishes even when a bowl contains many ingredients.
        // For a shared plate, distinct large regions can be reviewed separately.
        List<Region> chosen = new ArrayList<>();
        for (Region island : islands) {
            List<Region> parts = new ArrayList<>();
            for (Region group : groups) {
                if (!island.box.contains(group.box)) continue;
                boolean smallInterior = false;
                for (Region larger : groups) {
                    if (
                        larger != group && larger.count > group.count * 12 && larger.box.contains(group.box)
                    ) {
                        smallInterior = true;
                        break;
                    }
                }
                if (!smallInterior) parts.add(group);
            }
            if (
                parts.size() > 1 && (islands.size() == 1 || island.count >= GRID * GRID * .23f)
            ) chosen.addAll(parts);
            else chosen.add(island);
        }
        chosen.sort((a, b) -> Integer.compare(b.count, a.count));
        if (chosen.size() > 16) chosen = new ArrayList<>(chosen.subList(0, 16));
        if (chosen.isEmpty()) chosen = islands;
        if (chosen.isEmpty()) chosen.add(new Region(new RectF(0, 0, 1, 1), 0, 0, 0));
        chosen.sort(
            Comparator.comparingDouble((Region r) -> Math.floor(r.box.centerY() * 4)).thenComparingDouble(r ->
                r.box.centerX()
            )
        );
        return chosen;
    }

    private static List<Region> components(int[] labels, boolean sameClass) {
        boolean[] seen = new boolean[labels.length];
        int[] queue = new int[labels.length];
        List<Region> result = new ArrayList<>();
        for (int i = 0; i < labels.length; i++) {
            if (seen[i] || labels[i] == 0) continue;
            int head = 0,
                tail = 1,
                left = GRID,
                right = 0,
                top = GRID,
                bottom = 0;
            int[] hist = new int[CLASSES];
            queue[0] = i;
            seen[i] = true;
            while (head < tail) {
                int at = queue[head++],
                    x = at % GRID,
                    y = at / GRID;
                hist[labels[at]]++;
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
                for (int k = 0; k < 4; k++) {
                    int nx = x + (k == 0 ? 1 : k == 1 ? -1 : 0),
                        ny = y + (k == 2 ? 1 : k == 3 ? -1 : 0);
                    if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) continue;
                    int n = ny * GRID + nx;
                    if (!seen[n] && labels[n] != 0 && (!sameClass || labels[n] == labels[at])) {
                        seen[n] = true;
                        queue[tail++] = n;
                    }
                }
            }
            if (tail < (sameClass ? 150 : 90) || right - left < 4 || bottom - top < 4) continue;
            int primary = 1;
            for (int j = 2; j < CLASSES; j++) if (hist[j] > hist[primary]) primary = j;
            result.add(
                new Region(
                    new RectF(
                        (float) left / GRID,
                        (float) top / GRID,
                        (float) (right + 1) / GRID,
                        (float) (bottom + 1) / GRID
                    ),
                    primary,
                    tail,
                    hist[primary]
                )
            );
        }
        result.sort((a, b) -> Integer.compare(b.count, a.count));
        if (result.size() > 16) return new ArrayList<>(result.subList(0, 16));
        return result;
    }

    static Bitmap crop(Bitmap photo, RectF area) {
        int w = photo.getWidth(),
            h = photo.getHeight();
        float padX = area.width() * .08f,
            padY = area.height() * .08f;
        int l = Math.max(0, (int) ((area.left - padX) * w)),
            t = Math.max(0, (int) ((area.top - padY) * h));
        int r = Math.min(w, (int) Math.ceil((area.right + padX) * w)),
            b = Math.min(h, (int) Math.ceil((area.bottom + padY) * h));
        return Bitmap.createBitmap(photo, l, t, Math.max(1, r - l), Math.max(1, b - t));
    }

    public void close() {
        if (segmenter != null) segmenter.close();
        segmenter = null;
        input = null;
        output = null;
    }
}

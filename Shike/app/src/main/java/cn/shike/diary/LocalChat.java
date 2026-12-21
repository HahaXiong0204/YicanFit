package cn.shike.diary;

import java.io.File;
import java.nio.charset.StandardCharsets;

final class LocalChat {

    static {
        System.loadLibrary("shike_chat");
    }

    private static native byte[] generate(byte[] file, byte[] prompt);

    static native void cancel();

    static String ask(File model, String prompt) {
        return new String(
            generate(
                model.getAbsolutePath().getBytes(StandardCharsets.UTF_8),
                prompt.getBytes(StandardCharsets.UTF_8)
            ),
            StandardCharsets.UTF_8
        );
    }
}

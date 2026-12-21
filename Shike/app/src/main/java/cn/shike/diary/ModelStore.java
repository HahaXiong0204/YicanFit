package cn.shike.diary;

import android.content.Context;
import android.net.Uri;
import android.os.Build;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

final class ModelStore {

    static final long SIZE = 491400032L;
    static final String DIGEST = "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db";
    static final String URL_MODEL =
        "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf";

    static File file(Context c) {
        return new File(c.getFilesDir(), "companion.gguf");
    }

    static boolean supported() {
        return (
            android.os.Process.is64Bit() &&
            (Arrays.asList(Build.SUPPORTED_ABIS).contains("arm64-v8a") ||
                Arrays.asList(Build.SUPPORTED_ABIS).contains("x86_64"))
        );
    }

    static void importModel(Context c, Uri uri, Consumer<Integer> progress, BooleanSupplier stop)
        throws Exception {
        File tmp = File.createTempFile("companion-import", ".part", c.getCacheDir());
        HttpURLConnection connection = null;
        try {
            android.os.storage.StorageManager storage = c.getSystemService(
                android.os.storage.StorageManager.class
            );
            long required = SIZE + 20000000L;
            if (
                storage != null && storage.getAllocatableBytes(storage.getUuidForPath(tmp)) < required
            ) throw new IOException("可用空间不足，请至少留出 520 MB。");
            InputStream source;
            if (uri == null) {
                connection = (HttpURLConnection) new URL(URL_MODEL).openConnection();
                connection.setConnectTimeout(18000);
                connection.setReadTimeout(35000);
                source = connection.getInputStream();
            } else source = c.getContentResolver().openInputStream(uri);
            if (source == null) throw new IOException("读取文件失败。");
            try (
                InputStream in = new BufferedInputStream(source);
                FileOutputStream out = new FileOutputStream(tmp)
            ) {
                MessageDigest check = MessageDigest.getInstance("SHA-256");
                byte[] buf = new byte[131072];
                long count = 0;
                int old = -1;
                for (int n; (n = in.read(buf)) != -1; ) {
                    if (stop.getAsBoolean()) throw new IOException("模型准备已取消。");
                    count += n;
                    if (count > SIZE) throw new IOException("模型文件不匹配，请选用指定的 Q4_K_M 文件。");
                    check.update(buf, 0, n);
                    out.write(buf, 0, n);
                    int percent = (int) ((count * 100) / SIZE);
                    if (percent / 5 != old) {
                        old = percent / 5;
                        progress.accept(percent);
                    }
                }
                StringBuilder hex = new StringBuilder();
                for (byte b : check.digest()) hex.append(String.format(Locale.ROOT, "%02x", b & 255));
                if (count != SIZE || !DIGEST.equals(hex.toString())) throw new IOException(
                    "模型校验失败，请检查文件版本或重新下载。"
                );
                out.getFD().sync();
            }
            Files.move(
                tmp.toPath(),
                file(c).toPath(),
                StandardCopyOption.ATOMIC_MOVE,
                StandardCopyOption.REPLACE_EXISTING
            );
        } finally {
            if (connection != null) connection.disconnect();
            tmp.delete();
        }
    }
}

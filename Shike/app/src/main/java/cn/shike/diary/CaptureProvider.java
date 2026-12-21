package cn.shike.diary;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

public class CaptureProvider extends ContentProvider {

    public boolean onCreate() {
        return true;
    }

    private File file(Uri uri) {
        if (uri.getPath() != null && uri.getPath().matches("/score-[a-z0-9-]{36}[.]png")) return new File(
            getContext().getCacheDir(),
            uri.getLastPathSegment()
        );
        if (!"/meal.jpg".equals(uri.getPath())) throw new IllegalArgumentException("Unknown image");
        return new File(getContext().getCacheDir(), "meal.jpg");
    }

    public String getType(Uri uri) {
        return file(uri).getName().endsWith(".png") ? "image/png" : "image/jpeg";
    }

    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode) && !"/meal.jpg".equals(uri.getPath())) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.parseMode(mode));
    }

    public Cursor query(Uri uri, String[] projection, String s, String[] a, String order) {
        File f = file(uri);
        String[] keys = projection != null
            ? projection
            : new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
        MatrixCursor c = new MatrixCursor(keys);
        MatrixCursor.RowBuilder row = c.newRow();
        for (String k : keys)
            row.add(
                OpenableColumns.DISPLAY_NAME.equals(k)
                    ? "meal.jpg"
                    : OpenableColumns.SIZE.equals(k)
                        ? f.length()
                        : null
            );
        return c;
    }

    public int delete(Uri u, String s, String[] a) {
        throw new UnsupportedOperationException();
    }

    public int update(Uri u, ContentValues v, String s, String[] a) {
        throw new UnsupportedOperationException();
    }

    public Uri insert(Uri u, ContentValues v) {
        throw new UnsupportedOperationException();
    }
}

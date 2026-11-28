package bare.file.picker.android;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

// Where the camera app writes the photo it takes: one file in the app's cache,
// lent to the camera for the length of one capture. The camera can't write to
// the app's files directly, and a capture without a place to write returns
// only a thumbnail. Instead of androidx's FileProvider, which the app doesn't
// have, this serves the one file and nothing else.
public class CaptureProvider extends ContentProvider {
  static final String NAME = "photo.jpg";

  static String authority(android.content.Context context) {
    return context.getPackageName() + ".picker.capture";
  }

  static File file(android.content.Context context) {
    File dir = new File(context.getCacheDir(), "capture");
    dir.mkdirs();
    return new File(dir, NAME);
  }

  static Uri uri(android.content.Context context) {
    return new Uri.Builder().scheme("content").authority(authority(context)).appendPath(NAME).build();
  }

  @Override
  public boolean onCreate() {
    return true;
  }

  @Override
  public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    if (!NAME.equals(uri.getLastPathSegment())) throw new FileNotFoundException(uri.toString());
    return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.parseMode(mode));
  }

  // Some camera apps ask the name and size before they write.
  @Override
  public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
    MatrixCursor cursor = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
    cursor.addRow(new Object[] {NAME, file(getContext()).length()});
    return cursor;
  }

  @Override
  public String getType(Uri uri) {
    return "image/jpeg";
  }

  @Override
  public Uri insert(Uri uri, ContentValues values) {
    return null;
  }

  @Override
  public int delete(Uri uri, String selection, String[] args) {
    return 0;
  }

  @Override
  public int update(Uri uri, ContentValues values, String selection, String[] args) {
    return 0;
  }
}

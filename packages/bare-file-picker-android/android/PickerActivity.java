package bare.file.picker.android;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

// An invisible activity that opens the system's file chooser and reads the
// file picked. The app's own activity is a web view with no file chooser, and
// a pick needs an activity to get its result.
public class PickerActivity extends Activity {
  private static final int PICK = 1;
  // Bigger than any library file, small enough to hold in memory.
  private static final int MAX = 64 * 1024 * 1024;

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    // Recreated, say on a rotation: the chooser is already open, and its result
    // comes to this one.
    if (saved != null) return;

    String[] types = PickerBridge.types();
    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    intent.setType(types.length == 1 ? types[0] : "*/*");
    if (types.length > 1) intent.putExtra(Intent.EXTRA_MIME_TYPES, types);

    try {
      startActivityForResult(intent, PICK);
    } catch (ActivityNotFoundException e) {
      PickerBridge.failed("No app here can pick files");
      finish();
    }
  }

  @Override
  protected void onActivityResult(int request, int result, Intent intent) {
    super.onActivityResult(request, result, intent);
    if (request != PICK) return;

    Uri uri = intent == null ? null : intent.getData();
    if (result != RESULT_OK || uri == null) {
      PickerBridge.cancelled();
    } else {
      try {
        PickerBridge.picked(name(uri), read(uri));
      } catch (Exception e) {
        PickerBridge.failed(e.toString());
      }
    }
    finish();
  }

  private String name(Uri uri) {
    try (Cursor cursor =
        getContentResolver().query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
      if (cursor != null && cursor.moveToFirst()) return cursor.getString(0);
    }
    String last = uri.getLastPathSegment();
    return last == null ? "file" : last;
  }

  private byte[] read(Uri uri) throws IOException {
    try (InputStream in = getContentResolver().openInputStream(uri)) {
      if (in == null) throw new IOException("The file couldn't be opened");
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buffer = new byte[64 * 1024];
      int n;
      while ((n = in.read(buffer)) != -1) {
        out.write(buffer, 0, n);
        if (out.size() > MAX) throw new IOException("The file is too big");
      }
      return out.toByteArray();
    }
  }
}

package bare.file.picker.android;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ProviderInfo;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import java.io.File;
import java.io.FileInputStream;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

// An invisible activity that opens the system's file chooser and reads the
// file picked, or its save screen or folder chooser. The app's own activity is a web view with no file chooser, and
// a pick needs an activity to get its result.
public class PickerActivity extends Activity {
  private static final int PICK = 1;
  private static final int CAPTURE = 2;
  private static final int SAVE = 3;
  private static final int FOLDER = 4;
  // Bigger than any library file, small enough to hold in memory.
  private static final int MAX = 64 * 1024 * 1024;

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    // Recreated, say on a rotation: the chooser is already open, and its result
    // comes to this one.
    if (saved != null) return;

    int mode = PickerBridge.mode();
    if (mode == PickerBridge.CAPTURE) {
      capture();
      return;
    }

    Intent intent;
    int request;
    if (mode == PickerBridge.FOLDER) {
      // Opens in Documents. Left to itself the chooser can open on Downloads
      // or the storage root, which Android won't let an app have, and every
      // folder shown there says to choose another.
      intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
      intent.putExtra(
          DocumentsContract.EXTRA_INITIAL_URI,
          DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Documents"));
      request = FOLDER;
    } else {
      String[] types = PickerBridge.types();
      boolean save = mode == PickerBridge.SAVE;
      intent = new Intent(save ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT);
      intent.addCategory(Intent.CATEGORY_OPENABLE);
      intent.setType(types.length == 1 ? types[0] : "*/*");
      if (types.length > 1) intent.putExtra(Intent.EXTRA_MIME_TYPES, types);
      if (save) intent.putExtra(Intent.EXTRA_TITLE, PickerBridge.suggested());
      request = save ? SAVE : PICK;
    }

    try {
      startActivityForResult(intent, request);
    } catch (ActivityNotFoundException e) {
      PickerBridge.failed("No app here can pick files");
      finish();
    }
  }

  // The camera app writes its photo to CaptureProvider's file, lent to it
  // for writing.
  private void capture() {
    File file = CaptureProvider.file(this);
    file.delete();
    Uri uri = CaptureProvider.uri(this);

    Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
    intent.putExtra(MediaStore.EXTRA_OUTPUT, uri);
    intent.setClipData(ClipData.newRawUri("", uri));
    intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);

    try {
      startActivityForResult(intent, CAPTURE);
    } catch (ActivityNotFoundException e) {
      PickerBridge.failed("No camera app here");
      finish();
    } catch (SecurityException e) {
      PickerBridge.failed(e.toString());
      finish();
    }
  }

  @Override
  protected void onActivityResult(int request, int result, Intent intent) {
    super.onActivityResult(request, result, intent);
    if (request == CAPTURE) {
      captured(result);
      finish();
      return;
    }
    if (request != PICK && request != SAVE && request != FOLDER) return;

    Uri uri = intent == null ? null : intent.getData();
    if (result != RESULT_OK || uri == null) {
      PickerBridge.cancelled();
    } else {
      try {
        if (request == FOLDER) {
          // Kept across restarts, so the app can keep writing there.
          getContentResolver()
              .takePersistableUriPermission(
                  uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
          // The URI, then what to call the folder, a line each.
          PickerBridge.picked(uri.toString() + "\n" + folderName(uri), null);
        } else if (request == SAVE) {
          write(uri, PickerBridge.toWrite());
          PickerBridge.picked(name(uri), null);
        } else {
          PickerBridge.picked(name(uri), read(uri));
        }
      } catch (Exception e) {
        PickerBridge.failed(e.toString());
      }
    }
    finish();
  }

  // A chosen folder as the user knows it: the app holding it, then the
  // folder, such as "Proton Drive › Backups". Empty if neither is known.
  private String folderName(Uri tree) {
    String app = null;
    try {
      ProviderInfo info = getPackageManager().resolveContentProvider(tree.getAuthority(), 0);
      if (info != null) app = info.loadLabel(getPackageManager()).toString();
    } catch (Exception e) {
      // Unnamed, then.
    }
    String folder = null;
    Uri doc = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    try (Cursor cursor =
        getContentResolver().query(doc, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
      if (cursor != null && cursor.moveToFirst()) folder = cursor.getString(0);
    } catch (Exception e) {
      // Unnamed, then.
    }
    if (app != null && folder != null && !folder.equals(app)) return app + " › " + folder;
    if (folder != null) return folder;
    return app == null ? "" : app;
  }

  private void write(Uri uri, byte[] bytes) throws IOException {
    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
      if (out == null) throw new IOException("The file couldn't be written");
      out.write(bytes);
    }
  }

  private void captured(int result) {
    File file = CaptureProvider.file(this);
    try {
      if (result != RESULT_OK || file.length() == 0) {
        PickerBridge.cancelled();
        return;
      }
      try (InputStream in = new FileInputStream(file)) {
        PickerBridge.picked(CaptureProvider.NAME, read(in));
      }
    } catch (Exception e) {
      PickerBridge.failed(e.toString());
    } finally {
      file.delete();
    }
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
      return read(in);
    }
  }

  private static byte[] read(InputStream in) throws IOException {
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

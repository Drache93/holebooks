package bare.file.picker.android;

import android.app.Application;
import android.content.Intent;

// What JavaScript calls. A pick runs in PickerActivity, which hands its result
// back here; JavaScript polls state() until it isn't WAITING.
public class PickerBridge {
  public static final int IDLE = 0;
  public static final int WAITING = 1;
  public static final int PICKED = 2;
  public static final int CANCELLED = 3;
  public static final int FAILED = 4;

  private static Application app;
  private static int state = IDLE;
  private static String[] types = new String[] {"*/*"};
  // What PickerActivity does.
  static final int OPEN = 0;
  static final int CAPTURE = 1;
  static final int SAVE = 2;
  static final int FOLDER = 3;
  private static int mode = OPEN;
  private static String name;
  private static byte[] data;
  private static String error;

  public static void init(Application a) {
    app = a;
  }

  // Show the system's file chooser, for files of these MIME types.
  public static synchronized void open(String[] mimeTypes) {
    start(OPEN, mimeTypes, null, null);
  }

  // Take a photo with the camera app instead; it comes back as a JPEG.
  public static synchronized void capture() {
    start(CAPTURE, new String[] {"image/jpeg"}, null, null);
  }

  // Show the save screen for a new file, suggesting `fileName`, and write
  // `bytes` to the file chosen. name() is then the name it got.
  public static synchronized void save(String fileName, String mimeType, byte[] bytes) {
    start(SAVE, new String[] {mimeType}, fileName, bytes);
  }

  // Choose a folder. name() is then its tree URI, which the app may use from
  // now on, across restarts.
  public static synchronized void folder() {
    start(FOLDER, new String[] {"*/*"}, null, null);
  }

  private static void start(int m, String[] mimeTypes, String n, byte[] d) {
    state = WAITING;
    mode = m;
    types = mimeTypes;
    name = n;
    data = d;
    error = null;

    Intent intent = new Intent(app, PickerActivity.class);
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    app.startActivity(intent);
  }

  public static synchronized int state() {
    return state;
  }

  public static synchronized String name() {
    return name;
  }

  public static synchronized byte[] data() {
    return data;
  }

  public static synchronized String error() {
    return error;
  }

  // Let go of the last file, once JavaScript has it.
  public static synchronized void clear() {
    state = IDLE;
    name = null;
    data = null;
    error = null;
  }

  static synchronized String[] types() {
    return types;
  }

  static synchronized int mode() {
    return mode;
  }

  // A save's suggested name and its bytes.
  static synchronized String suggested() {
    return name;
  }

  static synchronized byte[] toWrite() {
    return data;
  }

  static synchronized void picked(String n, byte[] d) {
    name = n;
    data = d;
    state = PICKED;
  }

  static synchronized void cancelled() {
    data = null;
    state = CANCELLED;
  }

  static synchronized void failed(String message) {
    data = null;
    error = message;
    state = FAILED;
  }
}

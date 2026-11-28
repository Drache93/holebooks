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
  private static boolean camera = false;
  private static String name;
  private static byte[] data;
  private static String error;

  public static void init(Application a) {
    app = a;
  }

  // Show the system's file chooser, for files of these MIME types.
  public static synchronized void open(String[] mimeTypes) {
    start(mimeTypes, false);
  }

  // Take a photo with the camera app instead; it comes back as a JPEG.
  public static synchronized void capture() {
    start(new String[] {"image/jpeg"}, true);
  }

  private static void start(String[] mimeTypes, boolean withCamera) {
    state = WAITING;
    types = mimeTypes;
    camera = withCamera;
    name = null;
    data = null;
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

  static synchronized boolean camera() {
    return camera;
  }

  static synchronized void picked(String n, byte[] d) {
    name = n;
    data = d;
    state = PICKED;
  }

  static synchronized void cancelled() {
    state = CANCELLED;
  }

  static synchronized void failed(String message) {
    error = message;
    state = FAILED;
  }
}

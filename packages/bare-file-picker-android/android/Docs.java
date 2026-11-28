package bare.file.picker.android;

import android.app.Application;
import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Files in a folder the user chose (a tree URI), through Android's documents:
// the phone's storage, an SD card, or a cloud app such as Google Drive or
// Proton Drive that offers folders. Paths are relative to the tree, with "/"
// between parts. One operation at a time, off the JavaScript thread, as a
// cloud app can take a while; JavaScript polls state() until it isn't WAITING.
public class Docs {
  public static final int IDLE = 0;
  public static final int WAITING = 1;
  public static final int DONE = 2;
  public static final int FAILED = 4;

  static final int WRITE = 1;
  static final int DELETE = 2;
  static final int LIST = 3;
  static final int READ = 4;

  // Bigger than any cover, small enough to hold in memory.
  private static final int MAX = 64 * 1024 * 1024;
  private static final String FILE_TYPE = "application/octet-stream";

  private static Application app;
  private static final ExecutorService worker = Executors.newSingleThreadExecutor();
  // Document IDs found or made, by tree and path, so a sync doesn't search
  // each folder again for every file.
  private static final Map<String, String> ids = new HashMap<>();

  private static int state = IDLE;
  private static String error;
  private static String text;
  private static byte[] data;

  public static void init(Application a) {
    app = a;
  }

  public static synchronized void begin(int op, String tree, String path, byte[] bytes) {
    state = WAITING;
    error = null;
    text = null;
    data = null;
    worker.execute(() -> run(op, tree, path, bytes));
  }

  private static void run(int op, String tree, String path, byte[] bytes) {
    try {
      Uri uri = Uri.parse(tree);
      String t = null;
      byte[] d = null;
      if (op == WRITE) write(uri, path, bytes);
      else if (op == DELETE) delete(uri, path);
      else if (op == LIST) t = String.join("\n", list(uri, path));
      else if (op == READ) d = read(uri, path);
      done(t, d);
    } catch (Exception e) {
      failed(e.toString());
    }
  }

  private static void write(Uri tree, String path, byte[] bytes) throws IOException {
    try {
      writeOnce(tree, path, bytes);
    } catch (FileNotFoundException e) {
      // Moved or removed outside the app since it was found: look again.
      forget(tree);
      writeOnce(tree, path, bytes);
    }
  }

  private static void writeOnce(Uri tree, String path, byte[] bytes) throws IOException {
    String id = file(tree, path);
    Uri doc = DocumentsContract.buildDocumentUriUsingTree(tree, id);
    OutputStream out;
    try {
      out = resolver().openOutputStream(doc, "wt");
    } catch (IllegalArgumentException | UnsupportedOperationException e) {
      // Some cloud apps only take "w", which replaces the file all the same.
      out = resolver().openOutputStream(doc, "w");
    }
    if (out == null) throw new IOException("Couldn't write " + path);
    try (OutputStream o = out) {
      o.write(bytes);
    }
  }

  private static void delete(Uri tree, String path) throws IOException {
    String id = find(tree, path);
    if (id == null) return;
    DocumentsContract.deleteDocument(resolver(), DocumentsContract.buildDocumentUriUsingTree(tree, id));
    synchronized (ids) {
      ids.remove(tree + "|" + path);
    }
  }

  // Every file under `path`, as paths relative to it.
  private static List<String> list(Uri tree, String path) throws IOException {
    List<String> out = new ArrayList<>();
    String id = find(tree, path);
    if (id != null) walk(tree, id, "", out);
    return out;
  }

  private static void walk(Uri tree, String id, String prefix, List<String> out) {
    for (String[] child : children(tree, id)) {
      String rel = prefix + child[1];
      if (Document.MIME_TYPE_DIR.equals(child[2])) walk(tree, child[0], rel + "/", out);
      else out.add(rel);
    }
  }

  private static byte[] read(Uri tree, String path) throws IOException {
    String id = find(tree, path);
    if (id == null) return null;
    try (InputStream in = resolver().openInputStream(DocumentsContract.buildDocumentUriUsingTree(tree, id))) {
      if (in == null) throw new IOException("Couldn't read " + path);
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buffer = new byte[64 * 1024];
      int n;
      while ((n = in.read(buffer)) != -1) {
        out.write(buffer, 0, n);
        if (out.size() > MAX) throw new IOException(path + " is too big");
      }
      return out.toByteArray();
    }
  }

  // The file's document, made with any folders above it if missing.
  private static String file(Uri tree, String path) throws IOException {
    String found = find(tree, path);
    if (found != null) return found;
    int slash = path.lastIndexOf('/');
    String parent = slash == -1 ? DocumentsContract.getTreeDocumentId(tree) : folder(tree, path.substring(0, slash));
    return make(tree, parent, path, FILE_TYPE, path.substring(slash + 1));
  }

  private static String folder(Uri tree, String path) throws IOException {
    String found = find(tree, path);
    if (found != null) return found;
    int slash = path.lastIndexOf('/');
    String parent = slash == -1 ? DocumentsContract.getTreeDocumentId(tree) : folder(tree, path.substring(0, slash));
    return make(tree, parent, path, Document.MIME_TYPE_DIR, path.substring(slash + 1));
  }

  private static String make(Uri tree, String parent, String path, String type, String name) throws IOException {
    Uri made =
        DocumentsContract.createDocument(
            resolver(), DocumentsContract.buildDocumentUriUsingTree(tree, parent), type, name);
    if (made == null) throw new IOException("Couldn't make " + path);
    String id = DocumentsContract.getDocumentId(made);
    remember(tree, path, id);
    return id;
  }

  // The document at `path`, or null if there's none.
  private static String find(Uri tree, String path) {
    synchronized (ids) {
      String known = ids.get(tree + "|" + path);
      if (known != null) return known;
    }
    String id = DocumentsContract.getTreeDocumentId(tree);
    if (path.isEmpty()) return id;
    StringBuilder at = new StringBuilder();
    for (String part : path.split("/")) {
      String next = null;
      for (String[] child : children(tree, id)) {
        if (child[1].equals(part)) {
          next = child[0];
          break;
        }
      }
      if (next == null) return null;
      if (at.length() > 0) at.append('/');
      at.append(part);
      id = next;
      remember(tree, at.toString(), id);
    }
    return id;
  }

  // A folder's children, as { document ID, name, type }.
  private static List<String[]> children(Uri tree, String id) {
    List<String[]> out = new ArrayList<>();
    Uri uri = DocumentsContract.buildChildDocumentsUriUsingTree(tree, id);
    String[] columns = {Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE};
    try (Cursor c = resolver().query(uri, columns, null, null, null)) {
      while (c != null && c.moveToNext()) out.add(new String[] {c.getString(0), c.getString(1), c.getString(2)});
    }
    return out;
  }

  private static void remember(Uri tree, String path, String id) {
    synchronized (ids) {
      ids.put(tree + "|" + path, id);
    }
  }

  private static void forget(Uri tree) {
    synchronized (ids) {
      ids.keySet().removeIf((k) -> k.startsWith(tree + "|"));
    }
  }

  private static ContentResolver resolver() {
    return app.getContentResolver();
  }

  public static synchronized int state() {
    return state;
  }

  public static synchronized String error() {
    return error;
  }

  // A list's paths, one per line.
  public static synchronized String text() {
    return text;
  }

  // A read's bytes, null if there was no such file.
  public static synchronized byte[] data() {
    return data;
  }

  public static synchronized void clear() {
    state = IDLE;
    error = null;
    text = null;
    data = null;
  }

  private static synchronized void done(String t, byte[] d) {
    text = t;
    data = d;
    state = DONE;
  }

  private static synchronized void failed(String message) {
    error = message;
    state = FAILED;
  }
}

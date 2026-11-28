#include <assert.h>
#include <bare.h>
#include <jnitl.h>
#include <js.h>
#include <stdint.h>
#include <stdlib.h>

static jclass bridge_class_ref = NULL;
static jclass string_class_ref = NULL;
static jclass docs_class_ref = NULL;

static inline java_vm_t
get_jvm() {
  return java_vm_t::get_created().value();
}

static inline java_object_t<"android/app/Application">
get_application(JNIEnv *env) {
  auto cls = java_class_t<"android/app/ActivityThread">(env);
  auto current_app = cls.get_static_method<java_object_t<"android/app/Application">()>("currentApplication");
  return java_object_t<"android/app/Application">(env, current_app());
}

// FindClass uses the system class loader from non-main threads and won't find
// app DEX classes. Load via the app class loader instead.
static jclass
load_app_class(JNIEnv *jni, const char *name) {
  auto app = get_application(jni);

  jclass context_cls = jni->FindClass("android/content/Context");
  jmethodID get_cl = jni->GetMethodID(context_cls, "getClassLoader", "()Ljava/lang/ClassLoader;");
  jni->DeleteLocalRef(context_cls);

  jobject cl = jni->CallObjectMethod((jobject) app, get_cl);

  jclass cl_cls = jni->FindClass("java/lang/ClassLoader");
  jmethodID load_class = jni->GetMethodID(cl_cls, "loadClass", "(Ljava/lang/String;)Ljava/lang/Class;");
  jni->DeleteLocalRef(cl_cls);

  jstring jname = jni->NewStringUTF(name);
  jclass result = (jclass) jni->CallObjectMethod(cl, load_class, jname);
  jni->DeleteLocalRef(jname);
  jni->DeleteLocalRef(cl);

  return result;
}

// A JS string as a Java one, through UTF-16: NewStringUTF wants modified
// UTF-8, which emoji are not.
static jstring
to_jstring(js_env_t *env, JNIEnv *jni, js_value_t *value) {
  int err;

  size_t len;
  err = js_get_value_string_utf16le(env, value, NULL, 0, &len);
  assert(err == 0);

  utf16_t *str = (utf16_t *) malloc((len + 1) * sizeof(utf16_t));
  err = js_get_value_string_utf16le(env, value, str, len + 1, &len);
  assert(err == 0);

  jstring result = jni->NewString((const jchar *) str, (jsize) len);
  free(str);

  return result;
}

#define WITH_JNI \
  auto jvm = get_jvm(); \
  auto maybe_env = jvm.get_env(); \
  auto guard = maybe_env.has_value() ? std::move(*maybe_env) : jvm.attach_current_thread(); \
  JNIEnv *jni = guard;

// A Java exception, cleared and thrown in JS instead: left pending, the next
// JNI call would abort the process.
static void
rethrow(js_env_t *env, JNIEnv *jni) {
  jthrowable e = jni->ExceptionOccurred();
  if (e == NULL) return;
  jni->ExceptionClear();

  jclass cls = jni->FindClass("java/lang/Throwable");
  jmethodID to_string = jni->GetMethodID(cls, "toString", "()Ljava/lang/String;");
  jstring message = (jstring) jni->CallObjectMethod(e, to_string);
  const char *utf = jni->GetStringUTFChars(message, NULL);
  js_throw_error(env, NULL, utf);
  jni->ReleaseStringUTFChars(message, utf);
  jni->DeleteLocalRef(message);
  jni->DeleteLocalRef(cls);
  jni->DeleteLocalRef(e);
}

static js_value_t *
undefined(js_env_t *env) {
  js_value_t *result;
  int err = js_get_undefined(env, &result);
  assert(err == 0);
  return result;
}


static jmethodID
bridge_method(JNIEnv *jni, const char *name, const char *signature) {
  return jni->GetStaticMethodID(bridge_class_ref, name, signature);
}

// A Java string as a JS one, through UTF-16; null as null.
static js_value_t *
from_jstring(js_env_t *env, JNIEnv *jni, jstring value) {
  int err;
  js_value_t *result;

  if (value == NULL) {
    err = js_get_null(env, &result);
    assert(err == 0);
    return result;
  }

  const jchar *chars = jni->GetStringChars(value, NULL);
  jsize len = jni->GetStringLength(value);
  err = js_create_string_utf16le(env, (const utf16_t *) chars, (size_t) len, &result);
  assert(err == 0);
  jni->ReleaseStringChars(value, chars);

  return result;
}

// open(types): show the file chooser for files of these MIME types.
static js_value_t *
bare_file_picker_android_open(js_env_t *env, js_callback_info_t *info) {
  int err;

  size_t argc = 1;
  js_value_t *argv[1];
  err = js_get_callback_info(env, info, &argc, argv, NULL, NULL);
  assert(err == 0);

  uint32_t len;
  err = js_get_array_length(env, argv[0], &len);
  assert(err == 0);

  WITH_JNI

  jobjectArray types = jni->NewObjectArray((jsize) len, string_class_ref, NULL);
  for (uint32_t i = 0; i < len; i++) {
    js_value_t *type;
    err = js_get_element(env, argv[0], i, &type);
    assert(err == 0);
    jstring str = to_jstring(env, jni, type);
    jni->SetObjectArrayElement(types, (jsize) i, str);
    jni->DeleteLocalRef(str);
  }

  jni->CallStaticVoidMethod(bridge_class_ref, bridge_method(jni, "open", "([Ljava/lang/String;)V"), types);
  jni->DeleteLocalRef(types);
  rethrow(env, jni);

  return undefined(env);
}

// capture(): take a photo with the camera app.
static js_value_t *
bare_file_picker_android_capture(js_env_t *env, js_callback_info_t *info) {
  WITH_JNI

  jni->CallStaticVoidMethod(bridge_class_ref, bridge_method(jni, "capture", "()V"));
  rethrow(env, jni);

  return undefined(env);
}

// save(name, type, data): show the save screen, and write data, an
// ArrayBuffer, to the file chosen.
static js_value_t *
bare_file_picker_android_save(js_env_t *env, js_callback_info_t *info) {
  int err;

  size_t argc = 3;
  js_value_t *argv[3];
  err = js_get_callback_info(env, info, &argc, argv, NULL, NULL);
  assert(err == 0);

  void *data;
  size_t len;
  err = js_get_arraybuffer_info(env, argv[2], &data, &len);
  assert(err == 0);

  WITH_JNI

  jstring name = to_jstring(env, jni, argv[0]);
  jstring type = to_jstring(env, jni, argv[1]);
  jbyteArray bytes = jni->NewByteArray((jsize) len);
  jni->SetByteArrayRegion(bytes, 0, (jsize) len, (const jbyte *) data);

  jni->CallStaticVoidMethod(bridge_class_ref, bridge_method(jni, "save", "(Ljava/lang/String;Ljava/lang/String;[B)V"), name, type, bytes);
  jni->DeleteLocalRef(bytes);
  jni->DeleteLocalRef(type);
  jni->DeleteLocalRef(name);
  rethrow(env, jni);

  return undefined(env);
}

// folder(): choose a folder.
static js_value_t *
bare_file_picker_android_folder(js_env_t *env, js_callback_info_t *info) {
  WITH_JNI

  jni->CallStaticVoidMethod(bridge_class_ref, bridge_method(jni, "folder", "()V"));
  rethrow(env, jni);

  return undefined(env);
}

// state(): where the last pick is, as PickerBridge numbers it.
static js_value_t *
bare_file_picker_android_state(js_env_t *env, js_callback_info_t *info) {
  int err;

  WITH_JNI

  jint state = jni->CallStaticIntMethod(bridge_class_ref, bridge_method(jni, "state", "()I"));

  js_value_t *result;
  err = js_create_int32(env, state, &result);
  assert(err == 0);
  return result;
}

static js_value_t *
string_getter(js_env_t *env, const char *name) {
  WITH_JNI

  jstring value = (jstring) jni->CallStaticObjectMethod(bridge_class_ref, bridge_method(jni, name, "()Ljava/lang/String;"));
  js_value_t *result = from_jstring(env, jni, value);
  if (value != NULL) jni->DeleteLocalRef(value);
  return result;
}

// name(): the picked file's name.
static js_value_t *
bare_file_picker_android_name(js_env_t *env, js_callback_info_t *info) {
  return string_getter(env, "name");
}

// error(): why the last pick failed.
static js_value_t *
bare_file_picker_android_error(js_env_t *env, js_callback_info_t *info) {
  return string_getter(env, "error");
}

// data(): the picked file's bytes, as an ArrayBuffer.
static js_value_t *
bare_file_picker_android_data(js_env_t *env, js_callback_info_t *info) {
  int err;

  WITH_JNI

  jbyteArray bytes = (jbyteArray) jni->CallStaticObjectMethod(bridge_class_ref, bridge_method(jni, "data", "()[B"));
  jsize len = bytes == NULL ? 0 : jni->GetArrayLength(bytes);

  void *data;
  js_value_t *result;
  err = js_create_arraybuffer(env, (size_t) len, &data, &result);
  assert(err == 0);

  if (bytes != NULL) {
    jni->GetByteArrayRegion(bytes, 0, len, (jbyte *) data);
    jni->DeleteLocalRef(bytes);
  }

  return result;
}

// clear(): let go of the last file.
static js_value_t *
bare_file_picker_android_clear(js_env_t *env, js_callback_info_t *info) {
  WITH_JNI

  jni->CallStaticVoidMethod(bridge_class_ref, bridge_method(jni, "clear", "()V"));
  return undefined(env);
}

// docsBegin(op, tree, path, data): start one operation on a chosen folder's
// files, as Docs numbers them. `data`, an ArrayBuffer, is a write's bytes.
static js_value_t *
bare_file_picker_android_docs_begin(js_env_t *env, js_callback_info_t *info) {
  int err;

  size_t argc = 4;
  js_value_t *argv[4];
  err = js_get_callback_info(env, info, &argc, argv, NULL, NULL);
  assert(err == 0);

  int32_t op;
  err = js_get_value_int32(env, argv[0], &op);
  assert(err == 0);

  bool is_buffer = false;
  if (argc > 3) {
    err = js_is_arraybuffer(env, argv[3], &is_buffer);
    assert(err == 0);
  }

  WITH_JNI

  jstring tree = to_jstring(env, jni, argv[1]);
  jstring path = to_jstring(env, jni, argv[2]);
  jbyteArray bytes = NULL;
  if (is_buffer) {
    void *data;
    size_t len;
    err = js_get_arraybuffer_info(env, argv[3], &data, &len);
    assert(err == 0);
    bytes = jni->NewByteArray((jsize) len);
    jni->SetByteArrayRegion(bytes, 0, (jsize) len, (const jbyte *) data);
  }

  jmethodID begin = jni->GetStaticMethodID(docs_class_ref, "begin", "(ILjava/lang/String;Ljava/lang/String;[B)V");
  jni->CallStaticVoidMethod(docs_class_ref, begin, (jint) op, tree, path, bytes);
  if (bytes != NULL) jni->DeleteLocalRef(bytes);
  jni->DeleteLocalRef(path);
  jni->DeleteLocalRef(tree);
  rethrow(env, jni);

  return undefined(env);
}

static js_value_t *
bare_file_picker_android_docs_state(js_env_t *env, js_callback_info_t *info) {
  int err;

  WITH_JNI

  jint state = jni->CallStaticIntMethod(docs_class_ref, jni->GetStaticMethodID(docs_class_ref, "state", "()I"));

  js_value_t *result;
  err = js_create_int32(env, state, &result);
  assert(err == 0);
  return result;
}

static js_value_t *
docs_string(js_env_t *env, const char *name) {
  WITH_JNI

  jstring value = (jstring) jni->CallStaticObjectMethod(docs_class_ref, jni->GetStaticMethodID(docs_class_ref, name, "()Ljava/lang/String;"));
  js_value_t *result = from_jstring(env, jni, value);
  if (value != NULL) jni->DeleteLocalRef(value);
  return result;
}

static js_value_t *
bare_file_picker_android_docs_error(js_env_t *env, js_callback_info_t *info) {
  return docs_string(env, "error");
}

static js_value_t *
bare_file_picker_android_docs_text(js_env_t *env, js_callback_info_t *info) {
  return docs_string(env, "text");
}

// docsData(): a read's bytes as an ArrayBuffer, or null if there was no file.
static js_value_t *
bare_file_picker_android_docs_data(js_env_t *env, js_callback_info_t *info) {
  int err;

  WITH_JNI

  jbyteArray bytes = (jbyteArray) jni->CallStaticObjectMethod(docs_class_ref, jni->GetStaticMethodID(docs_class_ref, "data", "()[B"));

  js_value_t *result;
  if (bytes == NULL) {
    err = js_get_null(env, &result);
    assert(err == 0);
    return result;
  }

  jsize len = jni->GetArrayLength(bytes);
  void *data;
  err = js_create_arraybuffer(env, (size_t) len, &data, &result);
  assert(err == 0);
  jni->GetByteArrayRegion(bytes, 0, len, (jbyte *) data);
  jni->DeleteLocalRef(bytes);

  return result;
}

static js_value_t *
bare_file_picker_android_docs_clear(js_env_t *env, js_callback_info_t *info) {
  WITH_JNI

  jni->CallStaticVoidMethod(docs_class_ref, jni->GetStaticMethodID(docs_class_ref, "clear", "()V"));
  return undefined(env);
}

static js_value_t *
bare_file_picker_android_exports(js_env_t *env, js_value_t *exports) {
  int err;

  {
    WITH_JNI

    jclass bridge_class = load_app_class(jni, "bare.file.picker.android.PickerBridge");
    bridge_class_ref = (jclass) jni->NewGlobalRef(bridge_class);
    jni->DeleteLocalRef(bridge_class);

    jclass string_class = jni->FindClass("java/lang/String");
    string_class_ref = (jclass) jni->NewGlobalRef(string_class);
    jni->DeleteLocalRef(string_class);

    auto app = get_application(jni);
    jmethodID init = jni->GetStaticMethodID(bridge_class_ref, "init", "(Landroid/app/Application;)V");
    jni->CallStaticVoidMethod(bridge_class_ref, init, (jobject) app);

    jclass docs_class = load_app_class(jni, "bare.file.picker.android.Docs");
    docs_class_ref = (jclass) jni->NewGlobalRef(docs_class);
    jni->DeleteLocalRef(docs_class);
    jmethodID docs_init = jni->GetStaticMethodID(docs_class_ref, "init", "(Landroid/app/Application;)V");
    jni->CallStaticVoidMethod(docs_class_ref, docs_init, (jobject) app);
  }

#define V(name, fn) \
  { \
    js_value_t *val; \
    err = js_create_function(env, name, -1, fn, NULL, &val); \
    assert(err == 0); \
    err = js_set_named_property(env, exports, name, val); \
    assert(err == 0); \
  }

  V("open", bare_file_picker_android_open)
  V("capture", bare_file_picker_android_capture)
  V("save", bare_file_picker_android_save)
  V("folder", bare_file_picker_android_folder)
  V("state", bare_file_picker_android_state)
  V("name", bare_file_picker_android_name)
  V("error", bare_file_picker_android_error)
  V("data", bare_file_picker_android_data)
  V("clear", bare_file_picker_android_clear)
  V("docsBegin", bare_file_picker_android_docs_begin)
  V("docsState", bare_file_picker_android_docs_state)
  V("docsError", bare_file_picker_android_docs_error)
  V("docsText", bare_file_picker_android_docs_text)
  V("docsData", bare_file_picker_android_docs_data)
  V("docsClear", bare_file_picker_android_docs_clear)
#undef V

  return exports;
}

BARE_MODULE(bare_file_picker_android, bare_file_picker_android_exports)

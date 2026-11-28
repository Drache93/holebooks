# bare-file-picker-android

Pick a file with Android's file chooser, for the Bare runtime. Vendored in Holebooks for now: the app's web view has no file chooser, so `<input type="file">` does nothing on a phone.

```js
const pick = require('bare-file-picker-android')

const file = await pick({ types: ['application/json'] })
// { name: 'holebooks.json', data: Uint8Array } or null if the user backed out
```

Or take a photo with the camera app, which comes back as a JPEG:

```js
const photo = await pick.capture()
// { name: 'photo.jpg', data: Uint8Array } or null
```

`PickerBridge.open()` starts `PickerActivity`, an invisible activity that runs `ACTION_OPEN_DOCUMENT` and reads the file picked (up to 64 MB) through the content resolver. JavaScript polls `state()` until the pick is done, which also carries it over Bare being paused while the chooser is in front.

The app's manifest must declare the activity:

```xml
<activity android:name="bare.file.picker.android.PickerActivity" android:exported="false" android:theme="@android:style/Theme.Translucent.NoTitleBar" />
```

and, for `capture()`, the provider the camera writes its photo through (a full-size photo needs somewhere to go; without one the camera returns only a thumbnail). Its authority is the app's package name plus `.picker.capture`:

```xml
<provider android:name="bare.file.picker.android.CaptureProvider" android:authorities="${identifier}.picker.capture" android:exported="false" android:grantUriPermissions="true" />
```

Built by `scripts/build-addons.sh` (needs the Android SDK and NDK), as CI does before `npm ci`. Server code imports it through `holebooks-file-picker` (`packages/file-picker`), whose `android` export condition keeps it off other platforms.

// On Android, which bare-build picks by the `android` export condition, so the
// Android-only addon never loads anywhere else. The app keeps this package
// outside its server bundle so that the condition is resolved per host.
import pick from 'bare-file-picker-android'

export function pickerAvailable() {
  return true
}

export function pickFile(types) {
  return pick({ types })
}

export function takePhoto() {
  return pick.capture()
}

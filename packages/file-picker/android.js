// On Android, which bare-build picks by the `android` export condition, so the
// Android-only addon never loads anywhere else. The app keeps this package
// outside its server bundle so that the condition is resolved per host.
import pick from 'bare-file-picker-android'
import { treeUriToPath } from './tree.js'

export function pickerAvailable() {
  return true
}

export function pickFile(types) {
  return pick({ types })
}

export function takePhoto() {
  return pick.capture()
}

export function saveFile(name, type, data) {
  return pick.save(name, data, { type })
}

// A folder the user chooses, as its tree URI and, where it maps to one, a
// path on disk the app can write to. Null if they backed out.
export async function pickFolder() {
  const picked = await pick.folder()
  if (picked === null) return null
  return { uri: picked.uri, name: picked.name, path: treeUriToPath(picked.uri) }
}

// Files in a chosen folder by its tree URI, wherever it lives.
export const docs = pick.docs

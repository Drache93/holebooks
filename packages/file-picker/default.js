// Everywhere but Android: the browser's own file input works there.
export function pickerAvailable() {
  return false
}

export async function pickFile() {
  throw new Error('No file picker here')
}

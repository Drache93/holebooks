// Everywhere but Android: the browser's own file input works there.
export function pickerAvailable() {
  return false
}

export async function pickFile() {
  throw new Error('No file picker here')
}

export async function takePhoto() {
  throw new Error('No camera here')
}

export async function saveFile() {
  throw new Error('No save screen here')
}

export async function pickFolder() {
  throw new Error('No folder chooser here')
}

// Only Android hands out folders by URI.
export const docs = null

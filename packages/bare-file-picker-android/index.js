const binding = require('./binding')

// As PickerBridge.java numbers them.
const WAITING = 1
const PICKED = 2
const CANCELLED = 3

// Show the system's file chooser and read the file picked: { name, data }, or
// null if the user backed out. `types` are the MIME types to offer.
module.exports = exports = async function pick(opts = {}) {
  const { types = ['*/*'], poll = 200 } = opts
  binding.open(types)
  return result(poll)
}

// Take a photo with the camera app: { name, data } with the JPEG's bytes, or
// null if the user backed out.
exports.capture = async function capture(opts = {}) {
  const { poll = 200 } = opts
  binding.capture()
  return result(poll)
}

// Show the system's save screen, suggesting `name`, and write `data` (a
// Uint8Array) to the file chosen: { name } as saved, or null if the user
// backed out.
exports.save = async function save(name, data, opts = {}) {
  const { type = 'application/octet-stream', poll = 200 } = opts
  binding.save(name, type, data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
  const saved = await result(poll)
  return saved && { name: saved.name }
}

// Choose a folder: its tree URI, which stays usable across restarts, or null
// if the user backed out.
exports.folder = async function folder(opts = {}) {
  const { poll = 200 } = opts
  binding.folder()
  const picked = await result(poll)
  return picked && picked.name
}

async function result(poll) {
  while (binding.state() === WAITING) await new Promise((resolve) => setTimeout(resolve, poll))

  try {
    const state = binding.state()
    if (state === CANCELLED) return null
    if (state !== PICKED) throw new Error(binding.error() || 'The file couldn’t be picked')
    return { name: binding.name(), data: new Uint8Array(binding.data()) }
  } finally {
    binding.clear()
  }
}

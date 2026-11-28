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

// Choose a folder: { uri, name }, its tree URI, which stays usable across
// restarts, and what to call it (null if unknown), or null if the user backed
// out.
exports.folder = async function folder(opts = {}) {
  const { poll = 200 } = opts
  binding.folder()
  const picked = await result(poll)
  if (!picked) return null
  const [uri, name = ''] = picked.name.split('\n')
  return { uri, name: name || null }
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

// Files in a folder chosen with folder(), by its tree URI, through Android's
// documents: the phone's storage, or a cloud app that offers folders. Paths
// are relative to the folder, with "/" between parts. One at a time.
const DOCS_WAITING = 1
const DOCS_DONE = 2
const WRITE = 1
const DELETE = 2
const LIST = 3
const READ = 4

exports.docs = {
  // Write a file, making it and any folders above it as needed.
  async write(tree, path, data, opts = {}) {
    await docs(opts, WRITE, tree, path, data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
  },
  // Remove a file, if it's there.
  async delete(tree, path, opts = {}) {
    await docs(opts, DELETE, tree, path)
  },
  // Every file under `path`, as paths relative to it; none if it isn't there.
  async list(tree, path, opts = {}) {
    const { text } = await docs(opts, LIST, tree, path)
    return text ? text.split('\n') : []
  },
  // A file's bytes, or null if it isn't there.
  async read(tree, path, opts = {}) {
    const { data } = await docs(opts, READ, tree, path)
    return data === null ? null : new Uint8Array(data)
  }
}

let queue = Promise.resolve()

function docs(opts, ...args) {
  const run = queue.then(() => step(opts, ...args))
  queue = run.catch(() => {})
  return run
}

// Runs one operation, waits for it, and takes its result.
async function step(opts, op, tree, path, data) {
  const { poll = 10 } = opts
  binding.docsBegin(op, tree, path, data)
  while (binding.docsState() === DOCS_WAITING) await new Promise((resolve) => setTimeout(resolve, poll))
  if (binding.docsState() !== DOCS_DONE) {
    const message = binding.docsError()
    binding.docsClear()
    throw new Error(message || 'The folder couldn’t be used')
  }
  const result = { text: binding.docsText(), data: binding.docsData() }
  binding.docsClear()
  return result
}

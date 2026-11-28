const binding = require('./binding')

// As PickerBridge.java numbers them.
const WAITING = 1
const PICKED = 2
const CANCELLED = 3

// Show the system's file chooser and read the file picked: { name, data }, or
// null if the user backed out. `types` are the MIME types to offer.
module.exports = async function pick(opts = {}) {
  const { types = ['*/*'], poll = 200 } = opts

  binding.open(types)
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

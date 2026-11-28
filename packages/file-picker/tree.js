// Best effort, as Ghost Drive does: a tree on the phone's own storage or an SD
// card as a path. Null for trees we can't map, such as cloud providers.
export function treeUriToPath(uri) {
  const m = /\/tree\/([^/]+)$/.exec(uri)
  if (!m) return null
  const id = decodeURIComponent(m[1]) // e.g. "primary:Documents/Holebooks"
  const sep = id.indexOf(':')
  if (sep === -1) return null
  const volume = id.slice(0, sep)
  const rel = id.slice(sep + 1)
  const base = volume === 'primary' ? '/storage/emulated/0' : `/storage/${volume}`
  return rel ? `${base}/${rel}` : base
}

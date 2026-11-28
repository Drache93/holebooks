// Checks that every native addon the Android app ships can be loaded by the
// Bare runtime it ships with. An addon built against a newer Bare asks for
// functions the older runtime doesn't have; Android's linker refuses to load
// it, and the app closes as it starts, with nothing on screen. That's how
// v0.1.0 to v0.2.0 crashed: bare-type 1.6 needs Bare 1.37, and bare-native 0.1
// (which sveltekit-adapter-bare needs) ships Bare 1.25.
//
//   node scripts/check-addons.js            the addons in node_modules that the app can reach
//   node scripts/check-addons.js app.apk    the addons inside a built APK
//
// Needs `nm` (binutils) and, for an APK, `unzip`.
import { execFileSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'

const ABI = 'arm64-v8a'
const HOST = 'android-arm64'

// The functions an addon takes from the runtime: Bare's own and the engine's,
// and libuv's, all exported by libbare.so.
const RUNTIME_SYMBOL = /^(js_|bare_|uv_|napi_)/

const apk = process.argv[2]
const { runtime, addons } = apk ? fromApk(apk) : fromNodeModules()

const exported = new Set(symbols(runtime, '--defined-only'))
const broken = []

for (const addon of addons) {
  const missing = symbols(addon.file, '--undefined-only').filter(
    (s) => RUNTIME_SYMBOL.test(s) && !exported.has(s)
  )
  if (missing.length) broken.push({ ...addon, missing })
}

console.log(`Bare runtime: ${runtime}`)
console.log(`Checked ${addons.length} addons`)

if (broken.length) {
  for (const { name, missing } of broken) {
    console.error(`\n${name} can't load on this runtime; it needs:\n  ${missing.join('\n  ')}`)
  }
  console.error(
    '\nThe app would crash on start. Pin these to a version built for this Bare (see "overrides" in package.json).'
  )
  process.exit(1)
}

console.log('Every addon loads on this runtime')

function fromApk(file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holebooks-apk-'))
  execFileSync('unzip', ['-q', '-o', file, `lib/${ABI}/*`, '-d', dir])
  const lib = path.join(dir, 'lib', ABI)
  const files = fs.readdirSync(lib)
  return {
    runtime: path.join(lib, 'libbare.so'),
    addons: files
      .filter((f) => f !== 'libbare.so' && f !== 'libc++_shared.so')
      .map((f) => ({ name: f, file: path.join(lib, f) }))
  }
}

// Every package the app can depend on (not the dev tools), as npm laid them
// out. That's more than bare-build bundles, never less.
function fromNodeModules() {
  const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'))
  // bare-ndk sits under bare-native when npm can't hoist it.
  const runtime = [
    path.join('node_modules', 'bare-native', 'node_modules', 'bare-ndk'),
    path.join('node_modules', 'bare-ndk')
  ]
    .map((dir) => path.join(dir, 'prebuilds', HOST, 'libbare.so'))
    .find((file) => fs.existsSync(file))
  const addons = []

  for (const [dir, entry] of Object.entries(lock.packages)) {
    if (!dir || entry.dev) continue
    const prebuilds = path.join(dir, 'prebuilds', HOST)
    if (!fs.existsSync(prebuilds)) continue
    for (const f of fs.readdirSync(prebuilds)) {
      if (!f.endsWith('.bare') || dir.endsWith('bare-ndk')) continue
      addons.push({ name: `${dir.replace(/^node_modules\//, '')}@${entry.version}`, file: path.join(prebuilds, f) })
    }
  }

  return { runtime, addons }
}

function symbols(file, which) {
  const out = execFileSync('nm', ['-D', which, file], { encoding: 'utf8', maxBuffer: 1 << 28 })
  return out
    .split('\n')
    .map((line) => line.trim().split(/\s+/).pop())
    .filter(Boolean)
}


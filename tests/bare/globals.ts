// The app bundle gets these from sveltekit-adapter-bare's inject.js. Plain
// Bare, which runs these tests, has none of them, so give it the same ones.
import 'bare-fetch/global'
import crypto from 'bare-crypto'

const g = globalThis as { crypto?: unknown }
g.crypto ??= crypto.webcrypto

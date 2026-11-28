// Builds tests/bare into an app with bare-native-test and runs it on a device:
//   npm run test:device -- --platform android
// The build starts from the repo root, so the tests and the app's own
// dependencies are bundled, but takes bare-native from this folder: the
// test runner needs 0.3 and the app still ships 0.1.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { parseArgs } from 'util'
import run from 'bare-native-test'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')

const { values } = parseArgs({
	options: {
		platform: { type: 'string' },
		device: { type: 'string', short: 'd' }
	}
})

// bare-native-test writes a CommonJS wrapper into the out folder, and this
// package is ESM.
const out = path.join(here, 'native')
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(path.join(out, 'package.json'), '{ "type": "commonjs" }\n')

const code = await run('tests/bare/index.ts', {
	cwd: root,
	out,
	platform: values.platform,
	device: values.device,
	runtime: path.join(here, 'node_modules/bare-native/runtime.js')
})

process.exit(code)

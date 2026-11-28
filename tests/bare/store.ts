import tap from 'bare-tap'
import storage from 'bare-storage'
import fs from 'bare-fs'
import path from 'path'
import { cases, type Assert } from '../store/contract.ts'
import { opener } from '../store/open.ts'

const { test } = tap

// The app's cache folder, which on a phone is the one place it may write
// without asking.
const root = path.join(storage.ephemeral(), `holebooks-store-${Date.now()}`)

for (const [name, run] of Object.entries(cases)) {
	test(`store: ${name}`, async (t) => {
		const assert: Assert = {
			equal: (actual, expected, message) => t.strictEqual(actual, expected, message),
			deepEqual: (actual, expected, message) => t.deepStrictEqual(actual, expected, message),
			ok: (value, message) => t.ok(value, message)
		}
		await run(assert, opener(root))
	})
}

test('store: clean up', async () => {
	await fs.promises.rm(root, { recursive: true, force: true })
})
